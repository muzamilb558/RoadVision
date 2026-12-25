"""Pydantic schemas for optional experimental cloud-model inspection endpoints.

Kept strictly separate from `backend/app/schemas.py` so production YOLOv12s
response contracts remain unchanged.
"""

from __future__ import annotations

from typing import Dict, List, Literal

from pydantic import BaseModel, Field


class CloudStatusResponse(BaseModel):
    """Non-secret configuration status for the experimental cloud inspection mode."""

    enabled: bool = True
    configured: bool
    experimental: Literal[True] = True
    provider: str
    provider_name: str
    model_id: str
    model_name: str
    model_architecture: str
    license: str
    supported_classes: List[str]
    default_conf: float
    default_iou: float
    requires_api_key: Literal[True] = True
    requires_internet: Literal[True] = True
    warning: str


class CloudDetectionItem(BaseModel):
    """Single detection from an external cloud model with original label preserved."""

    class_id: int | None = None
    class_name: str
    confidence: float = Field(..., ge=0.0, le=1.0)
    bbox_xyxy: List[int] = Field(..., min_length=4, max_length=4)
    bbox_center_wh: Dict[str, float] | None = None
    severity_applied: Literal[False] = False


class CloudPredictionResponse(BaseModel):
    """Isolated experimental cloud prediction response (never merged with local YOLOv12s)."""

    status: Literal["success"] = "success"
    experimental: Literal[True] = True
    provider: str
    provider_name: str
    model_id: str
    model_name: str
    model_architecture: str
    image_name: str
    image_width: int = Field(..., gt=0)
    image_height: int = Field(..., gt=0)
    confidence_threshold: float = Field(..., gt=0.0, le=1.0)
    iou_threshold: float = Field(..., ge=0.0, le=1.0)
    total_detections: int = Field(..., ge=0)
    detections: List[CloudDetectionItem]
    inference_time_ms: float | None = Field(default=None, ge=0.0)
    wall_time_ms: float = Field(..., ge=0.0)
    annotated_image_url: str
    severity_status: Literal["not_applied_experimental"] = "not_applied_experimental"
    warning: str
    # Phase 6B additive unified-history fields (strictly backward compatible).
    inspection_id: str | None = None
    original_image_url: str | None = None
    persistent_annotated_image_url: str | None = None
    report_url: str | None = None
    cloud_consent_timestamp: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    location_name: str | None = None
