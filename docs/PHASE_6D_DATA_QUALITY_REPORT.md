# RoadVision 2.0 — Phase 6D: Data Quality, Duplicate & Leakage Report

**Date:** 2026-12-24
**Scope:** Real audit results on `21,754` inventoried images (`21,041` RDD2022 + `713` Water-Filled & Dry Potholes). Zero fabricated metrics.

---

## 1. Inventory & Annotation Validation Findings

- **Total inventoried images:** `21,754` (`0` unreadable/corrupted image files)
- **Valid images:** `21,747` (including **`8,845` empty/negative clean-road images**, all in Domain A: `train=6,147`, `validation=1,308`, `holdout_test=1,390`; Domain B has `0` empty negatives)
- **Quarantined records (never silently repaired):** **`7`**

| Image ID | Source | Exact Quarantine Reason |
| --- | --- | --- |
| `rdd2022_india_India_006389` | `rdd2022` | Upstream typo label: `invalid_or_prohibited_class:D0w0` |
| `rdd2022_japan_Japan_001265` | `rdd2022` | Zero-width degenerate bbox: `non_positive_bbox:D20:[198.0,474.0,198.0,475.0]` |
| `wfp_Pothole-261` | `water_filled_potholes` | Scale mismatch: `[1721.0,740.0,2609.0,1660.0]` on `392×806` image |
| `wfp_Pothole-262` | `water_filled_potholes` | Scale mismatch: `[1870.0,211.0,3094.0,1596.0]` on `392×806` image |
| `wfp_Pothole-268` | `water_filled_potholes` | Scale mismatch: `[1841.0,891.0,2309.0,1388.0]` on `392×806` image |
| `wfp_Pothole-271` | `water_filled_potholes` | Scale mismatch: `[1501.0,823.0,2522.0,1611.0]` on `392×806` image |
| `wfp_Pothole-487` | `water_filled_potholes` | Upstream typo label: `invalid_or_prohibited_class:o` *(author's TXT mapped it to `0`)* |

---

## 2. Duplicate, Near-Duplicate & Historical Fixture Audit

- **Exact `SHA-256` duplicates (non-canonical copies excluded from splits):** **`50`** (all `50` occurred inside Mendeley `water_filled_potholes`!)
- **Near-duplicate pairs (`64-bit dHash <= 4`, auto-clustered into `group_id`):** **`936`**
- **Manual-review pairs (`dHash 5–8`, logged in `near_duplicates.csv`, NOT auto-deleted):** **`14,098`** *(sky/horizon gradients in dashcam images produce elevated `dHash 5–8` false-neighbor rates)*
- **Multi-member duplicate clusters (`CL_XXXXXX`):** **`352`** (`2` cross-source / cross-domain clusters)
  - *Transitive chaining note:* Union-Find single-linkage clustering at `dHash <= 4` produced 1 large cluster (`CL_002831`, `104` images spanning flat-gradient RDD2022 India/Japan shots + `wfp_Pothole-577`) and 1 small cross-source pair (`CL_003959`, `rdd2022_india_India_001575` + `wfp_Pothole-453`). Because our splitter enforces **one split per cluster**, chaining is strictly conservative (zero leakage), though visually inspecting `CL_002831` is recommended before future dataset releases.

### Historical Phase 1 / Phase 5 Benchmark Fixture Overlap (`0` Placed in `train/`)

| Historical Fixture | Matched Dataset Record | Match Method | `dHash` Dist | Assigned Split |
| --- | --- | --- | :---: | --- |
| `rdd2022_czech_000010.jpg` | `rdd2022_czech_Czech_000010` | `exact_sha256` | `0` | `holdout_test` |
| `rdd2022_czech_000013.jpg` | `rdd2022_czech_Czech_000013` | `exact_sha256` | `0` | `holdout_test` |
| `rdd2022_india_001884.jpg` | `rdd2022_india_India_001884` | `exact_sha256` | `0` | `holdout_test` |
| `rdd2022_japan_006265.jpg` | `rdd2022_japan_Japan_006265` | `exact_sha256` | `0` | `holdout_test` |
| `rdd2022_japan_006266.jpg` | `rdd2022_japan_Japan_006266` | `exact_sha256` | `0` | `holdout_test` |
| `pothole_montreal_pd.jpg` | `wfp_Pothole-237` | `near_dhash` | `2` | `holdout_test` |

*Catching `pothole_montreal_pd.jpg` ↔ `wfp_Pothole-237` (`dHash=2`) prevented a real historical-benchmark contamination risk!*

---

## 3. Core-4 Class Distribution & Imbalance (Eligible Unique Records)

| Class | Total Boxes | Images Containing Class | Domain A Boxes (`RDD2022`) | Domain B Boxes (`WFP`) | Train Boxes | Val Boxes | Holdout Boxes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `D00` Longitudinal | `6,591` | `4,669` | `6,591` | `0` | `4,646` | `970` | `975` |
| `D10` Transverse | `4,446` | `2,600` | `4,446` | `0` | `3,085` | `690` | `671` |
| `D20` Alligator | `8,378` | `6,600` | `8,378` | `0` | `5,806` | `1,343` | `1,229` |
| `D40` Pothole | `6,691` | `3,732` | `5,627` | `1,064` | `4,794` | `984` | `913` |

- **Overall max/min box imbalance ratio:** **`1.88:1`** (`D20` vs `D10`) — healthy balance for Domain A.
- **Domain B scarcity (reported honestly, NOT artificially oversampled):** Only **`658` unique valid Domain B close-up images** (`3.0%` of total eligible dataset; `train=459`, `val=99`, `holdout_test=100`), containing **`D40` only** (`0` cracks, `0` clean-road negatives).
- **Water-filled vs dry pothole counts:** **`unknown_untagged = 713`** — Mendeley `tp95cdvgm8/1` filenames (`Pothole-001`..`Pothole-713`) and XML labels (`pothole`) do **not** tag water-filled vs dry status. Visually, the random contact sheet `closeup_domain_b.jpg` confirms genuine water-filled potholes are present (`4` of `9` tiles clearly show standing water: `Pothole-177`, `182`, `192`, `623`), but exact dataset-wide counts require manual tagging in a later curation step.

---

## 4. Visual Contact-Sheet Inspection (`datasets/roadvision_v2/audits/visual_samples/`, seed `42`)

- **XML ↔ YOLO parity error:** **`0.0 px`** max error across all `7` populated contact sheets (`sample_selection.json`).
- **Inspected sheets (all 7 populated sheets opened & reviewed):**
  - `D00_longitudinal_crack.jpg` (`n=9`): tight boxes on longitudinal cracks across Czech/India/Japan.
  - `D10_transverse_crack.jpg` (`n=9`): tight boxes on perpendicular cracks across Japan/Czech.
  - `D20_alligator_crack.jpg` (`n=9`): valid alligator-mesh boxes; `India_002565` and `India_007048` show faint/low-contrast cracks in dark shadows (mild upstream India label difficulty).
  - `D40_pothole_rdd2022.jpg` (`n=9`): tight small/medium dashcam potholes (`Japan`/`Czech`/`India`).
  - `india_forward_facing.jpg` (`n=9`): realistic Indian dashcam scenes with mixed traffic & clean-road negatives (`India_002749` `D20` box is broad over faded asphalt).
  - `closeup_domain_b.jpg` (`n=9`): strong tight `D40` boxes on dry, cobblestone, drain-adjacent, and **large water-filled potholes** (`Pothole-177` 4 water-filled craters, `Pothole-192`, `Pothole-623` 5 potholes, `Pothole-182`).
  - `empty_negative.jpg` (`n=9`): clean roads, crosswalks, overhead shadows, and Indian traffic hard negatives.
  - `water_filled_hint.jpg` & `dry_potholes_hint.jpg` (`n=0`): empty because Mendeley provides no water/dry filename or XML tag.

---

## 5. Remaining Limitations & Independence Caveat

1. **Pre-existing `YOLOv12s` baseline overlap:** `rezzzq/yolo12s-road-damage-rdd2022` was trained on RDD2022 `train/`. Thus **`holdout_test_v1` Domain A (`3,156` RDD2022 images) is strictly held-out for newly trained RoadVision 2.0 models, NOT guaranteed unseen for the existing `YOLOv12s` baseline.** Domain B (`100` WFP images) is genuinely unseen for RDD2022-trained models.
2. **No upstream video/route IDs:** Neither RDD2022 nor Mendeley `tp95cdvgm8/1` releases video/route/session IDs. Anti-leakage relies on exact `SHA-256` + `dHash <= 4` clustering + manual review logging (`5–8`). Distant frames from the same driving route could theoretically remain split across train/val/test.
3. **Domain B clean-negative & multi-class gap:** `water_filled_potholes` carries `D40` pothole boxes only (`0` negative close-up puddles, `0` close-up cracks). Evaluating false positives on clean wet close-ups will require additional curated negative close-up photos before claiming production readiness.
4. **BharatPotHole blocked:** Conflicting license terms (`CC BY-SA 4.0` vs `CC BY-NC-SA 4.0`) + Kaggle authentication block acquisition of additional Indian dashcam potholes.

---

## 6. Dataset Quality Gates Summary (A–J)

| Gate | Requirement | Status | Evidence / Note |
| :---: | --- | :---: | --- |
| **A** | Sources & licenses verified | **PARTIAL (Documented)** | WFP `CC BY 4.0` verified; RDD2022 license conflict noted; **BharatPotHole `BLOCKED`**. |
| **B** | Original archives & checksums recorded | **PASS** | `archive_checksums.json`: WFP SHA-256 + RDD2022 CRC-32/SHA-256 verified. |
| **C** | Images & annotations validated | **PASS** | `21,754` checked (`0` corrupt imgs, `7` quarantined explicitly without silent edits). |
| **D** | Exact duplicates identified | **PASS** | `50` exact SHA-256 duplicates detected and excluded from splits. |
| **E** | Near-duplicate & group leakage audited | **PASS w/ Caveats** | `0` SHA/group leaks, `352` clusters, `14,098` review pairs logged; no upstream video IDs. |
| **F** | Four-class mapping verified | **PASS** | `0=D00, 1=D10, 2=D20, 3=D40`; non-core labels preserved; prohibited auto-maps blocked. |
| **G** | Train & validation splits generated | **PASS** | Domain A (`14,727`/`3,156`), Domain B (`459`/`99`). |
| **H** | Independent holdout test frozen | **PASS (New Models)** | `3,256` images / `6,515` files (`mismatches=0`); `YOLOv12s` RDD2022 overlap caveat noted. |
| **I** | Contact sheets visually inspected | **PASS w/ Caveat** | `7/9` sheets inspected (`max_px_err=0.0`); `2` tag-hint sheets empty (`unknown_untagged`). |
| **J** | Statistics & attribution complete | **PASS** | `dataset_statistics.json`, `SCHEMA.md`, `PHASE_6D_DATASET_ATTRIBUTION.md`. |
