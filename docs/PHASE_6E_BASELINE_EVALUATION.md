# RoadVision — Phase 6E: Frozen YOLOv12s Baseline Evaluation Methodology

**Date:** 2026-12-24
**Base Git Checkpoint:** `5b169c8` (preserved untouched)
**Phase Scope:** Read-only Day-0 baseline evaluation against `datasets/roadvision_v2/frozen/holdout_test/` (`holdout_test_v1`). Zero model training, zero threshold tuning against holdout, zero production code changes.
**Companion results document:** [PHASE_6E_BASELINE_RESULTS.md](PHASE_6E_BASELINE_RESULTS.md)

---

## 1. Preflight Verification

| Check | Result |
| --- | --- |
| Base repository & production code | Clean (`backend/`, `frontend/`, `.venv/`, SQLite DB, severity engine, and Caledon Green theme untouched) |
| Model checkpoint path | `backend/model_verification/weights/yolo12s_RDD2022_best.pt` |
| Model checkpoint size & SHA-256 | `18,966,618` B · `ccf91e3199d81ee761f4a3a012da752939c9d72e9b1eaa242e508db3163270a0` |
| Loaded checkpoint class map (`model.names`) | `{0: 'D00', 1: 'D10', 2: 'D20', 3: 'D40', 4: 'Repair'}` |
| Runtime software | Python `3.11.18` · PyTorch `2.11.0+cu128` · Ultralytics `8.4.251` |
| Hardware | `NVIDIA GeForce RTX 3050 Laptop GPU` (`4,095.5 MiB` total VRAM, CUDA active) |
| Frozen holdout integrity (`checksums.sha256`) | **`6,515` files verified, `0` mismatches** · digest `db54697f47544d31df73f40fabb768e883b53d1a2dbc90ef5b323b3f3661524e` |
| Holdout size | `3,256` images (`3,156` Domain A + `100` Domain B) |

---

## 2. Evaluation Protocol & Inference Settings

Implemented in the isolated harness [evaluate_baseline.py](file:///c:/Users/muzam/Desktop/RoadVision/tools/evaluation/evaluate_baseline.py):

- **Exact production settings:** `batch_size=1`, `imgsz=640`, `iou_nms=0.45`, `device="cuda:0"`.
- **Single raw pass (`conf=0.001`):** Stores every raw detection box (`>= 0.001`, including class `4: Repair`) under gitignored `outputs/evaluations/phase_6e_yolo12s/raw/`.
  - **Operating-point metrics (`P`, `R`, `F1`, `Mean IoU`, `FP/img`, size buckets):** Strictly filtered at production default **`conf >= 0.25`** with greedy class-aware IoU matching at **`IoU >= 0.50`**.
  - **Average Precision (`mAP@50`, `mAP@50-95`):** Exact 101-point COCO-interpolated AP across `IoU = 0.50:0.05:0.95` using `conf >= 0.001` and **`iou_nms=0.45`** *(explicitly documented: standard Ultralytics `val` defaults to `iou_nms=0.70`, so keeping `0.45` preserves exact parity with deployed FastAPI inference)*.
  - **NMS parity check:** Verified on `rdd2022_czech_Czech_000010`: direct `conf=0.25` returned `2` boxes and `conf=0.001` filtered `>= 0.25` returned `2` boxes.
- **Extra class `4: Repair`:** Because core-4 ground truth contains only `0=D00`, `1=D10`, `2=D20`, `3=D40`, any emitted `Repair` boxes are counted and reported separately rather than distorting core-4 FP/FN counts.
- **Timing & VRAM protocol:** `5` warm-up images per domain excluded from steady-state measurements; `torch.cuda.synchronize()` around every `model.predict()` call; `torch.cuda.reset_peak_memory_stats()` prior to each domain loop.

---

## 3. Domain Separation & Unsupported-Metric Safeguards

1. **Domain A (`domain_a_forward_facing`, `3,156` RDD2022 images):** Core-4 classes (`D00`, `D10`, `D20`, `D40`) are annotated across `422` Czech, `1,155` India, and `1,579` Japan images (including `1,390` clean-road negatives). **CRITICAL:** `rezzzq/yolo12s-road-damage-rdd2022` was trained on RDD2022 `train/` — therefore **Domain A metrics reflect POTENTIAL TRAINING OVERLAP and MUST NOT be reported as independent generalization.**
2. **Domain B (`domain_b_closeup`, `100` Mendeley WFP UK images):** Ground truth contains **`D40` (Pothole) ONLY** (`156` boxes, `0` clean-road negatives, `0` crack annotations).
   - **Supported metrics:** `D40` `P`, `R`, `F1`, `AP@50`, `AP@50-95`, `Mean IoU`, and size-bucket recall.
   - **Unsupported metrics (NOT fabricated):** `D00`/`D10`/`D20` P/R/F1/mAP (`N/A` — no crack GT), clean-road `FP/img` (`N/A` — `0` negative images), and water-filled-specific recall (`N/A` — source lacks water/dry labels). Predicted `D00`/`D10`/`D20`/`Repair` boxes are reported separately as **unscored cross-class predictions**.
3. **Six historical Phase 1/5 fixtures:** Evaluated individually and excluded in side-by-side `excl_hist` sensitivity tables (`Domain A: 3,151`, `Domain B: 99`).

---

## 4. Reproducible Command & Output Location

```powershell
.\.venv\Scripts\python.exe -m tools.evaluation.evaluate_baseline
```

All generated outputs are stored under the gitignored directory `outputs/evaluations/phase_6e_yolo12s/`:
- `baseline_metrics.json` — complete structured metrics, runtime, VRAM, checkpoint & dataset digests
- `raw/domain_a_predictions_raw.jsonl` — `3,156` rows (all raw detections `conf >= 0.001`)
- `raw/domain_b_predictions_raw.jsonl` — `100` rows (all raw detections `conf >= 0.001`)
- `visuals/*.jpg` — `8` annotated contact sheets (`Green=GT`, `Red=Pred >= 0.25`, `Amber=Repair`)
