# RoadVision 2.0 — Phase 6A: Dual-Domain Annotation, Leakage & Evaluation Protocol

**Phase:** 6A (Planning & Protocol Specification Only)
**Date:** 2026-12-23
**Companion documents:**
- [PHASE_6A_MODEL_IMPROVEMENT_STRATEGY.md](PHASE_6A_MODEL_IMPROVEMENT_STRATEGY.md)
- [PHASE_6A_DATASET_COMPARISON.md](PHASE_6A_DATASET_COMPARISON.md)

---

## 1. Two Primary Evaluation Domains & Reporting Slices

Results from distinct camera viewpoints **must never be collapsed into a single blended headline number** without separate per-domain breakdowns.

| Domain / Slice | Visual Characteristics | Examples | Primary Failure Risks |
| --- | --- | --- | --- |
| **Domain A — Forward-Facing Road Inspection** *(primary)* | Oblique windshield/hood/motorbike perspective (`0.8–2.0 m` camera height), distant horizon, motion blur, glare, vehicles/pedestrians/sidewalks, small foreshortened defects (`1–10%` of frame width) | RDD2022 Japan/Czech/India, BharatPotHole dashcam frames | Missed distant cracks; false positives on curbs, shadows, manhole covers, crosswalks, windshield reflections |
| **Domain B — Close-Up Road Inspection** *(primary)* | Steep downward or ground-level view (`0.5–1.5 m` from defect), single giant cavity or dense crack network spanning `25–80%` of frame width, coarse aggregate texture, debris/water visible | Mendeley Water-Filled & Dry Potholes, `pothole_kyiv_cc0.jpg`, `pothole_montreal_pd.jpg`, `pothole_potomac_ccbysa.jpg`, Passos et al. steep views | Missed giant craters (scale mismatch); overly broad false-positive `patching`/crack boxes over intact foreground asphalt |
| **Slice — Indian Roads** *(reported separately)* | Unpaved shoulders, faded/absent lane markings, dense mixed traffic, monsoon wear, irregular patched surfaces, variable lighting | RDD2022 India (held-out subset), video-disjoint BharatPotHole, verified local smartphone captures | Domain gap vs. clean Japanese/European asphalt; occlusion by auto-rickshaws/two-wheelers |
| **Slice — Water-Filled Potholes** *(reported separately)* | Standing water hiding crater floor, sky/tree specular reflections, muddy flat pools, damp dark rims | Mendeley Water-Filled subset, `pothole_potomac_ccbysa.jpg`, `pothole_kyiv_cc0.jpg` | Confusing craters with puddles/shadows; under-segmenting submerged rim boundary |

---

## 2. Unified Label Taxonomy

### Core 4 Classes (RoadVision 2.0 Mandatory Detection Schema)

| ID | Code | Canonical Name | Definition & Boundary Rule |
| :---: | :---: | --- | --- |
| `0` | `D00` | Longitudinal Crack | Linear crack running roughly parallel to the direction of travel (`≤ 45°` from lane axis). |
| `1` | `D10` | Transverse Crack | Linear crack running roughly perpendicular to the direction of travel (`> 45°` from lane axis). |
| `2` | `D20` | Alligator Crack | Interconnected fatigue cracking forming polygonal/block mesh patterns. |
| `3` | `D40` | Pothole | Bowl-shaped or irregular depression/cavity where pavement surface material is missing (dry, wet, debris-filled, or water-filled). |

### How Additional Classes Must Be Handled (No Forced Merging!)

