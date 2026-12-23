"""Pydantic response schemas for the RoadVision API."""

from __future__ import annotations

from typing import Dict, List, Literal

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    """Public health and model availability status (never exposes secrets or local paths)."""

    status: Literal["ok", "degraded"]
    model_status: Literal["loaded", "failed", "unloaded"]
    model_id: str
    model_available: bool
    device: str
    classes: Dict[int, str] = Field(default_factory=dict)


class DetectionItem(BaseModel):
    """Single road-damage detection with category-based prototype severity."""

    class_index: int
    class_code: str
    class_name: str
    confidence: float = Field(..., ge=0.0, le=1.0)
    bbox_xyxy: List[int] = Field(..., min_length=4, max_length=4)
    severity: str
    priority_weight: int = Field(..., ge=0)


class PredictionResponse(BaseModel):
    """Structured inference and priority-scoring result for an uploaded road image."""

    status: Literal["success"] = "success"
    image_name: str
    image_width: int = Field(..., gt=0)
    image_height: int = Field(..., gt=0)
    total_detections: int = Field(..., ge=0)
    detections: List[DetectionItem]
    priority_score: int = Field(..., ge=0, le=100)
    overall_priority: Literal["None", "Informational", "Low", "Medium", "High"]
    annotated_image_url: str
    # Phase 6B additive unified-history fields (strictly backward compatible).
    inspection_id: str | None = None
    original_image_url: str | None = None
    persistent_annotated_image_url: str | None = None
    report_url: str | None = None
    inference_time_ms: float | None = Field(default=None, ge=0.0)
    severity_status: Literal["assessed_prototype"] = "assessed_prototype"


class ErrorResponse(BaseModel):
    """Consistent JSON error payload."""

    detail: str
