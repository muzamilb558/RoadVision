# RoadVision — Phase 5A & 5A.1: Road Damage DET Cloud Benchmark & Investigation

**Project:** Road Damage Detection & Severity Prioritization (RoadVision)
**Phases:** 5A (Cloud Evaluation Setup & 4-Image Run) + 5A.1 (Zero-Prediction Root-Cause Investigation) + 5A.2 (Domain-Matched Close-Up Pothole Validation)
**Date:** 2026-12-22
**Status:** **Completed — Case A confirmed on close-up pothole (`pothole_kyiv_cc0.jpg`: 1 pothole at `0.8253`, 4 total detections). Models are complementary domain specialists; production `YOLOv12s` remains unchanged.**

> **Missing test image note:** The unannotated original `istockphoto-929942316-612x612.*` (two large water-filled potholes) is still absent from `outputs/model_tests/original/` (only annotated copies exist in `outputs/inference/`). It was **not** substituted with an annotated image.

---

## 1. Executive Summary

- **Phase 5A run (`confidence=0.25`, `iou=0.45`, 4 images):** Roboflow authentication, model resolution, and HTTP 200 inference all succeeded, yet `road-damage-det-us3xf/1` returned **`"predictions": []`** on all 4 unannotated images (`rdd2022_india_001884.jpg`, `rdd2022_japan_006265.jpg`, `rdd2022_czech_000013.jpg`, `rdd2022_japan_006266.jpg`).
- **Phase 5A.1 offline code & SDK audit:** **No bug found** in our client, threshold forwarding, base64 image encoding, model ID, or normalization pipeline. Raw server JSON itself contained `"predictions": []`.
- **Phase 5A.1 single controlled request (`rdd2022_india_001884.jpg`, `confidence_threshold=0.05`, `max_requests=1`):** Still returned **`"predictions": []`** (`time: 10.5 ms` internal, `1,705.1 ms` RTT).
- **Primary conclusion (CONFIRMED in Phase 5A.2):** **Camera-perspective domain mismatch** explained the zero predictions! On **4 elevated RDD2022 dashcam photos**, `road-damage-det-us3xf/1` returned `0` detections (even at `conf=0.05` on India). When tested on **1 domain-matched close-up pothole photo** (`pothole_kyiv_cc0.jpg`), the **exact same endpoint and threshold (`conf=0.25`)** returned **4 detections** including the giant central **`pothole` at `0.8253`**.
- **No further API credits spent:** Exactly 1 request was executed for Phase 5A.2 (6 total across Phases 5A + 5A.1 + 5A.2).

---

## 2. Verified Model Metadata (Live Authenticated Roboflow API)

Fetched read-only from `GET https://api.roboflow.com/roof-test-19wtm/road-damage-det-us3xf/1` (zero inference credits used):

| Field | Verified Value |
| --- | --- |
| Workspace / Project ID | `roof-test-19wtm/road-damage-det-us3xf` (`"road damage dét"`, public) |
| Model ID (tested) | `road-damage-det-us3xf/1` *(Note: version `2` exists but has **no** trained model attached)* |
| Serverless Endpoint | `https://serverless.roboflow.com/road-damage-det-us3xf/1` |
| Resolved Runtime (from inference JSON) | `backend: onnx`, `quantization: fp32`, `model_package_id: 341349e9c9f96e1bbe9f80d3dd33e463` |
| Architecture / Training | **`yolov8n`** (`"Roboflow 3.0 Object Detection (Fast)"`), `300` epochs, `Tesla T4`, `COCO` checkpoint |
| Preprocessing | `auto-orient: true`, `resize: Stretch to 640×640` |
| Augmentations (v1) | `3×` versions (`9,388` images from `3,912` base: `8,214` train / `783` valid / `391` test), `flip: horizontal`, `crop: 0–20%` |
| License | **`CC BY 4.0`** |
| Publisher-reported v1 validation metrics *(NOT our measured benchmark)* | `mAP@50: 86.95%`, `mAP@50-95: 68.79%`, `Precision: 87.64%`, `Recall: 81.72%` (`783` images, `4,264` targets) |

