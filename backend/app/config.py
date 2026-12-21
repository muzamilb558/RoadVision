"""Central configuration for the RoadVision FastAPI backend.

Reuses the verified Phase 1 local YOLOv12s checkpoint and preserves
conservative, configurable defaults for inference and prototype severity scoring.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, Tuple

PROJECT_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = PROJECT_ROOT / "backend"
DEFAULT_WEIGHTS_PATH = BACKEND_DIR / "model_verification" / "weights" / "yolo12s_RDD2022_best.pt"
DEFAULT_OUTPUT_DIR = PROJECT_ROOT / "outputs" / "inference"

MODEL_ID = "rezzzq/yolo12s-road-damage-rdd2022"
MODEL_ARCHITECTURE = "YOLOv12-small (RDD2022)"

# Human-readable display names keyed by the model's native class code strings.
# Class *indices* are always read dynamically from the loaded YOLO checkpoint (model.names).
CLASS_DISPLAY_NAMES: Dict[str, str] = {
    "D00": "Longitudinal Crack",
    "D10": "Transverse Crack",
    "D20": "Alligator Crack",
    "D40": "Pothole",
    "Repair": "Repaired Area",
}

# Preliminary prototype severity rules (separate from the YOLO model and NOT
# official road-engineering standards).
CLASS_SEVERITY_LABELS: Dict[str, str] = {
    "D00": "Low",
    "D10": "Medium",
    "D20": "High",
    "D40": "High",
    "Repair": "Informational",
}

CLASS_PRIORITY_WEIGHTS: Dict[str, int] = {
    "D00": 1,
    "D10": 2,
    "D20": 3,
    "D40": 4,
    "Repair": 0,
}

# Priority score formula: min(100, round(sum(weight * confidence) * PRIORITY_SCORE_SCALE))
PRIORITY_SCORE_SCALE = 25
PRIORITY_LOW_MAX = 30
PRIORITY_MEDIUM_MAX = 65

ALLOWED_EXTENSIONS: Tuple[str, ...] = (".jpg", ".jpeg", ".png")
ALLOWED_PIL_FORMATS: Tuple[str, ...] = ("JPEG", "PNG")
ALLOWED_CONTENT_TYPES: Tuple[str, ...] = (
    "image/jpeg",
    "image/jpg",
    "image/png",
    "application/octet-stream",  # Some clients omit MIME type on multipart uploads; verified by Pillow.
)

DEFAULT_CORS_ORIGINS: Tuple[str, ...] = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
)


def _env_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    return float(raw) if raw is not None else default


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    return int(raw) if raw is not None else default


@dataclass(frozen=True)
class Settings:
    """Application settings with safe defaults and environment-variable overrides."""

    app_name: str = "RoadVision API"
    app_version: str = "0.2.0"
    model_id: str = MODEL_ID
    model_architecture: str = MODEL_ARCHITECTURE
    weights_path: Path = field(
        default_factory=lambda: Path(os.getenv("ROADVISION_WEIGHTS_PATH", str(DEFAULT_WEIGHTS_PATH)))
    )
    output_dir: Path = field(
        default_factory=lambda: Path(os.getenv("ROADVISION_OUTPUT_DIR", str(DEFAULT_OUTPUT_DIR)))
    )
    output_url_prefix: str = "/outputs"

    # Verified Phase 1 default inference parameters
    default_conf: float = field(default_factory=lambda: _env_float("ROADVISION_CONF", 0.25))
    default_iou: float = field(default_factory=lambda: _env_float("ROADVISION_IOU", 0.45))
    default_imgsz: int = field(default_factory=lambda: _env_int("ROADVISION_IMGSZ", 640))
    preferred_device: str = field(default_factory=lambda: os.getenv("ROADVISION_DEVICE", "auto"))

    # Upload guardrails
    max_upload_bytes: int = field(
        default_factory=lambda: _env_int("ROADVISION_MAX_UPLOAD_MB", 15) * 1024 * 1024
    )
    max_image_dimension: int = 10000
    max_image_pixels: int = 40_000_000

    # Local React frontend dev origins (Phase 3 will use Hugeicons)
    cors_origins: Tuple[str, ...] = DEFAULT_CORS_ORIGINS


settings = Settings()
