# RoadVision 2.0 — Phase 6D: Dual-Domain Dataset Engineering

**Phase:** 6D (Dataset Engineering Only — NO model training, NO production app changes)
**Date:** 2026-12-24
**Base Git Checkpoint:** `5b169c8` (preserved untouched)
**Environment:** Windows 11 · Python `3.11.18` (`.venv/` unchanged) · `Pillow 13.0.0`, `OpenCV 5.1.0`, `NumPy 2.4.6` · Free disk `182.25 GB` → `176.18 GB` (`4.36 GiB` unique dataset footprint)

---

## 1. Sources Investigated & Acquisition Decisions

| # | Dataset & Official Source | Version / DOI | Verified License | Acquisition Decision | Rationale |
| :---: | --- | --- | --- | --- | --- |
| 1 | **RDD2022** — Figshare (`ndownloader.figshare.com/files/38030910`) | `10.6084/m9.figshare.21431547.v1` | **`CC BY 4.0`** *(Figshare page; v1 API returns `null`)* / **`CC BY-SA 4.0`** *(sekilab README — conflict documented!)* | **Downloaded selectively (`Czech`, `India`, `Japan` labeled `train/` only)** | Official S3 country links returned `HTTP 403`. Figshare `12.353 GiB` bundle stores all 7 country zips uncompressed (`ZIP_STORED`), enabling verified HTTP-Range extraction (`1.73 GiB`, CRC-32 verified, skipping `10.12 GiB` Norway and unlabeled `test/`). |
| 2 | **Water-Filled & Dry Potholes** — Mendeley Data | `10.17632/tp95cdvgm8.1` (v1) | **`CC BY 4.0`** *(verified via Mendeley Public API)* | **Downloaded `Potholes.zip` + `ReadMe.txt` only** (`277.05 MiB`) | Exact SHA-256 verified against Mendeley API. Both `Dashcam-Front.mp4` (`91.92 MiB`) and `Dashcam-Rear.mp4` (`89.16 MiB`) skipped per Phase 6D instructions. |
| 3 | **BharatPotHole** — Kaggle (`surbhisaswatimohanty/bharatpothole`) & `pathmanaban86/bharatpothole-leakage` | Kaggle v2 (`845.5 MB`) / Repo MIT code | **CONFLICT:** Kaggle API `CC BY-SA 4.0` vs `smlab-niser/iWatchRoad` README `CC BY-NC-SA 4.0` *(repo code `MIT` only)* | **`BLOCKED` — NOT downloaded** | Non-commercial / ShareAlike conflict plus Kaggle authentication requirement. Methodology (`Protocol C` video-disjoint re-split) documented for future use if cleared. |
| 4 | **Cracks & Potholes in Road Images** — Mendeley Data (Passos et al.) | `10.17632/t576ydh9v8.4` (v4) | **`CC BY 4.0`** *(verified via Mendeley Public API)* | **Optional — NOT downloaded** | Binary segmentation masks (lane, generic cracks, potholes); generic crack masks cannot map into `D00`/`D10`/`D20` without orientation relabeling. |

---

## 2. Directory Structure & Storage Footprint (`datasets/roadvision_v2/`, Gitignored)

All datasets sit **outside** `backend/data/` (reserved for the FastAPI SQLite app DB) and are ignored via `.gitignore` (tracking only `datasets/README.md` and `tools/dataset/`).

| Subdirectory | Logical Size (MiB) | Unique On-Disk Size (MiB) | Role |
| --- | ---: | ---: | --- |
| `sources/` | `2,047.47` | `2,047.47` | Immutable verified archives (`Potholes.zip`, `ReadMe.txt`, `RDD2022_{Czech,India,Japan}.zip`) |
| `raw/` | `1,792.09` | `1,792.09` | Immutable extracted originals (`713` WFP × 3 + `21,041` RDD2022 × 2) |
| `interim/` | `120.54` | `120.54` | Intermediate JSONL artifacts (`inventory`, `validated_records`, `deduped_records`, `split_records`) |
| `manifests/` | `9.38` | `9.38` | `master_manifest.csv` (`21,754` rows, relative paths only) + `SCHEMA.md` |
| `audits/` | `7.80` | `7.80` | Duplicate, annotation, leakage, stats JSON/CSVs + `visual_samples/` contact sheets |
| `splits/` | `1,598.75` | `1,598.75` | Domain-separated `train/` & `validation/` (NTFS hardlinks) + copied `holdout_test/` |
| `frozen/` | `240.41` | `240.41` | Immutable `holdout_test_v1` copy + `checksums.sha256` + policy + attribution |
| `attribution/` | `0.01` | `0.01` | `source_inspection.json` + `archive_checksums.json` |
| **TOTAL** | **`5,816.45`** | **`4,460.78` (`4.36 GiB`)** | `< 2.4%` of original `182.25 GB` free disk (`176.18 GB` remaining on `C:`) |

---

## 3. Core 4-Class Taxonomy & Label Normalization

```text
0 = D00 = Longitudinal Crack
1 = D10 = Transverse Crack
2 = D20 = Alligator Crack
3 = D40 = Pothole
```

