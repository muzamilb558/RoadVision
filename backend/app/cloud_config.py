"""Configuration constants for optional, experimental cloud-model inspection.

Kept strictly separate from `backend/app/config.py` so the local YOLOv12s
production pipeline remains untouched.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from typing import Tuple

CLOUD_PROVIDER_ID = "roboflow_serverless"
CLOUD_PROVIDER_NAME = "Roboflow Serverless Cloud API"

CLOUD_MODEL_ID = "road-damage-det-us3xf/1"
CLOUD_MODEL_DISPLAY_NAME = "Road Damage DET"
CLOUD_MODEL_ARCHITECTURE = "YOLOv8n (Roboflow 3.0 Object Detection Fast)"
CLOUD_MODEL_PAGE = "https://universe.roboflow.com/roof-test-19wtm/road-damage-det-us3xf"
CLOUD_API_URL = "https://serverless.roboflow.com"
CLOUD_MODEL_LICENSE = "CC BY 4.0"

CLOUD_API_KEY_ENV = "ROBOFLOW_API_KEY"

# Verified exact class names reported by Roboflow metadata and Phase 5A.2 raw output.
# Original cloud labels are preserved verbatim and never forced into RDD2022 D00-D40 codes.
CLOUD_SUPPORTED_CLASSES: Tuple[str, ...] = (
    "pothole",
    "alligator cracking",
    "edge cracking",
    "longitudinal cracking",
    "patching",
    "rutting",
    "transverse cracking",
)

CLOUD_DEFAULT_CONF = 0.25
CLOUD_DEFAULT_IOU = 0.45
CLOUD_DEFAULT_TIMEOUT_SECONDS = 15.0
CLOUD_MAX_IMAGE_EDGE = 1280
CLOUD_JPEG_QUALITY = 90

CLOUD_EXPERIMENTAL_WARNING = (
    "Experimental close-up model (road-damage-det-us3xf/1, YOLOv8n). Close-up pothole "
    "detection was demonstrated on one independent example (pothole_kyiv_cc0.jpg) and "
    "returned zero detections on four RDD2022 dashcam photos (including at conf=0.05 on "
    "India). Likely false-positive 'patching' regions were observed. Production severity "
    "scoring is NOT applied to cloud detections."
)


def _env_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    return float(raw)


@dataclass(frozen=True)
class CloudSettings:
    """Environment-configurable settings for experimental cloud providers."""

    provider_id: str = CLOUD_PROVIDER_ID
    provider_name: str = CLOUD_PROVIDER_NAME
    api_url: str = field(
        default_factory=lambda: os.getenv("ROADVISION_ROBOFLOW_API_URL", CLOUD_API_URL).rstrip("/")
    )
    model_id: str = field(
        default_factory=lambda: os.getenv("ROADVISION_ROBOFLOW_MODEL_ID", CLOUD_MODEL_ID).strip()
    )
    model_name: str = CLOUD_MODEL_DISPLAY_NAME
    model_architecture: str = CLOUD_MODEL_ARCHITECTURE
    model_license: str = CLOUD_MODEL_LICENSE
    api_key_env: str = CLOUD_API_KEY_ENV
    default_conf: float = field(
        default_factory=lambda: _env_float("ROADVISION_CLOUD_CONF", CLOUD_DEFAULT_CONF)
    )
    default_iou: float = field(
        default_factory=lambda: _env_float("ROADVISION_CLOUD_IOU", CLOUD_DEFAULT_IOU)
    )
    timeout_seconds: float = field(
        default_factory=lambda: _env_float(
            "ROADVISION_CLOUD_TIMEOUT_SECONDS", CLOUD_DEFAULT_TIMEOUT_SECONDS
        )
    )
    max_image_edge: int = CLOUD_MAX_IMAGE_EDGE
    jpeg_quality: int = CLOUD_JPEG_QUALITY
    supported_classes: Tuple[str, ...] = CLOUD_SUPPORTED_CLASSES
    experimental_warning: str = CLOUD_EXPERIMENTAL_WARNING


cloud_settings = CloudSettings()
