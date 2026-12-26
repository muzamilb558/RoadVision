<div align="center">

<img src="frontend/public/favicon.svg" width="56" alt="RoadVision logo" />

# RoadVision v2

**Local-First Dual-YOLO Road Damage Detection, Severity Prioritization & GIS Intelligence Platform**

[![Python 3.11](https://img.shields.io/badge/Python-3.11.18-3776AB?style=flat-square&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![PyTorch CUDA](https://img.shields.io/badge/PyTorch-2.11+cu128-EE4C2C?style=flat-square&logo=pytorch&logoColor=white)](https://pytorch.org/)
[![Ultralytics YOLO](https://img.shields.io/badge/Ultralytics-YOLO11s%20%2F%2012s-477659?style=flat-square)](https://docs.ultralytics.com/)
[![React 19](https://img.shields.io/badge/React-19.1-61DAFB?style=flat-square&logo=react&logoColor=111827)](https://react.dev/)
[![TypeScript 5.8](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind%20CSS-v4.1-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![SQLite WAL](https://img.shields.io/badge/SQLite-WAL%20v2-003B57?style=flat-square&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Leaflet GIS](https://img.shields.io/badge/Leaflet-GIS%20Map-199900?style=flat-square&logo=leaflet&logoColor=white)](https://leafletjs.com/)
[![Pytest](https://img.shields.io/badge/Pytest-64%20passed-16A34A?style=flat-square&logo=pytest&logoColor=white)](#-automated-quality-gates)
[![Vitest](https://img.shields.io/badge/Vitest-11%20passed-16A34A?style=flat-square&logo=vitest&logoColor=white)](#-automated-quality-gates)

[Overview](#-the-engineering-problem--breakthrough) ·
[Key Results](#-headline-benchmark-phase-6e-vs-phase-6f) ·
[UI Showcase](#-visual-uiux-showcase) ·
[Architecture](#-system-architecture) ·
[Severity Math](#-severity-v2-scoring-model-v2_area_smooth) ·
[Quick Start](#-quick-start-windows-powershell) ·
[Docs](#-documentation-index)

<br />

<img src="docs/readme_assets/01_overview_dark.png" alt="RoadVision v2 Overview Dashboard in Dark Mode" width="100%" />

<sub><em>Overview Dashboard (Caledon Green Dark Mode) displaying live persisted SQLite v2 data: 12 inspections (11 local · 1 optional cloud), 26 detections, 15 High-severity local detections, and strict isolation of experimental cloud results as <strong>Not assessed</strong>.</em></sub>

</div>

---

## 🎯 The Engineering Problem & Breakthrough

Pretrained forward-facing dashcam detectors can look deceptively strong on public benchmarks while failing sharply on real close-up hazards. In RoadVision's Phase 6E frozen baseline audit, `YOLOv12s` (`RDD2022`) achieved `97.8% mAP@50` on Domain A forward-facing splits (likely reflecting training-split overlap, **not** independent generalization) yet recorded only **`33.33%` recall** on unseen close-up potholes — missing two out of every three craters.

RoadVision v2 addresses this domain gap with a leakage-resistant dual-domain dataset pipeline (`SHA-256` + perceptual `dHash <= 4` clustering and a **`6,515`-file SHA-256-locked frozen holdout**) and a **COCO-only initialized `YOLO11s` specialist** (`Phase 6F Option C`, `3×` Domain B oversampling). On the unseen close-up holdout, `YOLO11s v2` lifted pothole recall to **`83.97%` (`+50.64 pp`)** and **`AP@50` to `90.71%` (`+50.57 pp`)** while running 100% offline in **`21.12 ms` p50** on a `4 GB` laptop GPU.

---

## 📊 Headline Benchmark (Phase 6E vs. Phase 6F)

Evaluated identically at locked operating point **`conf=0.25`, `iou=0.45`, `imgsz=640`** on the unseen frozen **Domain B close-up UK pothole holdout** (`n=100` images, `156` GT `D40` potholes, zero training overlap, RTX 3050 Laptop GPU):

| Metric | Phase 6E Baseline (`YOLOv12s`, `nc=5`) | Phase 6F Promoted (`YOLO11s v2`, `nc=4`) | Change |
| :--- | ---: | ---: | ---: |
| **TP / FP / FN (`conf=0.25`)** | `52 / 25 / 104` | **`131 / 26 / 25`** | `+79 TP / -79 FN` |
| **Precision** | `67.53%` | **`83.44%`** | **`+15.91 pp`** |
| **Recall** | `33.33%` | **`83.97%`** | **`+50.64 pp`** (`2.52×`) |
| **F1 Score** | `44.64%` | **`83.71%`** | **`+39.07 pp`** |
| **AP@50** | `40.14%` | **`90.71%`** | **`+50.57 pp`** (`2.26×`) |
| **AP@50-95** | `20.51%` | **`60.12%`** | **`+39.61 pp`** (`2.93×`) |
| **Large (`>96² px`) Pothole Recall** | `32.08%` (`34/106`) | **`89.62%` (`95/106`)** | **`+57.54 pp`** (`2.79×`) |
| **Crack / Repair False Alarms** | `48` (`47` crack + `1` Repair) | **`2`** (`D20: 2`, `0` Repair) | **`-95.8%`** |
| **RTX 3050 Latency (`p50` / `p95`)** | `23.96 / 89.48 ms` | **`21.12 / 80.88 ms`** | **`-2.84 ms` p50** |
| **Per-Model Peak VRAM (alloc / reserved)** | `109.49 / 134.00 MiB` | `110.43 / 132.00 MiB` | Dual-loaded: `~145.7 / 180.0 MiB` |

> **Methodological Honesty & Known Limitations:** On forward-facing **Domain A** (`n=3,156`, `1,390` clean negatives), zero-leakage `YOLO11s v2` (30 epochs, COCO-only init) scored **`48.08% mAP@50`** with **`95.47%` clean zero-FP** (`0.0475 FP/img`) and was still converging, so `YOLOv12s` remains the default dashcam checkpoint. Known limitations: (1) **0 close-up clean-negative images** exist in Domain B (close-up `FP/img` is `N/A`), (2) **`nc=4` omits `Repair`** (zero weight in severity scoring), (3) source Mendeley data lacks **wet/dry labels**, so water-filled recall cannot be reported separately, and (4) `BharatPotHole` remains **`BLOCKED`** pending image license resolution. See [PHASE_6F_EVALUATION_RESULTS.md](docs/PHASE_6F_EVALUATION_RESULTS.md) for full breakdowns.

---

## 🖼️ Visual UI/UX Showcase

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/readme_assets/02_compare_v1_vs_v2.png" alt="Live Stateless Compare v1 vs v2 on Close-Up Pothole" width="100%" /><br />
      <sub><strong>Live Stateless A/B Compare (<code>/inspect</code>):</strong> On the same close-up pothole, <code>YOLOv12s (v1)</code> returns <code>0 boxes (Score 0)</code> while <code>YOLO11s v2</code> localizes <code>2 D40 potholes (Score 87 High)</code> with crisp SVG boxes and zero DB writes.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/readme_assets/03_split_curtain_detail.png" alt="Before and After Split-Curtain Slider with Vector SVG Boxes" width="100%" /><br />
      <sub><strong>Split-Curtain Inspection Report (<code>/inspections/:id</code>):</strong> Indian RDD2022 highway frame (<code>720×720</code>) comparing clean original asphalt against resolution-independent vector SVG overlays and a fixed-height zero-shift status strip.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/readme_assets/04_gis_damage_map.png" alt="Interactive Leaflet GIS Damage Map with High-Severity Popup" width="100%" /><br />
      <sub><strong>Interactive GIS Damage Map (<code>/map</code>):</strong> 10 geolocated Bengaluru corridor pins color-coded by severity with radar-pulsing <code>High</code> alerts, themed popup cards, and a persisted <code>CARTO</code> / <code>OpenStreetMap</code> basemap switcher.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/readme_assets/05_model_benchmark.png" alt="Phase 6E vs Phase 6F Domain B Benchmark Chart" width="100%" /><br />
      <sub><strong>Model Benchmark View (<code>/model</code>):</strong> Phase 6E vs. Phase 6F Domain B grouped comparison (<code>33.3% → 84.0%</code> Recall, <code>40.1% → 90.7%</code> AP@50, <code>48 → 2</code> crack false alarms) directly inside the app.</sub>
    </td>
  </tr>
</table>

<details>
<summary><strong>☀️ Preview Caledon Green Light Mode (WCAG AA — 13/13 Audited Contrast Pairs)</strong></summary>
<br />
<img src="docs/readme_assets/06_overview_light.png" alt="RoadVision v2 Overview Dashboard in Light Mode" width="100%" />
<p><sub><em>Zero-FOUC persisted Light/Dark switcher (<code>roadvision-theme</code>) designed for bright classroom projectors. All charts, badges, native date icons, and map controls repaint seamlessly.</em></sub></p>
</details>

---

## ✨ Core Capabilities

- **Dual-Local Offline AI & Stateless A/B Compare:** Runs **`v1_dashcam`** (`YOLOv12s RDD2022`, `nc=5` incl. `Repair`) and **`v2_closeup`** (`YOLO11s RoadVision v2`, `nc=4`) locally under a shared `threading.Lock()` (keeping peak dual-loaded VRAM at `~145.7 MiB` alloc / `~180.0 MiB` reserved on a `4 GiB` RTX 3050) with automatic `cuda:0 → cpu` fallback and stateless `POST /api/predict/compare`.
- **Privacy-First Opt-In Cloud Boundary:** Optional Roboflow Serverless model (`road-damage-det-us3xf/1`, `YOLOv8n`) is demoted to a secondary amber-accented bar solely for extra taxonomy labels (`edge cracking`, `patching`, `rutting`). Requires a fresh unchecked consent dialog on every upload, auto-downscales copies in memory to `<= 1280 px`, performs `0` automatic retries, keeps credentials server-side, and isolates results as **`Not assessed`**.
- **Interactive Inspection & GIS Triage:** Vector SVG bounding-box overlays with collision-avoided labels and bi-directional row cross-highlighting, keyboard-accessible Before/After Split-Curtain slider, sequential **Batch Street Survey (`2–20` photos)**, EXIF GPS extraction + **Leaflet GIS Map** (zero-key **OpenStreetMap** default with Dark Mode CSS filter, optional **CARTO** basemaps via `VITE_CARTO_API_KEY`, and persisted `CARTO` / `OpenStreetMap` switcher), 1-page Print-to-PDF Maintenance Work Order (`@media print`), and CSV formula-injection sanitization.
- **Accessibility & Motion Engineering:** **Caledon Green** Dark/Light semantic token system, **Hugeicons** exclusively (`@hugeicons/react` + `@hugeicons/core-free-icons`), CSS `rv-page-enter` route transitions (zero retained inline `transform` for reliable sticky layouts), Framer Motion micro-interactions with `prefers-reduced-motion` support, focus-trapped `Escape`-closable dialogs, and sticky `Selected Detection Preview` on `/detections`.

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    subgraph FE["Frontend SPA (React 19 · Vite 6 · TypeScript · Tailwind v4)"]
        UI["8 Routes (Caledon Green Dark/Light)<br/>Overview · Inspect · Detections · Severity<br/>Reports · Damage Map · Detail · Model Info"]
        VIZ["Interactive SVG Boxes · Split Curtain<br/>Leaflet GIS (OSM / CARTO) · Recharts"]
        UI --- VIZ
    end

    subgraph BE["FastAPI Gateway (15 REST Endpoints · Threadpool Offload)"]
        API["Validation · EXIF GPS Parser<br/>CSV Injection Guard · UUID Media Server"]
        LOCK["Shared GPU threading.Lock()"]
        API --> LOCK
    end

    subgraph AI["Local Offline Inference (cuda:0 / CPU Fallback)"]
        V1["v1_dashcam: YOLOv12s<br/>RDD2022 (nc=5)"]
        V2["v2_closeup: YOLO11s v2<br/>Phase 6F Option C (nc=4)"]
        SEV["severity.py (v2_area_smooth)<br/>Category Risk + Area + Saturation"]
        V1 --> SEV
        V2 --> SEV
    end

    subgraph STORE["Local Persistence (Zero External Infra)"]
        DB[("SQLite v2 (WAL Mode)<br/>FK ON DELETE CASCADE")]
        MEDIA[("UUID Disk Storage<br/>original.jpg + annotated.jpg")]
    end

    subgraph CLOUD["Opt-In External Boundary (Consent Required)"]
        RF["Roboflow Serverless API<br/>Road Damage DET (YOLOv8n, 7 classes)<br/>Downscaled <= 1280 px · Not assessed"]
    end

    UI -->|"HTTP JSON / Multipart"| API
    LOCK --> V1
    LOCK --> V2
    SEV --> DB
    API --> MEDIA
    API -.->|"Explicit Consent Only<br/>0 Auto-Retries"| RF
    RF -.->|"Isolated Record"| DB
```

---

## 🧮 Severity v2 Scoring Model (`v2_area_smooth`)

Detector confidence (`0–1`) measures statistical certainty, **not** damage severity. Category risk is assigned independently, scaled by relative bounding-box area $a_i \in [0, 1]$, and compressed with smooth exponential saturation so severe multi-defect scenes rank meaningfully across `[1, 100]` instead of hard-clipping early at `100`.

```math
\text{size}_i = \min\left(1.5,\; 1 + 1.2\sqrt{a_i}\right)
```

```math
f_c(c_i) = 0.7 + 0.3\,c_i
```

```math
R = \sum_{\substack{i \\ w_i > 0}} w_i \, f_c(c_i) \, \text{size}_i
```

```math
\text{Score} = \begin{cases}
0 & \text{if } R = 0 \\
\min\left(100,\; \max\left(1,\; \text{round}\left(100\left(1 - e^{-0.22 R}\right)\right)\right)\right) & \text{if } R > 0
\end{cases}
```

| Class Code | Damage Category | Category Severity | Weight ($w_i$) | Models |
| :---: | :--- | :---: | :---: | :---: |
| `D00` | Longitudinal Crack | `Low` | `1` | `v1`, `v2` |
| `D10` | Transverse Crack | `Medium` | `2` | `v1`, `v2` |
| `D20` | Alligator Crack | `High` | `3` | `v1`, `v2` |
| `D40` | Pothole | `High` | `4` | `v1`, `v2` |
| `Repair` | Repaired Area | `Informational` | `0` | `v1` only |

- **Priority Tiers:** `0` detections → `None` · `Repair`-only → `Informational` · `0–30` → **`Low`** · `31–65` → **`Medium`** · `66–100` → **`High`** · Cloud scans → **`Not assessed`**.

---

## 📚 Deep-Dive Reference

<details>
<summary><strong>🗺️ Complete Application Routes (8) & REST API Reference (15 Endpoints)</strong></summary>

### Frontend Routes (`frontend/src/App.tsx`)

| Route | Page | Purpose |
| :--- | :--- | :--- |
| `/` | `Overview` | 4 KPI cards, Recent Inspections table, local High/Medium/Low stacked bar, separate Local & Cloud charts |
| `/inspect` | `RoadInspection` | 3-card local mode selector (`v1`, `v2`, `Compare`), amber Cloud Scan toggle, Batch `2–20` survey, settings & GPS |
| `/detections` | `DetectionResults` | Filterable detections table with keyboard selection & sticky `Selected Detection Preview` |
| `/severity` | `SeverityPrioritization` | Ranked priority queue (`Highest Severity First`), relative area %, `v2_area_smooth` breakdown |
| `/reports` | `InspectionReports` | Paginated unified history, combined CSV export, safe cascade delete dialogs |
| `/map` | `DamageMap` | Interactive Leaflet GIS plot with severity filters, `CARTO` / `OpenStreetMap` switcher, and `flyTo` popups |
| `/inspections/:id` | `InspectionDetail` | Before/After Split-Curtain slider, fixed-height hover bar, 1-page Print-to-PDF work order, CSV/JSON export |
| `/model` | `AboutModel` | Verified specs, Phase 6E vs. 6F Domain B grouped chart, limitations, and license disclosures |

### Backend REST API (`http://127.0.0.1:8000`)

| Method | Endpoint | Purpose |
| :---: | :--- | :--- |
| `GET` | `/api/health` | Service status, active device (`cuda:0` / `cpu`), and per-variant readiness map (`v1_dashcam`, `v2_closeup`) |
| `POST` | `/api/predict` | Single local YOLO inference (`model_variant`, `conf`, `iou`, `imgsz`, optional GPS/location) persisted to SQLite |
| `POST` | `/api/predict/compare` | Stateless sequential A/B run of both `v1_dashcam` and `v2_closeup` (zero DB writes) |
| `GET` | `/api/overview/summary` | Unified KPI counts, severity breakdown, and separated Local/Cloud class histograms |
| `GET` | `/api/detections` | Paginated cross-model detections with mode, class, confidence, date, and text filters |
| `GET` | `/api/inspections` | Paginated inspection history with sorting and filters |
| `GET` | `/api/inspections/geo` | All geolocated inspections (`latitude` & `longitude` non-null) for `/map` |
| `GET` | `/api/inspections/export.csv` | Filtered combined CSV export with formula-injection sanitization |
| `GET` | `/api/inspections/{inspection_id}` | Full inspection record, metadata, and persisted detections |
| `GET` | `/api/inspections/{inspection_id}/original-image` | Streams stored original image from UUID directory |
| `GET` | `/api/inspections/{inspection_id}/annotated-image` | Streams stored annotated image from UUID directory |
| `GET` | `/api/inspections/{inspection_id}/report` | Single-inspection report (`?format=json` or `?format=csv`, optional `&download=true`) |
| `DELETE` | `/api/inspections/{inspection_id}` | Cascading delete of DB row, detections, and stored disk image folder |
| `GET` | `/api/experiments/close-up-pothole-scan/status` | Non-secret readiness check for optional Roboflow cloud scan |
| `POST` | `/api/experiments/close-up-pothole-scan` | Opt-in cloud scan (`<= 1280 px` in-memory downscale, saved as `Not assessed`) |

Interactive OpenAPI docs are served live at `http://127.0.0.1:8000/docs`.

</details>

<details>
<summary><strong>🔬 Phase 6D–6F Dataset Engineering & Anti-Leakage Pipeline</strong></summary>

Two domain-separated datasets are managed reproducibly via `tools/dataset/` (`seed=42`, `70 / 15 / 15` group allocation, `4.36 GiB` unique footprint, gitignored under `datasets/roadvision_v2/`):

| Domain & Source | Train | Validation | Frozen Holdout | Excluded Dup | Quarantined | Total |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| **Domain A — Forward-Facing** (`RDD2022`: Czech, India, Japan) | `14,727` | `3,156` | `3,156` | `0` | `2` | `21,041` |
| **Domain B — Close-Up** (Mendeley WFP `tp95cdvgm8/1`, UK) | `459` | `99` | `100` | `50` | `5` | `713` |
| **Total** | **`15,186`** | **`3,255`** | **`3,256`** | **`50`** | **`7`** | **`21,754`** |

- **Leakage Controls:** Exact `SHA-256` deduplication + perceptual `dHash` clustering (`--near-threshold 4`, `--review-threshold 8`), `0` cross-split exact or cluster overlaps, and all `6` historical Phase 1/5 benchmark fixtures forced strictly into `holdout_test`.
- **Frozen Holdout Lock:** `datasets/roadvision_v2/frozen/holdout_test/` (`3,256` images / **`6,515` checksummed files**, `checksums.sha256` verified `0` mismatches pre- and post-Phase 6F evaluation).
- **Training Provenance:** `YOLO11s` Option C initialized strictly from COCO `yolo11s.pt` (`nc=80`), trained `30` epochs (`batch=4`, `imgsz=640`, `amp=True`, `mosaic=0.8`, `close_mosaic=5`, `3×` Domain B oversampling), `0` NaN losses, `3.79 h` wall time, best checkpoint at **Epoch 30/30** (`19,151,130` B).

See [PHASE_6D_DATASET_ENGINEERING.md](docs/PHASE_6D_DATASET_ENGINEERING.md) and [PHASE_6F_EVALUATION_RESULTS.md](docs/PHASE_6F_EVALUATION_RESULTS.md).

</details>

<details>
<summary><strong>📁 Repository Structure</strong></summary>

```text
RoadVision/
├── backend/
│   ├── app/                     # FastAPI app, ModelManager (v1+v2), severity v2, SQLite v2 WAL, GPS, cloud
│   ├── data/                    # Persistent roadvision.db & UUID image folders (gitignored)
│   ├── model_verification/      # Phase 1 verification scripts (weights/*.pt gitignored)
│   ├── model_experiments/       # Isolated Phase 5A experiment modules
│   ├── tests/                   # 64 automated pytest tests (isolated temp SQLite DBs, mocked cloud)
│   └── requirements.txt
├── frontend/
│   ├── public/favicon.svg       # RoadVision Caledon Green mark
│   ├── src/
│   │   ├── components/          # inspection/, map/, model/, dashboard/, layout/, motion/, ui/
│   │   ├── pages/               # 8 routes (/, /inspect, /detections, /severity, /reports, /map, /inspections/:id, /model)
│   │   ├── context/ & hooks/    # Unified InspectionContext, useHealth, useTheme
│   │   ├── services/ & types/   # Typed API client mirroring Pydantic schemas
│   │   └── __tests__/           # Vitest unit tests (11 tests across 3 files)
│   ├── eslint.config.js         # Strict ESLint flat config (TS + React Hooks)
│   ├── .env.example             # Optional VITE_CARTO_API_KEY placeholder
│   └── package.json
├── tools/
│   ├── dataset/                 # Phase 6D download, validation, dHash dedup, splits & checksum lock
│   ├── evaluation/              # Phase 6E frozen baseline evaluator
│   ├── training/                # Phase 6F training & candidate evaluator
│   ├── demo/                    # seed_demo_workspace.py (10-image non-holdout Bengaluru survey)
│   └── experiments/             # Phase 5A Roboflow benchmarking utilities
├── docs/
│   ├── readme_assets/           # 6 live v2 screenshots embedded in this README
│   └── *.md / *.docx            # Phase reports, architecture guides, audits & VIVA_DEMO_GUIDE.md
├── demo_samples/                # 3 local drag-and-drop viva photos (gitignored)
├── datasets/                    # Dual-domain dataset & frozen holdout (gitignored)
├── .env.example                 # Optional ROBOFLOW_API_KEY placeholder (never commit .env)
└── README.md
```

</details>

---

## 🚀 Quick Start (Windows PowerShell)

**Prerequisites:** `Python 3.11+` (`3.11.18` verified), `Node.js 20+` (`v24.21.0` verified). An NVIDIA CUDA GPU is recommended (`RTX 3050 Laptop 4 GB` verified), with automatic CPU fallback when CUDA is unavailable.

### 1. Start the FastAPI Backend (`http://127.0.0.1:8000`)

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --app-dir backend
```

Verify dual-local model readiness at `http://127.0.0.1:8000/api/health` (`status: "ok"`, both `v1_dashcam` and `v2_closeup` loaded).

### 2. Start the React Frontend (`http://localhost:5173`)

```powershell
cd frontend
npm install
npm run dev
```

*(Backend CORS allows `http://localhost:5173` and `http://127.0.0.1:5173`. Use `--port 5173` when serving `vite preview` against the live backend.)*

### 3. Optional Environment Variables (Zero Keys Needed for Core App)

- **Optional Cloud Scan (`ROBOFLOW_API_KEY`):** Copy `.env.example` to project-root `.env` and populate `ROBOFLOW_API_KEY` only if testing the opt-in Roboflow mode. Never commit `.env`.
- **Optional CARTO Basemaps (`VITE_CARTO_API_KEY`):** `/map` defaults to zero-key **OpenStreetMap** with a Dark Mode CSS tile filter. To enable the **CARTO** pill in `/map`, copy `frontend/.env.example` to `frontend/.env.local` and set `VITE_CARTO_API_KEY`. Never commit `.env.local`.

### 4. Optional: Seed the 10-Image Bengaluru Corridor Demo Survey

With the backend running on port `8000`:

```powershell
.\.venv\Scripts\python.exe tools\demo\seed_demo_workspace.py --reset
```

Uploads **10 non-holdout validation photos** covering Clean, Low, Medium, High (`v1_dashcam`), and High close-up potholes (`v2_closeup`) tagged with Bengaluru corridor GPS coordinates for `/map`.

---

## ✅ Automated Quality Gates

```powershell
# Backend (from project root — 64 passed, isolated temp DBs, mocked cloud)
.\.venv\Scripts\python.exe -m pytest backend\tests -v

# Frontend (ESLint 0 errors/warnings · Vitest 3 files / 11 passed · tsc · Vite build)
cd frontend
npm run lint
npm run test
npm run typecheck
npm run build
```

---

## 📖 Documentation Index

| Category | Document | Description |
| :--- | :--- | :--- |
| **Demo & Viva** | [VIVA_DEMO_GUIDE.md](docs/VIVA_DEMO_GUIDE.md) | 60s pre-demo checklist, 5-minute viva walkthrough, Top 10 Examiner Q&A |
| **Presentation** | [PRESENTATION_CONTENT.md](docs/PRESENTATION_CONTENT.md) | Slide-by-slide presentation notes |
| **ML Evaluation** | [PHASE_6F_EVALUATION_RESULTS.md](docs/PHASE_6F_EVALUATION_RESULTS.md) | Full Phase 6F `YOLO11s v2` validation & one-time frozen holdout report |
| **ML Baseline** | [PHASE_6E_BASELINE_RESULTS.md](docs/PHASE_6E_BASELINE_RESULTS.md) · [PHASE_6E_BASELINE_EVALUATION.md](docs/PHASE_6E_BASELINE_EVALUATION.md) | Day-0 frozen `YOLOv12s` baseline metrics & protocol |
| **Training Strategy** | [PHASE_6F_TRAINING_STRATEGY.md](docs/PHASE_6F_TRAINING_STRATEGY.md) | Phase 6F training plan, sampling ratio, and hardware budget |
| **Dataset Engineering** | [PHASE_6D_DATASET_ENGINEERING.md](docs/PHASE_6D_DATASET_ENGINEERING.md) · [PHASE_6D_DATA_QUALITY_REPORT.md](docs/PHASE_6D_DATA_QUALITY_REPORT.md) · [PHASE_6D_DATASET_ATTRIBUTION.md](docs/PHASE_6D_DATASET_ATTRIBUTION.md) | Sources, `dHash` deduplication, split integrity, and attribution |
| **CV Research** | [PHASE_6A_MODEL_IMPROVEMENT_STRATEGY.md](docs/PHASE_6A_MODEL_IMPROVEMENT_STRATEGY.md) · [PHASE_6A_DATASET_COMPARISON.md](docs/PHASE_6A_DATASET_COMPARISON.md) · [PHASE_6A_EVALUATION_PROTOCOL.md](docs/PHASE_6A_EVALUATION_PROTOCOL.md) | Weakness audit, candidate datasets, and dual-domain protocol |
| **Cloud Benchmark** | [ROAD_DAMAGE_DET_BENCHMARK.md](docs/ROAD_DAMAGE_DET_BENCHMARK.md) · [PHASE_5C_LIVE_VALIDATION.md](docs/PHASE_5C_LIVE_VALIDATION.md) | Roboflow `road-damage-det-us3xf/1` findings & live validation |
| **Architecture** | [DUAL_MODEL_ARCHITECTURE.md](docs/DUAL_MODEL_ARCHITECTURE.md) · [PHASE_6B_UNIFIED_INSPECTION_SYSTEM.md](docs/PHASE_6B_UNIFIED_INSPECTION_SYSTEM.md) | Dual-model isolation and unified SQLite history design |
| **Phase Build Logs** | [PHASE_1_MODEL_EVALUATION.md](docs/PHASE_1_MODEL_EVALUATION.md) · [PHASE_2_BACKEND.md](docs/PHASE_2_BACKEND.md) · [PHASE_3_FRONTEND.md](docs/PHASE_3_FRONTEND.md) · [PHASE_4_VALIDATION.md](docs/PHASE_4_VALIDATION.md) | Phase 1–4 model verification, backend, frontend & QA records |
| **UI/UX & Design** | [ROADVISION_DESIGN_SYSTEM.md](docs/ROADVISION_DESIGN_SYSTEM.md) · [UI_UX_AUDIT.md](docs/UI_UX_AUDIT.md) · [UI_FIX_REPORT.md](docs/UI_FIX_REPORT.md) | Caledon Green tokens, contrast audit, and remediation report |
| **Word Reports (`.docx`)** | [RoadVision_Complete_Architecture_Guide.docx](docs/RoadVision_Complete_Architecture_Guide.docx) · [RoadVision_UI_Fixed_Report.docx](docs/RoadVision_UI_Fixed_Report.docx) · [RoadVision_UI_UX_Audit.docx](docs/RoadVision_UI_UX_Audit.docx) | Formatted offline `.docx` architecture and UI reports |

---

## ⚖️ Model Weights, Licensing & Disclaimer

- **`v1_dashcam` (Default):** [`rezzzq/yolo12s-road-damage-rdd2022`](https://huggingface.co/rezzzq/yolo12s-road-damage-rdd2022) (`yolo12s_RDD2022_best.pt`, `18.97 MB`, `nc=5`). HF YAML lists `MIT`; embedded checkpoint/Ultralytics metadata declare **`AGPL-3.0`**.
- **`v2_closeup` (Promoted Specialist):** `roadvision/yolo11s-dual-domain-v2` (`yolo11s_roadvision_v2_best.pt`, `19.15 MB`, `nc=4`, Phase 6F Option C, COCO-only `yolo11s.pt` init, Ultralytics **`AGPL-3.0`**).
- **`experimental_cloud` (Optional):** [`road-damage-det-us3xf/1`](https://universe.roboflow.com/roof-test-19wtm/road-damage-det-us3xf) (`YOLOv8n`, **`CC BY 4.0`**).
- **Datasets:** RDD2022 (`10.6084/m9.figshare.21431547.v1`, Figshare `CC BY 4.0` / upstream README conflict noted in attribution report); Mendeley Water-Filled & Dry Potholes (`10.17632/tp95cdvgm8.1`, **`CC BY 4.0`**).
- **Icons:** **Hugeicons** exclusively (`@hugeicons/react` + `@hugeicons/core-free-icons`, zero Lucide imports).

> **Academic Disclaimer:** Severity labels, category weights, and the `v2_area_smooth` priority score (`0–100`) are prototype visual-risk heuristics for academic demonstration — **not** certified civil-engineering or structural pavement assessments. Detector confidence reflects statistical certainty, not physical cavity depth.
