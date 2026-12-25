# RoadVision — Phase 6E: Frozen YOLOv12s Baseline Results (Day-0)

**Date:** 2026-12-24
**Model:** `rezzzq/yolo12s-road-damage-rdd2022` (`yolo12s_RDD2022_best.pt`, SHA-256 `ccf91e3199d81ee761f4a3a012da752939c9d72e9b1eaa242e508db3163270a0`)
**Holdout:** `holdout_test_v1` (`3,256` images; `6,515` files verified, `0` mismatches)
**Settings:** `batch=1`, `imgsz=640`, `iou_nms=0.45`, operating `conf=0.25` (AP curves at `conf=0.001`, `iou_nms=0.45`, match `IoU=0.50`)

> **READ FIRST — Domain A Overlap Warning:** `rezzzq/yolo12s-road-damage-rdd2022` was trained on RDD2022 `train/`. Its extraordinarily high Domain A numbers (`97.8% mAP@50`, `0.869` TP IoU) **reflect likely training-split overlap/memorization**, NOT independent generalization. By contrast, **Domain B (`n=100` UK close-up images)** is an external unseen dataset where `D40` pothole recall drops sharply to **`33.3%`**.

---

## 1. Domain A Results — Forward-Facing RDD2022 *(POTENTIAL TRAINING OVERLAP)*

### All `3,156` Images (incl. `1,390` clean negatives)

| Class | GT | Pred (`≥0.25`) | TP | FP | FN | Precision | Recall | F1 | Mean IoU (TP) | AP@50 | AP@50-95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `D00` Longitudinal | `975` | `1,009` | `948` | `61` | `27` | `0.9395` | `0.9723` | `0.9556` | `0.8559` | `0.9803` | `0.7046` |
| `D10` Transverse | `671` | `692` | `646` | `46` | `25` | `0.9335` | `0.9627` | `0.9479` | `0.8558` | `0.9818` | `0.7029` |
| `D20` Alligator | `1,229` | `1,253` | `1,214` | `39` | `15` | `0.9689` | `0.9878` | `0.9782` | `0.9023` | `0.9886` | `0.8192` |
| `D40` Pothole | `757` | `764` | `708` | `56` | `49` | `0.9267` | `0.9353` | `0.9310` | `0.8428` | `0.9615` | `0.6613` |
| **Micro / Macro** | **`3,632`** | **`3,718`** | **`3,516`** | **`202`** | **`116`** | **`0.9457`** | **`0.9681`** | **`0.9567`** | **`0.8693`** | **`0.9780` (mAP)** | **`0.7220` (mAP)** |

- **Clean negative controls (`1,390` images):** `33` images with FP (`34` boxes) → **`0.0245 FP/img`**.
- **`Repair` (class `4`) emitted:** `0` boxes.
- **Cross-class confusion (`IoU ≥ 0.50`):** `D20→D00: 2`, `D20→D10: 2`, `D20→D40: 1`.
- **Excluding `5` historical RDD2022 fixtures (`3,151` images):** Virtually identical — Micro `P=0.9458`, `R=0.9680`, `F1=0.9568`, `mAP@50=0.9780`, `mAP@50-95=0.7218`, `FP/img=0.0245`.

### Domain A Country Slices *(POTENTIAL TRAINING OVERLAP)*

| Slice | Images | Clean Imgs | FP/img (neg.) | Micro P | Micro R | Micro F1 | `D40` Recall | `mAP@50` | `mAP@50-95` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **India** | `1,155` | `736` | `0.0231` (`17/736`) | `0.9261` | `0.9488` | `0.9373` | **`0.9117`** (`351/385`) | `0.9732` | `0.7077` |
| **Japan** | `1,579` | `386` | `0.0363` (`14/386`) | `0.9526` | `0.9753` | `0.9638` | `0.9679` (`332/343`) | `0.9829` | `0.7318` |
| **Czech** | `422` | `268` | `0.0112` (`3/268`) | `0.9476` | `0.9656` | `0.9565` | `0.8621` (`25/29`) | `0.9739` | `0.7069` |

