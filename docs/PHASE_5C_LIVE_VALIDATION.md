# RoadVision — Phase 5C: Live Dual-Model Integration & Cloud Inference Verification

**Date:** 2026-12-22
**Status:** **Completed — Passed (1 live cloud inference request executed with rotated key, zero retries)**
**Environment:** Windows 11 · Python 3.11.18 (`.venv/`) · NVIDIA GeForce RTX 3050 Laptop GPU (`cuda:0`) · Vite v6.4.6

---

## 1. Security Precondition & Environment Verification

- **Key rotation confirmed:** User explicitly confirmed the previously exposed Roboflow API key was revoked and a new key was saved in the project-root `.env`.
- **`.env` handling:** Contents of `.env` were **never** inspected, printed, or dumped during Phase 5C.
- **Placeholder & Git-ignore checks:**
  - `.env.example` contains only `ROBOFLOW_API_KEY=` (empty placeholder).
  - `git check-ignore -v .env` confirms `.gitignore:25:.env`.
- **Startup status checks (zero inference requests):**
  - `GET http://127.0.0.1:8000/api/health` → `HTTP 200`:
    - `status: "ok"`, `model_status: "loaded"`, `model_id: "rezzzq/yolo12s-road-damage-rdd2022"`, `model_available: true`, `device: "cuda:0"`, `classes: {"0":"D00","1":"D10","2":"D20","3":"D40","4":"Repair"}`.
  - `GET http://127.0.0.1:8000/api/experiments/close-up-pothole-scan/status` → `HTTP 200`:
    - `enabled: true`, `configured: true`, `experimental: true`, `provider: "roboflow_serverless"`, `model_id: "road-damage-det-us3xf/1"`, `model_architecture: "YOLOv8n (Roboflow 3.0 Object Detection Fast)"`, `license: "CC BY 4.0"`, `default_conf: 0.25`, `default_iou: 0.45`, `requires_api_key: true`, `requires_internet: true`.
    - Zero credentials or local filesystem paths exposed.

---

## 2. Standard Road Inspection Regression Test (Mode A)

- **Route:** `http://127.0.0.1:5173/inspect` (default `Standard Road Inspection`, `Offline · cuda:0`).
- **Image:** `outputs/model_tests/original/rdd2022_japan_006265.jpg` (`600 × 600 px`, `80.2 KB`, `image/jpeg`).
- **Network:** `POST /api/predict` → `HTTP 200 OK` (zero cloud requests fired).
- **Results:**
  - Total Detections: `2`
  - Prototype Priority Score: `80 / 100`
  - Overall Priority: `High`
  - `D20 Alligator Crack`: `1` detection, top conf `89.7%`, severity `High`
  - `D10 Transverse Crack`: `1` detection, top conf `26.2%`, severity `Medium`
- **Annotated Output:** `outputs/inference/rdd2022_japan_006265_3be0eea18e48_annotated.jpg` (`JPEG`, `600 × 600 px`, `HTTP 200`).

---

## 3. Cloud Mode UI & Consent Cancel Check (Mode B)

- Switched to **Experimental Close-Up Pothole Scan**.
- Verified visible elements:
  - Badges: `Experimental`, `Close-Up Domain Only`, `Cloud Key Configured`, `API Key Set`.
  - Model identity: `Road Damage DET (road-damage-det-us3xf/1, YOLOv8n (Roboflow 3.0 Object Detection Fast))`.
  - All 7 original cloud labels: `pothole`, `alligator cracking`, `edge cracking`, `longitudinal cracking`, `patching`, `rutting`, `transverse cracking`.
  - API status: `Server-side ROBOFLOW_API_KEY detected (value never exposed).`
  - External-processing warning visible; empty state `"No experimental cloud scan run yet"` displayed (local `YOLOv12s` results not mixed in).
- Uploaded `outputs/model_tests/original/pothole_kyiv_cc0.jpg` (`960 × 540 px`, `170.8 KB`, `image/jpeg`).
- Clicked **Run Experimental Cloud Scan** → `Confirm External Cloud Upload` dialog opened:
  - Acknowledgment checkbox: unchecked (`false`).
  - **Confirm & Upload to Cloud** button: disabled (`true`).
  - Clicked **Cancel** → dialog closed; **0** cloud `POST` requests occurred.

---

## 4. Single Live Cloud Inference Request (Mode B)

- Re-opened `Confirm External Cloud Upload` on `pothole_kyiv_cc0.jpg`, checked acknowledgment box, and clicked **Confirm & Upload to Cloud** **exactly once** (no retries, default `conf=0.25`, `iou=0.45`).
- **Backend server log (confirmed single outbound call, no API key in URL):**
  ```text
  httpx | HTTP Request: POST https://serverless.roboflow.com/road-damage-det-us3xf/1?confidence=0.25&overlap=0.45&allow_reduced_mask_resolution=false&disable_active_learning=true "HTTP/1.1 200 OK"
  uvicorn | INFO: 127.0.0.1:62177 - "POST /api/experiments/close-up-pothole-scan HTTP/1.1" 200 OK
  uvicorn | INFO: 127.0.0.1:51354 - "GET /outputs/cloud_pothole_kyiv_cc0_503c984aa2df_annotated.jpg HTTP/1.1" 200 OK
  ```