| Source Class | Handling Rule | Rationale |
| --- | --- | --- |
| `Repair` *(RDD2022 / YOLOv12s ID 4)* | Keep as **optional Class `4` (`Repair`)** *or* exclude when evaluating 4-class datasets (`ignore_index` / separate head) | Semantically informational (not active failure); absent in most pothole-only datasets. |
| `patching` *(Road Damage DET)* | **Do NOT auto-merge into `Repair` without manual relabeling review** | Phase 5A.2/5C showed broad false-positive `patching` boxes over normal asphalt; semantic boundary between sealed crack repair and full asphalt patch varies across annotators. |
| `edge cracking` *(Road Damage DET)* | **Defer / keep separate** — do **not** map into `D00` | Edge cracking occurs specifically along unsupported pavement shoulders and carries distinct maintenance actions from wheel-path longitudinal cracks. |
| `rutting` *(Road Damage DET)* | **Defer / keep separate** — do **not** map into `D40` or `D20` | Permanent wheel-track depression lacks missing-asphalt cavity boundaries and is unreliable from monocular 2D RGB images without depth/stereo cues. |
| Unspecified `crack` *(e.g., Passos et al., Crack500)* | **Do NOT include in `D00`/`D10`/`D20` box training without re-classifying orientation** | Using unsubtyped cracks as `D00` destroys `D00`/`D10`/`D20` precision; retain only for **Phase 7 binary crack segmentation** or **pothole-only auxiliary sampling** (with missing crack classes masked!). |

---

## 3. Bounding-Box Annotation Guidelines

1. **Tightness:** Draw boxes tightly around visible defect pixels (`≤ 3–5 px` padding on high-res photos). Exclude unrelated intact asphalt strips.
2. **Water-filled potholes:** Annotate the **entire broken pavement rim enclosing the water pool**, *not* merely the dry collar, dark shadow, or bright sky reflection. **Do NOT label** flat puddles on intact asphalt with no broken rim/cavity as `D40` (mark puddles as hard negatives instead!).
3. **Large & irregular potholes:** Enclose the single contiguous cavity with **one box** rather than fragmenting it into multiple small boxes, unless clearly separated by intact asphalt (`≥ ~10%` of smaller cavity width).
4. **Alligator vs. linear cracks:** If intersecting cracks form closed polygons across an area, label **one `D20` box** covering the interconnected mesh — do **not** stack redundant `D00`/`D10` boxes inside the same `D20` region.
5. **Occlusion & truncation:** If a vehicle, pedestrian, or frame edge hides part of a defect, box only the **visible portion** if `≥ 25%` of the defect remains clearly identifiable; otherwise skip or flag `ambiguous` so noisy guesses do not corrupt training.
6. **Small / distant damage:** Ignore sub-pixel speckling or cracks whose shorter dimension / visible length is `< 12 px` at `640px` inference scale (consistent with RDD2022 practice).
7. **Hard negatives (critical for FP control):** Explicitly retain **clean road images**, **shadow stripes**, **manhole covers**, **crosswalks**, **tar-sealed strips**, **wet reflections**, and **speed breakers** with **empty label files** (`0` boxes) in both training and holdout test sets.
8. **QA workflow:** Sample-audit **at least 10%** of every external batch (and **100%** of the frozen holdout test set!) by overlaying annotations and flagging:
   - Shifted/oversized boxes (e.g., curb/guardrail boxes like `Japan_006266.txt` in Phase 1).
   - Wrong orientation (`D00` vs. `D10`).
   - Water puddle mistaken for `D40` or missed obvious central crater.
   - Conflicting labels adjudicated by a single senior reviewer log.

### Recommended Annotation Platform

| Tool | License | Hosting | Best Role for RoadVision |
| --- | --- | --- | --- |
| **CVAT Community** *(Recommended)* | **`MIT`** | Self-hosted Docker (100% local/private) | Dedicated CV labeling (bboxes, polygons, video-frame tracking, direct YOLO/COCO export, zero external data leakage) |
| **Label Studio Community** | **`Apache 2.0`** | Self-hosted (`pip` or Docker) | Alternative when avoiding Docker or combining image labels with metadata review |
| **Roboflow** | Proprietary SaaS | Cloud-first | Convenient quick exports, **but** avoid uploading restricted/private images or relying on default random/augmented splits |

