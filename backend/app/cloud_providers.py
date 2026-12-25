"""Modular cloud detection provider interface and Roboflow Serverless implementation.

Design principles:
- Zero automatic retries so a failed request never consumes extra cloud API quota.
- Strict header-based authentication (`Authorization: Bearer <key>`); never in URLs.
- Reuses Phase 5A experiment helpers for `.env` loading, secret redaction,
  bounding-box normalization, and annotation rendering.
- Does NOT import or invoke `model_loader.py`, `detector.py`, or `severity.py`,
  preventing accidental local/cloud prediction mixing.
"""

from __future__ import annotations

import base64
import math
import os
import sys
import time
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any, Callable, Dict, List, Tuple

import cv2
import httpx

from .cloud_config import CloudSettings, cloud_settings
from .config import PROJECT_ROOT
from .preprocessing import DecodedImage, encode_bgr_to_jpeg_bytes

# Ensure PROJECT_ROOT is importable whether started via `uvicorn --app-dir backend` or `PYTHONPATH=backend`.
_PROJECT_ROOT_STR = str(PROJECT_ROOT)
if _PROJECT_ROOT_STR not in sys.path:
    sys.path.append(_PROJECT_ROOT_STR)

from tools.experiments.road_damage_det.normalize_results import (
    normalize_roboflow_prediction,
)
from tools.experiments.road_damage_det.roboflow_client import (
    _load_dotenv_if_present,
    _redact_secrets,
)
from tools.experiments.road_damage_det.visualize import draw_detections


class CloudProviderError(RuntimeError):
    """Base error mapped cleanly to an HTTP response without exposing secrets."""

    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


class CloudCredentialsMissingError(CloudProviderError):
    def __init__(self, env_var: str) -> None:
        super().__init__(
            f"Cloud inspection is not configured: set {env_var} in the backend environment or root .env file.",
            status_code=503,
        )


class CloudAuthError(CloudProviderError):
    def __init__(self, upstream_status: int) -> None:
        super().__init__(
            f"Cloud provider authentication failed (HTTP {upstream_status}). "
            "Verify or rotate ROBOFLOW_API_KEY in the backend .env file.",
            status_code=502,
        )


class CloudRateLimitError(CloudProviderError):
    def __init__(self) -> None:
        super().__init__(
            "Cloud provider rate limit or quota reached (HTTP 429). Please retry later.",
            status_code=429,
        )


class CloudTimeoutError(CloudProviderError):
    def __init__(self, timeout_seconds: float) -> None:
        super().__init__(
            f"Cloud inference request timed out after {timeout_seconds:.1f}s. "
            "No automatic retry was performed to avoid extra API usage.",
            status_code=504,
        )


class CloudInvalidResponseError(CloudProviderError):
    def __init__(self, reason: str) -> None:
        super().__init__(
            f"Cloud provider returned an unexpected response structure: {reason}",
            status_code=502,
        )


class CloudUpstreamError(CloudProviderError):
    def __init__(self, message: str) -> None:
        super().__init__(message, status_code=502)


class CloudDetectionProvider(ABC):
    """Provider interface allowing alternative cloud road-damage models to be plugged in."""

    @abstractmethod
    def is_configured(self) -> bool:
        """Return True if required server-side credentials appear present (without leaking them)."""

    @abstractmethod
    def status_payload(self) -> Dict[str, Any]:
        """Return public non-secret metadata describing this cloud provider."""

    @abstractmethod
    def predict(
        self,
        decoded_image: DecodedImage,
        conf: float | None = None,
        iou: float | None = None,
    ) -> Dict[str, Any]:
        """Run a single cloud inference request and return normalized response fields."""


def _is_finite_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def validate_roboflow_payload(raw_payload: Any) -> List[Dict[str, Any]]:
    """Validate raw Roboflow response JSON before normalizing bounding boxes.

    Rejects missing/non-list `predictions` or malformed prediction items with
    `CloudInvalidResponseError` rather than silently dropping bad entries.
    """
    if not isinstance(raw_payload, dict):
        raise CloudInvalidResponseError("expected a JSON object.")

    if "predictions" not in raw_payload:
        raise CloudInvalidResponseError("missing 'predictions' field.")

    predictions = raw_payload["predictions"]
    if not isinstance(predictions, list):
        raise CloudInvalidResponseError("'predictions' field is not a list.")

    for idx, item in enumerate(predictions):
        if not isinstance(item, dict):
            raise CloudInvalidResponseError(f"prediction[{idx}] is not an object.")
        for key in ("x", "y", "width", "height"):
            if key not in item or not _is_finite_number(item[key]):
                raise CloudInvalidResponseError(f"prediction[{idx}] has invalid '{key}'.")
        if float(item["width"]) < 0.0 or float(item["height"]) < 0.0:
            raise CloudInvalidResponseError(f"prediction[{idx}] has negative box dimensions.")

        conf = item.get("confidence")
        if not _is_finite_number(conf) or not (0.0 <= float(conf) <= 1.0):
            raise CloudInvalidResponseError(f"prediction[{idx}] has invalid 'confidence'.")

        raw_class = item.get("class")
        if not isinstance(raw_class, str) or not raw_class.strip():
            raise CloudInvalidResponseError(f"prediction[{idx}] has invalid 'class'.")

        class_id = item.get("class_id")
        if class_id is not None and (not isinstance(class_id, int) or isinstance(class_id, bool)):
            raise CloudInvalidResponseError(f"prediction[{idx}] has invalid 'class_id'.")

    return predictions


