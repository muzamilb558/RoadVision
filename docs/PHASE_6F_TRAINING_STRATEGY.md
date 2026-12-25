# RoadVision 2.0 — Phase 6F: Dual-Domain Training Strategy & Readiness Audit

**Date:** 2026-12-25
**Base Git Checkpoint:** `5b169c8` (preserved untouched)
**Phase Scope:** Experimental training & validation comparison — **zero** production modifications (`backend/`, `frontend/`, `.venv/`, SQLite, `severity.py`, `yolo12s_RDD2022_best.pt`, and `frozen/holdout_test/` remain untouched).
**Companion results document:** [PHASE_6F_TRAINING_RESULTS.md](PHASE_6F_TRAINING_RESULTS.md)

---

## 1. Training Readiness Audit (Verified)

| Check | Status / Value |
| --- | --- |
| Hardware | `NVIDIA GeForce RTX 3050 Laptop GPU` · `4,095.5 MiB` total / `3,305.7 MiB` free idle · **`bf16: True`** |
| Software (`.venv/` unmodified) | Python `3.11.18` · PyTorch `2.11.0+cu128` · Ultralytics `8.4.251` |
| Free disk on `C:` | `170.82 GB` |
| Production checkpoint integrity | `yolo12s_RDD2022_best.pt` · SHA-256 `ccf91e3199d81ee761f4a3a012da752939c9d72e9b1eaa242e508db3163270a0` |
| Frozen holdout integrity | `checksums.sha256` digest `db54697f47544d31df73f40fabb768e883b53d1a2dbc90ef5b323b3f3661524e` *(metadata only checked)* |
| `splits/train` pairing & syntax | Domain A `14,727` (`6,147` empty, `bad_lines=0`) · Domain B `459` (`0` empty, `bad_lines=0`) |
| `splits/validation` pairing & syntax | Domain A `3,156` (`1,308` empty, `bad_lines=0`) · Domain B `99` (`0` empty, `bad_lines=0`) |
| Cross-split overlaps (`SHA-256` & `group_id`) | `train–val: 0 / 0` · `train–holdout: 0 / 0` · `val–holdout: 0 / 0` |
| Core-4 class verification | Strictly `{0: D00, 1: D10, 2: D20, 3: D40}` across every `train/` and `validation/` TXT file |

### Explicit `Repair` Class Policy
The legacy production checkpoint (`rezzzq/yolo12s-road-damage-rdd2022`) defines **5 classes** (`0: D00`, `1: D10`, `2: D20`, `3: D40`, `4: Repair`). Phase 6D confirmed **zero `Repair` boxes** exist in the acquired official RDD2022 `Czech`/`India`/`Japan` or Mendeley `tp95cdvgm8/1` datasets. Therefore:
- All Phase 6F candidate models train strictly on the **4-class schema (`nc: 4`)**: `0=D00`, `1=D10`, `2=D20`, `3=D40`.
- `Repair` is **never** silently mapped into `D00`–`D40`, and any future `Repair` support requires a dedicated verified dataset + schema bump.

---

## 2. Domain B Quality Gap & Negative-Sample Acquisition Plan

### Verified Gap
Mendeley `tp95cdvgm8/1` (`domain_b_closeup`) currently contains **`459` train / `99` val / `100` holdout** images with **`D40` pothole labels ONLY**:
- **`0` clean-asphalt / puddle / crack-only negative close-ups** (`FP/img` on Domain B negatives is currently unmeasurable).
- **`0` water-filled vs dry tags** (`unknown_untagged = 713`; we do **not** invent water-state labels).
- **`0` close-up `D00`/`D10`/`D20` crack boxes.**

### Acquisition & Annotation Plan (Before Full Production Retraining)
*No fabricated images and zero `frozen/holdout_test/` images may ever enter this pool.*

| Target Category | Role | Recommended Acquisition Source | Labeling Rule (CVAT Self-Hosted) |
| --- | --- | --- | --- |
| Clean close-up asphalt | Hard negative | Original smartphone captures (`CC0`) | Empty TXT (`0` boxes) |
| Rainwater puddles on intact asphalt | Hard negative *(critical FP guard)* | Original wet-weather captures / verified `CC0`/`CC BY 4.0` | Empty TXT — verify no broken cavity rim |
| Close-up cracks without potholes | Cross-class control | Verified `CC BY 4.0` sources (not coerced generic masks!) | Explicit `D00`/`D10`/`D20` orientation boxes |
| Repaired / patched asphalt | Hard negative vs `D40`/`D20` | Verified local captures | Empty TXT for core-4 *(tag `patching` separately in metadata)* |
| Water-filled potholes (`water_state=water_filled`) | Core recall target | Manual tagging of `tp95cdvgm8/1` `train`/`val` + new captures | Tight `D40` box enclosing entire broken rim |
| Dry potholes (`water_state=dry`) | Core recall target | Manual tagging of `tp95cdvgm8/1` `train`/`val` + new captures | Tight `D40` box enclosing entire cavity |

