# RoadVision 2.0 — Phase 6A: Computer Vision Improvement Strategy

**Phase:** 6A (Research, Dataset Analysis & Evaluation Planning — NO production changes)
**Date:** 2026-12-23
**Status:** Complete — awaiting Phase 6B approval
**Companion documents:**
- [PHASE_6A_DATASET_COMPARISON.md](PHASE_6A_DATASET_COMPARISON.md)
- [PHASE_6A_EVALUATION_PROTOCOL.md](PHASE_6A_EVALUATION_PROTOCOL.md)

---

## 1. Existing System & Documented Model Weaknesses

All observations below come strictly from verified RoadVision Phase 1, 5A, 5A.1, 5A.2, and 5C evidence (no fabricated metrics or extrapolated claims).

### Current Baseline Configuration

| Component | Current Verified Setup |
| --- | --- |
| Default production model | `rezzzq/yolo12s-road-damage-rdd2022` (`yolo12s_RDD2022_best.pt`, `18.97 MB`, `9.26M` params, `640×640`) |
| Native classes (5) | `D00` (Longitudinal Crack), `D10` (Transverse Crack), `D20` (Alligator Crack), `D40` (Pothole), `Repair` |
| Opt-in experimental cloud model | `road-damage-det-us3xf/1` (`yolov8n` on Roboflow Serverless, `CC BY 4.0`, 7 classes) |
| Local inference stack | Python `3.11.18` (`.venv/`), `torch==2.11.0+cu128`, `torchvision==0.26.0+cu128`, `ultralytics==8.4.251`, `bf16: True` |
| Local hardware (verified) | **NVIDIA GeForce RTX 3050 Laptop GPU** (`4,096 MiB` total / `3,778 MiB` free), driver `617.14`, `15.34 GB` RAM, `185.1 GB` free disk on `C:` |
| Production runtime latency | `25–50 ms` steady-state local GPU (`YOLOv12s`) vs. `1.45–3.02 s` HTTP RTT (`road-damage-det-us3xf/1`) |

### Documented Weaknesses (Honest Assessment)

#### A. Forward-Facing RDD2022 Dashcam Views
- Local **`YOLOv12s`** detected real damage across `3` damaged RDD2022 test/sample photos (`rdd2022_india_001884.jpg`, `rdd2022_japan_006265.jpg`, `rdd2022_japan_006266.jpg`) and emitted `0` false positives on the clean-road control (`rdd2022_czech_000013.jpg`).
- Cloud **`Road Damage DET` (`yolov8n`)** returned **`0` detections** on all four RDD2022 dashcam photos at `conf=0.25`, and still returned **`0` detections** on `rdd2022_india_001884.jpg` at `conf=0.05` (Phase 5A.1). Server compute was `6.3–10.8 ms`, confirming a domain/perspective mismatch rather than threshold filtering.

#### B. Large & Water-Filled Close-Up Potholes
- Local **`YOLOv12s`** missed the dominant central crater on all three close-up CC0/PD/CC-BY-SA pothole photographs in Phase 1:
  - `pothole_kyiv_cc0.jpg` (`960×540`): `4` surrounding crack detections (`D00`, `D10`×2, `D20`), **`0` `D40` pothole boxes** — even at diagnostic `conf=0.05`.
  - `pothole_montreal_pd.jpg` (`960×720`): **`0` detections** at `conf=0.25` (only weak `D40` boxes at `0.0994`/`0.0534`).
  - `pothole_potomac_ccbysa.jpg` (`960×720`, water-filled): `1` small upper-left `D40` (`0.7729`), missed the main central water-filled crater even at `conf=0.05`.
  - Prior annotated output for `istockphoto-929942316-612x612.*` *(unannotated original still missing)* also showed shifted `D40 0.27`, missed lower pothole, and a false-positive `D40 0.48`.
- Cloud **`Road Damage DET`** correctly localized the central pothole on `pothole_kyiv_cc0.jpg` (`0.8253` in Phase 5A.2 via `inference-sdk`; `0.828` in Phase 5C via `httpx` Q92 JPEG), plus `transverse cracking` and `alligator cracking`. However, it also produced an overly broad, likely false-positive **`patching` box (`0.5793` / `0.584`)** spanning most of the intact lower asphalt foreground, and missed the top-left longitudinal crack (`D00`) and lower-left transverse crack.