def _extract_inference_time_ms(raw_payload: Dict[str, Any]) -> float | None:
    raw_time = raw_payload.get("time")
    if _is_finite_number(raw_time) and float(raw_time) >= 0.0:
        return round(float(raw_time) * 1000.0, 2)
    return None


def _encode_image_base64_jpeg(
    decoded_image: DecodedImage,
    max_edge: int = 1280,
    quality: int = 90,
) -> Tuple[bytes, float, float]:
    """Downscale outbound cloud copy to `max_edge` (JPEG q=90) and return `(b64, scale_x, scale_y)`."""
    h, w = decoded_image.image_bgr.shape[:2]
    longest = max(w, h)
    if max_edge > 0 and longest > max_edge:
        ratio = max_edge / float(longest)
        new_w = max(1, int(round(w * ratio)))
        new_h = max(1, int(round(h * ratio)))
        upload_bgr = cv2.resize(
            decoded_image.image_bgr, (new_w, new_h), interpolation=cv2.INTER_AREA
        )
        scale_x = float(w) / float(new_w)
        scale_y = float(h) / float(new_h)
    else:
        upload_bgr = decoded_image.image_bgr
        scale_x = 1.0
        scale_y = 1.0

    ok, buffer = cv2.imencode(".jpg", upload_bgr, [cv2.IMWRITE_JPEG_QUALITY, int(quality)])
    if not ok:
        raise CloudUpstreamError("Failed to encode image bytes for cloud upload.")
    return base64.b64encode(buffer.tobytes()), scale_x, scale_y


def _rescale_predictions_payload(
    raw_payload: Dict[str, Any],
    scale_x: float,
    scale_y: float,
) -> Dict[str, Any]:
    """Scale center-based Roboflow predictions back to original `(W, H)` pixel coordinates."""
    if scale_x == 1.0 and scale_y == 1.0:
        return raw_payload
    scaled_preds = []
    for pred in raw_payload.get("predictions", []) or []:
        scaled_preds.append(
            {
                **pred,
                "x": float(pred["x"]) * scale_x,
                "y": float(pred["y"]) * scale_y,
                "width": float(pred["width"]) * scale_x,
                "height": float(pred["height"]) * scale_y,
            }
        )
    return {**raw_payload, "predictions": scaled_preds}


