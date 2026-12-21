# RoadVision — Phase 4: Final System Validation, Model Evaluation & Demo Readiness

**Project:** Road Damage Detection & Severity Prioritization (RoadVision)
**Phase:** 4 — End-to-End Validation, Model Audit, Demo Package & Presentation Support
**Date:** 2026-12-22
**Status:** Ready for live college demonstration (prototype — not production-ready).

---

## 1. System Validation Summary

| Subsystem | Status | Evidence |
| --- | --- | --- |
| Local AI Model (`yolo12s_RDD2022_best.pt`, 18.97 MB) | **PASS** | Present locally, loaded once on `cuda:0` (`NVIDIA GeForce RTX 3050 Laptop GPU`) |
| FastAPI Backend (`http://127.0.0.1:8000`) | **PASS** | `/api/health` → `200` (`status: ok`, `model_available: true`, `device: cuda:0`), `/docs` → `200` |
| Backend Automated Regression (`pytest`) | **PASS** | **29 passed in 5.47s** (18 severity unit tests + 11 real-inference API tests) |
| Frontend TypeScript & Production Build | **PASS** | `tsc --noEmit` & `tsc -b && vite build` clean in **5.00s** (0 errors, 0 chunk warnings) |
| Icon Library Audit | **PASS** | **0 matches** for `lucide`, `lucide-react`, `font-awesome`, or deprecated `hugeicons-react` |
| Live Browser Demo Walkthrough (`1440×900`) | **PASS** | All 6 routes (`/`, `/inspect`, `/detections`, `/severity`, `/reports`, `/model`), 3-image demo, Recharts, CSV download, **0 console errors**, **0 broken images** |
| Mobile Responsive Audit (`390×844`, Phase 3 fix) | **PASS** | Zero horizontal page overflow across all 6 routes; tables scroll inside `overflow-x-auto` |
| Error Handling (`corrupt.jpg`, `empty.jpg`, `note.txt`) | **PASS** | HTTP `400`, `400`, `415` with clear JSON `detail` messages |
| Source Code Modifications Required | **Minor polish** | Disabled Recharts initial sweep animation (`isAnimationActive={false}` in `SessionCharts.tsx`) so donut/bar charts render completely instantly when switching tabs during live demos |

---

## 2. Final Real-Inference Validation (All 8 Road Photographs)

Executed live against `POST http://127.0.0.1:8000/api/predict` (`conf=0.25`, `iou=0.45`, `imgsz=640`, `cuda:0`). Every returned `annotated_image_url` served HTTP `200 image/jpeg`.

| Image | Split / Source | HTTP | RTT (ms) | Detections | Exact Classes & Confidences | Score / Priority |
| --- | --- | --- | --- | --- | --- | --- |
| `rdd2022_japan_006266.jpg` | RDD2022 test split | 200 | 38.0 | 2 | `D00` 0.8192 `[39,449,119,599]`; `D10` 0.7982 `[120,427,408,472]` | `60` / `Medium` |
| `rdd2022_japan_006265.jpg` | RDD2022 test split | 200 | 46.1 | 2 | `D20` 0.8969 `[260,427,474,594]`; `D10` 0.2620 `[103,427,253,452]` | `80` / `High` |
| `rdd2022_czech_000013.jpg` | RDD2022 test split (control) | 200 | 40.1 | 0 | *(none)* | `0` / `None` |
| `rdd2022_czech_000010.jpg` | RDD2022 test split | 200 | 57.7 | 2 | `D10` 0.7482 `[227,474,330,495]`; `D40` 0.5496 `[214,405,274,439]` | `92` / `High` |
| `rdd2022_india_001884.jpg` | RDD2022 **train split*** | 200 | 43.6 | 1 | `D20` 0.8500 `[546,521,720,660]` | `64` / `Medium` |
| `pothole_kyiv_cc0.jpg` | Wikimedia Commons (CC0) | 200 | 302.3 | 4 | `D00` 0.8293; `D10` 0.5654; `D20` 0.5238; `D10` 0.4403 | `100` / `High` *(capped)* |
| `pothole_potomac_ccbysa.jpg` | Wikimedia Commons (CC BY-SA 4.0) | 200 | 77.4 | 1 | `D40` 0.7729 `[0,145,113,209]` | `77` / `High` |
| `pothole_montreal_pd.jpg` | Wikimedia Commons (PD) | 200 | 160.8 | 0 | *(none at `conf >= 0.25`)* | `0` / `None` |

*\*`rdd2022_india_001884.jpg` was retrieved from `dronefreak/RDD2022` `data/images/train/shard_002` (Indian images were absent from the checked `test/` shards). Because the checkpoint may have seen it during training, it is included strictly as a qualitative Indian-road sample — **not** an unseen evaluation benchmark.*

- **Invalid upload checks:** `corrupt.jpg` → `400`, `empty.jpg` → `400`, `note.txt` → `415`.
- **Steady-state GPU HTTP round-trip (600–720 px images):** `38.0–57.7 ms` (including multipart upload, decode, CUDA inference, annotation JPEG write). First high-res request (`960×540`) took `302.3 ms`.

---

## 3. Priority Engine Audit (`backend/app/severity.py`)

Inspected line by line against specification — **no silent modifications made**:

