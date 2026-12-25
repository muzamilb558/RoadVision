/**
 * Exact TypeScript mirrors of backend Pydantic schemas:
 * - `backend/app/schemas.py`
 * - `backend/app/cloud_schemas.py`
 * - `backend/app/inspection_schemas.py`
 */

export type ApiHealthStatus = "ok" | "degraded";
export type ModelLoadStatus = "loaded" | "failed" | "unloaded";
export type OverallPriority = "None" | "Informational" | "Low" | "Medium" | "High";
export type InspectionMode = "standard" | "local_closeup" | "experimental_cloud";
export type LocalModelVariant = "v1_dashcam" | "v2_closeup";
export type InspectionUiMode = LocalModelVariant | "compare" | "experimental_cloud";
export type SeverityStatus = "assessed_prototype" | "not_assessed_experimental";
export type InspectionStatus = "completed" | "failed";

export interface LocalModelHealthItem {
  model_id: string;
  model_name: string;
  model_version: string;
  inspection_mode: "standard" | "local_closeup";
  loaded: boolean;
  ready: boolean;
  status: ModelLoadStatus;
  device: string;
  classes: Record<string, string>;
  weights_name: string;
}

export interface HealthResponse {
  status: ApiHealthStatus;
  model_status: ModelLoadStatus;
  model_id: string;
  model_available: boolean;
  device: string;
  classes: Record<string, string>;
  models?: Record<string, LocalModelHealthItem>;
}

export interface DetectionItem {
  class_index: number;
  class_code: string;
  class_name: string;
  confidence: number;
  bbox_xyxy: [number, number, number, number];
  severity: string;
  priority_weight: number;
  area_ratio?: number | null;
}

export interface PredictionResponse {
  status: "success";
  image_name: string;
  image_width: number;
  image_height: number;
  total_detections: number;
  detections: DetectionItem[];
  priority_score: number;
  overall_priority: OverallPriority;
  annotated_image_url: string;
  // Phase 6B additive persistent-storage fields.
  inspection_id?: string | null;
  original_image_url?: string | null;
  persistent_annotated_image_url?: string | null;
  report_url?: string | null;
  inference_time_ms?: number | null;
  severity_status?: "assessed_prototype";
  // Prompt 5 additive dual-local, severity v2, timing & GPS fields.
  model_variant?: LocalModelVariant | null;
  model_id?: string | null;
  model_name?: string | null;
  model_version?: string | null;
  inspection_mode?: "standard" | "local_closeup" | null;
  wall_time_ms?: number | null;
  raw_weighted_score?: number | null;
  formula_version?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  location_name?: string | null;
}

export interface CompareSeveritySummary {
  priority_score: number;
  overall_priority: OverallPriority;
  raw_weighted_score: number;
  formula_version: string;
  severity_status: "assessed_prototype";
}

export interface CompareVariantResult {
  model_id: string;
  model_name: string;
  model_version: string;
  total_detections: number;
  detections: DetectionItem[];
  severity: CompareSeveritySummary;
  inference_time_ms: number;
}

export interface CompareResponse {
  status: "success";
  image_name: string;
  image_width: number;
  image_height: number;
  confidence_threshold: number;
  iou_threshold: number;
  image_size: number;
  results: Record<string, CompareVariantResult>;
  total_wall_time_ms: number;
}

export interface ErrorResponse {
  detail: string;
}

/* ---------- Phase 5B/6B: Experimental Cloud Mode Types ---------- */

export interface CloudStatusResponse {
  enabled: boolean;
  configured: boolean;
  experimental: true;
  provider: string;
  provider_name: string;
  model_id: string;
  model_name: string;
  model_architecture: string;
  license: string;
  supported_classes: string[];
  default_conf: number;
  default_iou: number;
  requires_api_key: true;
  requires_internet: true;
  warning: string;
}

export interface CloudDetectionItem {
  class_id: number | null;
  class_name: string;
  confidence: number;
  bbox_xyxy: [number, number, number, number];
  bbox_center_wh: Record<string, number> | null;
  severity_applied: false;
}

