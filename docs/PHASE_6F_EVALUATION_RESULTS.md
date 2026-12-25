# RoadVision — Phase 6F: Candidate Evaluation & One-Time Frozen Holdout Results

**Date:** 2026-12-25  
**Candidate Run:** `yolo11s_full_b3_e30` (Option C: full Domain A + `3×` Domain B oversampling, 30 epochs, `amp=True`)  
**Frozen Baseline Reference:** [PHASE_6E_BASELINE_RESULTS.md](PHASE_6E_BASELINE_RESULTS.md) (`rezzzq/yolo12s-road-damage-rdd2022`)  
**Evaluation Protocol:** Exact Phase 6E math (`tools/evaluation/evaluate_baseline.py`), `batch=1`, `imgsz=640`, `iou_nms=0.45`, operating `conf=0.25` (AP curves from `conf=0.001`, 101-point COCO interpolation, match `IoU=0.50`, `cuda:0` RTX 3050 Laptop GPU).

> **Zero-Leakage Guarantee:** Step 1 evaluated **only** `splits/validation/` (`3,156` Domain A + `99` Domain B) and locked `best.pt` + `conf=0.25`. Step 2 unlocked `datasets/roadvision_v2/frozen/holdout_test/` **exactly once** with no threshold tuning or checkpoint selection on holdout. Both pre-eval and post-eval SHA-256 verification passed **`6,515 / 6,515` files, `0` mismatches**.

---

## 1. Weight Provenance & Training Integrity

| Attribute | Verified Value |
| --- | --- |
| **Init Weights (COCO-only)** | `experiments/phase_6f/pretrained/yolo11s.pt` (`nc=80`, `coco.yaml`, **zero RDD2022 pretraining**) |
| **Init Weights SHA-256** | `85a76fe86dd8afe384648546b56a7a78580c7cb7b404fc595f97969322d502d5` |
| **Final Checkpoint (`best.pt`)** | `experiments/phase_6f/runs/yolo11s_full_b3_e30/weights/best.pt` (`19,151,130` B, **`nc=4`**: `{0: D00, 1: D10, 2: D20, 3: D40}`) |
| **`best.pt` SHA-256** | `b2e867582c85033b7b90700b7c74c051c1896402e598c38a6a2cb5b460fc40ef` *(matched)* |
| **Baseline Checkpoint (`YOLOv12s`)** | `backend/model_verification/weights/yolo12s_RDD2022_best.pt` (`18,966,618` B, `nc=5` incl. `Repair`), SHA-256 `ccf91e31...3270a0` *(untouched)* |
| **Hyperparameters** | `30` epochs · `batch=4` · `imgsz=640` · `lr0=0.01` · `optimizer=auto` · `seed=42` · `amp=True` · `mosaic=0.8` · `close_mosaic=5` |
| **Best Epoch (`results.csv`)** | **Epoch 30/30** (`P=0.57401`, `R=0.49542`, monitor `mAP@50=0.52993`, `mAP@50-95=0.28965`) |
| **Loss Integrity & Training Cost** | `nan_detected: false`, `csv_nan_hits: []` · Wall time `13,631.82 s` (`3.79 h`, `454.39 s/ep`) · Peak VRAM `1,163.12 MiB` alloc / `1,542.0 MiB` reserved |
| **Software Stack** | Python `3.11.18` · PyTorch `2.11.0+cu128` · Ultralytics `8.4.251` · NVIDIA GeForce RTX 3050 Laptop GPU (`4,095.5 MiB`) |
| **Holdout Checksum Manifest** | `checksums.sha256` SHA-256 `db54697f47544d31df73f40fabb768e883b53d1a2dbc90ef5b323b3f3661524e` (`6,515` files, `0` mismatches pre & post) |

*(Saved JSON/JSONL artifacts live under gitignored `experiments/phase_6f/evaluations/yolo11s_full_b3_e30_val/` and `yolo11s_full_b3_e30_holdout/`.)*

---

## 2. Step 1 — Full Validation Results (`splits/validation/`, `conf=0.25`)

