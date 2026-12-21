# RoadVision — 3-Minute Live Demonstration Guide

This guide walks through the exact **10-step, ~3-minute** college demonstration using verified local sample images and offline **YOLOv12s (RDD2022)** inference on GPU (`cuda:0`, automatic CPU fallback). No internet connection or API key is required during the presentation.

---

## Pre-Demo Checklist (2 Minutes Before Presenting)

1. Confirm the checkpoint file exists locally: `backend\model_verification\weights\yolo12s_RDD2022_best.pt` (~18.97 MB).
2. Confirm `demo\sample_images\` is accessible (contains the 3 primary demo photos + 3 bonus photos).
3. Start **Backend** (Terminal 1, from project root `c:\Users\muzam\Desktop\RoadVision`):
   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --app-dir backend
   ```
   Wait until the log shows `Model loaded successfully on 'cuda:0'` and `Application startup complete.`
4. Start **Frontend** (Terminal 2):
   ```powershell
   cd frontend
   npm run dev
   ```
5. Open `http://localhost:5173` in the browser and verify the topbar badge reads **`API Online · cuda:0`**.

---

## Selected Demonstration Images (`demo/sample_images/`)

| Order | File | Purpose | Verified Live Output (`conf=0.25`, `iou=0.45`, `640px`) |
| --- | --- | --- | --- |
| **1** | `01_multi_damage_japan_006266.jpg` | Multiple road damage categories | **2 detections:** `D00` Longitudinal Crack (`81.9%`, Low), `D10` Transverse Crack (`79.8%`, Medium) · Score **`60 / 100`** · **`Medium`** |
| **2** | `02_major_defect_alligator_japan_006265.jpg` | Major visible defect (high priority) | **2 detections:** `D20` Alligator Crack (`89.7%`, High), `D10` Transverse Crack (`26.2%`, Medium) · Score **`80 / 100`** · **`High`** |
| **3** | `03_clean_road_czech_000013.jpg` | Clean-road negative control | **0 detections** · Score **`0 / 100`** · **`None`** |

### Optional Bonus Images (For Faculty Q&A)

| File | What It Demonstrates | Verified Live Output |
| --- | --- | --- |
| `bonus_pothole_d40_czech_000010.jpg` | Dashcam `D40` pothole + `D10` crack | **2 detections:** `D10` (`74.8%`), `D40` Pothole (`55.0%`) · Score **`92 / 100`** · **`High`** |
| `bonus_india_train_split_001884.jpg` | Indian road scene *(RDD2022 training split — disclose honestly!)* | **1 detection:** `D20` Alligator Crack (`85.0%`) · Score **`64 / 100`** · **`Medium`** |
| `bonus_limitations_macro_kyiv_cc0.jpg` | Honest limitation demo (macro close-up sinkhole vs. dashcam scale) | **4 crack detections** (`D00`, `D10` ×2, `D20`) · Score **`100 / 100`** (capped from 110) · **`High`** *(misses central crater)* |

> **Reference backup:** Matching genuine outputs produced by FastAPI are stored in `demo/reference_outputs/` in case live display fallback is ever needed.

---

## 10-Step Demonstration Sequence (~3 Minutes)

| Time | Step | Action | What to Say |
| --- | --- | --- | --- |
| `0:00–0:20` | **1. Overview** | Open `http://localhost:5173/` (Overview Dashboard). | "RoadVision detects road damage locally with YOLOv12s and prioritizes maintenance risk. Notice all session metrics start honestly at zero — no hardcoded fake data — and the topbar confirms our FastAPI backend is live on our RTX 3050 GPU." |
| `0:20–0:30` | **2. Navigate** | Click **Inspection** (`/inspect`). | "This is the main inspection workspace powered by React, TypeScript, Tailwind, and Hugeicons — calling our local FastAPI API with zero external AI keys." |
| `0:30–0:45` | **3. Upload** | Click **Browse Image** → choose `01_multi_damage_japan_006266.jpg`. | "We validate JPG/JPEG/PNG files client-side and server-side with Pillow/OpenCV, showing dimensions (`600×600`) and file size before inference." |
| `0:45–0:55` | **4. Analyze** | Click **Analyze Road**. | "This sends the photo via multipart `POST /api/predict` to our local YOLOv12s model on CUDA — returning real inference in under 50 ms steady-state." |
| `0:55–1:15` | **5. Compare** | Point to **Original vs. Annotated** side-by-side (click expand icon briefly if desired). | "On the left is the original dashcam photo; on the right is the annotated JPEG generated directly from Ultralytics model predictions." |
| `1:15–1:35` | **6. Explain Detections** | Click **View Bounding Boxes** (`/detections`), test clicking filter chip `D00` then `All`. | "We extract exact class codes, detector confidence, and clamped pixel bounding boxes `[x1, y1, x2, y2]`. Here `D00` is a longitudinal crack at `81.9%` and `D10` is a transverse crack at `79.8%`." |
| `1:35–1:55` | **7. Open Severity** | Click **Severity** (`/severity`). | "Detector confidence is *not* severity — a high-confidence longitudinal crack is still `Low` category severity." |
| `1:55–2:15` | **8. Explain Priority** | Point to score `60 / 100`, band bar, weighted terms (`0.8192 + 1.5964`), and disclaimer. | "Our separate prototype rule engine applies `min(100, round(sum(weight × confidence) × 25))`, yielding `60` (`Medium`). We clearly state this is a preliminary visual-risk triage heuristic, not a certified structural measurement." |
| `2:15–2:45` | **9. Run #2 & #3 + Analytics** | Quickly upload & analyze `02_major_defect_alligator_japan_006265.jpg` (`D20` `89.7%`, score `80` `High`) and `03_clean_road_czech_000013.jpg` (`0` detections, `None`), then open **Overview** (`/`). | "Notice our clean road returns `0` detections and `None` priority instead of false alarms. Back on Overview, KPIs update live to `3` images and `4` detections with Recharts category and severity distributions." |
| `2:45–3:00` | **10. Reports & CSV** | Open **Reports** (`/reports`) and click **Export Session CSV**. | "Every inspection is logged in-session with timestamps and real scores, and can be exported immediately as an RFC-4180 CSV report for review." |

*(If asked about the model, open **Model Info** (`/model`) to show live `cuda:0` status, 5 RDD2022 classes, known dashcam-scale limitations, and the AGPL-3.0 vs. MIT model card license disclosure.)*
