/**
 * Exact TypeScript mirrors of `backend/app/schemas.py` and `backend/app/cloud_schemas.py`.
 */

export type ApiHealthStatus = "ok" | "degraded";
export type ModelLoadStatus = "loaded" | "failed" | "unloaded";
export type OverallPriority = "None" | "Informational" | "Low" | "Medium" | "High";
export type InspectionMode = "standard" | "experimental_cloud";

export interface HealthResponse {
  status: ApiHealthStatus;
  model_status: ModelLoadStatus;
  model_id: string;
  model_available: boolean;
  device: string;
  classes: Record<string, string>;
}

export interface DetectionItem {
  class_index: number;
  class_code: string;
  class_name: string;
  confidence: number;
  bbox_xyxy: [number, number, number, number];
  severity: string;
  priority_weight: number;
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
}

export interface ErrorResponse {
  detail: string;
}

export interface InspectionRecord {
  id: string;
  timestamp: string;
  fileSizeBytes: number;
  originalPreviewUrl: string;
  annotatedImageUrl: string;
  prediction: PredictionResponse;
}

/* ---------- Phase 5B: Isolated Experimental Cloud Mode Types ---------- */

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
}

export interface CloudInspectionView {
  id: string;
  timestamp: string;
  originalPreviewUrl: string;
  annotatedImageUrl: string;
  response: CloudPredictionResponse;
}