### Domain A `D40` Pothole Recall by Scale (at `640 px`)
- `small (< 32²)`: `128 / 152` (**`0.8421`**) — India `57/70 (0.8143)`, Japan `62/69 (0.8986)`, Czech `9/13 (0.6923)`
- `medium (32²–96²)`: `474 / 496` (**`0.9556`**)
- `large (> 96²)`: `106 / 109` (**`0.9725`**)

---

## 2. Domain B Results — Close-Up UK Potholes *(External Unseen Domain, `D40` GT Only)*

| Evaluation Subset | Images | `D40` GT | Pred (`≥0.25`) | TP | FP | FN | Precision | Recall | F1 | Mean IoU (TP) | `AP@50` | `AP@50-95` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **All Domain B (`n=100`)** | `100` | `156` | `77` | `52` | `25` | **`104`** | **`0.6753`** | **`0.3333`** | **`0.4464`** | **`0.7797`** | **`0.4014`** | **`0.2051`** |
| **Excl. `wfp_Pothole-237` (`n=99`)** | `99` | `155` | `76` | `51` | `25` | `104` | `0.6711` | `0.3290` | `0.4416` | `0.7844` | `0.3982` | `0.2060` |

- **`D00`, `D10`, `D20` P/R/F1/mAP:** **`N/A`** (not annotated in Domain B ground truth).
- **Unscored cross-class predictions emitted at `conf ≥ 0.25`:** **`D00: 16`**, **`D10: 4`**, **`D20: 27`** (`47` crack boxes total), **`Repair: 1`** box.
- **Clean-negative `FP/img`:** **`N/A`** (`0` clean-negative images in Domain B).
- **Water-filled-specific recall:** **`N/A`** (Mendeley source lacks water/dry labels).

### Domain B `D40` Recall by Scale (at `640 px`, `n=100`)
- `small (< 32²)`: `2 / 7` (**`0.2857`**)
- `medium (32²–96²)`: `16 / 43` (**`0.3721`**)
- `large (> 96²)`: **`34 / 106` (`0.3208`)** — **misses 2 out of every 3 large close-up potholes!**

### Domain B Descriptive Threshold Profile *(NOT tuned on holdout — diagnostic only)*

| `conf` Threshold | TP | FP | FN | Precision | Recall | F1 | Mean IoU (TP) |
| :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `0.05` | `70` | `58` | `86` | `0.5469` | `0.4487` | `0.4930` | `0.7682` |
| `0.10` | `65` | `41` | `91` | `0.6132` | `0.4167` | `0.4962` | `0.7747` |
| `0.25` *(deployed)* | `52` | `25` | `104` | `0.6753` | `0.3333` | `0.4464` | `0.7797` |
| `0.50` | `40` | `21` | `116` | `0.6557` | `0.2564` | `0.3687` | `0.7881` |

*Key takeaway: Even lowering confidence to `0.05` still misses **`86 / 156` (`55.1%`)** close-up potholes — confirming the failure is a true **domain/training-data gap**, not threshold filtering!*

---

## 3. Six Historical Benchmark Fixtures (Separated from Other Holdout Samples)

| Historical Fixture | Dataset Record | Domain | GT Classes | YOLOv12s Preds (`conf ≥ 0.25`) |
| --- | --- | --- | --- | --- |
| `rdd2022_czech_000010.jpg` | `rdd2022_czech_Czech_000010` | Domain A | `D40`, `D10` | `D10:0.748`, `D40:0.550` |
| `rdd2022_czech_000013.jpg` | `rdd2022_czech_Czech_000013` | Domain A | *(clean)* | *(none)* |
| `rdd2022_india_001884.jpg` | `rdd2022_india_India_001884` | Domain A | `D20` | `D20:0.850` |
| `rdd2022_japan_006265.jpg` | `rdd2022_japan_Japan_006265` | Domain A | `D20` | `D20:0.897`, `D10:0.262` |
| `rdd2022_japan_006266.jpg` | `rdd2022_japan_Japan_006266` | Domain A | `D10`, `D00` | `D00:0.819`, `D10:0.798` |
| `pothole_montreal_pd.jpg` | `wfp_Pothole-237` | Domain B | `D40` | `D40:0.297` *(shifted/smaller crop box)* |