#### C. Dataset & Evaluation Limitations
- Current local fixture set has only **8 unannotated photographs** (`5` RDD2022 + `3` Wikimedia close-ups) — far too small for statistically meaningful precision, recall, F1, or mAP reporting.
- Close-up pothole success of `road-damage-det-us3xf/1` is demonstrated on **only one** independent photograph (`pothole_kyiv_cc0.jpg`); exhaustive deduplication against all `3,912` Roboflow training images could not be run because Universe HTML is Cloudflare-gated (`HTTP 403`).
- `rdd2022_india_001884.jpg` originates from the RDD2022 **training split** (`data/images/train/shard_002`), so it **cannot** be treated as independent test evidence for `YOLOv12s`.
- No `Repair` detections have been triggered on any verified test image yet.
- Phase 1 inspection of Candidate C (`dronefreak/rdd2022-yolov8s`) also exposed **label-noise risk** in third-party RDD2022 mirrors (`Japan_006266.txt` contained class-`3` pothole boxes on curb/sidewalk and glare).
- Public Kaggle/Roboflow pothole datasets suffer from severe **video-frame and augmentation leakage** (e.g., `pathmanaban86/bharatpothole-leakage` documented `40.4%` duplicate/copy files and `99.4%` shared-video leakage in BharatPotHole; see [PHASE_6A_DATASET_COMPARISON.md](PHASE_6A_DATASET_COMPARISON.md)).

### Likely Root Causes
1. **Scale & camera-perspective shift:** RDD2022 dashcams render potholes as small, foreshortened horizontal ovals occupying `1–8%` of frame height; close-up photos fill `30–70%` of frame width with steep texture detail.
2. **Water-fill visual ambiguity:** Standing water replaces rough dark cavity interiors with specular sky reflections, flat brown/gray pools, or crisp puddle edges that resemble shadows, wet patches, or intact asphalt.
3. **Training-class imbalance & negative hard examples:** Insufficient diverse Indian road backgrounds (unpaved shoulders, unmarked speed breakers, wet monsoon asphalt, auto-rickshaws, shadows, manhole covers) and noisy bounding-box definitions across merged sources.

---

## 2. Two-Domain Improvement Strategy

RoadVision 2.0 must **explicitly separate** evaluation and data curation into two domains (detailed in [PHASE_6A_EVALUATION_PROTOCOL.md](PHASE_6A_EVALUATION_PROTOCOL.md)):

- **Domain A — Forward-Facing Road Inspection:** Windshield/dashcam/survey-vehicle views (RDD2022 Japan/India/Czech/Norway/US, video-disjoint BharatPotHole, curated Indian street scenes).
- **Domain B — Close-Up Road Inspection:** Mobile/handheld/steep-angle ground-surface photos targeting large, irregular, and water-filled potholes (Mendeley Water-Filled & Dry Potholes, Passos et al. Brazil steep-hybrid masks, verified CC-licensed close-ups, Pothole-600 RGB).

### Architectural Options Considered

1. **Option 1 — Single Multi-Domain Fine-Tuned Detector (Recommended Primary Experiment):**
   Fine-tune one lightweight local detector (`YOLO26s` / `YOLO11s` / `YOLOv12s` baseline) on a **clean, deduplicated, domain-balanced mix** of Domain A + Domain B + water-filled potholes using the core 4-class taxonomy (`D00`, `D10`, `D20`, `D40`).
   - *Pros:* Single offline checkpoint (~`20 MB`), `25–50 ms` RTX 3050 inference, no user mode-guessing, unified severity pipeline.
   - *Cons:* Must verify in Phase 6C/6D that adding close-up potholes does **not** degrade Domain A dashcam precision or raise clean-road false positives.
2. **Option 2 — Domain-Router / Dual Local Specialist Models (Fallback):**
   Keep two local offline models (one dashcam-specialized, one close-up pothole-specialized) and either preserve explicit user selection (like Mode A/B today) or evaluate a lightweight perspective classifier later.
   - *Pros:* Zero cross-domain interference; preserves dashcam precision.
   - *Cons:* 2× VRAM/disk maintenance, extra UI complexity, risk of router misclassification.
3. **Option 3 — Detection + Optional Instance Segmentation (Phase 7 Stretch Goal):**
   Add a lightweight segmentation variant (e.g., `YOLO26s-seg` / `YOLO11s-seg` or `RF-DETR-Seg`) for **Domain B close-up potholes/cracks** to compute **pixel area ratio** (`mask_pixels / road_or_image_pixels`) rather than noisy rectangular bbox area — directly strengthening future severity prioritization.
   - *Prerequisite:* Requires polygon/mask datasets (Passos et al. `CC BY 4.0`, Pothole-600, Crack500/DeepCrack) and **must not** be conflated with uncalibrated physical cm/depth measurements.

---

## 3. Modern Architecture Candidates

