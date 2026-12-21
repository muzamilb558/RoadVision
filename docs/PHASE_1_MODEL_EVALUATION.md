# RoadVision — Phase 1: Project Inspection & Model Evaluation

**Project:** Road Damage Detection & Severity Prioritization (RoadVision)
**Phase:** 1 — Workspace Inspection and AI Model Verification
**Date:** 2026-12-21
**Status:** Complete — real local GPU inference verified on real road photographs.

---

## 1. Environment & Workspace Inspection

| Item | Observed Value |
| --- | --- |
| Workspace path | `c:\Users\muzam\Desktop\RoadVision` |
| Initial workspace contents | Empty directory (no pre-existing datasets, weights, source code, or sample images) |
| Operating System | Windows 11 (`Microsoft Windows NT 10.0.26300.0` / `Windows-10-10.0.26300-SP0`) |
| Global Python interpreters | `C:\Users\muzam\AppData\Local\Python\bin\python.exe` (Python 3.14.7); WindowsApps `python.exe`/`python3.exe` aliases returned OS error 1920 (`file cannot be accessed`); `uv 0.13.10` available with managed CPython 3.11.18 and 3.14.10 |
| Project virtual environment | `.venv` created via `uv` using CPython **3.11.18** (`c:\Users\muzam\Desktop\RoadVision\.venv\Scripts\python.exe`) |
| GPU | **NVIDIA GeForce RTX 3050 Laptop GPU** (4,095.5 MiB VRAM, driver `617.14`, CUDA UMD `13.4`) |
| PyTorch CUDA support | Verified: `torch 2.11.0+cu128`, `torchvision 0.26.0+cu128`, `torch.cuda.is_available() == True` (`cuda:0`) |
| Pre-installed ML packages in global Python 3.14 | Web/utility packages present (`fastapi`, `uvicorn`, `huggingface_hub`, `numpy`, `requests`, `pydantic`, etc.); no PyTorch/Ultralytics/OpenCV installed globally |
| Existing API keys in environment | None matching `ROBOFLOW*`, `HF_TOKEN`, or `HUGGING*` |

---

## 2. Candidates Investigated

### Candidate A — Roboflow YOLOv12 Road Damages Detection
- **URL:** https://universe.roboflow.com/yolo-sfvlm/road-damages-detection-9gt0k
- **Hosted Endpoint:** `https://detect.roboflow.com/road-damages-detection-9gt0k/1`
- **Availability:** Hosted inference endpoint exists (version `1`). A direct POST without credentials returned `HTTP 401 Unauthorized {"status":401,"message":"Unauthorized api_key"}`. The Roboflow Universe web page returned `HTTP 403 Forbidden` to automated HTTP requests (no attempt was made to bypass access controls).
- **Supported classes (from web search; secondary source due to HTTP 403 on page):** 7 classes — `D00` (Longitudinal crack), `D10` (Transverse crack), `D20` (Alligator crack), `D40` (Pothole), `D43` (Damaged crosswalk), `D44` (Damaged paint), `D50` (Manhole cover).
- **Weights & local deployment:** Requires Roboflow account/API key to export weights or call the hosted API. No `ROBOFLOW_API_KEY` is configured locally.
- **License:** Web search snippets report MIT / CC BY for the Roboflow Universe project; could not be directly verified from the Universe page HTML due to HTTP 403.

