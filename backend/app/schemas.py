"""Pydantic response schemas for the RoadVision API."""

from __future__ import annotations

from typing import Dict, List, Literal

from pydantic import BaseModel, Field


class LocalModelHealthItem(BaseModel):
    """Public non-secret status for a single managed local YOLO variant."""

    model_id: str
    model_name: str
    model_version: str
    inspection_mode: Literal["standard", "local_closeup"]
    loaded: bool
    ready: bool
    status: Literal["loaded", "failed", "unloaded"]
    device: str
    classes: Dict[int, str] = Field(default_factory=dict)
    weights_name: str


class HealthResponse(BaseModel):
    """Public health and model availability status (never exposes secrets or absolute paths)."""

    status: Literal["ok", "degraded"]
    model_status: Literal["loaded", "failed", "unloaded"]
    model_id: str
    model_available: bool
    device: str
    classes: Dict[int, str] = Field(default_factory=dict)
    models: Dict[str, LocalModelHealthItem] = Field(default_factory=dict)


class DetectionItem(BaseModel):
    """Single road-damage detection with category-based prototype severity (`v2_area_smooth`)."""

    class_index: int
    class_code: str
    class_name: str
    confidence: float = Field(..., ge=0.0, le=1.0)
    bbox_xyxy: List[int] = Field(..., min_length=4, max_length=4)
    severity: str
    priority_weight: int = Field(..., ge=0)
    area_ratio: float | None = Field(default=None, ge=0.0, le=1.0)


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
    # Phase 6G / Prompt 5 additive dual-local, severity v2, timing & GPS fields.
    model_variant: Literal["v1_dashcam", "v2_closeup"] | None = None
    model_id: str | None = None
    model_name: str | None = None
    model_version: str | None = None
    inspection_mode: Literal["standard", "local_closeup"] | None = None
    wall_time_ms: float | None = Field(default=None, ge=0.0)
    raw_weighted_score: float | None = Field(default=None, ge=0.0)
    formula_version: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    location_name: str | None = None


class CompareSeveritySummary(BaseModel):
    """Prototype severity v2 summary returned per model in stateless A/B compare."""

    priority_score: int = Field(..., ge=0, le=100)
    overall_priority: Literal["None", "Informational", "Low", "Medium", "High"]
    raw_weighted_score: float = Field(..., ge=0.0)
    formula_version: str
    severity_status: Literal["assessed_prototype"] = "assessed_prototype"


class CompareVariantResult(BaseModel):
    """Single-model output inside `POST /api/predict/compare`."""

    model_id: str
    model_name: str
    model_version: str
    total_detections: int = Field(..., ge=0)
    detections: List[DetectionItem]
    severity: CompareSeveritySummary
    inference_time_ms: float = Field(..., ge=0.0)


class CompareResponse(BaseModel):
    """Stateless dual-local A/B comparison response (zero database mutation)."""

    status: Literal["success"] = "success"
    image_name: str
    image_width: int = Field(..., gt=0)
    image_height: int = Field(..., gt=0)
    confidence_threshold: float
    iou_threshold: float
    image_size: int
    results: Dict[str, CompareVariantResult]
    total_wall_time_ms: float = Field(..., ge=0.0)


class ErrorResponse(BaseModel):
    """Consistent JSON error payload."""

    detail: str
