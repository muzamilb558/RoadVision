# RoadVision 2.0 — Phase 6A: Road Damage Dataset Comparison & Structure

**Phase:** 6A (Dataset Research Only — NO large downloads executed)
**Date:** 2026-12-23
**Companion documents:**
- [PHASE_6A_MODEL_IMPROVEMENT_STRATEGY.md](PHASE_6A_MODEL_IMPROVEMENT_STRATEGY.md)
- [PHASE_6A_EVALUATION_PROTOCOL.md](PHASE_6A_EVALUATION_PROTOCOL.md)

> **Verification rule:** Every number and license below reflects publicly documented metadata retrieved during Phase 6A or earlier verified RoadVision API calls. Entries marked **"Verify before download"** must be checked directly on the dataset card (and sampled visually) before downloading or training.

---

## 1. Comprehensive Dataset Comparison Matrix

### A. Primary Core Candidates (Recommended Shortlist)

| # | Dataset & Source | Total Images | Geographic Coverage | Damage Categories | Annotation Format | License | Splits | Camera Perspective | Water-Filled Potholes | Download Availability |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **RDD2022** (CRDDC'2022 / Sekilab)<br>`DOI: 10.6084/m9.figshare.21431547`<br>`github.com/sekilab/RoadDamageDetector` | **47,420** (`>55,000` instances) | Japan (`~13,133`), Norway (`~10,201`), **India (`~9,665` total / `7,706` train annotated)**, US (`~6,005`), Czech (`~3,538`), China MotorBike (`~2,477`), China Drone (`~2,401`) | Primary 4: `D00` (longitudinal), `D10` (transverse), `D20` (alligator), `D40` (pothole / rut / bump) | Pascal VOC XML (training set) | **`CC BY 4.0`** on Figshare *(some mirrors cite `CC BY-SA 4.0` — verify)* | `38,385` train (labeled) / `9,035` test (unlabeled public eval) | Predominantly forward-facing vehicle/motorbike dashcam + GSV + China drone | Unlabeled/incidental only (not explicitly tagged) | Public open download (Figshare / HF mirrors) |
| 2 | **An Annotated Water-Filled, and Dry Potholes Dataset** (Mendeley Data)<br>`DOI: 10.17632/tp95cdvgm8.1` | **713** photos (`1,152` pothole boxes) + 2 dashcam videos | United Kingdom | Pothole (water-filled & dry; verify exact class split in XML/TXT) | Pascal VOC XML + YOLO TXT | **`CC BY 4.0`** | No official fixed benchmark split *(create group-disjoint split in Phase 6B)* | Handheld mobile close-ups + 2 front/rear dashcam benchmark videos | **Yes — explicitly targeted** | Public open download (Mendeley Data) |
| 3 | **BharatPotHole** (iWatchRoad; audited via `github.com/pathmanaban86/bharatpothole-leakage`) | `7,074` raw frames → **`40.4%` duplicates/copies** (`1,333` unique positives out of `4,196` positive files) | **India** | Pothole (verify whether negative/clean frames included) | YOLO / Roboflow export *(verify format in re-split)* | **`CC BY 4.0`** listed on Roboflow variants *(verify original release)* | **Do NOT use published split!** (`38.8%` test near-dups, `99.4%` shared video). Use **Protocol C video-disjoint `70:20:10`** re-split | Forward-facing Indian dashboard video frames | Possible/incidental (verify visually) | Public repo (`bharatpothole-leakage` scripts) + Roboflow |
| 4 | **Cracks and Potholes in Road Images** (Passos et al., Mendeley Data)<br>`DOI: 10.17632/t576ydh9v8.4` | **2,235** (`1024×640`) | Brazil (DNIT highways) | Road lane, cracks, potholes *(no `D00`/`D10`/`D20` split)* | 3 binary PNG masks (lane, cracks, potholes) — convertible to pothole bboxes/polygons | **`CC BY 4.0`** | Verify exact folder split or create route-disjoint split | High-mounted survey vehicle angled near-orthogonally downward (frontal/top-down hybrid, ~15 m ahead) | Unlabeled/incidental (verify visually) | Public open download (Mendeley Data) |

### B. Secondary & Specialized Candidates