### Validation Summary
- **Domain A (`3,156` imgs, `1,308` clean negatives):** Micro `P=0.7064`, `R=0.3372`, `F1=0.4565`, `Mean IoU=0.7437`, **`mAP@50=0.4657`**, **`mAP@50-95=0.1895`**. Clean-negative **`FP/img=0.0459`** (`60` boxes across `58/1,308` imgs; **`95.57%`** clean images with `0` FP). Latency `p50=20.15 ms`, `p95=32.01 ms`.
- **Domain A Per-Class (val):** `D00` (`AP@50=0.3984`), `D10` (`AP@50=0.3861`), `D20` (`AP@50=0.6047`), `D40` (`AP@50=0.4736`).
- **Domain A Per-Country (val):** Czech `n=425` (`mAP@50=0.3231`, `FP/img=0.0664`, `93.75%` clean zero-FP) · India `n=1,156` (`mAP@50=0.3310`, `D20 AP@50=0.6004`, `D40 AP@50=0.4258`, `FP/img=0.0443`, `95.57%` zero-FP) · Japan `n=1,575` (`mAP@50=0.5047`, `FP/img=0.0352`, `96.73%` zero-FP).
- **Domain B (`99` imgs, `170` `D40` GT):** `TP=143`, `FP=23`, `FN=27`, **`P=0.8614`**, **`R=0.8412`**, **`F1=0.8512`**, `Mean IoU=0.8492`, **`AP@50=0.8890`**, **`AP@50-95=0.6057`**. Scale recall: `small 3/4 (75.0%)`, `medium 44/53 (83.0%)`, **`large 96/113 (84.96%)`**. Unscored crack emissions: **`0`** (`{}`). Latency `p50=21.42 ms`, `p95=85.46 ms`.

### Validation-Only Confidence Threshold Diagnostic *(Read-Only — Holdout Untouched)*

| `conf` | Dom A Micro `P` | Dom A Micro `R` | Dom A `F1` | Dom A Clean `FP/img` | Dom B `D40 P` | Dom B `D40 R` | Dom B `D40 F1` | Dom B `TP / FP / FN` |
| :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| `0.15` | `0.5802` | `0.4472` | `0.5051` | `0.1093` | `0.7853` | `0.8824` | `0.8310` | `150 / 41 / 20` |
| `0.20` | `0.6457` | `0.3867` | `0.4837` | `0.0749` | `0.8268` | `0.8706` | `0.8481` | `148 / 31 / 22` |
| **`0.25`** *(locked)* | **`0.7064`** | **`0.3372`** | **`0.4565`** | **`0.0459`** | **`0.8614`** | **`0.8412`** | **`0.8512`** | **`143 / 23 / 27`** |
| `0.30` | `0.7390` | `0.2900` | `0.4166` | `0.0313` | `0.8742` | `0.8176` | `0.8450` | `139 / 20 / 31` |
| `0.35` | `0.7750` | `0.2473` | `0.3750` | `0.0245` | `0.8766` | `0.7941` | `0.8333` | `135 / 19 / 35` |

*Decision:* **`conf=0.25`** hits the peak Domain B `F1` (`0.8512`) and maintains clean Domain A negative specificity (`0.0459 FP/img`). Locked identically to Phase 6E (`conf=0.25, iou=0.45, imgsz=640`).

---

## 3. Step 2 — One-Time Frozen Holdout Comparison (`holdout_test_v1`)

### A. Domain B — Unseen Close-Up UK Potholes (`n=100`, `156` GT `D40` — True Apples-to-Apples)

| Metric | Phase 6E Baseline (`YOLOv12s`, `nc=5`) | Phase 6F Candidate (`YOLO11s`, `nc=4`) | Delta |
| --- | ---: | ---: | ---: |
| **TP / FP / FN (`conf=0.25`)** | `52 / 25 / 104` | **`131 / 26 / 25`** | `+79 TP / +1 FP / -79 FN` |
| **Precision (`conf=0.25`)** | `0.6753` (`67.53%`) | **`0.8344` (`83.44%`)** | **`+15.91 pp`** |
| **Recall (`conf=0.25`)** | `0.3333` (`33.33%`) | **`0.8397` (`83.97%`)** | **`+50.64 pp`** (`2.52×`) |
| **F1 (`conf=0.25`)** | `0.4464` (`44.64%`) | **`0.8371` (`83.71%`)** | **`+39.07 pp`** |
| **Mean IoU (TP)** | `0.7797` | **`0.8335`** | **`+0.0538`** |
| **`AP@50`** | `0.4014` (`40.14%`) | **`0.9071` (`90.71%`)** | **`+50.57 pp`** (`2.26×`) |
| **`AP@50-95`** | `0.2051` (`20.51%`) | **`0.6012` (`60.12%`)** | **`+39.61 pp`** (`2.93×`) |
| **Small (`<32²`) `D40` Recall** | `0.2857` (`2/7`) | **`0.8571` (`6/7`)** | `+57.14 pp` |
| **Medium (`32²–96²`) `D40` Recall** | `0.3721` (`16/43`) | **`0.6977` (`30/43`)** | `+32.56 pp` |
| **Large (`>96²`) `D40` Recall** | `0.3208` (`34/106`) | **`0.8962` (`95/106`)** | **`+57.54 pp`** (`2.79×`) |
| **Unscored Crack / Repair Emissions** | `47` crack + `1` `Repair` (`D00:16, D10:4, D20:27`) | **`2` (`D20:2`, `0 Repair`)** | **`-95.8%`** |
| **Latency `p50` / `p95` (`batch=1`)** | `23.96 ms` / `89.48 ms` | **`21.12 ms` / `80.88 ms`** | **`-2.84 ms` p50** |
| **Peak VRAM (alloc / reserved)** | `109.49` / `134.00 MiB` | `110.43` / `132.00 MiB` | `+0.94` / `-2.00 MiB` |