- **Latency & Status:**
  - Total Cloud Detections: `4`
  - Cloud API Wall Time: **`2.76 s`** (`wall_time_ms: 2759.75`)
  - Server Compute Time: **`63.4 ms`** (`inference_time_ms: 63.36`)
  - Production Severity: **`Not applied (unvalidated classes)`** (`Severity Engine: Not Applied`)
- **Annotated Output (verified on disk & visually inspected):**
  - `outputs/inference/cloud_pothole_kyiv_cc0_503c984aa2df_annotated.jpg` (`JPEG`, `960 × 540 px`, `232,226` bytes).
  - Rendered red `pothole 0.83`, amber `transverse cracking 0.57`, orange `alligator cracking 0.58`, and green `patching 0.58`.

### Actual Detections vs. Prior Phase 5A.2 Experiment (`pothole_kyiv_cc0.jpg`, `conf=0.25`)

| # | Original Cloud Class | Class ID | Phase 5C Live App (`httpx`, Q92 JPEG) | Phase 5A.2 Script (`inference-sdk`, raw JPEG) | Severity |
| --- | --- | :---: | --- | --- | --- |
| 1 | `pothole` | `4` | `82.8%` · `[102, 105, 698, 377]` | `82.5%` · `[101, 104, 699, 377]` | Not applied |
| 2 | `patching` *(likely FP)* | `3` | `58.4%` · `[34, 342, 910, 539]` | `57.9%` · `[35, 338, 910, 540]` | Not applied |
| 3 | `alligator cracking` | `0` | `58.0%` · `[0, 226, 81, 392]` | `57.8%` · `[0, 225, 81, 392]` | Not applied |
| 4 | `transverse cracking` | `6` | `57.4%` · `[281, 57, 653, 86]` | `59.2%` · `[281, 57, 653, 86]` | Not applied |

*Note on minor variance:* Confidence values differed by `0.2–1.8` percentage points and box edges by `0–4 px` compared to Phase 5A.2, consistent with OpenCV JPEG quality-92 re-encoding from decoded BGR inside `RoboflowServerlessProvider` vs. raw file bytes sent by `inference-sdk`. Visually, the central `pothole` box remains well-localized, and the broad foreground `patching` box remains a likely false positive.

---

## 5. Model Isolation & Security Audit

- **Overview (`/`):** Strictly `1` local inspection counted (`Images Analyzed: 1`, `Total Detections: 2`, `High Priority: 1`, `Medium Priority: 0`, `Low Priority: 0`, `Recent Inspection Activity`: `rdd2022_japan_006265.jpg` only).
- **Reports (`/reports`):** Strictly `Session Inspection History (1)` containing `rdd2022_japan_006265.jpg` only (no `pothole_kyiv_cc0.jpg` cloud record entered `InspectionContext`).
- **Console errors:** `0` console errors.
- **Aborted initial requests observed:** Standard React StrictMode double-mount `net::ERR_ABORTED` on initial `/api/health` and `/status` fetches (immediately followed by `200 OK`).
- **Credential exposure:** Zero API keys or `Bearer` tokens appeared in browser console logs, UI text, API responses, URL query parameters, or source files.

---

## 6. Post-Test Cleanup & Regression Suite

- Both development servers stopped (`task-674`, `task-666`), port `8000` confirmed free, and stale Vite child PID `10732` on port `5173` terminated.
- **Backend pytest:** `48 passed in 4.48s` (`29` existing local/severity + `19` mocked cloud tests; zero live cloud calls).
- **Frontend `npm run typecheck`:** Passed (`0` errors).
- **Frontend `npm run build`:** Passed (`built in 3.81s`).
- **Git:** No commits created and nothing pushed.
- **Secret-hygiene check:** Passed without reading `.env` (verified in final run output).

---

## 7. Known Limitations

- Close-up pothole detection by `road-damage-det-us3xf/1` (`yolov8n`) has still been validated on **only one** independent close-up example (`pothole_kyiv_cc0.jpg`), with an overly broad foreground `patching` box (`58.4%`) that appears to be a false positive.
- Forward-facing RDD2022 dashcam photos returned zero detections on the cloud model (including at `conf=0.05` on India).
- Unannotated original `istockphoto-929942316-612x612.*` remains missing.
- Live cloud inference latency (`2.76 s` wall time vs. `25–50 ms` steady-state local GPU) is dominated by external HTTP/routing overhead (`63.4 ms` server compute).
- Cloud results remain non-persistent page state on `/inspect` and are intentionally excluded from severity scoring and CSV reports.