| # | Dataset & Source | Total Images | Geographic Coverage | Damage Categories | Annotation Format | License | Splits | Camera Perspective | Water-Filled Potholes | Download Availability |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 5 | **Indian Roads Dataset** (Kaggle community) | `4,000+` *(verify exact count)* | **India** | Potholes, marked/unmarked speed-breakers, unpaved roads | YOLO TXT (`LabelImg`) | **Verify on exact Kaggle card** *(similar mirrors use `CC0` / `CC BY 4.0`)* | Often unsplit or random split *(audit for duplicates!)* | Mixed street/dashcam | Unverified — sample inspect first | Kaggle download (account required) |
| 6 | **Pothole-600** (Fan et al.; Kaggle / GitHub / Roboflow mirrors) | **600** pairs (`400×400`) | Multi-site stereo vehicle capture *(verify source paper)* | Pothole (binary mask) | RGB + transformed disparity + binary PNG mask | **`MIT`** on Kaggle mirror *(verify primary paper repo; `CC BY 4.0` on Roboflow variants)* | **`240` train / `180` val / `180` test** | Top-down vehicle ZED stereo camera | Unverified / limited (inspect visually) | Public (Kaggle / GitHub) |
| 7 | **Road Damage DET (`roof-test-19wtm/road-damage-det-us3xf` v1)** *(already tested in Phase 5A)* | `3,912` base / **`9,388` augmented (`3×`)** | Mixed / unknown exact countries *(Universe HTML `403`)* | 7: `pothole`, `longitudinal cracking`, `transverse cracking`, `alligator cracking`, `edge cracking`, `patching`, `rutting` | Roboflow COCO / YOLO / VOC | **`CC BY 4.0`** *(verified via live API)* | `8,214` train / `783` valid / `391` test *(pre-augmented — risk of copy leakage!)* | Close-up / ground-level road surface | Likely yes (seen in project icon sample) | Requires Roboflow export/account; **verify unaugmented base only** |
| 8 | **PothMix** (Mendeley Data) | Thousands *(merged + OAK-D clips; verify exact v1 count)* | Multi-source merged | Pothole & cracks | Semantic segmentation image-mask pairs (+ RGB-D) | **`CC BY-NC 3.0`** (**Non-Commercial only!**) | Verify split *(high cross-dataset overlap risk!)* | Mixed / OAK-D road view | Unverified | Public (Mendeley Data) |
| 9 | **Crack500** (Temple Univ., GitHub / Roboflow mirrors) | **3,368** cropped patches | USA (campus) | Cracks only (**no potholes**) | Pixel-level binary masks | **Verify primary repo** (`CC BY 4.0` on some Roboflow mirrors) | Official train/val/test *(verify patch-to-image grouping)* | Mobile close-up / top-down | No | Public (GitHub / mirrors) |
| 10 | **DeepCrack** (GitHub) | **537** RGB | Multi-surface urban | Cracks only (**no potholes**) | Pixel-level binary masks | **Verify GitHub LICENSE** before use | Train/test *(verify)* | Close-up / top-down | No | Public (GitHub) |
| 11 | **EdmCrack600** (GitHub / MDPI) | **600** | Canada (Edmonton) | Cracks only (**no potholes**) | Pixel-level binary masks | **Verify academic terms** (`CC BY 4.0` on derived Roboflow copies) | Verify | Rear-mounted vehicle camera | No | Public (GitHub) |
| 12 | **CFD (CrackForest)** | **118** (`480×320`) | Urban road (shadows/noise) | Cracks only (**no potholes**) | Pixel-level masks | **Verify primary release** | Small eval set only | Handheld close-up | No | Public mirrors |
| 13 | **IDD / IDD-D** (IIIT Hyderabad)<br>`idd.insaan.iiit.ac.in` | Large-scale unstructured driving | **India** | Traffic actors, drivable road, layout (**NOT pothole/crack defects**) | Semantic seg / bbox (Cityscapes/VOC style) | **Portal terms — verify registration/academic license** | Official train/val/test | Forward-facing dashcam | N/A | Official portal (registration) |

---

## 2. Strategic Fit Summary (Which Datasets to Use vs. Avoid)

### Recommended for Phase 6B Acquisition (Priority Order)
1. **RDD2022 (`India` + `Japan` + `Czech` subsets first, then optional `Norway`/`US`):** Core Domain A backbone (`D00`, `D10`, `D20`, `D40`, `CC BY 4.0`). Start with country subsets to manage storage & training time — **note that `RDD2022` test split (`9,035` images) has no public labels**, so we must carve our own clean labeled validation/test splits out of the `38,385` labeled train images (grouped carefully, never reusing `rdd2022_india_001884.jpg` in both train and test!).
2. **An Annotated Water-Filled, and Dry Potholes Dataset (`DOI: 10.17632/tp95cdvgm8.1`):** Highest-ROI small dataset (`713` images, `CC BY 4.0`) directly addressing RoadVision's #1 failure mode (**water-filled & close-up potholes**). Keep at least `25–30%` strictly frozen as Domain B / water-filled holdout evaluation data!
3. **BharatPotHole (`bharatpothole-leakage` Protocol C re-split):** Essential **video-disjoint** Indian pothole source — **strictly avoid** the original leaked Roboflow split.
4. **Cracks and Potholes in Road Images (Passos et al., `DOI: 10.17632/t576ydh9v8.4`):** Strong `CC BY 4.0` steep-angle pothole masks useful both for derived Domain B bounding boxes and future **Phase 7 instance segmentation** *(keep crack masks separate from `D00/D10/D20` since they lack orientation sub-labels!)*.