### Candidate B — Hugging Face YOLOv12s Road Damage (RDD2022) **(SELECTED)**
- **URL:** https://huggingface.co/rezzzq/yolo12s-road-damage-rdd2022
- **Repository:** Public, ungated, non-private (`lastModified`: `2025-12-07`).
- **Checkpoint:** `yolo12s_RDD2022_best.pt` — **18,966,618 bytes (~18.97 MB)**, 9,255,071 parameters, 640×640 input, saved with Ultralytics `8.3.205` (`model: yolo12s.pt`, `epochs: 300`, `batch: 32`, `imgsz: 640`).
- **Architecture:** YOLOv12-small (with A2C2f attention modules).
- **Local runtime compatibility:** Although the repo's `handler.py` installs `git+https://github.com/sunsmarterjie/yolov12.git@3bca22b336e96cfdabfec4c062b84eef210e9563`, official **`ultralytics==8.4.251`** loaded `yolo12s_RDD2022_best.pt` natively on CUDA (`cuda:0`) and CPU with zero custom forks required.
- **Supported classes (5):** `D00`, `D10`, `D20`, `D40`, `Repair`.
- **License:** Model card YAML declares **`MIT`**, **however** the embedded checkpoint metadata (`ckpt['license']`) and the runtime framework (`ultralytics` / `sunsmarterjie/yolov12`) both declare **`AGPL-3.0 (https://ultralytics.com/license)`**. Treat the combined deployment as **AGPL-3.0** unless verified otherwise with Ultralytics.

### Candidate C — Hugging Face YOLOv8s Road Damage (RDD2022 / DetectionBench) *(Alternative/Comparison)*
- **URL:** https://huggingface.co/dronefreak/rdd2022-yolov8s
- **Repository:** Public, ungated, non-private.
- **Checkpoint:** `best.pt` — **22,521,194 bytes (~22.52 MB)**, 11,137,148 parameters, 640×640 input, saved with Ultralytics `8.4.153` (`model: yolov8s.pt`, `epochs: 50`, `batch: 16`, `imgsz: 640`). Also ships `model.safetensors`.
- **Supported classes (4):** `longitudinal_crack` (0), `transverse_crack` (1), `alligator_crack` (2), `pothole` (3).
- **License:** **`AGPL-3.0`** (both model card YAML and embedded checkpoint/Ultralytics runtime).
- **Empirical note:** Although fast, visual inspection revealed two large false-positive `pothole` bounding boxes on `rdd2022_japan_006266.jpg` (covering the curb/sidewalk and guardrail/windshield glare), which mirror class-`3` annotations present in the `dronefreak/RDD2022` test label file itself (`Japan_006266.txt`).

---

## 3. Side-by-Side Comparison

> **Note:** No advertised mAP / accuracy metrics are compared across models because the candidates were trained and evaluated on different dataset splits and class taxonomies.

| Criteria | Candidate A (Roboflow YOLOv12) | Candidate B (HF YOLOv12s RDD2022) | Candidate C (HF YOLOv8s RDD2022) |
| --- | --- | --- | --- |
| Model loads | Not tested (HTTP 401 without API key) | **Yes** (118.0 ms, native Ultralytics `8.4.251`) | **Yes** (63.9 ms, native Ultralytics `8.4.251`) |
| Inference works | Not tested (API key missing) | **Yes** (real GPU + CPU inference verified) | **Yes** (real GPU + CPU inference verified) |
| Supported classes | 7 (`D00`, `D10`, `D20`, `D40`, `D43`, `D44`, `D50`)* | 5 (`D00`, `D10`, `D20`, `D40`, `Repair`) | 4 (`longitudinal_crack`, `transverse_crack`, `alligator_crack`, `pothole`) |
| Bounding boxes | Not verified | **Yes** — tight, accurate `xyxy` on road cracks & dashcam scenes | **Yes** — includes false-positive `pothole` boxes on curb/glare in `Japan_006266` |
| Execution speed (640px) | N/A (cloud API) | GPU avg **72.3 ms/img** (steady-state 28.3–34.9 ms); CPU steady-state **275.4 ms** | GPU avg **34.3 ms/img** (steady-state 19.4–22.7 ms); CPU steady-state **151.3 ms** |
| API requirements | **Requires `ROBOFLOW_API_KEY`** | **None** (fully offline after download) | **None** (fully offline after download) |
| Local deployment | Blocked without exporting weights via account | **Easy** (18.97 MB `.pt`, standard `ultralytics`) | **Easy** (22.52 MB `.pt`, standard `ultralytics`) |
| License checked | Secondary source only (`MIT`/`CC BY`, page HTTP 403)* | Card: `MIT`; Checkpoint & runtime: **`AGPL-3.0`** | Card, checkpoint & runtime: **`AGPL-3.0`** |

