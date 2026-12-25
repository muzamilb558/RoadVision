import type {
  CloudPredictionResponse,
  CloudStatusResponse,
  CompareResponse,
  DeleteInspectionResponse,
  DetectionListResponse,
  ErrorResponse,
  GeoInspectionListResponse,
  HealthResponse,
  InspectionListResponse,
  InspectionMode,
  InspectionStatus,
  LocalModelVariant,
  OverviewSummaryResponse,
  PredictionResponse,
  UnifiedInspectionDetail,
} from "@/types/api";

const RAW_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || "http://127.0.0.1:8000";

export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, "");

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function resolveAssetUrl(relativeOrAbsoluteUrl: string): string {
  if (/^(?:https?:|data:|blob:)/i.test(relativeOrAbsoluteUrl)) {
    return relativeOrAbsoluteUrl;
  }
  const normalizedPath = relativeOrAbsoluteUrl.startsWith("/")
    ? relativeOrAbsoluteUrl
    : `/${relativeOrAbsoluteUrl}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

async function parseErrorDetail(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as Partial<ErrorResponse>;
    if (typeof data.detail === "string" && data.detail.trim()) {
      return data.detail;
    }
  } catch {
    // Non-JSON error body — fall through to HTTP status text.
  }
  return response.statusText || `Request failed with HTTP ${response.status}.`;
}

async function fetchJson<T>(path: string, init?: RequestInit, fallbackError?: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, init);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiError(
      fallbackError ?? `Cannot reach the RoadVision backend at ${API_BASE_URL}. Ensure FastAPI is running.`,
      0,
    );
  }

  if (!response.ok) {
    throw new ApiError(await parseErrorDetail(response), response.status);
  }

  return (await response.json()) as T;
}

export async function checkHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return fetchJson<HealthResponse>("/api/health", { method: "GET", signal });
}

export interface LocationInput {
  location_name?: string;
  latitude?: number;
  longitude?: number;
}

export interface PredictOptions extends LocationInput {
  model_variant?: LocalModelVariant;
  conf?: number;
  iou?: number;
  imgsz?: number;
  signal?: AbortSignal;
}

function appendLocationFields(formData: FormData, loc: LocationInput): void {
  const trimmed = loc.location_name?.trim();
  if (trimmed) {
    formData.append("location_name", trimmed.slice(0, 120));
  }
  if (typeof loc.latitude === "number" && Number.isFinite(loc.latitude)) {
    formData.append("latitude", String(loc.latitude));
  }
  if (typeof loc.longitude === "number" && Number.isFinite(loc.longitude)) {
    formData.append("longitude", String(loc.longitude));
  }
}

export async function predictRoadDamage(
  file: File,
  options: PredictOptions = {},
): Promise<PredictionResponse> {
  const formData = new FormData();
  formData.append("file", file);
  if (options.model_variant) {
    formData.append("model_variant", options.model_variant);
  }
  appendLocationFields(formData, options);

  const params = new URLSearchParams();
  if (typeof options.conf === "number") params.set("conf", String(options.conf));
  if (typeof options.iou === "number") params.set("iou", String(options.iou));
  if (typeof options.imgsz === "number") params.set("imgsz", String(options.imgsz));
  const query = params.toString() ? `?${params.toString()}` : "";

  return fetchJson<PredictionResponse>(
    `/api/predict${query}`,
    { method: "POST", body: formData, signal: options.signal },
    `Network error communicating with ${API_BASE_URL}/api/predict. Check that the backend server is running.`,
  );
}

export interface CompareOptions {
  conf?: number;
  iou?: number;
  imgsz?: number;
  signal?: AbortSignal;
}

export async function compareRoadDamage(
  file: File,
  options: CompareOptions = {},
): Promise<CompareResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const params = new URLSearchParams();
  if (typeof options.conf === "number") params.set("conf", String(options.conf));
  if (typeof options.iou === "number") params.set("iou", String(options.iou));
  if (typeof options.imgsz === "number") params.set("imgsz", String(options.imgsz));
  const query = params.toString() ? `?${params.toString()}` : "";

  return fetchJson<CompareResponse>(
    `/api/predict/compare${query}`,
    { method: "POST", body: formData, signal: options.signal },
    `Network error communicating with ${API_BASE_URL}/api/predict/compare. Ensure both local models are loaded.`,
  );
}

/* ---------- Phase 5B/6B: Experimental Cloud API Helpers ---------- */

export async function checkCloudStatus(signal?: AbortSignal): Promise<CloudStatusResponse> {
  return fetchJson<CloudStatusResponse>(
    "/api/experiments/close-up-pothole-scan/status",
    { method: "GET", signal },
    `Cannot reach the RoadVision backend at ${API_BASE_URL} to check cloud configuration status.`,
  );
}

export async function runCloudCloseUpScan(
  file: File,
  options: Pick<PredictOptions, "conf" | "iou" | "signal"> &
    LocationInput & { consentTimestamp?: string } = {},
): Promise<CloudPredictionResponse> {
  const formData = new FormData();
  formData.append("file", file);
  if (options.consentTimestamp) {
    formData.append("consent_timestamp", options.consentTimestamp);
  }
  appendLocationFields(formData, options);

  const params = new URLSearchParams();
  if (typeof options.conf === "number") params.set("conf", String(options.conf));
  if (typeof options.iou === "number") params.set("iou", String(options.iou));
  const query = params.toString() ? `?${params.toString()}` : "";

  return fetchJson<CloudPredictionResponse>(
    `/api/experiments/close-up-pothole-scan${query}`,
    { method: "POST", body: formData, signal: options.signal },
    `Network error communicating with ${API_BASE_URL}/api/experiments/close-up-pothole-scan.`,
  );
}

/* ---------- Phase 6B/6G: Unified Server-Backed History, Detections, Geo & Reports ---------- */

export interface InspectionQueryParams {
  page?: number;
  page_size?: number;
  model_id?: string;
  inspection_mode?: InspectionMode | "";
  model_provider?: string;
  status?: InspectionStatus | "";
  date_from?: string;
  date_to?: string;
  search?: string;
  sort?: "newest" | "oldest";
  signal?: AbortSignal;
}

export interface DetectionQueryParams {
  page?: number;
  page_size?: number;
  model_id?: string;
  inspection_mode?: InspectionMode | "";
  class_name?: string;
  date_from?: string;
  date_to?: string;
  min_conf?: number;
  search?: string;
  signal?: AbortSignal;
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export async function fetchOverviewSummary(signal?: AbortSignal): Promise<OverviewSummaryResponse> {
  return fetchJson<OverviewSummaryResponse>("/api/overview/summary", { method: "GET", signal });
}

export async function fetchGeoInspections(signal?: AbortSignal): Promise<GeoInspectionListResponse> {
  return fetchJson<GeoInspectionListResponse>("/api/inspections/geo", { method: "GET", signal });
}

export async function fetchInspections(
  params: InspectionQueryParams = {},
): Promise<InspectionListResponse> {
  const query = buildQuery({
    page: params.page,
    page_size: params.page_size,
    model_id: params.model_id,
    inspection_mode: params.inspection_mode,
    model_provider: params.model_provider,
    status: params.status,
    date_from: params.date_from,
    date_to: params.date_to,
    search: params.search,
    sort: params.sort,
  });
  return fetchJson<InspectionListResponse>(`/api/inspections${query}`, {
    method: "GET",
    signal: params.signal,
  });
}

export async function fetchInspectionById(
  inspectionId: string,
  signal?: AbortSignal,
): Promise<UnifiedInspectionDetail> {
  return fetchJson<UnifiedInspectionDetail>(`/api/inspections/${encodeURIComponent(inspectionId)}`, {
    method: "GET",
    signal,
  });
}

export async function fetchDetections(
  params: DetectionQueryParams = {},
): Promise<DetectionListResponse> {
  const query = buildQuery({
    page: params.page,
    page_size: params.page_size,
    model_id: params.model_id,
    inspection_mode: params.inspection_mode,
    class_name: params.class_name,
    date_from: params.date_from,
    date_to: params.date_to,
    min_conf: params.min_conf,
    search: params.search,
  });
  return fetchJson<DetectionListResponse>(`/api/detections${query}`, {
    method: "GET",
    signal: params.signal,
  });
}

export async function deleteInspection(inspectionId: string): Promise<DeleteInspectionResponse> {
  return fetchJson<DeleteInspectionResponse>(`/api/inspections/${encodeURIComponent(inspectionId)}`, {
    method: "DELETE",
  });
}

export function getInspectionReportDownloadUrl(
  inspectionId: string,
  format: "csv" | "json",
): string {
  const extra = format === "json" ? "&download=true" : "";
  return `${API_BASE_URL}/api/inspections/${encodeURIComponent(inspectionId)}/report?format=${format}${extra}`;
}

export function getCombinedCsvExportUrl(
  params: Omit<InspectionQueryParams, "page" | "page_size" | "sort" | "signal"> = {},
): string {
  const query = buildQuery({
    model_id: params.model_id,
    inspection_mode: params.inspection_mode,
    model_provider: params.model_provider,
    status: params.status,
    date_from: params.date_from,
    date_to: params.date_to,
    search: params.search,
  });
  return `${API_BASE_URL}/api/inspections/export.csv${query}`;
}