export interface CloudPredictionResponse {
  status: "success";
  experimental: true;
  provider: string;
  provider_name: string;
  model_id: string;
  model_name: string;
  model_architecture: string;
  image_name: string;
  image_width: number;
  image_height: number;
  confidence_threshold: number;
  iou_threshold: number;
  total_detections: number;
  detections: CloudDetectionItem[];
  inference_time_ms: number | null;
  wall_time_ms: number;
  annotated_image_url: string;
  severity_status: "not_applied_experimental";
  warning: string;
  // Phase 6B additive persistent-storage fields.
  inspection_id?: string | null;
  original_image_url?: string | null;
  persistent_annotated_image_url?: string | null;
  report_url?: string | null;
  cloud_consent_timestamp?: string | null;
  // Prompt 5 additive GPS fields.
  latitude?: number | null;
  longitude?: number | null;
  location_name?: string | null;
}

/* ---------- Phase 6B/6G: Unified Server-Backed Inspection History ---------- */

export interface UnifiedDetectionItem {
  id: string;
  inspection_id: string;
  original_class_id: number | null;
  original_class_name: string;
  display_class_name: string;
  normalized_class_name: string | null;
  confidence: number;
  bbox_xyxy: [number, number, number, number];
  severity_level: string | null;
  priority_weight: number | null;
}

export interface UnifiedDetectionRow extends UnifiedDetectionItem {
  created_at: string;
  original_filename: string;
  model_provider: string;
  model_id: string;
  model_name: string;
  inspection_mode: InspectionMode;
  severity_status: SeverityStatus;
  original_image_url: string;
  annotated_image_url: string;
  report_url: string;
}

export interface UnifiedInspectionSummary {
  id: string;
  created_at: string;
  updated_at: string;
  status: InspectionStatus;
  model_provider: string;
  model_id: string;
  model_name: string;
  model_version: string;
  inspection_mode: InspectionMode;
  original_filename: string;
  image_width: number;
  image_height: number;
  total_detections: number;
  inference_time_ms: number | null;
  wall_time_ms: number | null;
  confidence_threshold: number | null;
  iou_threshold: number | null;
  severity_status: SeverityStatus;
  priority_score: number | null;
  priority_label: string | null;
  cloud_consent_timestamp: string | null;
  warning_text: string | null;
  latitude?: number | null;
  longitude?: number | null;
  location_name?: string | null;
  original_image_url: string;
  annotated_image_url: string;
  report_url: string;
}

export interface UnifiedInspectionDetail extends UnifiedInspectionSummary {
  detections: UnifiedDetectionItem[];
}

export interface InspectionListResponse {
  items: UnifiedInspectionSummary[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface DetectionListResponse {
  items: UnifiedDetectionRow[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  available_local_classes: string[];
  available_cloud_classes: string[];
}

export interface ModelDistributionItem {
  model_id: string;
  model_name: string;
  model_provider: string;
  inspection_mode: InspectionMode;
  count: number;
}

export interface OverviewSummaryResponse {
  total_inspections: number;
  completed_inspections: number;
  local_inspections: number;
  cloud_inspections: number;
  total_detections: number;
  local_detections: number;
  cloud_detections: number;
  assessed_local_inspections: number;
  unassessed_cloud_inspections: number;
  local_category_counts: Record<string, number>;
  cloud_category_counts: Record<string, number>;
  model_distribution: ModelDistributionItem[];
  severity_distribution_detections: Record<string, number>;
  severity_distribution_inspections: Record<string, number>;
  recent_inspections: UnifiedInspectionSummary[];
}

export interface GeoInspectionItem {
  id: string;
  original_filename: string;
  location_name: string | null;
  latitude: number;
  longitude: number;
  inspection_mode: InspectionMode;
  model_name: string;
  priority_score: number | null;
  priority_label: string | null;
  total_detections: number;
  created_at: string;
}

export interface GeoInspectionListResponse {
  items: GeoInspectionItem[];
  total: number;
}

export interface DeleteInspectionResponse {
  deleted: boolean;
  id: string;
}
