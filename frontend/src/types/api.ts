/**
 * Exact TypeScript mirrors of `backend/app/schemas.py`.
 */

export type ApiHealthStatus = "ok" | "degraded";
export type ModelLoadStatus = "loaded" | "failed" | "unloaded";
export type OverallPriority = "None" | "Informational" | "Low" | "Medium" | "High";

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
