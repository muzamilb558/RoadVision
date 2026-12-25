# RoadVision v2 — Viva Demo Guide & Examiner Runbook

## 1. Pre-Demo 60-Second Checklist

1. **Terminal 1 — Start FastAPI Backend (RTX 3050 CUDA):**
   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --app-dir backend
   ```
   Wait until `GET http://127.0.0.1:8000/api/health` shows `status: "ok"` and both `v1_dashcam` + `v2_closeup` ready on `cuda:0`.

2. **Terminal 2 — Start React Frontend:**
   ```powershell
   cd frontend
   npm run dev
   ```
   Open `http://localhost:5173`. Confirm the Topbar pill displays **`API Online · cuda:0`** (hover tooltip shows `v1 YOLOv12s + v2 YOLO11s ready on cuda:0`).

3. **Optional — Seed Curated 10-Image Survey:**
   ```powershell
   .\.venv\Scripts\python.exe tools\demo\seed_demo_workspace.py --reset
   ```
   Populates 10 non-holdout validation photos (`2` Clean, `2` Low, `3` Medium/High `v1_dashcam`, `3` High close-up `v2_closeup`) clustered across Bengaluru road corridors.

4. **Drag-and-Drop Viva Files (`demo_samples/`):**
   - `1_dashcam_india_cracks_potholes.jpg` — multi-damage Indian RDD2022 validation frame (`D20` + `D40`, High)
   - `2_closeup_pothole_v2_beats_v1.jpg` — dramatic close-up pothole where **`v1` returns `0` detections** and **`v2` catches `2` potholes (Score `87`, High)**
   - `3_clean_road_control.jpg` — undamaged control road (`0` detections, Score `0`, `None`)

5. **Projector Tip:** Click the **Sun/Moon toggle** in the Topbar to switch to **Caledon Green Light Mode** on bright classroom projectors. All charts and the Leaflet basemap auto-switch palettes immediately.

6. **Backup Plan (Offline Wi-Fi):** Zero internet is required for `v1_dashcam`, `v2_closeup`, `Compare v1 vs v2`, Batch Survey, Severity v2, CSV/JSON/PDF export, or local SVG markers on `/map` (if basemap tiles cannot load, markers stay interactive with an inline offline notice).

---

## 2. Step-by-Step 5-Minute Live Viva Script

### Minute 0:00–0:45 — Overview Dashboard (`/`)
- Point out the **4 KPI cards** (`High-severity detections (local)`, `Inspections`, `Detections`, `Not assessed`) — emphasizing strict isolation of experimental cloud records.
- Show the **Local Severity Breakdown** stacked bar populated across **High / Medium / Low** from the 10-image live GPU survey.
- Point out the compact 3-mode badges (`Local · v1`, `Local · v2`, `Cloud`) and the `Local` filter unifying both offline YOLO checkpoints.

### Minute 0:45–2:00 — Live Dual-Local `Compare v1 vs v2` (`/inspect`)
- Highlight the **above-the-fold 3-card local mode selector** (`Standard Dashcam`, `Close-Up Pothole`, `Compare v1 vs v2`) and the demoted single-line **Optional Cloud Scan** bar underneath.
- Expand **Settings** briefly to show the live confidence slider (`0.10–0.80`) and optional Road / GPS inputs (noting EXIF GPS auto-extraction).
- Switch to **`Compare v1 vs v2`**, drag in `demo_samples/2_closeup_pothole_v2_beats_v1.jpg`, and click **`Compare v1 vs v2 offline`**.
- **The wow moment:** In **~56 ms total wall time** on the laptop RTX 3050, `YOLOv12s (v1)` returns **`0` boxes (`Score 0 None`)**, while `YOLO11s RoadVision v2` catches **`2` `D40` potholes (`Score 87 High`)** in `~16 ms`!
- Toggle **Boxes** / **Labels**, hover rows to demonstrate bi-directional SVG cross-highlighting, then click **`Save v2 Inspection`** only if you want to persist it.

### Minute 2:00–2:45 — Split Curtain & Interactive SVG Overlays (`/inspections/:id`)
- Click into a saved inspection (e.g., `Outer Ring Rd — Bellandur` or `NH-44 Airport Flyover`).
- Drag the **Split Curtain** slider (`ArrowLeft`/`ArrowRight` also works) to peel between the raw road photo and crisp resolution-independent SVG bounding boxes with collision-avoided labels.
- Point out separate **`Compute: X ms`** vs **`Total wall: Y ms`**, the clickable GPS location pill (`→ /map?focus=<id>`), and click **`Print / PDF`** to preview the crisp white-paper 1-page maintenance work order.

### Minute 2:45–3:30 — Batch Street Survey & Ranked Priority Queue (`/inspect` → `/severity`)
- Explain how dropping `2–20` photos in `Standard Dashcam` or `Close-Up Pothole` mode queues sequential offline GPU execution under a shared `threading.Lock()` (preserving 4 GiB VRAM) and ends with an animated **Batch Triage Summary** bar.
- Open **`Severity`** (`/severity`), note the default **`Highest Severity First`** sort, walk through the **`Relative Area (%)`** column, and explain **`v2_area_smooth`** (`size = min(1.5, 1 + 1.2√area)`, `conf_factor = 0.7 + 0.3 × conf`, smooth `1 − e^(−0.22 × raw)` saturation).

### Minute 3:30–4:15 — Interactive GIS Damage Map (`/map`)
- Show all **10 geolocated Bengaluru corridor pins** color-coded by severity (`High` red with pulsing radar ring, `Medium` amber, `Low` sky, `Other/Cloud` sage).
- Filter by **`High`**, then **`All`**, click **`NH-44 Airport Flyover`** in the right panel to trigger the smooth `flyTo` animation and themed popup showing thumbnail, coordinates, score, detection count, and **`Open Report`**.
- Toggle Dark ↔ Light Mode to show live basemap tile + popup contrast switching.