### Use with Caution or Hard-Negative Role Only
- **Road Damage DET (`road-damage-det-us3xf/1`):** Do **not** blindly merge its `9,388` pre-augmented copies into our dataset — download unaugmented originals only if manually deduplicated, and **never** use it to evaluate a model trained on overlapping images.
- **PothMix:** **`CC BY-NC 3.0`** restricts commercial use and merges multiple public sets (risk of duplicating RDD2022/Pothole-600 images across our test split!). Skip unless academic-only and fully deduplicated.
- **Crack500 / DeepCrack / EdmCrack600 / CFD:** No pothole labels and no `D00`/`D10`/`D20` sub-classification; useful primarily for Phase 7 crack **segmentation**, not Phase 6 bounding-box pothole recall.
- **IDD / IDD-D:** Useful only as **unlabeled/clean-background Indian hard negatives** (to suppress false positives on speed breakers, shadows, cow/auto-rickshaw occlusions, and unpaved shoulders) after checking portal license terms.
- **Watermarked stock images (e.g., iStock):** Never include in formal training or public benchmark datasets.

---

## 3. Recommended Local Dataset Directory Structure

Keep datasets **outside Git** (gitignored under `datasets/`), while tracking **only** lightweight manifest/split code and provenance schemas under version control:

```text
datasets/                                  # Add `datasets/` to .gitignore in Phase 6B
├── raw/                                   # Read-only unmodified downloads + LICENSE snapshots
│   ├── rdd2022_india/
│   ├── rdd2022_japan/
│   ├── rdd2022_czech/
│   ├── water_filled_dry_potholes/         # Mendeley tp95cdvgm8.1
│   ├── bharatpothole_protocol_c/          # Video-disjoint re-split
│   └── brazil_cracks_potholes/            # Optional: Mendeley t576ydh9v8.4
├── staged/                                # After dedup, format normalization & manual QA
│   ├── images/
│   └── labels_yolo_core4/                 # 0=D00, 1=D10, 2=D20, 3=D40
├── manifests/
│   ├── master_manifest.csv                # Full provenance + hash + group + domain tags
│   ├── duplicates_report.json             # Exact SHA-256 + dHash/pHash clusters removed
│   └── dataset_versions.md                # Exact download dates, DOIs, URLs & licenses
└── splits/
    ├── v2_train/                          # ONLY training-eligible images (images/ + labels/)
    ├── v2_val/                            # Early stopping & threshold tuning ONLY
    └── holdout_test_frozen/               # NEVER touched during training or tuning!
        ├── domain_a_dashcam/              # Forward-facing (JP/CZ/IN/etc.)
        ├── domain_b_closeup/              # Close-up/top-down potholes & cracks
        ├── slice_india/                   # Subset pointer list (video-disjoint Indian)
        └── slice_water_filled/            # Subset pointer list (verified water-filled)
```

### Mandatory `master_manifest.csv` Columns
`image_id`, `relative_path`, `source_dataset`, `source_license`, `original_split`, `sha256`, `dhash_64`, `group_id` *(video/route/capture-session ID)*, `country`, `domain` *(`domain_a_dashcam` | `domain_b_closeup` | `hybrid`)*, `has_water_filled_pothole` *(`true` | `false` | `unknown`)*, `label_granularity` *(`core4` | `pothole_only` | `binary_mask` | `negative`)*, `qa_status` *(`pending` | `approved` | `rejected_noisy`)*, `assigned_split` *(`train` | `val` | `holdout_test` | `excluded_dup`)*.

### Estimated Storage Footprint (vs. `185.1 GB` Free on `C:`)
- RDD2022 full archive is multi-GB (~`8–15 GB` compressed/extracted across 6 countries; **India + Japan + Czech** subset is markedly smaller — verify exact archive size before download).
- Water-Filled & Dry Potholes (`713` images): `< 1 GB` (excluding optional 2 benchmark videos).
- BharatPotHole unique frames: `< 2 GB`.
- Passos et al. Brazil (`2,235` images + PNG masks): `~1–3 GB`.
- **Total Phase 6B pilot working set:** comfortably **`~6–18 GB`** (`< 10%` of the `185.1 GB` available free disk).

---

## 4. Pre-Download Verification Checklist (Phase 6B Gate)

Before downloading any dataset:
- [ ] Confirm exact license text on the primary repository page (save a local `LICENSE.txt` / URL snapshot in `datasets/raw/<name>/`).
- [ ] Check archive size against free disk (`C:`).
- [ ] Visually inspect at least `25` random raw images + overlaid boxes to verify:
  - Camera perspective (Domain A vs. Domain B).
  - Presence of actual potholes, water-filled cavities, and Indian asphalt conditions.
  - Box tightness and absence of systematic false labels (e.g., curbs/glare labeled as potholes, as seen in `Japan_006266.txt` in Phase 1).
- [ ] Confirm whether the source already includes augmented copies (`3×`, flips, crops) — if so, acquire unaugmented base images only or cluster copies strictly via `dHash`.
