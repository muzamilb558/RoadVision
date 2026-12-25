# RoadVision v2

**AI-Powered Road Damage Detection & Severity Prioritization**

RoadVision v2 is a full-stack, local-first computer vision platform for detecting road defects, prioritizing repairs, plotting geolocated hazards, and exporting audit-ready reports.

- **Dual-Local Offline AI (`cuda:0` w/ CPU fallback):**
  - **`v1_dashcam` (default):** `YOLOv12s RDD2022` (`yolo12s_RDD2022_best.pt`, `nc=5`: `D00`, `D10`, `D20`, `D40`, `Repair`) for forward-facing dashcam imagery.
  - **`v2_closeup` (promoted specialist):** `YOLO11s RoadVision v2` (`yolo11s_roadvision_v2_best.pt`, `nc=4`: `D00`, `D10`, `D20`, `D40`, Phase 6F Option C) trained from COCO-only initialization with `3×` Domain B oversampling.
  - **Stateless A/B Compare (`POST /api/predict/compare`):** Runs both local models sequentially under a shared GPU lock (~45–60 ms total wall time on RTX 3050) without polluting SQLite.
- **Optional Secondary Cloud Scan:** Opt-in `Road Damage DET` (`road-damage-det-us3xf/1`, YOLOv8n via Roboflow Serverless) for extra taxonomy labels (`edge cracking`, `patching`, `rutting`). Strictly consent-gated, auto-downscaled in-memory to `<= 1280 px`, zero automatic retries, never merged into local predictions, and persisted as **`Not assessed`**.
- **Severity v2 (`v2_area_smooth`):** Decoupled confidence (`0.7 + 0.3 × conf`), relative bounding-box area (`size = min(1.5, 1 + 1.2√area)`), and smooth exponential saturation (`score = min(100, round(100 × (1 − e^(−0.22 × raw))))`), handling both `nc=5` and `nc=4` models seamlessly.
- **Unified SQLite v2 Persistence (`backend/data/roadvision.db`):** Stores inspections, detections, separate `inference_time_ms` vs `wall_time_ms`, and optional EXIF/manual GPS metadata (`latitude`, `longitude`, `location_name`).
- **Flagship React Frontend (Caledon Green, Dark + Light, Hugeicons only):**
  - Interactive SVG vector bounding-box overlays with label collision avoidance & cross-highlighting
  - Split-curtain Before/After comparison slider
  - Sequential Batch Street Survey upload (`2–20` photos) with animated triage summary
  - Interactive Leaflet GIS Damage Map (`/map`) with dark/light CartoDB basemaps & radar-pulsing `High` pins
  - 1-page Print-to-PDF Maintenance Work Order (`@media print`)
  - Animated Phase 6E vs. Phase 6F Domain B Benchmark Chart (`/model`)

---

## Phase 6F Headline Benchmark (Unseen Frozen Domain B Close-Up Holdout)

Evaluated identically at `conf=0.25`, `iou=0.45`, `imgsz=640` on `n=100` unseen close-up images (`156` GT potholes, SHA-256 verified):

| Metric | Phase 6E Baseline (`YOLOv12s`) | Phase 6F Promoted (`YOLO11s v2`) | Gain |
|---|---:|---:|---:|
| Precision | 67.5% | **83.4%** | `+15.9 pp` |
| Recall | 33.3% | **84.0%** | `+50.6 pp` |
| F1 Score | 44.6% | **83.7%** | `+39.1 pp` |
| AP@50 | 40.1% | **90.7%** | `+50.6 pp` |
| Large (`>96²`) Recall | 32.1% | **89.6%** | `+57.5 pp` |
| Crack False Alarms | 48 | **2** | `-95.8%` |
| RTX 3050 Latency (p50) | 23.96 ms | **21.12 ms** | `-2.84 ms` |

See [PHASE_6F_EVALUATION_RESULTS.md](docs/PHASE_6F_EVALUATION_RESULTS.md) for full Domain A zero-leakage metrics (`48.08% mAP@50`, `95.47%` clean zero-FP) and honest dataset limitations.

---

## Project Structure