### B. Domain A — Forward-Facing RDD2022 (`n=3,156`, `1,390` Clean Negatives)

> **Critical Methodological Footnote:** `YOLOv12s` was trained on RDD2022 `train/`, so its Domain A scores (`97.80% mAP@50`) **reflect likely training-split overlap/memorization**, NOT independent generalization. By contrast, `YOLO11s` Option C is a **strictly zero-leakage holdout score** after only 30 epochs from COCO-only initialization (`val/cls_loss` was still falling steeply at Epoch 30). Raw Domain A metrics are therefore **not** an apples-to-apples generalization comparison.

| Metric / Slice | Phase 6E `YOLOv12s` *(likely train overlap!)* | Phase 6F `YOLO11s` *(zero-leakage, 30 ep)* | Note |
| --- | ---: | ---: | --- |
| **Overall Micro `P` / `R` / `F1`** | `0.9457` / `0.9681` / `0.9567` | `0.7123` / `0.3483` / `0.4678` | `TP=1,265, FP=511, FN=2,367` |
| **Overall Mean IoU (TP)** | `0.8693` | `0.7456` | — |
| **Overall `mAP@50` / `mAP@50-95`** | `0.9780` / `0.7220` | **`0.4808` / `0.1990`** | Still improving steeply at Ep 30 |
| **Clean-Neg `FP/img` (`n=1,390`)** | `0.0245` (`34` boxes / `33` imgs) | **`0.0475`** (`66` boxes / `63` imgs) | **`95.47%`** (`1,327/1,390`) clean zero-FP |
| **Latency `p50` / `p95` (`batch=1`)** | `24.12 ms` / `29.25 ms` | **`19.52 ms` / `30.46 ms`** | **`-4.60 ms` p50** (`66.57 s` total) |
| **Peak VRAM (alloc / reserved)** | `109.52` / `148.00 MiB` | `110.21` / `132.00 MiB` | Nearly identical footprint |

#### Domain A Per-Class Breakdown (`YOLO11s` Option C, Holdout `conf=0.25`)

| Class | GT | Pred (`≥0.25`) | TP / FP / FN | Precision | Recall | F1 | Mean IoU | `AP@50` | `AP@50-95` | `YOLOv12s` `AP@50` *(overlap)* |
| --- | ---: | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `D00` Longitudinal | `975` | `385` | `249 / 136 / 726` | `0.6468` | `0.2554` | `0.3662` | `0.7270` | `0.4066` | `0.1607` | `0.9803` |
| `D10` Transverse | `671` | `199` | `130 / 69 / 541` | `0.6533` | `0.1937` | `0.2989` | `0.7172` | `0.3971` | `0.1441` | `0.9818` |
| `D20` Alligator | `1,229` | `793` | `605 / 188 / 624` | `0.7629` | `0.4923` | `0.5984` | `0.7660` | `0.6352` | `0.2995` | `0.9886` |
| `D40` Pothole | `757` | `399` | `281 / 118 / 476` | `0.7043` | `0.3712` | `0.4862` | `0.7316` | `0.4842` | `0.1916` | `0.9615` |

#### Domain A Per-Country Slices (`YOLO11s` Option C, Holdout `conf=0.25`)

| Country | Images | Clean Imgs | `FP/img` (`%` zero-FP) | Micro `P` | Micro `R` | Micro `F1` | `D40` Recall | `mAP@50` | `mAP@50-95` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Czech** | `422` | `268` | `0.0373` (`96.27%`) | `0.6235` | `0.2023` | `0.3055` | `0.0690` (`2/29`) | `0.3392` | `0.1215` |
| **India** | `1,155` | `736` | `0.0380` (`96.20%`) | `0.6623` | `0.2817` | `0.3953` | `0.2961` (`114/385`) | `0.3032` | `0.1251` |
| **Japan** | `1,579` | `386` | `0.0725` (`93.52%`) | `0.7326` | `0.3879` | `0.5073` | `0.4810` (`165/343`) | `0.5298` | `0.2268` |

*Domain A `D40` scale recall (`YOLO11s`, holdout):* `small 56/152 (36.84%)`, `medium 193/496 (38.91%)`, `large 32/109 (29.36%)`.  
*Cross-class confusion (`IoU≥0.50`):* `D20→D00: 9`, `D00→D20: 6`, `D10→D00: 2`, `D00→D40: 2`, `D20→D10: 2`, `D00→D10: 2`, `D10→D20: 1`. `Repair` emitted: `0`.

---