> **Critical methodological rule:** COCO `mAP@50-95` figures below are **architecture reference points only** — never road-damage rankings. Every shortlisted candidate must be fine-tuned and benchmarked on the **exact same frozen RoadVision held-out test set** alongside `YOLOv12s`.

Locally verified in `.venv/` (`ultralytics==8.4.251`): native model families already present are `['11', '12', '26', 'rt-detr', 'v10', 'v3', 'v5', 'v6', 'v8', 'v9']`.

| Candidate | Task | Params (approx.) | Default Res | License | Pretrained Weights | `.venv/` Compatibility | Training Fit on RTX 3050 (4 GB) | Deployment Complexity |
| --- | --- | :---: | :---: | --- | --- | --- | --- | --- |
| **`YOLOv12s` (current baseline)** | Detection | `9.26M` | `640` | Card `MIT` / ckpt & runtime **`AGPL-3.0`** | HF `rezzzq/yolo12s-road-damage-rdd2022` | Native (`ultralytics 8.4.251`) | Baseline (`batch=4–8`, AMP) — attention overhead slightly slower than v11/v26 | Lowest (already deployed) |
| **`YOLO11n` / `YOLO11s`** | Detection | `2.6M` / `9.4M` | `640` | **`AGPL-3.0`** *(Ultralytics)* | Official Ultralytics COCO (`yolo11n.pt`, `yolo11s.pt`) | Native (`ultralytics 8.4.251`) | **Best local fit** (`n`: `batch=8–16`; `s`: `batch=4–8`, AMP) | Lowest (drop-in) |
| **`YOLO26n` / `YOLO26s`** *(std & E2E NMS-free)* | Detection | `2.4M` / `9.5M` | `640` | **`AGPL-3.0`** *(Ultralytics)* | Official Ultralytics COCO (`yolo26n.pt`, `yolo26s.pt`) | Native (`ultralytics 8.4.251`) | **Strong local fit** (DFL removed → lighter head; verify AMP stability) | Lowest (drop-in; NMS-free simplifies post-processing) |
| **`YOLO11s-seg` / `YOLO26s-seg`** | Instance Seg | `~10M` *(verify exact on download)* | `640` | **`AGPL-3.0`** *(Ultralytics)* | Official Ultralytics COCO-seg | Native (`ultralytics 8.4.251`) | Tight (`batch=2–4`, AMP); mask loss spikes VRAM | Low–Medium (UI mask overlay needed) |
| **`RT-DETR-l` / `RTDETRv2-l`** | Detection (Transformer) | `~32M` | `640` | **`Apache 2.0`** *(check specific repo/weights)* | Ultralytics / HF / Paddle | `rt-detr` native in `ultralytics 8.4.251` | **Hard / OOM risk locally** (`batch=1–2` max; better on T4/L4 cloud GPU) | Medium (higher VRAM/latency) |
| **`RF-DETR` Nano / Small / Medium** | Detection (DINOv2 + DETR) | `30.5M` / `32.1M` / `33.7M` | `384` / `512` / `576` | **`Apache 2.0`** *(N/S/M/L)* | `rfdetr` package (COCO / O365) | **Requires separate `.venv-rfdetr/`** (do NOT install into `.venv/`!) | **Cloud GPU recommended** (`8–12 GB` N/S, `16–24 GB` M for fine-tuning) | Medium (new inference runtime; ONNX/TensorRT exportable) |
| **`RF-DETR-Seg` Nano / Small** | Instance Seg | `33.6M` / `33.7M` | `312` / `384` | **`Apache 2.0`** *(all seg sizes)* | `rfdetr` package | **Requires separate `.venv-rfdetr/`** | **Cloud GPU recommended** (`8–12 GB+`) | Medium–High |

*(COCO reference numbers from Ultralytics docs: `YOLO11n 39.5`, `YOLO11s 47.0`, `YOLO26n 40.9 / 40.1 E2E`, `YOLO26s 48.6 / 47.8 E2E`, `RT-DETR-l ~53.0+`; RF-DETR repo: `N 48.0 @384`, `S 52.8 @512`, `M 54.7 @576`. Again, **do not** select a road-damage winner from COCO scores alone.)*

### Licensing Strategic Note
- All Ultralytics YOLO models (`v8`, `v11`, `v12`, `26`) carry **`AGPL-3.0`** (fine for academic open-source demos, requires open-sourcing networked/SaaS deployments unless licensing Ultralytics Enterprise).
- **`RT-DETR`** and **`RF-DETR` (Nano–Large & all Instance Seg sizes)** carry **`Apache 2.0`**, making **RF-DETR Nano/Small** the strongest **permissive-license** candidate if RoadVision ever pursues closed-source or commercial deployment beyond college demos.