---

## 4. Dataset Leakage Prevention Protocol

### Empirical Motivation (`bharatpothole-leakage` Evidence)
In the public BharatPotHole benchmark, an independent audit (`pathmanaban86/bharatpothole-leakage`) found **`40.4%` redundant files** (`86` exact duplicates + `2,769` export copies; only `1,333` unique frames among `4,196` positive images), **`38.8%` of test images** had a perceptual near-duplicate (`dH ≤ 4`) in train, and **`99.4%` of val/test frames** shared source videos with train. Random frame splitting severely inflates reported mAP!

### Mandatory 5-Step Anti-Leakage Pipeline (Phase 6B)
1. **Exact deduplication (`SHA-256`):** Hash every raw image; collapse identical bytes before splitting (log removed duplicates in `duplicates_report.json`).
2. **Perceptual near-duplicate clustering (`64-bit dHash` / `pHash`):**
   - Hamming distance **`dH ≤ 4`**: treat as near-duplicate (same cluster — **never** split across train/val/test; keep one canonical unaugmented copy).
   - Hamming distance **`5 ≤ dH ≤ 8`**: manually review sequential dashcam frames and place linked sequences in the **same `group_id`**.
3. **Source / video / route-group disjoint splitting:** Group images by `video_id`, camera run, capture date, or filename prefix (e.g., BharatPotHole **Protocol C**, Mendeley capture batches) and split by **`group_id`**, never by random image row. Target `70%` train / `15–20%` val / `10–15%` holdout test *(or freeze dedicated external sets entirely as holdout)*.
4. **Immutable frozen holdout test set:** Lock `datasets/splits/holdout_test_frozen/` with a read-only checksum manifest (`SHA-256` of the split file). **Never** inspect failure images one-by-one to tune hyper-parameters on test, **never** include holdout images in mosaic/augmentation/oversampling, and **never** use Roboflow pre-augmented `3×` exports without reverting to unaugmented originals.
5. **Strict provenance separation:** Any image already known to come from a baseline model's **training split** (e.g., `rdd2022_india_001884.jpg` for `YOLOv12s`) must be tagged `original_split=train` in `master_manifest.csv` and **excluded** from independent comparison claims.

---

## 5. Evaluation Metrics Framework

Models are evaluated on the **identical frozen holdout sets** at standardized inference parameters (`imgsz=640` for YOLO, native documented size for RF-DETR, FP16/BF16 noted explicitly). Every metric is measured **per domain and per slice**:

| Metric | Definition & Measurement | Primary Decision Role |
| --- | --- | --- |
| **Precision (`P`)** | `TP / (TP + FP)` at fixed evaluation threshold (and curve-swept) | Controls noisy alerts sent to municipal maintenance crews |
| **Recall (`R`)** | `TP / (TP + FN)` | Ensures serious hazards are not silently missed |
| **`mAP@50`** | Mean Average Precision at `IoU=0.50` across core 4 classes | Standard coarse-detection comparability metric |
| **`mAP@50-95`** | Mean AP averaged across `IoU=0.50:0.05:0.95` | Primary box-tightness & ranking metric |
| **F1-Score** | `2PR / (P + R)` at selected operating confidence threshold (tuned on **val**, evaluated on **test**!) | Single balanced thresholded score for deployment conf selection |
| **Pothole-Specific Recall (`R_D40`)** | Class `D40` recall specifically at deployed confidence threshold (`0.25` default + val-tuned F1 threshold) | **Top safety KPI** for large & water-filled potholes |
| **False Positives / Image (`FP/img`)** | Mean spurious boxes per image on **clean-road & hard-negative controls** | Guards against curb/glare/puddle hallucinations (like `Japan_006266` and `patching` FPs) |
| **Localization Quality (Mean IoU)** | Mean IoU on matched True Positives (`IoU ≥ 0.50`), plus **small (`<32²`) / medium (`32²–96²`) / large (`>96²`)** pothole recall | Verifies giant craters get *one tight box* rather than shifted corner fragments |
| **Inference Latency (`ms/img`)** | Cold first-image + steady-state median & p95 over `≥ 50` images on RTX 3050 (`batch=1`, with `torch.cuda.synchronize()`) | Verifies smooth interactive local UX (`target ≤ 100 ms/img` GPU) |
| **Peak GPU VRAM (`MB`)** | `torch.cuda.max_memory_allocated()` + `max_memory_reserved()` during steady-state inference | Confirms safe fit inside `4 GB` RTX 3050 Laptop GPU with FastAPI overhead |