### Dataset Class Counts & Publisher-Reported Validation Metrics

| Class | Base Dataset Instances | Valid Targets (`783` imgs) | Valid Precision | Valid Recall | Valid mAP@50 |
| --- | ---: | ---: | ---: | ---: | ---: |
| `pothole` | 9,549 (45.5%) | 1,934 | 94.5% | 87.2% | 92.3% |
| `longitudinal cracking` | 3,432 (16.3%) | 689 | 86.4% | 68.4% | 80.9% |
| `transverse cracking` | 2,933 (14.0%) | 557 | 87.8% | 77.6% | 84.2% |
| `alligator cracking` | 2,795 (13.3%) | 592 | 90.1% | 85.6% | 91.6% |
| `edge cracking` | 941 (4.5%) | 232 | 87.9% | 76.3% | 82.9% |
| `patching` | 771 (3.7%) | 151 | 80.4% | 81.6% | 81.2% |
| `rutting` | 578 (2.8%) | 109 | 86.3% | 95.4% | 95.6% |

> **Discrepancy check:** Initial prompt reported `mAP@50: 87.0%`, `Precision: 87.6%`, `Recall: 81.7%`, `CC BY 4.0`, and 7 classes — all match the live API metadata rounded to 1 decimal (`86.95%`, `87.64%`, `81.72%`). However, note that **version 1 is a `yolov8n` model**, not a transformer/DETR or YOLOv12 model, despite the name "Road Damage DET".

---

## 3. Offline Implementation Audit (`inference-sdk==1.11.0`)

Verified directly against `inference_sdk/http/client.py`, `inference_sdk/http/entities.py`, and `_prepare_infer_from_api_v0_request_data()` offline with a dummy key:

| Check | Result | Evidence |
| --- | --- | --- |
| Confidence threshold configured? | **Yes** | `InferenceConfiguration(confidence_threshold=0.25, iou_threshold=0.45, api_key_transport="header")` |
| Actually sent on the wire? | **Yes** | `client_mode: HTTPClientMode.V0` → `params = {'confidence': 0.25, 'overlap': 0.45, 'allow_reduced_mask_resolution': False, 'disable_active_learning': False}` (and `0.05` on the Phase 5A.1 run). Scale is `0.0–1.0` per Roboflow Serverless docs. |
| Image payload format intact? | **Yes** | Base64 JPEG (`75,832` chars for `56,874`-byte `rdd2022_india_001884.jpg`), `scaling_factor = None`, server echoed exact image dimensions (`720×720`, `600×600`). |
| Correct model ID called? | **Yes** | URL `https://serverless.roboflow.com/road-damage-det-us3xf/1`; raw response confirmed `resolved_model.model_id == "road-damage-det-us3xf/1"`. |
| Normalization dropping boxes? | **No** | Raw API JSON itself returned `"predictions": []` on every request. |
| API key kept out of URLs & logs? | **Yes** | Sent only in `Authorization` header (`api_key_transport="header"`). |
| Preprocessing mismatch? | **No client mismatch; server applies Stretch 640×640** | Model metadata lists `auto-orient: true` + `Stretch to 640×640`. Client sent original aspect-ratio JPEGs (`720×720` and `600×600`, already square 1:1 — so stretching causes zero aspect distortion!). |
| CLI enhancement added | **Yes** | Added `--confidence-threshold` (aliased to `--conf`, validated in `(0, 1]`, default `0.25`) to both `roboflow_client.py` and `evaluate.py`, forwarding directly into `InferenceConfiguration`. |

---

## 4. Phase 5A & 5A.1 Actual Results Comparison

### Phase 5A Baseline Run (`conf=0.25`, `iou=0.45`) + Phase 5A.1 Single Check (`conf=0.05`)

