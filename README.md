# RoadVision

**AI-Powered Road Damage Detection & Severity Prioritization**

RoadVision is a full-stack college mini-project that runs a local pretrained **YOLOv12s (RDD2022)** detector via **FastAPI** (CUDA GPU with CPU fallback) and presents live inspection workflows, severity prioritization, session analytics, and CSV reports in a **React + Vite + TypeScript + Tailwind CSS + Recharts + Hugeicons** web interface.

No external AI API keys (Roboflow, Hugging Face tokens, or paid endpoints) are required.

---

## Project Structure

```text
RoadVision/
├── backend/
│   ├── app/                    # Modular FastAPI backend & severity engine
│   ├── tests/                  # 29 automated unit & real-inference API tests
│   ├── model_verification/     # Phase 1 verification scripts (weights gitignored)
│   └── requirements.txt        # Backend API & test packages
├── frontend/
│   ├── src/                    # React + Vite + TS app (Hugeicons only)
│   ├── .env.example            # VITE_API_BASE_URL=http://127.0.0.1:8000
│   └── package.json
├── docs/
│   ├── PHASE_1_MODEL_EVALUATION.md
│   ├── PHASE_2_BACKEND.md
│   ├── PHASE_3_FRONTEND.md
│   ├── PHASE_4_VALIDATION.md
│   └── PRESENTATION_CONTENT.md
├── demo/
│   ├── sample_images/          # Curated real demo images (3 primary + 3 bonus)
│   ├── reference_outputs/      # Genuine FastAPI-generated backup JPEGs
│   ├── DEMO_GUIDE.md           # 10-step, 3-minute live demo script
│   └── TROUBLESHOOTING.md      # Offline Wi-Fi, port conflicts & backup plan
└── outputs/
    ├── model_tests/original/   # 8 real road-photo test fixtures
    └── inference/              # Generated annotated images (gitignored)
```

---

## Model & Licensing

- **Model:** [`rezzzq/yolo12s-road-damage-rdd2022`](https://huggingface.co/rezzzq/yolo12s-road-damage-rdd2022) (`yolo12s_RDD2022_best.pt`)
- **Classes:** `D00` (Longitudinal Crack), `D10` (Transverse Crack), `D20` (Alligator Crack), `D40` (Pothole), `Repair` (Repaired Area)
- **Defaults:** `conf=0.25`, `iou=0.45`, `imgsz=640`
- **License note:** The Hugging Face model card YAML declares `MIT`, while the embedded PyTorch checkpoint metadata and Ultralytics runtime declare **`AGPL-3.0`**.
- **Dashboard template:** Dark-charcoal layout tokens adapted from Watermelon UI Astrix (`MIT` license).
- **Icons:** **Hugeicons** only (`@hugeicons/react` + `@hugeicons/core-free-icons`).

---

## Quick Start (Windows PowerShell)

### 1. Start the FastAPI Backend (`http://127.0.0.1:8000`)

From the project root (`c:\Users\muzam\Desktop\RoadVision`):

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --app-dir backend
```

- Health check: http://127.0.0.1:8000/api/health
- Interactive Swagger docs: http://127.0.0.1:8000/docs

### 2. Start the React Frontend (`http://localhost:5173`)

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

*(Optional: copy `frontend\.env.example` to `frontend\.env` if you change the backend URL.)*

---

## Running Tests & Checks

```powershell
# Backend unit + real-inference API tests (from project root)
$env:PYTHONPATH = "backend"
.\.venv\Scripts\python.exe -m pytest backend\tests -v

# Frontend typecheck & production build
cd frontend
npm run typecheck
npm run build
```

---

## Fresh Backend Environment Setup

```powershell
uv venv --python 3.11 .venv
uv pip install --python .venv\Scripts\python.exe --index-url https://download.pytorch.org/whl/cu128 torch==2.11.0+cu128 torchvision==0.26.0+cu128
uv pip install --python .venv\Scripts\python.exe -r backend\model_verification\requirements-test.txt
uv pip install --python .venv\Scripts\python.exe --no-upgrade -r backend\requirements.txt
```

If `backend\model_verification\weights\yolo12s_RDD2022_best.pt` is missing on a fresh clone, run:

```powershell
.\.venv\Scripts\python.exe backend\model_verification\test_model.py --model candidate_b_hf_yolo12s
```

---

## Disclaimer

Severity labels, risk weights, and the `0–100` priority score (`min(100, round(sum(weight * confidence) * 25))`) are preliminary prototype heuristics for academic demonstration — **not** certified structural or civil-engineering assessments. Detector confidence reflects prediction certainty, not physical crack depth or pothole severity.
