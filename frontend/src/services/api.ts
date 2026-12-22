import type {
  CloudPredictionResponse,
  CloudStatusResponse,
  ErrorResponse,
  HealthResponse,
  PredictionResponse,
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
  if (/^https?:\/\//i.test(relativeOrAbsoluteUrl)) {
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

export async function checkHealth(signal?: AbortSignal): Promise<HealthResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/health`, {
      method: "GET",
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiError(
      `Cannot reach the RoadVision backend at ${API_BASE_URL}. Ensure FastAPI is running.`,
      0,
    );
  }

  if (!response.ok) {
    throw new ApiError(await parseErrorDetail(response), response.status);
  }

  return (await response.json()) as HealthResponse;
}

export interface PredictOptions {
  conf?: number;
  iou?: number;
  imgsz?: number;
  signal?: AbortSignal;
}

export async function predictRoadDamage(
  file: File,
  options: PredictOptions = {},
): Promise<PredictionResponse> {
  const formData = new FormData();
  // Exact multipart field name required by backend/app/main.py (`file: UploadFile = File(...)`).
  formData.append("file", file);

  const params = new URLSearchParams();
  if (typeof options.conf === "number") params.set("conf", String(options.conf));
  if (typeof options.iou === "number") params.set("iou", String(options.iou));
  if (typeof options.imgsz === "number") params.set("imgsz", String(options.imgsz));
  const query = params.toString() ? `?${params.toString()}` : "";

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/predict${query}`, {
      method: "POST",
      body: formData,
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiError(
      `Network error communicating with ${API_BASE_URL}/api/predict. Check that the backend server is running.`,
      0,
    );
  }

  if (!response.ok) {
    throw new ApiError(await parseErrorDetail(response), response.status);
  }

  return (await response.json()) as PredictionResponse;
}

/* ---------- Phase 5B: Isolated Experimental Cloud API Helpers ---------- */

export async function checkCloudStatus(signal?: AbortSignal): Promise<CloudStatusResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/experiments/close-up-pothole-scan/status`, {
      method: "GET",
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiError(
      `Cannot reach the RoadVision backend at ${API_BASE_URL} to check cloud configuration status.`,
      0,
    );
  }

  if (!response.ok) {
    throw new ApiError(await parseErrorDetail(response), response.status);
  }

  return (await response.json()) as CloudStatusResponse;
}

export async function runCloudCloseUpScan(
  file: File,
  options: Pick<PredictOptions, "conf" | "iou" | "signal"> = {},
): Promise<CloudPredictionResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const params = new URLSearchParams();
  if (typeof options.conf === "number") params.set("conf", String(options.conf));
  if (typeof options.iou === "number") params.set("iou", String(options.iou));
  const query = params.toString() ? `?${params.toString()}` : "";

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/experiments/close-up-pothole-scan${query}`, {
      method: "POST",
      body: formData,
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiError(
      `Network error communicating with ${API_BASE_URL}/api/experiments/close-up-pothole-scan.`,
      0,
    );
  }

  if (!response.ok) {
    throw new ApiError(await parseErrorDetail(response), response.status);
  }

  return (await response.json()) as CloudPredictionResponse;
}