*\*Secondary source via web search because `universe.roboflow.com` returned HTTP 403.*

---

## 4. Selected Model

**Selected:** **Candidate B — `rezzzq/yolo12s-road-damage-rdd2022`**

### Rationale
1. **Verified real local inference:** Loaded cleanly with standard `ultralytics==8.4.251` on the local RTX 3050 GPU without requiring any third-party git fork or API key.
2. **Superior visual detection quality in testing:** Produced tight, well-aligned bounding boxes across real road-view images (11 detections across 7 test images, 0 false positives on the clean-road control image `rdd2022_czech_000013.jpg`), and avoided the false-positive `pothole` detections on curbs/glare seen in Candidate C.
3. **Richer road-maintenance taxonomy:** Includes `Repair` alongside the four core RDD2022 damage classes (`D00`, `D10`, `D20`, `D40`), which aligns well with a severity prioritization workflow.
4. **Offline demonstration reliability:** Small 18.97 MB checkpoint runs in ~30 ms/image steady-state on the local GPU (~275 ms/image on CPU), eliminating internet/API quota risks during a live college demo.
5. **Licensing clarity:** Suitable for academic/mini-project use; AGPL-3.0 terms for the embedded checkpoint and Ultralytics runtime are documented explicitly.

---

## 5. Supported Classes (Selected Model)

| Class ID | Code | Meaning |
| --- | --- | --- |
| 0 | `D00` | Longitudinal Crack |
| 1 | `D10` | Transverse Crack |
| 2 | `D20` | Alligator Crack |
| 3 | `D40` | Pothole |
| 4 | `Repair` | Repaired Area |

---

## 6. Required Dependencies