### Minute 4:15–5:00 — Scientific Rigor & Phase 6E vs. 6F Proof (`/model`)
- Show the **`ModelBenchmarkChart`** comparing **Phase 6E Baseline (`YOLOv12s`)** vs. **Phase 6F Promoted (`YOLO11s v2`)** on the unseen frozen Domain B close-up holdout (`n=100`, `156` GT potholes):
  - Recall: `33.3% → 84.0%` (`+50.6 pp`)
  - AP@50: `40.1% → 90.7%` (`+50.6 pp`)
  - Large (`>96²`) pothole recall: `32.1% → 89.6%` (`+57.5 pp`)
  - Crack false alarms: `48 → 2` (`-95.8%`)
- Close by briefly stating our **honest limitations** (`0` close-up clean negatives, `nc=4` no `Repair` class, untagged wet/dry state, Domain A overlap warning on `v1`).

---

## 3. Top 10 Examiner Q&A (Grounded in Verified Numbers)

1. **Why did you keep two local models (`YOLOv12s` + `YOLO11s v2`) instead of deleting `v1`?**
   `YOLOv12s` (`nc=5`) retains the `Repair` class and strong RDD2022 forward-facing dashcam coverage, whereas `YOLO11s v2` (`nc=4`, COCO-only init) specializes in close-up/large potholes (`90.71%` AP@50 vs `40.14%` on unseen Domain B) without `Repair` supervision. Keeping both lets engineers pick the right model or run a 56 ms offline A/B comparison.

2. **Why is `YOLOv12s` Domain A mAP@50 (`97.8%`) NOT proof of better generalization?**
   Because `YOLOv12s` was trained on RDD2022's public training split, and Domain A images originate from RDD2022 partitions with likely overlap. By contrast, Phase 6F `YOLO11s v2` was initialized strictly from COCO `yolo11s.pt` and evaluated with zero data leakage (`48.08%` mAP@50, `95.47%` clean zero-FP on Domain A; `90.71%` AP@50 on unseen Domain B).

3. **How do you prevent data leakage between training and testing?**
   We built a dedicated frozen holdout (`datasets/roadvision_v2/frozen/holdout_test/`, `6,515` files) guarded by a SHA-256 manifest (`checksums.sha256`). Model selection and threshold checks happen exclusively on `splits/validation/`, and the holdout was unlocked once after locking `conf=0.25, iou=0.45, imgsz=640`.

4. **How did you fix the old linear severity score capping at 100?**
   Old v1 (`min(100, round(sum(w * c) * 25))`) let detector confidence dominate severity and saturated hard at 100 with just 2–3 boxes. Severity v2 (`v2_area_smooth`) decouples confidence (`0.7 + 0.3 * conf`), incorporates relative bounding-box area (`min(1.5, 1 + 1.2 * sqrt(area_ratio))`), and applies smooth exponential saturation (`100 * (1 - exp(-0.22 * raw))`) so severe roads strictly outrank milder ones without hard-clipping early.

5. **Can two simultaneous YOLO models fit on a 4 GB laptop GPU?**
   Yes. On the NVIDIA RTX 3050 Laptop GPU (`4095.5 MiB`), loading **both** `v1_dashcam` (`18.97 MB`) and `v2_closeup` (`19.15 MB`) simultaneously with warmup and inference peaked at just **`145.7 MiB` allocated / `180.0 MiB` reserved** (`< 5%` of VRAM). A single shared `threading.Lock()` prevents concurrent CUDA kernel contention.

6. **How is privacy handled? Are images sent to the cloud automatically?**
   Never. Both `v1_dashcam` and `v2_closeup` run 100% locally offline. The optional Roboflow cloud scan is demoted to a secondary toggle, requires an explicit unchecked consent dialog on every upload, sends zero automatic retries, auto-downscales copies to `<= 1280 px`, keeps `ROBOFLOW_API_KEY` server-side in `.env`, and keeps cloud predictions isolated as `Not assessed`.

7. **Is detector confidence the same as damage severity?**
   No. Confidence (`0–1`) is statistical certainty that a bounding box contains a given class. Severity (`Low`, `Medium`, `High`, `Informational`) is assigned by category risk weight (`D00=1`, `D10=2`, `D20=3`, `D40=4`, `Repair=0`). A `98%`-confidence longitudinal crack is still `Low` severity; a `40%`-confidence pothole is still `High` category severity.

8. **What happens if a user uploads corrupted files, non-images, or malicious CSV strings?**
   Uploads are bounded to `15 MiB`, verified via extension, MIME type, and full Pillow decode (`400`/`413`/`415`). UUID validation and `resolve()` containment prevent path traversal. All CSV export fields—including user-supplied `location_name`—pass through formula-injection sanitization (`_sanitize_csv_cell`).

9. **What are the honest limitations of RoadVision v2?**
   (1) Domain B close-up training lacks clean negative asphalt/puddle images, so close-up false-positive rate on undamaged pavement isn't measured yet. (2) Source Mendeley data lacks wet/dry labels, so water-filled pothole recall cannot be reported separately. (3) `YOLO11s v2` has `nc=4` (no `Repair` class). (4) Severity scores are visual-risk prototype heuristics, not structural depth measurements.

10. **What would you build next for RoadVision v3?**
    Curate close-up negative samples (clean asphalt, puddles without cavities, manholes, shadows), add wet/dry water-state labeling, deploy quantized ONNX/TensorRT inference on edge dashcams, and validate severity prioritization against physical depth measurements (e.g., LiDAR/stereo).