| Image | Local YOLOv12s (`cuda:0`, `conf=0.25`) | Cloud Road Damage DET (`conf=0.25`) | Cloud Road Damage DET (`conf=0.05`, Phase 5A.1) |
| --- | --- | --- | --- |
| `istockphoto-929942316-612x612.*` *(water-filled potholes)* | *(Missing unannotated original; prior annotated output had `D40 0.27` shifted, missed lower pothole, FP `D40 0.48`)* | **Not run (missing original)** | **Not run (missing original)** |
| `rdd2022_india_001884.jpg` *(India, train split)* | **1 det** · `43.3 ms` · `D20` `0.8500` `[546, 521, 720, 660]` | **0 det** · internal `10.8 ms` · RTT `2,791.4 ms` | **0 det** · internal `10.5 ms` · RTT `1,705.1 ms` |
| `rdd2022_japan_006265.jpg` *(Japan, test split)* | **2 det** · `26.9 ms` · `D20` `0.8969`; `D10` `0.2620` | **0 det** · internal `6.3 ms` · RTT `1,626.0 ms` | *Not re-run (quota conserved)* |
| `rdd2022_czech_000013.jpg` *(Clean control)* | **0 det** · `25.4 ms` | **0 det** · internal `6.8 ms` · RTT `1,451.2 ms` | *Not re-run (quota conserved)* |
| `rdd2022_japan_006266.jpg` *(Multi-damage, test)* | **2 det** · `50.1 ms` · `D00` `0.8192`; `D10` `0.7982` | **0 det** · internal `7.1 ms` · RTT `1,665.9 ms` | *Not re-run (quota conserved)* |

### Exact Raw Cloud Response (Phase 5A.1, `rdd2022_india_001884.jpg`, `conf=0.05`)

Stored separately in `outputs/model_experiments/road_damage_det/raw/phase5a1_india_conf005.json` (original baseline JSONs untouched):

```json
{
  "inference_id": "a1454360-9952-46ae-bfe6-47e873e1e5a8",
  "time": 0.010537693277001381,
  "resolved_model": {
    "model_id": "road-damage-det-us3xf/1",
    "model_package_id": "341349e9c9f96e1bbe9f80d3dd33e463",
    "backend": "onnx",
    "quantization": "fp32"
  },
  "image": {
    "width": 720,
    "height": 720
  },
  "predictions": []
}
```

---

## 5. Interpretation & Model Compatibility Findings

1. **Threshold filtering is NOT the cause:** Lowering `confidence_threshold` from `0.25` to `0.05` still returned zero predictions on `rdd2022_india_001884.jpg`.
2. **Dataset/domain perspective mismatch is the strongest evidence-backed explanation:**
   - Visually inspecting `project.icon.original` from `roof-test-19wtm/road-damage-det-us3xf` shows a **ground-level macro close-up** where a single giant water-filled pothole spans the lower half of the image — the exact *opposite* geometry of RDD2022's forward-facing windshield dashcam views.
   - Its `783` validation images contain `4,264` annotated defects (`~5.4` targets/image, `45.5%` potholes), consistent with close-up/densely-annotated road-surface datasets rather than sparse elevated highway dashcams.
3. **Also note secondary unverified possibility:** Roboflow's hosted `onnx`/`fp32` model artifact itself could behave differently from the original training checkpoint, or the model's logit scores on distant dashcam cracks may simply fall below `0.05` — we cannot separate those two without testing **one close-up pothole image** matching the dataset's domain (e.g., `pothole_kyiv_cc0.jpg` or the unannotated `istockphoto-929942316-612x612.*`).
4. **Latency observation:** Even ignoring detection quality, cloud HTTP RTT was **`1,451–2,791 ms`** per image (`~50×–100×` slower end-to-end than local GPU steady-state **`25–50 ms`**). Internal server compute (`6.3–10.8 ms`) is fast, so virtually all latency is network/cold-routing overhead.

---

## 6. Phase 5A.2 — Domain-Matched Close-Up Pothole Validation (`pothole_kyiv_cc0.jpg`)

