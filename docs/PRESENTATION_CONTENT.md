# RoadVision — 10-Slide College Presentation Content

> **Note:** Team member names, roll numbers, department, and faculty guide are left as placeholders `[...]` — fill them in before presenting. Do **not** insert unverified accuracy/mAP figures.

---

## Slide 1 — Title Slide

**Content:**
- **Title:** RoadVision — AI-Powered Road Damage Detection & Severity Prioritization
- **Subtitle:** Automated Visual Defect Detection & Rule-Based Maintenance Triage Prototype
- **Team Members:** `[Member 1 — Roll No]`, `[Member 2 — Roll No]`, `[Member 3 — Roll No]`
- **Guide:** `[Faculty Guide Name]` · `[Department / College Name]` · `[Date]`

**Speaker Notes:**
Introduce RoadVision briefly: a local, offline-capable web application that detects pavement defects from road images using YOLOv12s and assigns a transparent prototype maintenance priority score.

---

## Slide 2 — Introduction

**Content:**
- Road infrastructure quality directly impacts commuter safety, vehicle wear, and emergency response.
- Manual road surveys across wide municipal networks are slow, labor-intensive, and subjective.
- Computer vision (object detection) enables rapid preliminary screening of street and dashcam imagery.
- RoadVision combines a pretrained **YOLOv12s (RDD2022)** detector with a full-stack inspection dashboard (**FastAPI + React**).

**Speaker Notes:**
Frame RoadVision as an assistive triage tool that helps inspectors flag damaged road segments faster rather than replacing certified civil engineers.

---

## Slide 3 — Problem Statement

**Content:**
- Municipal teams often rely on reactive citizen complaints or periodic manual drives to discover potholes and cracks.
- Raw object-detection bounding boxes alone do not tell maintenance teams **which images to inspect first**.
- Many student prototypes rely on paid cloud APIs that fail in low-connectivity environments or expose API keys.

**Speaker Notes:**
Highlight the two gaps we solved: (1) turning raw detections into an explainable triage score, and (2) running entirely locally without external API keys.

---

## Slide 4 — Objectives

**Content:**
1. Evaluate publicly available pretrained road-damage detection models instead of training from scratch on limited hardware.
2. Run **real local GPU inference** (with CPU fallback) behind a modular **FastAPI** backend.
3. Separate **damage detection** (YOLO confidence) from **rule-based severity prioritization** (`0–100` score).
4. Build a clean, responsive **React + TypeScript** dashboard with live image comparison, analytics, and CSV reporting.
5. Document model behavior, limitations, and licensing transparently.

**Speaker Notes:**
Mention the one-day mini-project constraint: reusing a verified pretrained model saved training time while keeping results authentic.

---

## Slide 5 — Existing System & Limitations

**Content:**
- **Manual visual inspection:** Time-consuming, inconsistent across inspectors, difficult to scale.
- **Hosted cloud APIs (e.g., Roboflow Universe endpoint tested in Phase 1):** Require API keys (`HTTP 401` without credentials), internet access, and recurring quotas.
- **Unfiltered pretrained models (e.g., YOLOv8s comparison model tested in Phase 1):** Can inherit dataset label artifacts (we observed false-positive `pothole` boxes on curb/guardrail glare in `rdd2022_japan_006266.jpg`).

**Speaker Notes:**
Reference our actual Phase 1 comparison honestly — we tested `candidate_a` (blocked by missing API key), `candidate_b` (selected YOLOv12s), and `candidate_c` (YOLOv8s with observed `pothole` false positives).

---

## Slide 6 — Proposed System Architecture