---

## 4. Runtime & GPU Memory (`RTX 3050 Laptop GPU`, `4,095.5 MiB`, `batch=1`)

| Domain | Images | First Post-Warmup | Mean | Median (`p50`) | `p95` | Max | Wall Time | Peak Alloc VRAM | Peak Reserved VRAM |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Domain A** | `3,156` | `23.21 ms` | `29.39 ms` | **`24.12 ms`** | **`29.25 ms`** | `13,811.56 ms`* | `92.77 s` | `109.52 MiB` | `148.00 MiB` |
| **Domain B** | `100` | `25.08 ms` | `29.23 ms` | **`23.96 ms`** | `89.48 ms` | `119.72 ms` | `2.92 s` | `109.49 MiB` | `134.00 MiB` |

*\*Single transient OS/CUDA scheduling spike during the 3,156-image run; median and p95 stayed firmly under `30 ms`.*

---

## 5. Visual Error-Analysis Observations (`outputs/evaluations/phase_6e_yolo12s/visuals/`)

All `8` contact sheets were generated and visually inspected:
- **`domain_b_missed_potholes.jpg` (`n=9`):** Severe close-up failures — giant sky-reflecting water-filled potholes (`wfp_Pothole-044`, `012`), long shallow potholes (`002`, `031`, `068`), large dry crater (`076`, only a tiny top-left corner hit), and **`wfp_Pothole-050`**, where the entire water-filled reflective crater was misclassified as **`D20 0.85` (Alligator Crack)** instead of `D40`.
- **`domain_b_unscored_cracks.jpg` (`n=9`):** Shows why Domain B crack predictions cannot simply be ignored in production — `D20` boxes (`0.63–0.89`) repeatedly swallow entire close-up potholes and surrounding alligator-textured asphalt (`wfp_Pothole-039`, `050`, `166`, `217`, `238`, `243`).
- **`domain_b_detected_potholes.jpg` (`n=9`):** When detected (`33.3%`), boxes on medium/distinct potholes (`Pothole-011`, `028`, `036`, `039`) align reasonably (`Mean IoU 0.780`), though multi-pothole frames (`Pothole-096`, `186`, `217`, `269`) miss adjacent craters.
- **`domain_a_good_detections.jpg` (`n=9`) & `historical_6_fixtures.jpg` (`n=6`):** Pixel-tight GT/Pred alignment across Czech/Japan/India (`Mean IoU 0.869`), consistent with likely training overlap.
- **`domain_a_false_positives_negatives.jpg` (`n=9`):** Several high-confidence "clean-road FPs" (`India_000133` `D20 0.81`, `India_008450` `D20 0.75`, `India_002825` `D20 0.69`, `India_005686` `D00 0.66`, `Japan_002569` `D10 0.76`) are dark shadows, unmarked cracks, or unannotated surface wear in RDD2022.
- **`domain_a_missed_potholes.jpg` (`n=9`) & `domain_a_crack_confusion.jpg` (`n=9`):** Missed Domain A potholes are mostly small/distant, partially occluded, or merged into `D20` boxes (`India_001037`, `Japan_002636`).

---

## 6. Day-0 Baseline Takeaways for RoadVision 2.0 Training (Next Phase)

1. **Concrete target to beat:** **Domain B `D40` `Recall = 0.3333` (`AP@50 = 0.4014`, `AP@50-95 = 0.2051`, `Mean IoU = 0.7797`)** — every future fine-tuned candidate (`YOLO11s`, `YOLO26s`, `RF-DETR-S`) can be evaluated against this exact frozen `holdout_test_v1` benchmark using identical commands!
2. **Domain A caution:** Do **not** compare a newly trained RoadVision 2.0 model's Domain A score naively against `YOLOv12s`'s overlapping `97.8% mAP@50`; newly trained models will be genuinely unseen on `holdout_test_v1` Domain A (lower raw numbers than memorized `YOLOv12s` would be completely expected and *more honest*!).
3. **Remaining limitations:** Small Domain B holdout (`n=100`, `156` potholes), `0` negative close-up controls, no water-filled/dry tags, and `BharatPotHole` still `BLOCKED`.