```text
RoadVision/
├── backend/
│   ├── app/                    # FastAPI app, ModelManager (v1+v2), severity v2, SQLite v2, GPS, cloud
│   ├── data/                   # Persistent roadvision.db & stored images (gitignored)
│   ├── tests/                  # 64 automated pytest tests (isolated temp SQLite DBs)
│   ├── model_verification/     # Phase 1 verification scripts (weights/*.pt gitignored)
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/         # inspection/, map/, model/, dashboard/, layout/, motion/, ui/
│   │   ├── pages/              # 8 routes: /, /inspect, /detections, /severity, /reports, /map, /inspections/:id, /model
│   │   ├── services/           # Typed API client & URL builders
│   │   ├── types/              # Exact TypeScript mirrors of Pydantic schemas
│   │   └── __tests__/          # Vitest unit tests (formatting, API URLs, bbox layout)
│   ├── eslint.config.js        # Strict ESLint flat config (TS + React Hooks)
│   └── package.json
├── tools/
│   ├── demo/                   # seed_demo_workspace.py (10-image non-holdout GPU survey seeder)
│   ├── dataset/                # Phase 6D dataset engineering & leakage prevention
│   ├── evaluation/             # Phase 6E frozen baseline evaluation scripts
│   ├── training/               # Phase 6F training & validation utilities
│   └── experiments/            # Isolated Phase 5A Roboflow benchmark scripts
├── demo_samples/               # 3 drag-and-drop non-holdout viva images (gitignored)
├── docs/                       # Evaluation reports, architecture docs, VIVA_DEMO_GUIDE.md
└── datasets/                   # Dual-domain dataset & frozen holdout (gitignored)
```

---

## Quick Start (Windows PowerShell)

### 1. Start the FastAPI Backend (`http://127.0.0.1:8000`)

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --app-dir backend
```

- Health check (dual-local readiness): `http://127.0.0.1:8000/api/health`
- Interactive Swagger docs: `http://127.0.0.1:8000/docs`
- Geolocated pins JSON: `http://127.0.0.1:8000/api/inspections/geo`
- Cloud config status (non-secret): `http://127.0.0.1:8000/api/experiments/close-up-pothole-scan/status`

### 2. Start the React Frontend (`http://localhost:5173`)

```powershell
cd frontend
npm install
npm run dev
```

*(Note: Backend CORS allows `http://localhost:5173` and `http://127.0.0.1:5173`. Use `--port 5173` when running `vite preview` against the live backend.)*

### 3. Optional: Seed the Curated 10-Image Bengaluru Corridor Demo Survey

With the backend running on port `8000`:

```powershell
.\.venv\Scripts\python.exe tools\demo\seed_demo_workspace.py --reset
```

Uses **only** non-holdout images from `datasets/roadvision_v2/splits/validation/` covering Clean, Low, Medium, High (Domain A `v1_dashcam`), and High close-up potholes (Domain B `v2_closeup`), tagged with cohesive Bengaluru GPS coordinates for `/map`.

---

## Automated Quality Gates

```powershell
# Backend tests (from project root; 64 tests, mocked cloud, isolated temp DBs)
.\.venv\Scripts\python.exe -m pytest backend\tests -v

# Frontend lint, unit tests, typecheck & production build
cd frontend
npm run lint
npm run test
npm run typecheck
npm run build
```

---

## Model Weights & Licensing

- **Default `v1_dashcam`:** [`rezzzq/yolo12s-road-damage-rdd2022`](https://huggingface.co/rezzzq/yolo12s-road-damage-rdd2022) (`yolo12s_RDD2022_best.pt`, `18.97 MB`, `nc=5`). HF YAML lists `MIT`, while embedded checkpoint/Ultralytics metadata declare **`AGPL-3.0`**.
- **Promoted `v2_closeup`:** `roadvision/yolo11s-dual-domain-v2` (`yolo11s_roadvision_v2_best.pt`, `19.15 MB`, `nc=4`, trained in Phase 6F from COCO `yolo11s.pt`, Ultralytics `AGPL-3.0`).
- **Optional Cloud (`experimental_cloud`):** [`road-damage-det-us3xf/1`](https://universe.roboflow.com/roof-test-19wtm/road-damage-det-us3xf) (YOLOv8n, `CC BY 4.0`). Requires `ROBOFLOW_API_KEY` in project-root `.env` only (never commit `.env`).
- **Icons:** **Hugeicons** exclusively (`@hugeicons/react` + `@hugeicons/core-free-icons`).

---

## Viva & Presentation Guide

See [VIVA_DEMO_GUIDE.md](docs/VIVA_DEMO_GUIDE.md) for the 60-second pre-demo checklist, 5-minute live walkthrough script, and Top 10 Examiner Q&A.

## Disclaimer

Severity labels, category weights, and the `v2_area_smooth` priority score (`0–100`) are prototype visual-risk heuristics for academic demonstration — **not** certified civil-engineering or structural pavement assessments. Detector confidence reflects statistical certainty, not physical cavity depth.