**Content:**
```text
[React + Vite + TS Frontend (localhost:5173)]
   Hugeicons · Recharts · Tailwind · Session Context
         |  GET /api/health  &  POST /api/predict (multipart "file")
         v
[FastAPI Backend (127.0.0.1:8000)]
   1. preprocessing.py — JPG/JPEG/PNG check, Pillow decode, EXIF transpose
   2. model_loader.py  — Singleton YOLOv12s load (CUDA with CPU fallback)
   3. detector.py      — Inference, pixel bbox clamp, annotated JPEG render
   4. severity.py      — Independent rule-based priority scoring engine
         |
         v
[outputs/inference/*_annotated.jpg]  served safely at /outputs/<file>
```

**Speaker Notes:**
Emphasize clean separation of concerns: AI model loading, image preprocessing, severity scoring, and frontend presentation are cleanly decoupled modules.

---

## Slide 7 — Dataset & Selected YOLO Model

**Content:**
- **Model:** `rezzzq/yolo12s-road-damage-rdd2022` (18.97 MB PyTorch checkpoint, 9.26M parameters, A2C2f attention)
- **Runtime:** Native official `ultralytics==8.4.251` on `torch==2.11.0+cu128` (`NVIDIA RTX 3050 Laptop GPU`, 4 GB VRAM)
- **Dataset:** **RDD2022** (multi-national road damage imagery)
- **Supported Classes (5):** `D00` Longitudinal Crack · `D10` Transverse Crack · `D20` Alligator Crack · `D40` Pothole · `Repair` Repaired Area
- **Inference Defaults:** `conf=0.25`, `iou=0.45`, `imgsz=640`
- **Speed (observed on test images):** ~28–35 ms/image GPU steady-state (`test_model.py`); ~38–58 ms HTTP round-trip on 600–720 px images; ~275 ms CPU steady-state.
- **License Note:** HF card YAML lists `MIT`; embedded checkpoint metadata & Ultralytics runtime declare **`AGPL-3.0`**.

**Speaker Notes:**
Point out we verified compatibility without needing the third-party `sunsmarterjie/yolov12` git fork, and we did not compare advertised cross-dataset mAP numbers as if they used the same evaluation split.

---

## Slide 8 — Severity & Prioritization Methodology

**Content:**
- **Key Distinction:** *Confidence* (model certainty, `0–1`) is **NOT** *Severity* (damage category risk).
- **Category Weights (Prototype Rules):**
  - `D00` Longitudinal Crack → **Low** (`weight = 1`)
  - `D10` Transverse Crack → **Medium** (`weight = 2`)
  - `D20` Alligator Crack → **High** (`weight = 3`)
  - `D40` Pothole → **High** (`weight = 4`)
  - `Repair` Repaired Area → **Informational** (`weight = 0`)
- **Formula:** `score = min(100, round(sum(weight × confidence) × 25))`
- **Tiers:** `0` detections → **None** · Repair-only → **Informational** · Active damage: `0–30` **Low**, `31–65` **Medium**, `66–100` **High**
- **Disclaimer:** Preliminary visual-risk ranking heuristic — *not* a certified civil-engineering assessment.

**Speaker Notes:**
Walk through one concrete example: `rdd2022_japan_006266.jpg` has `D00` (`0.8192 × 1`) + `D10` (`0.7982 × 2`) = `2.4156 × 25` = `60.39` → rounded to **`60 / 100` (`Medium`)**.

---

## Slide 9 — Actual Implementation Screenshots & Sample Results

*(Insert screenshots captured from live app and `demo/sample_images/` + `demo/reference_outputs/`)*

| Sample Image | Detected Output | Score / Priority | Notes |
| --- | --- | --- | --- |
| `01_multi_damage_japan_006266.jpg` | `D00` (`81.9%`), `D10` (`79.8%`) | `60 / 100` · `Medium` | Clean dashcam multi-crack |
| `02_major_defect_alligator_japan_006265.jpg` | `D20` (`89.7%`), `D10` (`26.2%`) | `80 / 100` · `High` | Alligator cracking cluster |
| `03_clean_road_czech_000013.jpg` | `0` detections | `0 / 100` · `None` | Clean-road negative control |
| `bonus_pothole_d40_czech_000010.jpg` | `D10` (`74.8%`), `D40` (`55.0%`) | `92 / 100` · `High` | Dashcam `D40` pothole sample |
| `bonus_india_train_split_001884.jpg` | `D20` (`85.0%`) | `64 / 100` · `Medium` | Indian road (*RDD2022 train split*) |

