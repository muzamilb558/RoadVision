# RoadVision — Dual-Model Architecture & Optional Cloud Inspection

**Phase:** 5B (Incremental Upgrade — Local Default Preserved)
**Date:** 2026-12-22
**Status:** Implemented & verified with mocked cloud tests (zero live cloud credits spent during Phase 5B implementation/testing)

---

## 1. Architectural Overview

RoadVision exposes **two explicitly selectable inspection modes** inside the existing Road Inspection workspace (`/inspect`). Neither mode can silently switch to the other, and their outputs are **never merged**.

```mermaid
flowchart LR
    UI["Road Inspection UI (/inspect)"] -->|"Mode A (Default, Offline)"| LocalAPI["POST /api/predict"]
    UI -->|"Mode B (Opt-in + Consent Dialog)"| CloudAPI["POST /api/experiments/close-up-pothole-scan"]
    UI -->|"Non-secret config check"| CloudStatus["GET /api/experiments/close-up-pothole-scan/status"]

    LocalAPI --> Pre1["validate_and_decode_image()"]
    Pre1 --> YOLO["Local YOLOv12s (CUDA/CPU)"]
    YOLO --> Sev["Rule-Based Severity Engine (D00/D10/D20/D40/Repair)"]
    Sev --> Ctx["InspectionContext (Overview / Detections / Severity / CSV)"]

    CloudAPI --> Pre2["validate_and_decode_image()"]
    Pre2 --> Provider["CloudDetectionProvider (RoboflowServerlessProvider)"]
    Provider --> RF["Roboflow Serverless API (road-damage-det-us3xf/1, YOLOv8n)"]
    RF --> Norm["Strict validation + normalize_roboflow_prediction()"]
    Norm --> CloudUI["Isolated CloudResultsPanel (no severity, no KPI merge)"]
```

---

## 2. Mode Comparison

| Attribute | Mode A: Standard Road Inspection (Default) | Mode B: Experimental Close-Up Pothole Scan (Opt-in) |
| --- | --- | --- |
| Endpoint | `POST /api/predict` | `POST /api/experiments/close-up-pothole-scan` |
| Status endpoint | `GET /api/health` | `GET /api/experiments/close-up-pothole-scan/status` |
| Model | `rezzzq/yolo12s-road-damage-rdd2022` (`yolo12s_RDD2022_best.pt`) | `road-damage-det-us3xf/1` (`roof-test-19wtm/road-damage-det-us3xf`) |
| Actual Architecture | YOLOv12-small (9.26M params) | YOLOv8n (`Roboflow 3.0 Object Detection Fast`) |
| Execution Location | Local GPU (`cuda:0`) with CPU fallback | External HTTPS (`https://serverless.roboflow.com`) |
| Internet / API Key | **Not required (100% offline)** | Required (`ROBOFLOW_API_KEY` in backend `.env`) |
| Default Thresholds | `conf=0.25`, `iou=0.45`, `imgsz=640` | `conf=0.25`, `iou=0.45` (server stretches to `640×640`) |
| Supported Classes | 5 RDD2022 labels: `D00`, `D10`, `D20`, `D40`, `Repair` | 7 raw labels: `pothole`, `alligator cracking`, `edge cracking`, `longitudinal cracking`, `patching`, `rutting`, `transverse cracking` |
| Typical Latency | `25–50 ms` steady-state local GPU | `1.45–3.02 s` HTTP RTT (`6.3–11.4 ms` server ONNX FP32 compute) |
| Severity Engine | Applied (`severity.py`, prototype `0–100` score) | **Not applied** (`severity_status: "not_applied_experimental"`) |
| Dashboard / CSV State | Stored in `InspectionContext` | Isolated component state on `/inspect` (never merged) |
| License | Card `MIT` / checkpoint & Ultralytics **`AGPL-3.0`** | **`CC BY 4.0`** (verified via Roboflow metadata) |

---

## 3. Backend Modularity

- **Unchanged production modules:**
  - `backend/app/config.py`, `backend/app/schemas.py`, `backend/app/model_loader.py`, `backend/app/detector.py`, `backend/app/severity.py` remain completely untouched.
- **New isolated Phase 5B modules:**
  - `backend/app/cloud_config.py` — Cloud model ID, endpoint URL, 7 class labels, timeouts, and honest experimental disclaimer. Supports env overrides: `ROADVISION_ROBOFLOW_MODEL_ID`, `ROADVISION_ROBOFLOW_API_URL`, `ROADVISION_CLOUD_CONF`, `ROADVISION_CLOUD_IOU`, `ROADVISION_CLOUD_TIMEOUT_SECONDS`.
  - `backend/app/cloud_schemas.py` — Separate `CloudStatusResponse`, `CloudDetectionItem`, and `CloudPredictionResponse` Pydantic schemas.
  - `backend/app/cloud_providers.py` — Abstract `CloudDetectionProvider` interface so another cloud model can be substituted without changing FastAPI routes, plus `RoboflowServerlessProvider`:
    - Sends single-attempt `POST` requests via `httpx.Client(transport=httpx.HTTPTransport(retries=0), follow_redirects=False)` matching `inference-sdk==1.11.0` V0 header-auth wire format (`Authorization: Bearer <key>`, raw base64 JPEG body, query params `confidence`, `overlap`, `allow_reduced_mask_resolution=false`, `disable_active_learning=true`).
    - Reuses `.env` loading and secret redaction from `backend/model_experiments/road_damage_det/roboflow_client.py`, bounding-box clamping/normalization from `normalize_results.py`, and box rendering from `visualize.py`.
    - Strictly validates raw JSON (`dict`, list `predictions`, finite numeric box fields, confidence in `[0, 1]`, non-empty string `class`, non-bool integer `class_id`).
    - Never imports or invokes `model_loader.py`, `detector.py`, or `severity.py`.
    - Prefixes saved annotated outputs as `/outputs/cloud_<stem>_<uuid>_annotated.jpg`.
  - `backend/app/experimental_routes.py` — Dedicated `APIRouter` mounted in `backend/app/main.py` via `app.include_router(...)`.

