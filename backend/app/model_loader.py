"""Singleton model loader for the verified local YOLOv12s checkpoint.

Reuses `backend/model_verification/weights/yolo12s_RDD2022_best.pt` directly without
downloading duplicate weights, loads once at application startup, uses CUDA when
available, and falls back to CPU if GPU initialization or warmup fails.
"""

from __future__ import annotations

import logging
import threading
from pathlib import Path
from typing import Any, Dict

import numpy as np
import torch
from ultralytics import YOLO

from .config import Settings, settings

logger = logging.getLogger(__name__)


class ModelNotReadyError(RuntimeError):
    """Raised when inference is requested while the YOLO model is unavailable."""


class ModelManager:
    """Thread-safe lifecycle manager for the RoadVision YOLO detector."""

    def __init__(self, config: Settings = settings) -> None:
        self.config = config
        self.model: YOLO | None = None
        self.status: str = "unloaded"  # "unloaded" | "loaded" | "failed"
        self.device: str = "uninitialized"
        self.class_names: Dict[int, str] = {}
        self.error_summary: str | None = None
        self._load_lock = threading.Lock()
        self._predict_lock = threading.Lock()

    @property
    def is_available(self) -> bool:
        return self.model is not None and self.status == "loaded"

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

    def load(self) -> None:
        """Load the existing local checkpoint once; fall back to CPU if CUDA fails."""
        with self._load_lock:
            if self.is_available:
                return

            weights_path: Path = self.config.weights_path
            if not weights_path.is_file():
                self.status = "failed"
                self.model = None
                self.device = "none"
                self.error_summary = "Configured local model checkpoint file was not found."
                logger.error("Model weights not found at %s", weights_path)
                return

            last_exc: Exception | None = None
            for candidate_device in self._select_candidate_devices():
                try:
                    logger.info(
                        "Loading YOLO checkpoint (%s) on device '%s'...",
                        self.config.model_id,
                        candidate_device,
                    )
                    model = YOLO(str(weights_path))
                    # Read real class mapping directly from model metadata (never assume IDs).
                    names = {int(k): str(v) for k, v in model.names.items()}
                    self._warmup(model, candidate_device)

                    self.model = model
                    self.device = candidate_device
                    self.class_names = names
                    self.status = "loaded"
                    self.error_summary = None
                    logger.info(
                        "Model loaded successfully on '%s' with classes: %s",
                        self.device,
                        self.class_names,
                    )
                    return
                except Exception as exc:  # pragma: no cover - hardware-dependent fallback path
                    last_exc = exc
                    logger.warning(
                        "Failed to initialize model on device '%s': %s", candidate_device, exc
                    )

            self.model = None
            self.status = "failed"
            self.device = "none"
            self.error_summary = f"Model initialization failed: {type(last_exc).__name__}"
            logger.error("All device initialization attempts failed: %s", last_exc)

    def predict(
        self,
        image_bgr: np.ndarray,
        conf: float,
        iou: float,
        imgsz: int,
    ) -> Any:
        """Execute thread-safe real inference on a BGR NumPy image array."""
        if not self.is_available or self.model is None:
            raise ModelNotReadyError("Detection model is not loaded or currently unavailable.")

        with self._predict_lock:
            results = self.model.predict(
                source=image_bgr,
                conf=conf,
                iou=iou,
                imgsz=imgsz,
                device=self.device,
                verbose=False,
            )
            if self.device.startswith("cuda") and torch.cuda.is_available():
                torch.cuda.synchronize()
            return results[0]

    def health_payload(self) -> Dict[str, Any]:
        """Return safe public metadata for GET /api/health (no local paths or secrets)."""
        return {
            "status": "ok" if self.is_available else "degraded",
            "model_status": self.status,
            "model_id": self.config.model_id,
            "model_available": self.is_available,
            "device": self.device,
            "classes": self.class_names,
        }


model_manager = ModelManager()
