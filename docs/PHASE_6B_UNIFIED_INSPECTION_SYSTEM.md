# RoadVision — Phase 6B: Unified Persistent Inspection System

**Date:** 2026-12-23
**Status:** Complete & verified (`55/55` backend tests, green frontend typecheck/build, full 7-route browser QA + backend restart survival + delete flow)
**Note:** Zero live Roboflow cloud credits were spent during Phase 6B implementation or QA.

---

## 1. Root Cause Identified (Pre-Phase 6B)

1. **No database persistence:** Neither `POST /api/predict` nor `POST /api/experiments/close-up-pothole-scan` persisted inspection records, detections, or original images.
2. **Siloed React state:** `InspectionContext` held an ephemeral browser-memory `records[]` array typed only to local `YOLOv12s` responses (erased on reload).
3. **Component-local cloud state:** `RoadInspection.tsx` intentionally kept `cloudResult` inside local component state, so cloud runs never appeared in `Overview`, `Detection Results`, `Severity Prioritization`, or `Reports`.

---

## 2. Unified Persistence Architecture

Built with Python's built-in **`sqlite3`** (**zero new dependencies** required):

- **Database:** `backend/data/roadvision.db` (configurable via `ROADVISION_DB_PATH`)
- **Stored media:** `backend/data/inspections/<uuid>/{original.<ext>, annotated.jpg}` (configurable via `ROADVISION_INSPECTIONS_DIR`)
- **Git exclusion:** `backend/data/` is ignored in `.gitignore`.
- **Integrity:** `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, `PRAGMA busy_timeout = 5000`, `schema_migrations` versioning (v1), UUID4 primary keys, UTC ISO-8601 (`...Z`) timestamps, atomic transactions, and automatic directory cleanup on any I/O or DB failure.

### Backend Modules Added
- `backend/app/database.py` — `StorageConfig`, `DatabaseManager`, WAL/FK configuration, schema v1 DDL & idempotent migration.
- `backend/app/inspection_schemas.py` — Pydantic v2 schemas for unified inspection summaries, details, detections, overview aggregates, and deletion.
- `backend/app/inspection_repository.py` — Parameterized SQLite queries, pagination, filters, cross-model detection joins, and strictly separated overview aggregation.
- `backend/app/inspection_service.py` — Disk media writer with orphan cleanup, path-traversal guards, UUID validation, server-side CSV & JSON report exporters (with CSV formula-injection escaping).
- `backend/app/inspection_routes.py` — REST API router mounted under `/api`.

### Strict Model & Severity Separation
- **Local `YOLOv12s` (`rezzzq/yolo12s-road-damage-rdd2022`):** Preserves `D00`, `D10`, `D20`, `D40`, `Repair` and continues using the untouched `backend/app/severity.py` prototype heuristic (`severity_status = "assessed_prototype"`).
- **Cloud `Road Damage DET` (`road-damage-det-us3xf/1`, `YOLOv8n`):** Preserves all 7 original labels verbatim with `normalized_class_name = NULL`, `severity_level = NULL`, `priority_weight = NULL`, `priority_score = NULL`, `priority_label = NULL`, and `severity_status = "not_assessed_experimental"`. Cloud detections **never** enter the local severity engine, severity averages, or RDD2022 charts.
- **Backward compatibility:** `POST /api/predict` and `POST /api/experiments/close-up-pothole-scan` preserve all existing fields (including legacy `/outputs/...` `annotated_image_url`) and add optional `inspection_id`, `original_image_url`, `persistent_annotated_image_url`, `report_url`, and `cloud_consent_timestamp` fields.

---

## 3. REST API Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/overview/summary` | Unified counts + separate local/cloud category counts, model distribution, local-only severity distribution, unassessed cloud count, and latest 8 inspections. |
| `GET` | `/api/inspections` | Paginated unified history supporting `model_id`, `inspection_mode`, `model_provider`, `status`, `date_from`, `date_to`, `search`, and `sort`. |
| `GET` | `/api/inspections/export.csv` | Filtered combined CSV preserving model origin, provider, consent timestamp, and blank/`Not Assessed` cloud severity fields. |
| `GET` | `/api/inspections/{id}` | Full record + ordered detections (never exposes local filesystem paths). |
| `GET` | `/api/inspections/{id}/original-image` | Safely streams stored original image with verified MIME type & UUID/root containment checks. |
| `GET` | `/api/inspections/{id}/annotated-image` | Safely streams stored annotated JPEG. |
| `GET` | `/api/inspections/{id}/report` | `?format=json` (default, optional `&download=true`) or `?format=csv`. |
| `DELETE` | `/api/inspections/{id}` | Deletes DB row, cascade-deletes detections, and removes stored `<uuid>/` image folder. |
| `GET` | `/api/detections` | Paginated cross-model detections supporting `model_id`, `inspection_mode`, `class_name`, `date_from`, `date_to`, `min_conf`, and `search`. |

