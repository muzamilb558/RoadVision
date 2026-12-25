"""Thread-safe dual-local model manager for RoadVision YOLO detectors.

Manages:
- `v1_dashcam` (default): `yolo12s_RDD2022_best.pt` (5 classes, RDD2022 dashcam)
- `v2_closeup`: `yolo11s_roadvision_v2_best.pt` (4 classes, dual-domain close-up specialist)

Both models share a single GPU inference `threading.Lock` so concurrent requests
never trigger CUDA contention or OOM on the 4 GiB RTX 3050 Laptop GPU.
"""

from __future__ import annotations

import logging
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, Iterable, Tuple

import numpy as np
import torch
from ultralytics import YOLO

from .config import (
    V1_MODEL_NAME,
    V1_MODEL_VARIANT,
    V1_MODEL_VERSION,
    V2_MODEL_VARIANT,
    Settings,
    settings,
)

logger = logging.getLogger(__name__)


class ModelNotReadyError(RuntimeError):
    """Raised when inference is requested while the selected YOLO model is unavailable."""


@dataclass(frozen=True)
class ModelVariantSpec:
    """Static metadata describing one managed local YOLO checkpoint."""

    variant: str
    model_id: str
    model_name: str
    model_version: str
    model_architecture: str
    weights_path: Path
    inspection_mode: str
    role_label: str


class ModelSlot:
    """Mutable runtime state for a single local YOLO variant."""

    def __init__(self, spec: ModelVariantSpec) -> None:
        self.spec = spec
        self.model: YOLO | None = None
        self.status: str = "unloaded"  # "unloaded" | "loaded" | "failed"
        self.device: str = "uninitialized"
        self.class_names: Dict[int, str] = {}
        self.error_summary: str | None = None

    @property
    def is_available(self) -> bool:
        return self.model is not None and self.status == "loaded"

    def health_entry(self) -> Dict[str, Any]:
        return {
            "model_id": self.spec.model_id,
            "model_name": self.spec.model_name,
            "model_version": self.spec.model_version,
            "inspection_mode": self.spec.inspection_mode,
            "loaded": self.status == "loaded",
            "ready": self.is_available,
            "status": self.status,
            "device": self.device,
            "classes": self.class_names,
            "weights_name": self.spec.weights_path.name,
        }