- **Automated Verification:** **29/29** backend `pytest` tests passing; `tsc --noEmit` + `vite build` clean; **0** browser console errors across all 6 routes (desktop + `390×844` mobile).

**Speaker Notes:**
Clearly label these as *preliminary sample-image validation*, NOT a formal held-out mAP/precision/recall/F1 benchmark.

---

## Slide 10 — Conclusion, Limitations & Future Scope

**Content:**
- **Conclusion:** Delivered a fully functional, offline-capable end-to-end road damage detection & prioritization prototype (YOLOv12s + FastAPI + React + Hugeicons + Recharts + CSV export) with clean Git history.
- **Honest Limitations:**
  - Not production-ready or formally evaluated (no held-out mAP/F1 computed yet).
  - Dashcam perspective domain gap: macro close-up potholes (e.g., `pothole_kyiv_cc0.jpg`, `pothole_montreal_pd.jpg`) missed the main central crater.
  - `Repair` class not yet triggered on a real test photo (unit-tested only).
  - Priority score saturates at `100` and does not measure physical area or depth.
  - Session-only memory (no database persistence or user auth).
  - `AGPL-3.0` licensing applies to checkpoint metadata and Ultralytics runtime.
- **Future Scope:** Formal held-out benchmark evaluation (including Indian road test splits), video/dashcam stream processing, GPS geotagging + map view, persistent database storage, bounding-box area / depth estimation, and multi-scale/close-up fine-tuning.

---

## Likely Faculty Questions & Honest Answers

1. **"Did you train this YOLO model yourselves?"**
   *No — we evaluated three pretrained candidates in Phase 1 and selected `rezzzq/yolo12s-road-damage-rdd2022` because it ran locally without API keys and avoided the false-positive `pothole` boxes we observed in the YOLOv8s alternative.*
2. **"What is the model's accuracy / mAP / F1?"**
   *We intentionally do not report formal precision, recall, F1, or mAP because we did not run evaluation over a full labeled held-out benchmark dataset. Our validation consists of preliminary sample-image checks across 8 real road photos plus 29 automated backend tests.*
3. **"Why did the big pothole in `pothole_kyiv_cc0.jpg` not get a `D40` box?"**
   *RDD2022 consists mainly of forward-facing vehicle dashcam imagery where damage occupies a smaller portion of the lower lane. Close-up top-down craters fall outside that scale distribution, so the model caught the peripheral cracks (`D00`, `D10`, `D20`) but missed the central crater.*
4. **"How is severity different from confidence?"**
   *Confidence (`0–1`) is the detector's certainty that a box contains a class; severity (`Low`/`Medium`/`High`/`Informational`) is a rule-based category risk label assigned independently of confidence. For example, a `98%`-confidence longitudinal crack is still `Low` severity.*
5. **"Why does the `bonus_india_train_split_001884.jpg` note say 'train split'?"**
   *Because in `dronefreak/RDD2022`, Indian road images were found in the training shards rather than test shards. Since the model may have seen it during fine-tuning, we disclose that openly rather than claiming it as unseen generalization.*
6. **"Can it run without internet during grading?"**
   *Yes — model weights (18.97 MB), Python `.venv`, and `node_modules` are all local. Only Google Fonts falls back to system fonts offline.*
7. **"What happens if the laptop has no GPU?"**
   *`model_loader.py` automatically falls back to CPU (~275 ms/image steady-state) if CUDA initialization fails, or you can set `ROADVISION_DEVICE=cpu`.*
8. **"Why doesn't history persist after refreshing?"**
   *By design for this mini-project scope, inspection history lives in React session state (`InspectionContext`) with CSV export — no database or authentication was added.*