*CORS `allow_methods` now includes `DELETE`.*

---

## 4. Application-Wide Frontend Updates (Hugeicons Only)

- **Server-backed `InspectionContext.tsx`:** Loads `/api/overview/summary`, `/api/inspections`, `/api/health`, and `/api/experiments/close-up-pothole-scan/status` on startup and refreshes across every route after saves or deletes.
- **Overview (`/`):** KPIs for both models, 4 separate Recharts visualizations (`Model Usage Distribution`, `Local Severity Distribution`, `Local RDD2022 Categories`, `Cloud Original Categories`), filterable Recent Activity (`All` / `Local` / `Cloud`), and live Backend/Cloud config status.
- **Road Inspection (`/inspect`):** Keeps dual-model selector and explicit cloud consent dialog (now noting local SQLite retention & deletion from Reports); displays persisted `inspection_id`, `Open Full Report` link, and recent saved records.
- **Detection Results (`/detections`):** Unified cross-model detection browser with working search, model, grouped original-class, min-confidence, and date filters, plus Original/Annotated preview toggle.
- **Severity Prioritization (`/severity`):** Separate counts (`Assessed Local` vs `Unassessed Experimental Cloud`), local prototype scores/recommendations, and clear `Severity Not Assessed` cards with zero fake scores for cloud records.
- **Reports (`/reports`) & Detail (`/inspections/:id`):** Persistent dual-model history table with search, filters, sort, pagination, original/annotated links, CSV & JSON downloads, and delete confirmation modal.
- **Model Information (`/model`):** Two dedicated model profile sections separating publisher-reported v1 metrics from measured Phase 1 / 5A–5C observations, licenses (`AGPL-3.0` vs `CC BY 4.0`), privacy notice, and limitations.

### PDF Export Capability Note
No PDF generation library (`reportlab`, `fpdf2`, `weasyprint`) is installed in `.venv/`. Per Phase 6B guidance, RoadVision honestly reports `pdf_export_available: false` in JSON reports and provides reliable **CSV** and **JSON** downloads instead of adding heavy unrequested dependencies or failing silently.

---

## 5. Data Privacy & Security

- All API keys stay strictly server-side in `.env` (gitignored); `ROBOFLOW_API_KEY` never reaches the frontend, SQLite, API responses, or CSV/JSON exports.
- Cloud uploads still require explicit consent per image (`CloudConsentDialog`) with zero automatic retries and record `cloud_consent_timestamp` in UTC.
- Failed cloud calls never create completed database records.
- Local filesystem paths are never returned by any API endpoint; UUID validation + `Path.resolve()` containment blocks path traversal.
- Any saved inspection (and its stored original/annotated images) can be deleted cleanly from `/reports` or `/inspections/:id`.

---

## 6. Verification & Troubleshooting

- **Automated tests (`backend/tests/`):** `55 passed` (using `conftest.py` isolated temp SQLite DBs so `backend/data/` is never polluted).
- **Frontend:** `npm run typecheck` (0 errors) and `npm run build` (clean production bundle); `FORBIDDEN_ICON_HITS: 0` (Hugeicons only).
- **Live Browser QA (isolated scratch DB, real `YOLOv12s` + mocked cloud):** Verified empty DB state, local & cloud saves, all 4 Overview charts, Detection Results filters & image toggles, Severity assessed vs `Not Assessed`, Reports search/open/detail, hard browser reload, **real backend process kill & restart survival**, combined & single-cloud CSV exports, and UI delete modal updating all KPIs cleanly (`0` console errors, `0` broken images).

### Common Troubleshooting
- **Reset local database manually:** Stop the backend and delete `backend\data\roadvision.db` (and `-wal`/`-shm` + `backend\data\inspections\`). Restarting FastAPI recreates a fresh schema automatically.
- **Port `8000` or `5173` already in use:** Stop the old Python/Node listener before launching a new backend (`Get-NetTCPConnection -LocalPort 8000 -State Listen`).
- **Delete button blocked by CORS:** Restart backend to pick up `allow_methods=["GET", "POST", "DELETE", "OPTIONS"]`.
