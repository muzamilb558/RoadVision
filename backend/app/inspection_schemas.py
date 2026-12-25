"""Pydantic response schemas for unified RoadVision inspection history & analytics."""

from __future__ import annotations

from typing import Dict, List, Literal

from pydantic import BaseModel, Field

InspectionMode = Literal["standard", "local_closeup", "experimental_cloud"]
SeverityStatus = Literal["assessed_prototype", "not_assessed_experimental"]
InspectionStatus = Literal["completed", "failed"]


class UnifiedDetectionItem(BaseModel):
    """Single detection record preserving originating model class names verbatim."""

    id: str
    inspection_id: str
    original_class_id: int | None = None
    original_class_name: str
    display_class_name: str
    normalized_class_name: str | None = None
    confidence: float = Field(..., ge=0.0, le=1.0)
    bbox_xyxy: List[int] = Field(..., min_length=4, max_length=4)
    severity_level: str | None = None
    priority_weight: int | None = None


class UnifiedDetectionRow(UnifiedDetectionItem):
    """Detection joined with parent inspection metadata for cross-model browsing."""

    created_at: str
    original_filename: str
    model_provider: str
    model_id: str
    model_name: str
    inspection_mode: InspectionMode
    severity_status: SeverityStatus
    original_image_url: str
    annotated_image_url: str
    report_url: str


class UnifiedInspectionSummary(BaseModel):
    """Lightweight inspection record for history lists (never exposes local filesystem paths)."""

    id: str
    created_at: str
    updated_at: str
    status: InspectionStatus
    model_provider: str
    model_id: str
    model_name: str
    model_version: str
    inspection_mode: InspectionMode
    original_filename: str
    image_width: int = Field(..., gt=0)
    image_height: int = Field(..., gt=0)
    total_detections: int = Field(..., ge=0)
    inference_time_ms: float | None = None
    wall_time_ms: float | None = None
    confidence_threshold: float | None = None
    iou_threshold: float | None = None
    severity_status: SeverityStatus
    priority_score: int | None = None
    priority_label: str | None = None
    cloud_consent_timestamp: str | None = None
    warning_text: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    location_name: str | None = None
    original_image_url: str
    annotated_image_url: str
    report_url: str


class UnifiedInspectionDetail(UnifiedInspectionSummary):
    """Full inspection record including all persisted detections."""

    detections: List[UnifiedDetectionItem] = Field(default_factory=list)


class InspectionListResponse(BaseModel):
    """Paginated unified inspection history across local and cloud models."""

    items: List[UnifiedInspectionSummary]
    total: int
    page: int
    page_size: int
    total_pages: int


class DetectionListResponse(BaseModel):
    """Paginated unified detections across both models with available class filter options."""

    items: List[UnifiedDetectionRow]
    total: int
    page: int
    page_size: int
    total_pages: int
    available_local_classes: List[str] = Field(default_factory=list)
    available_cloud_classes: List[str] = Field(default_factory=list)


class ModelDistributionItem(BaseModel):
    model_id: str
    model_name: str
    model_provider: str
    inspection_mode: InspectionMode
    count: int


class OverviewSummaryResponse(BaseModel):
    """Server-backed aggregate statistics covering BOTH models without mixing taxonomies."""

    total_inspections: int
    completed_inspections: int
    local_inspections: int
    cloud_inspections: int
    total_detections: int
    local_detections: int
    cloud_detections: int
    assessed_local_inspections: int
    unassessed_cloud_inspections: int
    local_category_counts: Dict[str, int] = Field(default_factory=dict)
    cloud_category_counts: Dict[str, int] = Field(default_factory=dict)
    model_distribution: List[ModelDistributionItem] = Field(default_factory=list)
    severity_distribution_detections: Dict[str, int] = Field(default_factory=dict)
    severity_distribution_inspections: Dict[str, int] = Field(default_factory=dict)
    recent_inspections: List[UnifiedInspectionSummary] = Field(default_factory=list)


class GeoInspectionItem(BaseModel):
    """Lightweight geolocated inspection marker for the GIS map."""

    id: str
    original_filename: str
    location_name: str | None = None
    latitude: float
    longitude: float
    inspection_mode: InspectionMode
    model_name: str
    priority_score: int | None = None
    priority_label: str | None = None
    total_detections: int = Field(..., ge=0)
    created_at: str


class GeoInspectionListResponse(BaseModel):
    """All inspections carrying valid GPS coordinates."""

    items: List[GeoInspectionItem]
    total: int


class DeleteInspectionResponse(BaseModel):
    deleted: bool
    id: str