---

## 4. Hardware Feasibility (Local RTX 3050 Laptop GPU — 4 GB VRAM)

Measured directly on this machine: **`4,096 MiB` total VRAM (`3,778 MiB` free idle)**, **`bf16: True`**, **`15.34 GB` system RAM**, **`185.1 GB` free NVMe/disk on `C:`**.

| Workload | Realistic Local Config (`RTX 3050 4 GB`) | Expected Feasibility | Recommendation |
| --- | --- | --- | --- |
| Quick smoke/sanity training (`n` models, 5–10 epochs) | `imgsz=640`, `batch=8`, `amp=True`, `workers=2`, `cache=False` | **Feasible** | Run locally to verify data pipelines & label sanity |
| Transfer-learning `YOLO11n` / `YOLO26n` (30–80 epochs, ~5–10k imgs) | `imgsz=640`, `batch=8` (or `4`), `amp=True`, `workers=2`, `mosaic=0.5–1.0` | **Feasible** (slow: watch laptop thermals) | Good local prototype candidate |
| Transfer-learning `YOLO11s` / `YOLO26s` / `YOLOv12s` (50–100 epochs, ~10–15k imgs) | `imgsz=640`, `batch=4`, `amp=True`, `nbs=64` (grad accum), `workers=2`, `cache=False` | **Borderline / slow** (`12–25+ hrs` for full RDD2022 India+JP!) | Use **local only for pilot subsets**; prefer free **Kaggle/Colab T4 (15–16 GB)** for full multi-epoch sweeps |
| `YOLO11s-seg` / `YOLO26s-seg` fine-tuning | `imgsz=512–640`, `batch=2–4`, `amp=True`, `overlap_mask=True` | **Tight — high OOM risk** | Cloud T4/L4 recommended |
| `YOLO*m/l/x`, `RT-DETR-l`, `RF-DETR` N/S/M fine-tuning | Exceeds `4 GB` VRAM at stable batch sizes | **Not practical locally** | Use **Kaggle (`T4×2` / `P100`) or Colab (`T4`/`L4`)**; download best checkpoint for fast local RTX 3050 **inference** |
| Local inference (any `n`/`s` detector or `RF-DETR N/S` ONNX/FP16) | `batch=1`, `640px` (`384–512` for RF-DETR) | **Excellent (`~15–60 ms/img`, `<1.5 GB` VRAM)** | Always run final app inference locally |

### Environment Isolation Rule
- **Never** install `rfdetr`, `supervision`, `inference-sdk`, or upgraded `numpy`/`opencv` into `.venv/`.
- If training non-Ultralytics architectures later, create a dedicated **`.venv-rfdetr/`** or run training scripts on a clean cloud notebook container, exporting only validated `.pt`/`.onnx` artifacts into a gitignored `experiments/weights/` directory.

---

## 5. Recommended Development Direction & Effort Estimates

### Recommended Path
1. **Build the clean, leakage-free evaluation set FIRST (before training anything!).** A trustworthy 300–500 image held-out benchmark split across Domain A (Dashcam + India) and Domain B (Close-Up + Water-Filled) prevents chasing noisy or leaked mAP numbers.
2. **Keep `YOLOv12s` frozen as the immutable baseline** throughout all Phase 6 experiments.
3. **Train and benchmark 3–4 shortlisted candidates on identical splits:**
   - **Baseline:** Frozen `rezzzq/yolo12s-road-damage-rdd2022` (no retraining)
   - **Fast local winner candidates (Ultralytics `AGPL-3.0`):** `YOLO11s` and `YOLO26s` (standard or E2E NMS-free), transfer-learned from COCO on the clean dual-domain dataset
   - **Permissive-license transformer candidate (`Apache 2.0`):** `RF-DETR Small` (`512×512`) trained on a free cloud T4 GPU *(if time permits)*
4. **Compare on the exact same frozen test set** using all 10 metrics in [PHASE_6A_EVALUATION_PROTOCOL.md](PHASE_6A_EVALUATION_PROTOCOL.md), reported separately per domain and slice.
5. **Defer instance segmentation (`YOLO26s-seg` / `RF-DETR-Seg`) and physical severity estimation to Phase 7**, only after bounding-box recall on large & water-filled potholes meets acceptance gates.

### Estimated Effort (Realistic Planning)