## 4. Six Historical Benchmark Fixtures (Holdout Comparison)

| Historical Fixture | Domain | GT Classes | `YOLOv12s` (`conf ≥ 0.25`) | `YOLO11s` Option C (`conf ≥ 0.25`) |
| --- | --- | --- | --- | --- |
| `pothole_montreal_pd.jpg` (`wfp_Pothole-237`) | Domain B | `D40` | `D40: 0.297` *(shifted crop)* | **`D40: 0.5657`** `[162.8, 180.0, 355.5, 335.1]` |
| `rdd2022_czech_000010.jpg` | Domain A | `D40`, `D10` | `D10: 0.748`, `D40: 0.550` | *(0 detections — missed)* |
| `rdd2022_czech_000013.jpg` | Domain A | *(clean)* | *(none)* | *(none — correct TN)* |
| `rdd2022_india_001884.jpg` | Domain A | `D20` | `D20: 0.850` | `D20: 0.4801` *(correct class)* |
| `rdd2022_japan_006265.jpg` | Domain A | `D20` | `D20: 0.897`, `D10: 0.262` | `D20: 0.5235` *(correct class)* |
| `rdd2022_japan_006266.jpg` | Domain A | `D10`, `D00` | `D00: 0.819`, `D10: 0.798` | `D10: 0.6141` *(missed `D00`)* |

---

## 5. Limitations

1. **No close-up negative controls:** Domain B contains `0` clean-negative close-up asphalt/puddle/patch images, so close-up false-positive rate (`FP/img`) is **`N/A`**. Strong Domain B recall (`83.97%`) does **not** yet guarantee low false alarms on clean puddles or shadows.
2. **Untagged wet/dry state:** Source Mendeley dataset lacks water-filled vs. dry labels; water-filled-specific recall remains **`N/A`**.
3. **Under-converged Domain A training budget:** `30` epochs from COCO-only initialization at `batch=4` (~`3.79 h` on RTX 3050 4 GB) did not plateau (`mAP@50` rose `+0.038` in Epochs 21–30, `D10` in India had only `10` val / `16` holdout GT boxes and `0` TP).
4. **No `Repair` class (`nc=4`):** `YOLO11s` omits `Repair`, whereas `YOLOv12s` keeps `nc=5`. Note that `Repair` contributes `0` weight in `severity.py`, so priority scoring compatibility is unaffected.
5. **Small Domain B sample (`n=100`, `156` GT):** Results reflect UK Mendeley close-up viewpoints only; `BharatPotHole` remains `BLOCKED` pending image license resolution.

---

## 6. Production Promotion Recommendation

Based strictly on the measured holdout results:

1. **Promote `YOLO11s` Option C as a *production-eligible Local Close-Up Pothole Specialist* (RoadVision v2) — do NOT immediately remove `YOLOv12s`:**
   - On unseen close-up potholes (Domain B), `YOLO11s` delivers **`+50.57 pp AP@50` (`40.14% → 90.71%`)**, **`+50.64 pp Recall` (`33.33% → 83.97%`)**, **`+57.54 pp Large Recall` (`32.08% → 89.62%`)**, **`-95.8%` crack false alarms (`48 → 2`)**, and faster latency (**`21.12 ms` p50** vs `23.96 ms`).
   - On forward-facing dashcam cracks (Domain A), `YOLO11s` (`30` epochs COCO-only) is **not yet converged enough** to replace `YOLOv12s` outright (note missed `Czech_000010` `D40+D10` and `0.3483` micro recall vs high crack precision `0.7123`).
   - **Recommended app deployment:** Integrate **`YOLO11s` (`roadvision_v2_yolo11s_closeup`)** locally as the **default offline Close-Up Pothole Scan** (full severity scoring on `D40`!), keep **`YOLOv12s`** as default **Standard Dashcam Inspection**, and optionally offer a **local v1-vs-v2 comparison view** during live demos.
2. **Demote Roboflow Cloud (`road-damage-det-us3xf/1`) to Optional / Secondary Advanced Mode:**
   - Local `YOLO11s` now outperforms the cloud experiment operationally on speed (**`21.12 ms` vs `1,450–3,020 ms` — ~`70–140×` faster**), privacy (photo never leaves localhost), zero API cost/keys, and unified `severity.py` integration. Keep Cloud opt-in strictly for cross-checking non-core classes (`edge cracking`, `patching`, `rutting`).
3. **Next ML Iteration (`Phase 6G`):**
   - Continue/re-run `YOLO11s` for **60–100 epochs** (or higher batch on external GPU) to close the Domain A dashcam recall gap (`D00`/`D10`/`D20`/`D40`).
   - Acquire and verify clean close-up **negative controls** (wet puddles, clean asphalt, patches) before promoting `YOLO11s` to replace `YOLOv12s` across *both* domains.
