# RoadVision 2.0 — Phase 6D: Dataset Attribution & Licensing Record

**Date:** 2026-12-24
**Scope:** Exact citations, DOIs, archive checksums, license verification status, and compliance obligations for every source investigated in Phase 6D.

---

## 1. Acquired Datasets

### A. RDD2022 — Multi-National Road Damage Dataset (CRDDC'2022)
- **Subsets acquired:** `Czech`, `India`, `Japan` (`train/` labeled images + Pascal VOC XMLs only; `test/` unlabeled split skipped; `Norway`, `United_States`, `China_Drone`, `China_MotorBike` skipped).
- **Official source:** Figshare article `21431547` v1 — `https://figshare.com/articles/dataset/21431547`
- **DOI:** `10.6084/m9.figshare.21431547.v1`
- **Parent archive MD5:** `b62bd51d2ffcfaa76c60f234f0cc2bb3` (`RDD2022_released_through_CRDDC2022.zip`, `13,264,172,619` bytes)
- **Extracted country archive checksums (verified):**
  - `RDD2022_Czech.zip` (`257,117,218` B): CRC-32 `abcf66aa`, SHA-256 `94c65a4e6cfed187b193ba967f0a2b16bd4287dfe313d0962f3711afce75bf1d`
  - `RDD2022_India.zip` (`526,709,145` B): CRC-32 `f186f6f8`, SHA-256 `28eab0aa85638855e1907e63b175be2305a0accd018c54603037d3fb8cab963a`
  - `RDD2022_Japan.zip` (`1,072,598,857` B): CRC-32 `e133e2cc`, SHA-256 `76efe7acb4642da283891611670dac7e8866a1b1dd145b8a1540fd440b1328f7`
- **License status (discrepancy documented transparently):**
  - Official Figshare landing page lists **`CC BY 4.0`** *(note: Figshare v1 REST API returned `license: {value: null}`)*.
  - Upstream `https://github.com/sekilab/RoadDamageDetector` README lists **`CC BY-SA 4.0`** for images.
  - **Compliance posture:** Provide full attribution AND assume **`CC BY-SA 4.0` (ShareAlike)** if any modified/derived dataset is ever redistributed publicly.
- **Citation:**
  > Arya, D., Maeda, H., Ghosh, S. K., Toshniwal, D., & Sekimoto, Y. (2022/2024). *RDD2022: The multi-national Road Damage Dataset released through CRDDC'2022*. Figshare / *Geoscience Data Journal* 11(4):846–862. DOI: `10.6084/m9.figshare.21431547.v1` / `10.1002/gdj3.260`.

### B. An Annotated Water-Filled, and Dry Potholes Dataset for Deep Learning Applications
- **Subset acquired:** `Potholes.zip` (`713` images, `713` Pascal VOC XMLs, `713` YOLO TXTs) + `ReadMe.txt`. Videos (`Dashcam-Front.mp4`, `Dashcam-Rear.mp4`) intentionally skipped.
- **Official source:** Mendeley Data — `https://data.mendeley.com/datasets/tp95cdvgm8/1`
- **DOI:** `10.17632/tp95cdvgm8.1` (version 1)
- **Archive checksums (verified against Mendeley Public API):**
  - `Potholes.zip` (`290,505,592` B): SHA-256 `a154cab487415c02269041f674e9e790b6ca61afc1c9ac417e9f1aae3e283a22`
  - `ReadMe.txt` (`756` B): SHA-256 `ca25222cc4ed48d52f146c7a98d1c161600791046a99cdb23b24babaf6c2e7c8`
- **License (verified via Mendeley Public API):** **`CC BY 4.0`** (`http://creativecommons.org/licenses/by/4.0`).
- **Modifications indicated (CC BY 4.0 requirement):** Invalid/out-of-bounds XMLs (`Pothole-261`, `262`, `268`, `271`) and typo label `'o'` (`Pothole-487`) were quarantined without altering raw originals; `50` exact byte-identical duplicates were excluded from splits; valid `pothole` labels mapped to RoadVision core class `3` (`D40`) inside normalized YOLO exports.

---

## 2. Investigated but NOT Downloaded Sources

### C. BharatPotHole & `bharatpothole-leakage` (`BLOCKED`)
- **Research code repository:** `https://github.com/pathmanaban86/bharatpothole-leakage` — **Code License: `MIT`** *(explicitly does NOT redistribute images).*
- **Underlying dataset:** `https://www.kaggle.com/datasets/surbhisaswatimohanty/bharatpothole` (v2, `845,540,829` B) / `iWatchRoad` (`https://github.com/smlab-niser/iWatchRoad`).
- **Reason `BLOCKED`:**
  1. **License conflict:** Kaggle API metadata reports **`CC BY-SA 4.0`**, while the upstream `smlab-niser/iWatchRoad` GitHub README displays **`CC BY-NC-SA 4.0`** (Non-Commercial ShareAlike).
  2. **Authentication gate:** Kaggle dataset downloads require authenticated credentials.
- **Citation (methodology reference only):**
  > Sahoo, R. R., Mohanty, S. S., & Mishra, S. (2025). *BharatPotHole / iWatchRoadv2*, arXiv:2510.16375.  
  > Pugazhendi, P. P. *Train–Test Leakage in Pothole Detection Benchmarks: Evidence from a Video-Disjoint Re-Split of BharatPotHole*. DOI: `10.5281/zenodo.23337738`.

### D. Cracks and Potholes in Road Images (Optional — Deferred)
- **Official source:** Mendeley Data — `https://data.mendeley.com/datasets/t576ydh9v8/4`
- **DOI:** `10.17632/t576ydh9v8.4` (version 4)
- **License (verified via Mendeley Public API):** **`CC BY 4.0`**.
- **Status:** Optional binary segmentation mask resource (lane, generic crack, pothole); deferred until segmentation or pothole-mask extraction phase so generic cracks are not coerced into `D00`/`D10`/`D20`.