| Sub-phase | Scope | Estimated Effort | Compute Needed |
| --- | --- | --- | --- |
| **Phase 6B** | Download verified primary datasets (subset-first), run SHA-256 + perceptual-hash dedup, build frozen holdout eval set + provenance manifest | `1–2 days` | Local CPU + disk (~`8–18 GB`) |
| **Phase 6C** | Write reproducible eval harness & score frozen `YOLOv12s` baseline (+ optional `road-damage-det-us3xf/1` only if budgeted) on the frozen holdout set | `0.5–1 day` | Local RTX 3050 |
| **Phase 6D** | Smoke-test `YOLO11n`/`YOLO26n` locally; run full dual-domain fine-tuning for `YOLO11s`, `YOLO26s`, and optionally `RF-DETR-S` on Kaggle/Colab T4 | `2–4 days` | Local pilot + Cloud T4 GPU |
| **Phase 6E** | Ablations (Domain A+B ratio, water-filled oversampling, confidence calibration), error analysis, select candidate, shadow-test behind opt-in flag in RoadVision | `1–2 days` | Local RTX 3050 |

---

## 6. Clear Recommendation for Phase 6B

**Recommended Phase 6B goal:** *Leakage-Free Dual-Domain Dataset Pipeline & Frozen Benchmark Creation (zero model retraining yet).*

Specifically, in Phase 6B:
1. Acquire **only the 3 highest-value, clearly-licensed primary sources first** (verify each license page directly before download):
   - **RDD2022** (`DOI: 10.6084/m9.figshare.21431547`, `CC BY 4.0` — **India** + **Japan** + **Czech** subsets) for Domain A.
   - **An Annotated Water-Filled, and Dry Potholes Dataset** (`DOI: 10.17632/tp95cdvgm8.1`, `CC BY 4.0` — `713` images, `1,152` boxes) for Domain B + water-filled potholes.
   - **BharatPotHole Video-Disjoint Re-Split** (`pathmanaban86/bharatpothole-leakage` Protocol C, after verifying source license) for clean Indian dashcam potholes.
   - *(Optional 4th source if segmentation/extra close-up needed: **Cracks and Potholes in Road Images**, `DOI: 10.17632/t576ydh9v8.4`, `CC BY 4.0`, `2,235` Brazil images with binary masks convertible to tight boxes.)*
2. Build an isolated `backend/data_pipeline/` (or `ml/data_pipeline/`) script set to normalize core 4 classes (`D00`, `D10`, `D20`, `D40`), run **SHA-256 + `dHash` deduplication**, inspect sample overlays visually for label noise (like the Phase 1 `Japan_006266` curb issue), and freeze the **holdout evaluation sets** (never touched by training).
3. Baseline-score existing `YOLOv12s` on those frozen splits to establish true **RoadVision 2.0 Day-0 metrics**.

---

## 7. Remaining Uncertainties

- Exact license terms of several Kaggle/mirror Indian pothole datasets and `Pothole-600` primary academic releases must be verified directly on their download cards before use.
- Whether a single `YOLO26s`/`YOLO11s` model can achieve strong recall on **both** distant dashcam cracks (`Domain A`) and giant close-up water-filled potholes (`Domain B`) without increasing clean-road false positives is an **empirical hypothesis** to be tested in Phase 6D.
- Exact `YOLO26s-seg` VRAM headroom and `RF-DETR` training speed on free Kaggle T4 vs. Colab T4 should be benchmarked on a 1-epoch pilot before committing to full runs.
- Unannotated original `istockphoto-929942316-612x612.*` remains missing; avoid reusing watermarked stock photos inside formal public benchmark splits.

---

## 8. Key References

1. Arya, D. et al. — *RDD2022: The multi-national Road Damage Dataset released through CRDDC'2022*, Figshare DOI: `10.6084/m9.figshare.21431547` (`https://doi.org/10.6084/m9.figshare.21431547.v1`).
2. University of Kent / Mendeley Data — *An Annotated Water-Filled, and Dry Potholes Dataset for Deep Learning Applications*, DOI: `10.17632/tp95cdvgm8.1`.
3. Passos, B. T. et al. — *Cracks and Potholes in Road Images*, Mendeley Data DOI: `10.17632/t576ydh9v8.4`.
4. `pathmanaban86/bharatpothole-leakage` — *Train–Test Leakage in Pothole Detection Benchmarks: Evidence from a Video-Disjoint Re-Split of BharatPotHole* (`https://github.com/pathmanaban86/bharatpothole-leakage`).
5. Ultralytics Documentation — YOLO11, YOLO12, YOLO26 & RT-DETR (`https://docs.ultralytics.com/`).
6. Roboflow — *RF-DETR: Open-Source Real-Time Detection Transformer* (`https://github.com/roboflow/rf-detr`).