*Decision for Phase 6F:* Because `0` independent Domain B negative samples have been acquired and verified yet, Phase 6F proceeds as an **experimental training & validation benchmark** clearly disclosing this limitation (while relying on Domain A's `1,308` validation clean-road negatives to monitor dashcam FP regression!).

---

## 3. Candidate Model Feasibility (`RTX 3050 Laptop GPU`, `4 GB` VRAM)

| Candidate | Native in `.venv/`? | Params | Pretrained Source | 1-Epoch Pilot (`batch=4, 640px, AMP`) | License | Local Feasibility |
| --- | :---: | :---: | --- | --- | --- | --- |
| **`YOLO11s`** | Yes (`ultralytics 8.4.251`) | `~9.4M` | `yolo11s.pt` (COCO) | `1,163.1 MiB` alloc / `1,542.0 MiB` resv · `168.2s` *(note: `val/*_loss = nan` on epoch 1!)* | `AGPL-3.0` | **Feasible** *(investigate AMP/FP32 stability!)* |
| **`YOLO26s`** | Yes (`ultralytics 8.4.251`) | `~9.5M` | `yolo26s.pt` (COCO) | `1,328.2 MiB` alloc / `1,704.0 MiB` resv · `182.9s` *(DFL-free L1 head: **zero NaNs!**)* | `AGPL-3.0` | **Best local fit (NaN-free)** |
| **`RF-DETR-S`** | **No** *(needs `.venv-rfdetr/`)* | `~32.1M` | `rfdetr` package (COCO/O365) | *Not run locally* | `Apache 2.0` | **Deferred to Cloud T4/L4 (8–12+ GB VRAM)** |

*Environment isolation:* Neither `rfdetr` nor any extra package was installed into production `.venv/`.

---

## 4. Local Balanced Comparison vs. Full-Dataset Cloud Recipe

### Measured Compute Reality
- Full dual-domain manifest (`experiments/phase_6f/manifests/dataset_dual_domain.yaml`): `14,727` Domain A + `459 × 3 = 1,377` Domain B = **`16,104` images/epoch (`8.55%` Domain B)**. At measured laptop throughput, `30–50` epochs on `16,104` images would require **~`4.5–9 hours` per model** on a 4 GB laptop GPU.
- **Local Phase 6F apples-to-apples benchmark (`local_cmp_dataset.yaml`):**
  - Stratified **`1,800` Domain A** training images (preserving exact Czech/India/Japan country & `~42%` clean-negative proportions) + **`459 × 2 = 918` Domain B** (`2×` moderate repeat, avoiding excessive overfitting) = **`2,718` effective images/epoch (`33.8%` Domain B)**.
  - Fast `499`-image per-epoch validation monitor (`400` stratified Domain A + `99` Domain B) used **strictly** for epoch monitoring.
  - **Candidate selection & reporting** evaluate `best.pt` separately on the **FULL validation partitions** (`3,156` Domain A, `1,156` India slice, `99` Domain B `D40`-only) — never combining domains into a blended headline score!

### Full-Dataset Cloud T4 / L4 Reproduction Command (`50` Epochs)
For production-scale training later on a free Kaggle/Colab T4 (`16 GB` VRAM):
```powershell
.\.venv\Scripts\python.exe -m tools.training.prepare_training_manifest --domain-b-repeat 3 --seed 42
.\.venv\Scripts\python.exe -m tools.training.train_candidate `
  --arch yolo26s `
  --data-yaml experiments\phase_6f\manifests\dataset_dual_domain.yaml `
  --run-name yolo26s_full_e50 --epochs 50 --batch 16 --imgsz 640 --workers 4 --patience 15 --seed 42
```

---

## 5. Strict Frozen Holdout Protection Policy

`train_candidate.py` programmatically parses every active `train:`/`val:` path inside the passed YAML and **aborts immediately** if any path references `holdout_test` or `frozen`. Holdout files are touched **at most once**, *after* candidate selection is locked on `splits/validation/`, via:
```powershell
.\.venv\Scripts\python.exe -m tools.training.evaluate_candidate --weights <selected_best.pt> --mode final-holdout-locked --output-json <out.json>
```
