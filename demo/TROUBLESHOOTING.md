# RoadVision — Demonstration Troubleshooting & Backup Plan

Quick recovery steps for classroom Wi-Fi issues, port conflicts, GPU hiccups, or unexpected demo errors.

---

## 1. Classroom Wi-Fi / Offline Behavior

- **AI inference is 100% local.** No Roboflow, Hugging Face, or cloud API connection is needed once `.venv`, `frontend/node_modules`, and `yolo12s_RDD2022_best.pt` are present.
- **Only external cosmetic item:** Google Fonts (`Inter` / `JetBrains Mono`) in `frontend/index.html`. If classroom Wi-Fi is offline, the browser automatically falls back to crisp system fonts (`system-ui`, `Segoe UI`, `ui-monospace`) with zero layout breakage or runtime errors.

---

## 2. Port Already in Use (`8000` or `5173`)

On Windows, closing a terminal improperly can leave an orphaned `python.exe` or `node.exe` process listening on port `8000` or `5173`.

Check which PID owns the port:
```powershell
Get-NetTCPConnection -LocalPort 8000,5173 -State Listen -ErrorAction SilentlyContinue |
  Select-Object LocalAddress, LocalPort, OwningProcess
```

First test if it is already a healthy RoadVision instance:
```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/health
```

If it is stale or needs a clean restart, stop **only** the confirmed PID(s) and restart:
```powershell
Stop-Process -Id <PID> -Force
```

---

## 3. Frontend Shows `API Offline`

1. Verify Terminal 1 (FastAPI) is running from the project root:
   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --app-dir backend
   ```
2. Check `http://127.0.0.1:8000/api/health` in the browser — expect `{"status":"ok","model_status":"loaded","model_available":true,...}`.
3. Click the refresh icon inside the topbar status pill (`API Online · cuda:0`).
4. Confirm you opened `http://localhost:5173` or `http://127.0.0.1:5173` (both are allowed by backend CORS).
5. If using a custom backend URL, verify `frontend/.env` has `VITE_API_BASE_URL=http://127.0.0.1:8000` and restart `npm run dev`.

---

## 4. GPU / CUDA Fails to Initialize

The backend automatically falls back to CPU if CUDA initialization or warmup raises an exception. To force CPU mode explicitly:

```powershell
$env:ROADVISION_DEVICE = "cpu"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --app-dir backend
```

Expected CPU steady-state inference time is ~275 ms/image (still well under 1 second per upload).

---

## 5. Missing Model Weights (`model_available: false`)

Check:
```powershell
Test-Path "backend\model_verification\weights\yolo12s_RDD2022_best.pt"
```

If missing (for example on a freshly cloned laptop with internet access before presenting):
```powershell
.\.venv\Scripts\python.exe backend\model_verification\test_model.py --model candidate_b_hf_yolo12s
```

---

## 6. Unexpected File Upload Error

- Only **JPG, JPEG, and PNG** files under **15 MB** are accepted.
- Always demo with the verified files in `demo\sample_images\`.
- Avoid unscreened close-up smartphone macro pothole photos as the *primary* example (show `bonus_limitations_macro_kyiv_cc0.jpg` specifically when discussing model limitations).

---

## 7. Quick Pre-Built Backup Plan (If Live Server Cannot Start)

1. **API-only fallback (no frontend):** Open `http://127.0.0.1:8000/docs` (Swagger UI), execute `POST /api/predict` with `demo\sample_images\01_multi_damage_japan_006266.jpg`, and open the returned `/outputs/...` URL.
2. **CLI-only fallback (no server):** Run the Phase 1 standalone verification script:
   ```powershell
   .\.venv\Scripts\python.exe backend\model_verification\test_model.py --model candidate_b_hf_yolo12s --images demo\sample_images
   ```
3. **Zero-runtime fallback (projector/slides):** Open the genuine pre-generated images in `demo\reference_outputs\` side-by-side with `demo\sample_images\` and walk through the verified JSON outputs recorded in `docs\PHASE_2_BACKEND.md` and `docs\PHASE_4_VALIDATION.md`.