- **RDD2022:** `D00`, `D10`, `D20`, `D40` preserved directly. Non-core labels (`D01: 179`, `D11: 45`, `D43: 793`, `D44: 5,057`, `D50: 3,581`) preserved in metadata as non-core and **excluded** from core-4 YOLO TXT exports.
- **Water-Filled & Dry Potholes (`tp95cdvgm8/1`):** Verified label `pothole` (`1,156` XML instances) mapped to `D40`. Upstream typo `o` (`1` instance in `Pothole-487.xml`) **rejected and quarantined** rather than silently coerced.
- **Prohibited auto-mappings enforced in `normalize_labels.py`:** generic `crack`/`cracks`, `edge cracking`, `patching`, and `rutting` are never coerced into `D00`, `D10`, `D20`, or `D40`.

---

## 4. Two-Domain Split Design & Frozen Holdout Test

Splits are created **separately per domain** using deterministic seeded group allocation (`--seed 42`, target `70% / 15% / 15%`), enforcing:
1. `0` exact `SHA-256` overlaps across splits.
2. `0` `group_id` / `CL_XXXXXX` cluster overlaps across splits (including `2` cross-source/cross-domain clusters locked together).
3. `0` historical Phase 1 / Phase 5 fixture matches in `train/` (all `6` matches forced into `holdout_test`).

| Domain | Train | Validation | Holdout Test (Frozen) | Excluded Dup | Quarantined | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `domain_a_forward_facing` (`RDD2022`) | `14,727` | `3,156` | `3,156` | `0` | `2` | `21,041` |
| `domain_b_closeup` (`WFP`) | `459` | `99` | `100` | `50` | `5` | `713` |
| **Total** | **`15,186`** | **`3,255`** | **`3,256`** | **`50`** | **`7`** | **`21,754`** |

### Country Breakdown

| Country | Train | Validation | Holdout Test | Excluded Dup | Quarantined | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Czech (`RDD2022`) | `1,982` | `425` | `422` | `0` | `0` | `2,829` |
| India (`RDD2022`) | `5,394` | `1,156` | `1,155` | `0` | `1` | `7,706` |
| Japan (`RDD2022`) | `7,351` | `1,575` | `1,579` | `0` | `1` | `10,506` |
| United Kingdom (`WFP`) | `459` | `99` | `100` | `50` | `5` | `713` |

### Frozen Holdout Checksums (`datasets/roadvision_v2/frozen/holdout_test/`)
- **Frozen version:** `holdout_test_v1` (`2026-12-24T19:55:37.938694Z`)
- **Total images / checksummed files:** `3,256` images / `6,515` files (`mismatches=0` verified)
- **`frozen_manifest.csv` SHA-256:** `eda5fdc3752dcdb4c4b6cb2eef42a6927cb8b14e309411985f72866907f6693b`
- **`checksums.sha256` file SHA-256:** `db54697f47544d31df73f40fabb768e883b53d1a2dbc90ef5b323b3f3661524e`
- **Access policy:** `frozen/holdout_test/TEST_ACCESS_POLICY.md` prohibits any training, augmentation, hyperparameter tuning, or threshold calibration script from reading holdout files.

> **Bug caught & fixed during Phase 6D:** Initial grouping treated Mendeley's generic sequential filenames (`Pothole-001`..`Pothole-713`) as one video series (`wfp_series_pothole`, `561` images), forcing `557` Domain B images into `holdout_test`. Fixed `_infer_mendeley_group()` in [inventory.py](file:///c:/Users/muzam/Desktop/RoadVision/tools/dataset/inventory.py) so generic prefixes keep per-image IDs while all actual `CL_XXXXXX` duplicate clusters and historical-fixture locks remain enforced, then rebuilt all splits, manifests, frozen bundle, and statistics cleanly.

---

## 5. Reproducible Pipeline (`tools/dataset/`)

See [tools/dataset/README.md](file:///c:/Users/muzam/Desktop/RoadVision/tools/dataset/README.md) for full CLI flags. Sequence executed:

1. `.\.venv\Scripts\python.exe -m tools.dataset.inspect_sources`
2. `.\.venv\Scripts\python.exe -m tools.dataset.download_datasets --countries Czech India Japan --workers 4 --chunk-mib 8`
3. `.\.venv\Scripts\python.exe -m tools.dataset.inventory`
4. `.\.venv\Scripts\python.exe -m tools.dataset.validate_annotations`
5. `.\.venv\Scripts\python.exe -m tools.dataset.deduplicate --near-threshold 4 --review-threshold 8`
6. `.\.venv\Scripts\python.exe -m tools.dataset.build_splits --seed 42 --train-ratio 0.70 --val-ratio 0.15 --copy-mode hardlink`
7. `.\.venv\Scripts\python.exe -m tools.dataset.build_manifest`
8. `.\.venv\Scripts\python.exe -m tools.dataset.freeze_holdout`
9. `.\.venv\Scripts\python.exe -m tools.dataset.generate_statistics`
10. `.\.venv\Scripts\python.exe -m tools.dataset.generate_contact_sheets --seed 42 --per-sheet 9`