Listed in [requirements-test.txt](file:///c:/Users/muzam/Desktop/RoadVision/backend/model_verification/requirements-test.txt):
- **Python:** 3.11.18 (isolated `.venv`)
- **PyTorch (CUDA 12.8):** `torch==2.11.0+cu128`, `torchvision==0.26.0+cu128`
- **Detection framework:** `ultralytics==8.4.251`, `ultralytics-thop==2.2.6`
- **Utilities:** `huggingface-hub==2.8.0`, `pillow==13.0.0`, `opencv-python==5.1.0.95` (`opencv-python-headless==5.1.0.95`), `numpy==2.4.6`, `pyyaml==6.0.5`, `scipy==1.17.1`, `matplotlib==3.11.2`, `tqdm==4.70.2`, `psutil==7.2.2`, `pandas==3.1.2`, `seaborn==0.13.2`

---

## 7. Test Images Used

All 7 unannotated real road photographs are stored in `outputs/model_tests/original/`:

| Filename | Resolution | Source & License | Visual Content |
| --- | --- | --- | --- |
| `pothole_kyiv_cc0.jpg` | 960×540 | Wikimedia Commons (*A pothole in Dilova Street in Kyiv.jpg*, CC0) | Close-up deep collapsed pothole/sinkhole with surrounding cracks |
| `pothole_montreal_pd.jpg` | 960×720 | Wikimedia Commons (*Pothole in Villeray, Montréal.jpg*, Public Domain) | Close-up deep pothole with glove for scale and edge cracking |
| `pothole_potomac_ccbysa.jpg` | 960×720 | Wikimedia Commons (*Pothole in Potomac after rain.jpg*, CC BY-SA 4.0) | Close-up water-filled pothole surrounded by alligator cracking |
| `rdd2022_czech_000010.jpg` | 600×600 | `dronefreak/RDD2022` test split | Forward-facing dashcam view with minor road depression and dark mark |
| `rdd2022_czech_000013.jpg` | 600×600 | `dronefreak/RDD2022` test split | Forward-facing dashcam view of relatively clean road (negative control) |
| `rdd2022_japan_006265.jpg` | 600×600 | `dronefreak/RDD2022` test split | Forward-facing dashcam view with alligator cracking (bottom right) |
| `rdd2022_japan_006266.jpg` | 600×600 | `dronefreak/RDD2022` test split | Forward-facing dashcam view with longitudinal & transverse cracks |

---

## 8. Actual Prediction Results (`conf=0.25`, `iou=0.45`, `imgsz=640`, `cuda:0`)

### Candidate B — Selected (`rezzzq/yolo12s-road-damage-rdd2022`)
Full machine-readable output: `outputs/model_tests/annotated/candidate_b_hf_yolo12s/results.json`

| Image | Wall Time (ms) | Detections | Exact Output (`class`, `conf`, `xyxy`) |
| --- | --- | --- | --- |
| `pothole_kyiv_cc0.jpg` | 214.6 | 4 | `D00` 0.8293 `[149.94, 11.11, 205.2, 112.52]`; `D10` 0.5654 `[76.87, 406.33, 213.83, 432.98]`; `D20` 0.5238 `[0.0, 179.03, 150.42, 475.91]`; `D10` 0.4403 `[240.63, 59.21, 669.65, 99.49]` |
| `pothole_montreal_pd.jpg` | 137.5 | 0 | *(none at `conf >= 0.25`)* |
| `pothole_potomac_ccbysa.jpg` | 29.6 | 1 | `D40` 0.7729 `[0.5, 144.5, 112.52, 208.84]` |
| `rdd2022_czech_000010.jpg` | 34.9 | 2 | `D10` 0.7482 `[227.4, 473.68, 329.73, 494.81]`; `D40` 0.5496 `[214.4, 405.13, 273.57, 439.49]` |
| `rdd2022_czech_000013.jpg` | 28.3 | 0 | *(none — clean road control)* |
| `rdd2022_japan_006265.jpg` | 31.6 | 2 | `D20` 0.8969 `[260.08, 426.92, 474.07, 593.74]`; `D10` 0.2620 `[102.62, 427.49, 252.72, 452.44]` |
| `rdd2022_japan_006266.jpg` | 29.8 | 2 | `D00` 0.8192 `[39.45, 448.94, 118.76, 598.73]`; `D10` 0.7982 `[120.0, 426.89, 408.25, 471.55]` |

- **Total detections:** 11 across 7 images
- **Average GPU wall time:** 72.3 ms/image (first two high-res images absorbed initial CUDA kernel setup; steady-state images ran at 28.3–34.9 ms/image)
- **Single-image CPU steady-state (`rdd2022_japan_006266.jpg`, 640px):** 275.4 ms
- **Annotated outputs:** `outputs/model_tests/annotated/candidate_b_hf_yolo12s/*_annotated.jpg`

### Candidate C — Comparison (`dronefreak/rdd2022-yolov8s`)
Full machine-readable output: `outputs/model_tests/annotated/candidate_c_hf_yolov8s/results.json`

| Image | Wall Time (ms) | Detections | Exact Output (`class`, `conf`, `xyxy`) |
| --- | --- | --- | --- |
| `pothole_kyiv_cc0.jpg` | 63.3 | 3 | `transverse_crack` 0.5420 `[230.24, 54.31, 669.26, 94.78]`; `transverse_crack` 0.4759 `[73.64, 406.08, 222.31, 434.19]`; `longitudinal_crack` 0.3214 `[151.15, 14.57, 202.82, 113.19]` |
| `pothole_montreal_pd.jpg` | 71.9 | 0 | *(none at `conf >= 0.25`)* |
| `pothole_potomac_ccbysa.jpg` | 20.7 | 1 | `alligator_crack` 0.2621 `[0.0, 84.36, 748.5, 713.74]` |
| `rdd2022_czech_000010.jpg` | 22.7 | 0 | *(none)* |
| `rdd2022_czech_000013.jpg` | 21.3 | 0 | *(none)* |
| `rdd2022_japan_006265.jpg` | 20.7 | 1 | `alligator_crack` 0.7033 `[239.57, 419.46, 481.43, 598.3]` |
| `rdd2022_japan_006266.jpg` | 19.4 | 3 | `pothole` 0.4706 `[299.79, 327.51, 588.51, 598.3]` *(false positive on guardrail/glare)*; `transverse_crack` 0.4442 `[126.18, 431.59, 396.9, 464.89]`; `pothole` 0.3969 `[0.0, 306.93, 174.48, 518.09]` *(false positive on curb/sidewalk)* |

- **Total detections:** 8 across 7 images
- **Average GPU wall time:** 34.3 ms/image (steady-state 19.4–22.7 ms/image)
- **Single-image CPU steady-state (`rdd2022_japan_006266.jpg`, 640px):** 151.3 ms
- **Annotated outputs:** `outputs/model_tests/annotated/candidate_c_hf_yolov8s/*_annotated.jpg`

---

## 9. Known Limitations

1. **Camera-perspective & scale domain gap (close-up macro potholes):** RDD2022 is predominantly captured from forward-facing vehicle dashcams. On close-up, top-down photos where a single giant pothole dominates the frame (`pothole_kyiv_cc0.jpg`, `pothole_montreal_pd.jpg`, `pothole_potomac_ccbysa.jpg`), Candidate B detected the surrounding cracks and a smaller upper-left `D40` pothole in Potomac (`0.7729`), but missed the large central pothole in all three (even at `conf=0.05` diagnostic testing, Kyiv and Potomac did not produce a box on the main crater, and Montreal only emitted weak `D40` boxes at `0.0994`/`0.0534`). **Demo implication:** Use forward-facing street/dashcam images (or test user-uploaded photos before presenting) and note this limitation in the final presentation.
2. **No `Repair` detections observed yet:** While `Repair` is defined in `model.names` (class ID 4), none of our 7 test images triggered it.
3. **No clear standalone dashcam `D40` benchmark image verified yet:** We verified `D40` outputs on `pothole_potomac_ccbysa.jpg` and `rdd2022_czech_000010.jpg`, though searching the first 40 Czech/Norway shard entries did not yield a prominent close-range dashcam pothole sample. Further validation on Indian/local road photos is recommended in Phase 2.
4. **License discrepancy on Candidate B:** The Hugging Face model card lists `MIT`, whereas the `.pt` checkpoint metadata and Ultralytics framework declare `AGPL-3.0`.
5. **Candidate A untested:** `ROBOFLOW_API_KEY` was unavailable and `universe.roboflow.com` blocked automated fetching (`HTTP 403`).

---

## 10. How to Run the Verification Scripts

From the project root (`c:\Users\muzam\Desktop\RoadVision`):

```powershell
# 1. Inspect candidate metadata and local weight status
.\.venv\Scripts\python.exe backend\model_verification\model_info.py

# 2. Run verification on the selected model (Candidate B)
.\.venv\Scripts\python.exe backend\model_verification\test_model.py --model candidate_b_hf_yolo12s --conf 0.25 --iou 0.45 --imgsz 640

# 3. Compare both local models (Candidates B and C) on all test images
.\.venv\Scripts\python.exe backend\model_verification\test_model.py --model all-local --conf 0.25 --iou 0.45 --imgsz 640

# 4. Run on CPU only (optional)
.\.venv\Scripts\python.exe backend\model_verification\test_model.py --model candidate_b_hf_yolo12s --device cpu
```

> If the `.pt` weights file is absent (because weights are gitignored), `test_model.py` automatically downloads it from Hugging Face into `backend/model_verification/weights/`.

### Fresh Environment Setup
```powershell
uv venv --python 3.11 .venv
uv pip install --python .venv\Scripts\python.exe --index-url https://download.pytorch.org/whl/cu128 torch==2.11.0+cu128 torchvision==0.26.0+cu128
uv pip install --python .venv\Scripts\python.exe -r backend\model_verification\requirements-test.txt
```