class RoboflowServerlessProvider(CloudDetectionProvider):
    """Single-attempt Roboflow Serverless HTTP V0 client matching `inference-sdk` wire format."""

    def __init__(
        self,
        config: CloudSettings = cloud_settings,
        api_key_getter: Callable[[], str | None] | None = None,
        client_factory: Callable[[float], httpx.Client] | None = None,
        output_dir: Path | None = None,
    ) -> None:
        self._config = config
        self._api_key_getter = api_key_getter
        self._client_factory = client_factory
        self._output_dir = output_dir

    def _get_api_key(self) -> str | None:
        if self._api_key_getter is not None:
            key = self._api_key_getter()
            return key.strip() if isinstance(key, str) and key.strip() else None
        _load_dotenv_if_present()
        key = os.getenv(self._config.api_key_env, "").strip()
        return key if key else None

    def _build_client(self, timeout_seconds: float) -> httpx.Client:
        if self._client_factory is not None:
            return self._client_factory(timeout_seconds)
        # Strictly zero retries so failed/timed-out calls never consume duplicate cloud credits.
        return httpx.Client(
            timeout=timeout_seconds,
            transport=httpx.HTTPTransport(retries=0),
            follow_redirects=False,
        )

    def _endpoint_url(self) -> str:
        model_parts = self._config.model_id.split("/")
        if len(model_parts) != 2 or not all(part.strip() for part in model_parts):
            raise CloudUpstreamError("Configured cloud model ID must follow 'project/version' format.")
        return f"{self._config.api_url}/{model_parts[0]}/{model_parts[1]}"

    def is_configured(self) -> bool:
        return self._get_api_key() is not None

    def status_payload(self) -> Dict[str, Any]:
        return {
            "enabled": True,
            "configured": self.is_configured(),
            "experimental": True,
            "provider": self._config.provider_id,
            "provider_name": self._config.provider_name,
            "model_id": self._config.model_id,
            "model_name": self._config.model_name,
            "model_architecture": self._config.model_architecture,
            "license": self._config.model_license,
            "supported_classes": list(self._config.supported_classes),
            "default_conf": self._config.default_conf,
            "default_iou": self._config.default_iou,
            "requires_api_key": True,
            "requires_internet": True,
            "warning": self._config.experimental_warning,
        }

    def predict(
        self,
        decoded_image: DecodedImage,
        conf: float | None = None,
        iou: float | None = None,
    ) -> Dict[str, Any]:
        api_key = self._get_api_key()
        if not api_key:
            raise CloudCredentialsMissingError(self._config.api_key_env)

        conf_val = self._config.default_conf if conf is None else float(conf)
        iou_val = self._config.default_iou if iou is None else float(iou)
        url = self._endpoint_url()
        body_b64, scale_x, scale_y = _encode_image_base64_jpeg(
            decoded_image,
            max_edge=self._config.max_image_edge,
            quality=self._config.jpeg_quality,
        )

        # Matches `inference-sdk==1.11.0` V0 wire contract with `api_key_transport="header"`.
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        }
        params = {
            "confidence": conf_val,
            "overlap": iou_val,
            "allow_reduced_mask_resolution": "false",
            "disable_active_learning": "true",
        }

        t0 = time.perf_counter()
        try:
            with self._build_client(self._config.timeout_seconds) as client:
                response = client.post(url, params=params, headers=headers, content=body_b64)
        except httpx.TimeoutException as exc:
            raise CloudTimeoutError(self._config.timeout_seconds) from exc
        except httpx.RequestError as exc:
            safe_detail = _redact_secrets(type(exc).__name__, api_key)
            raise CloudUpstreamError(
                f"Network error contacting cloud inference provider ({safe_detail}). "
                "Check internet connectivity and try again."
            ) from exc
        wall_time_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        if response.status_code in (401, 403):
            raise CloudAuthError(response.status_code)
        if response.status_code == 429:
            raise CloudRateLimitError()
        if response.status_code >= 400:
            raise CloudUpstreamError(
                f"Cloud inference provider returned HTTP {response.status_code}. "
                "No automatic retry was performed."
            )

        try:
            raw_json = response.json()
        except ValueError as exc:
            raise CloudInvalidResponseError("response body is not valid JSON.") from exc

        safe_payload = _redact_secrets(raw_json, api_key)
        validate_roboflow_payload(safe_payload)

        rescaled_payload = _rescale_predictions_payload(safe_payload, scale_x, scale_y)
        normalized_internal = normalize_roboflow_prediction(
            raw_response=rescaled_payload,
            image_width=decoded_image.width,
            image_height=decoded_image.height,
        )

        # Render annotated output in-memory using exact original cloud labels and rescaled boxes.
        annotated_bgr = draw_detections(decoded_image.image_bgr, normalized_internal)
        annotated_bytes = encode_bgr_to_jpeg_bytes(annotated_bgr, quality=92)

        detections = [
            {
                "class_id": det["raw_class_id"],
                "class_name": det["raw_label"],
                "confidence": det["confidence"],
                "bbox_xyxy": det["bbox_xyxy"],
                "bbox_center_wh": det["bbox_center_wh"],
                "severity_applied": False,
            }
            for det in normalized_internal
        ]

        return {
            "status": "success",
            "experimental": True,
            "provider": self._config.provider_id,
            "provider_name": self._config.provider_name,
            "model_id": self._config.model_id,
            "model_name": self._config.model_name,
            "model_architecture": self._config.model_architecture,
            "image_name": decoded_image.filename,
            "image_width": decoded_image.width,
            "image_height": decoded_image.height,
            "confidence_threshold": conf_val,
            "iou_threshold": iou_val,
            "total_detections": len(detections),
            "detections": detections,
            "inference_time_ms": _extract_inference_time_ms(safe_payload),
            "wall_time_ms": wall_time_ms,
            "annotated_image_url": "",
            "annotated_bytes": annotated_bytes,
            "severity_status": "not_applied_experimental",
            "warning": self._config.experimental_warning,
        }


_default_cloud_provider: CloudDetectionProvider = RoboflowServerlessProvider()


def get_cloud_provider() -> CloudDetectionProvider:
    """FastAPI dependency returning the active cloud provider (easily overridden in tests)."""
    return _default_cloud_provider