### Required Reporting Matrix Template (Fill in Phase 6C/6D — NO Blanks Faked)

| Model | License | Eval Slice | `P` | `R` | `F1` | `mAP@50` | `mAP@50-95` | `R_D40` | `FP/img` (neg.) | Mean IoU (TP) | Lat. p50/p95 (`ms`) | Peak VRAM (`MB`) |
| --- | --- | --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `YOLOv12s` *(baseline)* | `AGPL-3.0`* | Domain A (Dashcam) | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD |
| `YOLOv12s` *(baseline)* | `AGPL-3.0`* | Domain B (Close-Up) | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD |
| `YOLOv12s` *(baseline)* | `AGPL-3.0`* | Slice: India | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD |
| `YOLOv12s` *(baseline)* | `AGPL-3.0`* | Slice: Water-Filled | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD |
| `YOLO11s` *(fine-tuned)* | `AGPL-3.0` | *(same 4 rows)* | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD |
| `YOLO26s` *(fine-tuned)* | `AGPL-3.0` | *(same 4 rows)* | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD |
| `RF-DETR-S` *(fine-tuned)* | `Apache 2.0` | *(same 4 rows)* | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD |

*\*HF model card YAML declares `MIT`; embedded `.pt` checkpoint metadata and Ultralytics runtime declare `AGPL-3.0`.*

---

## 6. Model Selection Decision Rubric (Phase 6E)

A candidate may replace `YOLOv12s` as RoadVision's default local detector **only if ALL gates pass** on the frozen holdout sets (thresholds tuned strictly on `val`):

1. **No Domain A Regression:** Domain A `mAP@50-95` and `F1` must be **≥ baseline `YOLOv12s` − 0.01** (ideally strictly better).
2. **Meaningful Domain B & Water-Filled Gain:** Close-up & water-filled pothole recall (`R_D40`) and Mean IoU must show a **clear, statistically meaningful improvement** over baseline `YOLOv12s` across `≥ 50` held-out water-filled/close-up pothole images (not just 1–3 photos!).
3. **Indian Road Reliability:** Slice `India` `R_D40` and overall `F1` must match or exceed baseline `YOLOv12s`.
4. **False-Positive Guardrail:** Clean-road / hard-negative `FP/img` must remain **≤ 0.15** (or ≤ baseline `YOLOv12s` + 0.05) — specifically checking wet puddles, curbs, shadows, and intact foreground asphalt.
5. **Local RTX 3050 Real-Time Constraint:** Steady-state p95 GPU latency **≤ 120 ms/img** and peak inference VRAM **≤ 2,000 MB** (`batch=1`, leaving headroom for Windows + FastAPI).
6. **Tie-Breaker Preference:** Between comparable models, prefer:
   1. Permissive **`Apache 2.0`** license (e.g., `RF-DETR-S` / `RT-DETR`) if future non-academic distribution is planned.
   2. Lower latency / NMS-free simplicity (`YOLO26s` E2E) for local deployment.
   3. Single unified model over dual specialist routing.

> **Disclaimer:** Even after passing Phase 6E, RoadVision's confidence scores and rule-based `0–100` priority score remain **visual decision-support indicators**, not certified structural engineering measurements (which require stereo/LiDAR depth, sub-base testing, and civil-engineer sign-off).