class ModelManager:
    """Thread-safe lifecycle manager for RoadVision's dual-local YOLO detectors."""

    def __init__(self, config: Settings = settings) -> None:
        self.config = config
        self._load_lock = threading.Lock()
        # Single shared GPU lock guards ALL CUDA predict calls across both models.
        self._gpu_lock = threading.Lock()
        self._predict_lock = self._gpu_lock

        self.slots: Dict[str, ModelSlot] = {
            V1_MODEL_VARIANT: ModelSlot(
                ModelVariantSpec(
                    variant=V1_MODEL_VARIANT,
                    model_id=config.model_id,
                    model_name=V1_MODEL_NAME,
                    model_version=V1_MODEL_VERSION,
                    model_architecture=config.model_architecture,
                    weights_path=config.weights_path,
                    inspection_mode="standard",
                    role_label="Standard Dashcam",
                )
            ),
            V2_MODEL_VARIANT: ModelSlot(
                ModelVariantSpec(
                    variant=V2_MODEL_VARIANT,
                    model_id=config.v2_model_id,
                    model_name=config.v2_model_name,
                    model_version=config.v2_model_version,
                    model_architecture=config.v2_model_architecture,
                    weights_path=config.v2_weights_path,
                    inspection_mode="local_closeup",
                    role_label="Offline Close-Up Specialist",
                )
            ),
        }

    # Backward-compatible properties reflecting default `v1_dashcam`.
    @property
    def _default_slot(self) -> ModelSlot:
        return self.slots[V1_MODEL_VARIANT]

    @property
    def model(self) -> YOLO | None:
        return self._default_slot.model

    @model.setter
    def model(self, value: YOLO | None) -> None:
        self._default_slot.model = value

    @property
    def status(self) -> str:
        return self._default_slot.status

    @status.setter
    def status(self, value: str) -> None:
        self._default_slot.status = value

    @property
    def device(self) -> str:
        return self._default_slot.device

    @device.setter
    def device(self, value: str) -> None:
        self._default_slot.device = value

    @property
    def class_names(self) -> Dict[int, str]:
        return self._default_slot.class_names

    @class_names.setter
    def class_names(self, value: Dict[int, str]) -> None:
        self._default_slot.class_names = value

    @property
    def error_summary(self) -> str | None:
        return self._default_slot.error_summary

    @property
    def is_available(self) -> bool:
        return self._default_slot.is_available

    def get_slot(self, variant: str = V1_MODEL_VARIANT) -> ModelSlot:
        if variant not in self.slots:
            raise KeyError(
                f"Unknown model variant '{variant}'. Valid options: {', '.join(self.slots.keys())}."
            )
        return self.slots[variant]

    def is_variant_available(self, variant: str = V1_MODEL_VARIANT) -> bool:
        slot = self.slots.get(variant)
        return slot is not None and slot.is_available

    def _select_candidate_devices(self) -> list[str]:
        preferred = self.config.preferred_device.strip().lower()
        if preferred == "cpu":
            return ["cpu"]
        if preferred.startswith("cuda"):
            return [preferred, "cpu"]
        if torch.cuda.is_available():
            return ["cuda:0", "cpu"]
        return ["cpu"]

    def _warmup(self, model: YOLO, device: str) -> None:
        imgsz = self.config.default_imgsz
        dummy = np.zeros((imgsz, imgsz, 3), dtype=np.uint8)
        with self._gpu_lock:
            _ = model.predict(
                source=dummy,
                conf=self.config.default_conf,
                iou=self.config.default_iou,
                imgsz=imgsz,
                device=device,
                verbose=False,
            )
            if device.startswith("cuda") and torch.cuda.is_available():
                torch.cuda.synchronize()

    def _load_slot(self, slot: ModelSlot) -> None:
        if slot.is_available:
            return

        weights_path = slot.spec.weights_path
        if not weights_path.is_file():
            slot.status = "failed"
            slot.model = None
            slot.device = "none"
            slot.error_summary = f"Configured checkpoint file for '{slot.spec.variant}' was not found."
            logger.error("Model weights not found for %s at %s", slot.spec.variant, weights_path)
            return

        last_exc: Exception | None = None
        for candidate_device in self._select_candidate_devices():
            try:
                logger.info(
                    "Loading YOLO checkpoint [%s] (%s) on device '%s'...",
                    slot.spec.variant,
                    slot.spec.model_id,
                    candidate_device,
                )
                model = YOLO(str(weights_path))
                # Read real class mapping directly from checkpoint metadata (never assume IDs).
                names = {int(k): str(v) for k, v in model.names.items()}
                self._warmup(model, candidate_device)

                slot.model = model
                slot.device = candidate_device
                slot.class_names = names
                slot.status = "loaded"
                slot.error_summary = None
                logger.info(
                    "Model [%s] loaded successfully on '%s' with classes: %s",
                    slot.spec.variant,
                    slot.device,
                    slot.class_names,
                )
                return
            except Exception as exc:  # pragma: no cover - hardware-dependent fallback path
                last_exc = exc
                logger.warning(
                    "Failed to initialize model [%s] on device '%s': %s",
                    slot.spec.variant,
                    candidate_device,
                    exc,
                )

        slot.model = None
        slot.status = "failed"
        slot.device = "none"
        slot.error_summary = f"Model initialization failed: {type(last_exc).__name__}"
        logger.error("All device initialization attempts failed for [%s]: %s", slot.spec.variant, last_exc)

    def load(self, variants: Iterable[str] | None = None) -> None:
        """Load configured local checkpoints once; fall back to CPU per slot if CUDA fails."""
        targets = list(self.slots.keys()) if variants is None else list(variants)
        with self._load_lock:
            for variant in targets:
                slot = self.get_slot(variant)
                self._load_slot(slot)

    def predict_timed(
        self,
        image_bgr: np.ndarray,
        conf: float,
        iou: float,
        imgsz: int,
        variant: str = V1_MODEL_VARIANT,
    ) -> Tuple[Any, float]:
        """Execute thread-safe inference under shared GPU lock and return `(result, pure_compute_ms)`."""
        slot = self.get_slot(variant)
        if not slot.is_available or slot.model is None:
            raise ModelNotReadyError(
                f"Detection model '{variant}' is not loaded or currently unavailable."
            )

        with self._gpu_lock:
            use_cuda_sync = slot.device.startswith("cuda") and torch.cuda.is_available()
            if use_cuda_sync:
                torch.cuda.synchronize()
            t0 = time.perf_counter()
            results = slot.model.predict(
                source=image_bgr,
                conf=conf,
                iou=iou,
                imgsz=imgsz,
                device=slot.device,
                verbose=False,
            )
            if use_cuda_sync:
                torch.cuda.synchronize()
            inference_time_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            return results[0], inference_time_ms

    def predict(
        self,
        image_bgr: np.ndarray,
        conf: float,
        iou: float,
        imgsz: int,
        variant: str = V1_MODEL_VARIANT,
    ) -> Any:
        """Backward-compatible wrapper executing thread-safe inference and returning `results[0]`."""
        result, _ = self.predict_timed(
            image_bgr=image_bgr,
            conf=conf,
            iou=iou,
            imgsz=imgsz,
            variant=variant,
        )
        return result

    def health_payload(self) -> Dict[str, Any]:
        """Return safe public metadata for GET /api/health (no absolute paths or secrets)."""
        default_slot = self._default_slot
        return {
            "status": "ok" if default_slot.is_available else "degraded",
            "model_status": default_slot.status,
            "model_id": default_slot.spec.model_id,
            "model_available": default_slot.is_available,
            "device": default_slot.device,
            "classes": default_slot.class_names,
            "models": {
                variant: slot.health_entry() for variant, slot in self.slots.items()
            },
        }


model_manager = ModelManager()