### Environment Isolation Note

`inference-sdk==1.11.0` would downgrade `numpy` and `opencv-python` inside the main `.venv/`, so it remains isolated in `.venv-roboflow/` for standalone Phase 5A experiment scripts. The FastAPI backend reuses `httpx` (already installed in `.venv/`) to speak the identical wire contract with zero package downgrades and zero subprocess startup overhead.

---

## 4. API Reference

### `GET /api/experiments/close-up-pothole-scan/status`

Checks non-secret local server configuration without calling Roboflow or spending credits:

```json
{
  "enabled": true,
  "configured": true,
  "experimental": true,
  "provider": "roboflow_serverless",
  "provider_name": "Roboflow Serverless Cloud API",
  "model_id": "road-damage-det-us3xf/1",
  "model_name": "Road Damage DET",
  "model_architecture": "YOLOv8n (Roboflow 3.0 Object Detection Fast)",
  "license": "CC BY 4.0",
  "supported_classes": [
    "pothole",
    "alligator cracking",
    "edge cracking",
    "longitudinal cracking",
    "patching",
    "rutting",
    "transverse cracking"
  ],
  "default_conf": 0.25,
  "default_iou": 0.45,
  "requires_api_key": true,
  "requires_internet": true,
  "warning": "Experimental close-up model ..."
}
```

### `POST /api/experiments/close-up-pothole-scan`

Accepts `multipart/form-data` with required field **`file`** (JPG, JPEG, PNG, max 15 MB) and optional query parameters `conf` (`0.01–0.99`) and `iou` (`0.05–0.95`).

HTTP error mapping:
- `400` — Empty or corrupted image file
- `413` — File exceeds size limit
- `415` — Unsupported format/extension
- `429` — Cloud provider rate limit / quota reached
- `502` — Cloud auth failure (`401`/`403` upstream), malformed/unexpected JSON, or network error (secret always redacted)
- `503` — `ROBOFLOW_API_KEY` not configured in backend environment / `.env`
- `504` — Cloud request timed out (zero automatic retries performed)

---

## 5. Security, Privacy & API Quota Controls

1. **Key Rotation Reminder:** A real `ROBOFLOW_API_KEY` was previously exposed in `.env.example` during earlier work. `.env.example` has been scrubbed to an empty placeholder (`ROBOFLOW_API_KEY=`), and `.env` is ignored by Git (`.gitignore:25`). **Revoke and rotate that exposed key in Roboflow Settings** and place only the new key in the project-root `.env` before performing live cloud scans.
2. **Server-side only:** `ROBOFLOW_API_KEY` is never placed in React code, `VITE_*` variables, URLs, query strings, logs, or API responses. Auth uses `Authorization: Bearer <key>`.
3. **Explicit user consent:** In the frontend, switching to Mode B never uploads anything. Clicking **Run Experimental Cloud Scan** always opens `CloudConsentDialog`, explaining that the photograph leaves the local device and is transmitted to Roboflow Serverless Cloud. Upload requires checking the acknowledgment box and clicking **Confirm & Upload to Cloud**.
4. **In-memory upload encoding:** Uploaded bytes are validated and JPEG-encoded strictly in memory before POSTing; raw uploaded photographs are not written to disk. Only the annotated output JPEG is saved under `outputs/inference/cloud_*`.
5. **Zero automatic retries:** `httpx.HTTPTransport(retries=0)` guarantees a failed or timed-out call never silently consumes additional API credits.
6. **Zero credits in routine tests:** All tests in `backend/tests/test_cloud_api.py` use `httpx.MockTransport`.

---

## 6. Known Limitations (Honest Assessment)

- **Single independent close-up example:** Close-up pothole detection by `road-damage-det-us3xf/1` was demonstrated on **one** independent close-up photograph (`pothole_kyiv_cc0.jpg`: `pothole` at `0.8253`, plus a likely false-positive `patching` box at `0.5793`). This does **not** establish broad generalization across a large evaluation dataset.
- **Dashcam domain mismatch:** On four forward-facing RDD2022 photographs, the cloud model returned **0 detections** (including at `conf=0.05` on India).
- **Missing unannotated original:** The original unannotated `istockphoto-929942316-612x612.*` water-filled potholes photo remains absent from `outputs/model_tests/original/` and was never substituted with an annotated copy.
- **No production severity for cloud labels:** Cloud labels such as `edge cracking`, `rutting`, and `patching` have unvalidated mappings against RDD2022 codes (`D00`, `D10`, `D20`, `D40`, `Repair`), so the production severity engine is intentionally bypassed in Mode B.
- **Non-comparable confidences:** Confidence scores from `YOLOv8n` (cloud) and `YOLOv12s` (local) reflect different architectures and training distributions and are not directly comparable as probabilities.

---

## 7. Running Both Modes & Automated Tests

```powershell
# 1. Optional: configure rotated cloud key in project-root .env (never in .env.example or frontend)
#    ROBOFLOW_API_KEY=<your_new_private_key>

# 2. Start backend (project root)
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --app-dir backend

# 3. Start frontend (second terminal)
cd frontend
npm run dev

# 4. Run all backend tests (29 existing + 19 mocked cloud tests — zero live API calls)
$env:PYTHONPATH = "backend"
.\.venv\Scripts\python.exe -m pytest backend\tests -v

# 5. Frontend typecheck & production build
cd frontend
npm run typecheck
npm run build
```