### Experiment Setup & Independence Note
- **Image:** `outputs/model_tests/original/pothole_kyiv_cc0.jpg` (`960×540`, `174,897` bytes) — Wikimedia Commons (*A pothole in Dilova Street in Kyiv.jpg*, CC0).
- **Suitability:** Clearly visible giant water-filled pothole/sinkhole from a close-up road-surface viewpoint (slightly higher angle than `project.icon.original`).
- **Independence caveat:** Provenance (CC0 Kyiv street photo, separate from RDD2022 and distinct from the US parking-lot sample `project.icon.original`) indicates plausible independence, though exhaustive deduplication against all `3,912` training images of `road-damage-det-us3xf` could not be performed because Universe HTML is Cloudflare-gated (`HTTP 403`).
- **Security verified prior to request:** `.env` exists and holds non-empty `ROBOFLOW_API_KEY`; `.env.example` contains only an empty placeholder; `git check-ignore -v .env` confirmed `.env` is ignored.
- **Single request executed:** `model_id=road-damage-det-us3xf/1`, `confidence_threshold=0.25`, `iou_threshold=0.45`, `max_requests=1`.

### Side-by-Side Comparison (`pothole_kyiv_cc0.jpg`, `960×540`, `conf=0.25`)

| Parameter | Local YOLOv12s (`cuda:0`, Phase 1 baseline) | Cloud Road Damage DET (`road-damage-det-us3xf/1`, Phase 5A.2) |
| --- | --- | --- |
| Detection count | `4` | `4` |
| Main central pothole detected? | **No** (`0` `D40` boxes) | **Yes** (`pothole`, `conf=0.8253`, `[101, 104, 699, 377]`) |
| Other detections | `D00` `0.8293` `[150, 11, 205, 113]`; `D10` `0.5654` `[77, 406, 214, 433]`; `D20` `0.5238` `[0, 179, 150, 476]`; `D10` `0.4403` `[241, 59, 670, 99]` | `transverse cracking` `0.5916` `[281, 57, 653, 86]`; `patching` `0.5793` `[35, 338, 910, 540]`; `alligator cracking` `0.5776` `[0, 225, 81, 392]` |
| Inference / wall time | `214.6 ms` cold GPU first-image (`129.2 ms` inf; steady-state `25–50 ms` on later images) | `3,019.8 ms` HTTP RTT (`11.4 ms` internal ONNX FP32 compute) |
| Localization / visual review | Missed giant central crater; tight boxes on top-left `D00`, top `D10`, left `D20`, lower-left `D10` | **Strong localization** on giant central pothole (minor right/bottom edge trim), tight top `transverse cracking`, good left `alligator cracking` |
| Likely false positives | None on the 4 crack boxes | **`patching` (`0.5793`) spans nearly the entire lower intact asphalt strip (`[35, 338, 910, 540]`)** — overly broad / likely false positive |
| Missed visible damage | Giant central pothole/sinkhole | Top-left longitudinal crack (`D00`) and distinct lower-left transverse crack |

*Raw confidence values across YOLOv12s and YOLOv8n (`road-damage-det-us3xf/1`) are **not** directly comparable as equivalent probabilities.*

### Exact Raw Cloud Response (`outputs/model_experiments/road_damage_det/raw/phase5a2_closeup_pothole.json`)

```json
{
  "inference_id": "7c966b50-af11-4793-8968-c7c3289a7ffd",
  "time": 0.01141262799501419,
  "resolved_model": {
    "model_id": "road-damage-det-us3xf/1",
    "model_package_id": "341349e9c9f96e1bbe9f80d3dd33e463",
    "backend": "onnx",
    "quantization": "fp32"
  },
  "image": {
    "width": 960,
    "height": 540
  },
  "predictions": [
    {
      "x": 400.0,
      "y": 240.5,
      "width": 598.0,
      "height": 273.0,
      "confidence": 0.8253150582313538,
      "class": "pothole",
      "class_id": 4,
      "detection_id": "a6f79227-7717-43b6-b7e2-a27f438f9f85"
    },
    {
      "x": 467.0,
      "y": 71.5,
      "width": 372.0,
      "height": 29.0,
      "confidence": 0.5916482210159302,
      "class": "transverse cracking",
      "class_id": 6,
      "detection_id": "c4c0f0e4-1406-44ff-af01-94c366b1470a"
    },
    {
      "x": 472.5,
      "y": 439.0,
      "width": 875.0,
      "height": 202.0,
      "confidence": 0.5793183445930481,
      "class": "patching",
      "class_id": 3,
      "detection_id": "4d75ac5a-eb1e-421f-ac34-01d4c4c90de5"
    },
    {
      "x": 40.5,
      "y": 308.5,
      "width": 81.0,
      "height": 167.0,
      "confidence": 0.5775919556617737,
      "class": "alligator cracking",
      "class_id": 0,
      "detection_id": "11ce6112-e7f1-4eeb-ab35-61785aaf68bd"
    }
  ]
}
```