- **Weights verified:** `D00: 1 (Low)`, `D10: 2 (Medium)`, `D20: 3 (High)`, `D40: 4 (High)`, `Repair: 0 (Informational)`.
- **Formula verified:** `score = min(100, round(sum(weight * confidence) * 25))` — matches all manual spot checks (`60.39 → 60`, `80.37 → 80`, `92.37 → 92`, `110.30 → 100`, `63.75 → 64`, `77.29 → 77`).
- **Edge cases verified:**
  - `total_detections == 0` → `(0, "None")`.
  - `Repair`-only (`has_active_damage == False`) → `(0, "Informational")`.
  - Out-of-range confidence defensively clamped to `[0.0, 1.0]`.
  - Frontend reads `priority_score` and `overall_priority` **verbatim** from the backend response with no duplicate scoring formula.
- **Minor architectural note (no change needed for prototype):** If an unexpected unknown class code appeared alone (`weight=0`), `classify_overall_priority` would return `"Informational"` because `has_active_damage` is `False`. Also, Python `round()` uses banker's rounding (half-to-even), and scores saturate at `100` whenever `sum(weight * confidence) >= 4.0`.
- **Disclaimer:** This is a **preliminary visual-risk assessment** heuristic, **not** a certified road-engineering or structural assessment.

---

## 4. Model Evaluation Summary & Distinction

### A. Preliminary Sample-Image Testing *(What Was Executed)*
- **Model:** `rezzzq/yolo12s-road-damage-rdd2022` (9.26M params, 640×640 input, Ultralytics `8.4.251`, `torch 2.11.0+cu128`).
- **Dataset:** RDD2022 (multi-national road damage imagery).
- **Classes:** `D00`, `D10`, `D20`, `D40`, `Repair`.
- **Parameters:** `conf=0.25`, `iou=0.45`, `imgsz=640`.
- **Observed GPU speed:** ~28–35 ms/image inference (`test_model.py`); ~38–58 ms HTTP RTT for 600–720 px uploads; ~275 ms CPU steady-state.
- **Observed missed detections (domain gap):** On all three close-up macro pothole photos (`pothole_kyiv_cc0.jpg`, `pothole_montreal_pd.jpg`, `pothole_potomac_ccbysa.jpg`), the model missed the large central crater dominating the frame (even while detecting surrounding cracks or a smaller peripheral `D40`).
- **Observed false positives:** Candidate B produced **0** false positives on the clean-road control (`rdd2022_czech_000013.jpg`) and avoided the curb/glare `pothole` false positives seen in Candidate C (`dronefreak/rdd2022-yolov8s`). Note that `rdd2022_czech_000010.jpg` contains car-headliner reflection at the top edge and labels a dark transverse patch as `D10` (`0.7482`) and a minor depression as `D40` (`0.5496`).
- **Untested class:** `Repair` (class ID 4) was not triggered by any of the 8 sample photos.
- **Licensing:** HF model card YAML declares `MIT`; embedded `.pt` checkpoint metadata and Ultralytics runtime declare **`AGPL-3.0`**.

### B. Formal Model Evaluation *(NOT Executed — Out of Scope)*
- **No formal precision, recall, F1-score, or mAP** was computed over a labeled held-out benchmark split in this project.
- Do **not** cite these 8 sample checks as accuracy metrics or describe the model as production-ready.

---

## 5. Demonstration & Presentation Deliverables

- [demo/sample_images/](file:///c:/Users/muzam/Desktop/RoadVision/demo/sample_images/) — 3 primary demo images + 3 bonus Q&A images (genuine real road photos).
- [demo/reference_outputs/](file:///c:/Users/muzam/Desktop/RoadVision/demo/reference_outputs/) — genuine FastAPI-generated annotated JPEG backups.
- [demo/DEMO_GUIDE.md](file:///c:/Users/muzam/Desktop/RoadVision/demo/DEMO_GUIDE.md) — 10-step, ~3-minute live demo script.
- [demo/TROUBLESHOOTING.md](file:///c:/Users/muzam/Desktop/RoadVision/demo/TROUBLESHOOTING.md) — offline Wi-Fi guide, Windows port-conflict recovery, CPU fallback, and backup plan.
- [docs/PRESENTATION_CONTENT.md](file:///c:/Users/muzam/Desktop/RoadVision/docs/PRESENTATION_CONTENT.md) — 10-slide presentation content, speaker notes, and likely faculty Q&A.
- **Host-verified final desktop screenshot:** `browser_evidence/b526c7b5-c7dc-46bd-bd12-ed347a1f6abd/final_step_65.png` (populated Overview Dashboard showing `3` images, `4` detections, `1` High, `1` Medium, `0` Low, Recharts charts, and `API Online · cuda:0`).

---

## 6. Remaining Operational Risks

1. **Orphaned dev server processes on Windows:** Closing a shell abruptly can leave port `8000` or `5173` bound (observed directly when starting Phase 4 — handled cleanly via `Get-NetTCPConnection` / `Stop-Process` and documented in `demo/TROUBLESHOOTING.md`).
2. **Macro close-up pothole blind spot:** Demo with the curated forward-facing dashcam images in `demo/sample_images/` rather than arbitrary top-down pothole photos.
3. **Browser refresh clears session:** Expected (in-memory session state only). Download CSV before refreshing.
4. **Formal metrics unavailable:** Be transparent during Q&A that this is a verified prototype, not a benchmarked production model.
5. **Licensing:** `AGPL-3.0` applies to the checkpoint metadata and Ultralytics runtime (fine for academic demo; review before commercial deployment).