### Generated Visual Outputs (Gitignored)
- Cloud annotated: `outputs/model_experiments/road_damage_det/annotated/pothole_kyiv_cc0_road_damage_det.jpg`
- Local baseline annotated: `outputs/model_experiments/road_damage_det/annotated/pothole_kyiv_cc0_yolo12s.jpg`
- 3-panel comparison strip: `outputs/model_experiments/road_damage_det/comparisons/pothole_kyiv_cc0_comparison.jpg`

---

## 7. Final Production Recommendation

**Keep local `YOLOv12s RDD2022` as the primary production model — do NOT replace it with `road-damage-det-us3xf/1`.**

| Criterion | Local `YOLOv12s RDD2022` | Cloud `road-damage-det-us3xf/1` (`yolov8n`) |
| --- | --- | --- |
| Close-up giant pothole (`pothole_kyiv_cc0.jpg`) | Missed central crater (`0` pothole boxes) | **Detected (`0.8253`)** + good crack boxes, 1 broad likely-FP `patching` box |
| Dashcam RDD2022 views (`4` photos) | **Strong** (`5` detections across 3 damaged, `0` FP on clean control) | **Failed to generalize** (`0` detections across all 4, incl. `conf=0.05` on India) |
| Latency (end-to-end) | **25–50 ms** steady-state local GPU | **1,451–3,020 ms** HTTP RTT (`6.3–11.4 ms` server compute) |
| Offline reliability & cost | **100% offline, no API key, no quota** | Requires internet, `ROBOFLOW_API_KEY`, and cloud quota |
| License | Card `MIT` / checkpoint & Ultralytics **`AGPL-3.0`** | **`CC BY 4.0`** (verified via API metadata) |

**Strategic takeaway:** Case A proves the two models are **complementary domain specialists**, not substitutes. If a future phase adds dual-model support, keep **local YOLOv12s** as the default offline detector and offer **`road-damage-det-us3xf/1`** only as an *opt-in* secondary "Close-Up Pothole Scan (Cloud)" button with honest `patching` false-positive and latency disclaimers. No production module (`backend/app/`, `frontend/`, `severity.py`) was modified.

---

## 8. Phase 5B Integration Note (2026-12-22)

Following the recommendation above, Phase 5B added an **optional, explicitly opt-in** `Experimental Close-Up Pothole Scan` mode (`POST /api/experiments/close-up-pothole-scan`) alongside the unchanged local `YOLOv12s` production pipeline (`POST /api/predict`).

- Local `YOLOv12s` remains the default offline mode (`detector.py`, `model_loader.py`, and `severity.py` untouched).
- Cloud predictions keep exact original labels, require server-side `ROBOFLOW_API_KEY` + explicit frontend upload consent, perform zero automatic retries, bypass the production severity engine, and are never merged into local dashboard metrics or CSV exports.
- The single-example close-up validation caveat (`pothole_kyiv_cc0.jpg`, plus likely false-positive `patching` box) is surfaced directly in the API response and UI.
- See [DUAL_MODEL_ARCHITECTURE.md](DUAL_MODEL_ARCHITECTURE.md) for full architecture, security, and testing details. *(No new live cloud requests were executed during Phase 5B; all 19 new backend tests use mocked HTTP responses.)*
