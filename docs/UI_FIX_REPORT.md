# RoadVision — UI/UX Fix & Redesign Report

**Date:** 2026-12-25  
**Scope:** Frontend-only fixes and redesign (`frontend/`, `docs/UI_FIX_REPORT.md`, `docs/ui_screenshots_after/`).  
**Hard rules respected:** Zero edits to `backend/`, database, datasets, experiments, models, `.venv/`, or training scripts. No running processes stopped or restarted. Headless Chrome run strictly with `--disable-gpu`. Zero inference, cloud scans, or real deletions executed (all `POST`/`DELETE` requests intercepted/blocked in CDP `Fetch.enable`). No git commits, pushes, or new npm dependencies. File edits executed sequentially.

---

## 1. Baseline & Phase Verification Gates

`frontend/package.json` defines `dev`, `build`, `typecheck`, and `preview` only — **no `lint` or `test` scripts exist**.

| Stage | `npm run typecheck` | `npm run build` | `lint` / `test` scripts |
| --- | :---: | :---: | --- |
| Baseline (before edits) | Exit `0` (0 errors) | Exit `0` (`5.39 s`) | Not present in `package.json` |
| After Phase 1 (Foundations) | Exit `0` | Exit `0` (`5.34 s`) | Not present |
| After Phase 2 (Overview) | Exit `0` | Exit `0` (`4.57 s`) | Not present |
| After Phase 3 (Inspection) | Exit `0` | Exit `0` (`5.34 s`) | Not present |
| After Phase 4 (Remaining Fixes) | Exit `0` | Exit `0` (`5.56 s`) | Not present |
| After Visual Polish Pass | Exit `0` | Exit `0` (`5.06 s`) | Not present |

**Final browser telemetry:** `CONSOLE_ERRORS: 0`, `FAILED_REQS: 0` (favicon `404` eliminated), `BLOCKED_MUTATIONS` only fulfilled the two mocked POSTs in CDP (`predict_mock` and `cloud_mock`); zero real `POST` or `DELETE` requests hit FastAPI.

---

## 2. Audit Issues & Phase 2–3 Checklist (Honest Status)

### Original UI/UX Audit Issues (`docs/UI_UX_AUDIT.md` §9)

| # | Severity | Issue | Status | Evidence |
| --- | :---: | --- | :---: | --- |
| 1 | High | Horizontal table clipping at `1366` px (and `1920` px on `/detections`) | **Fixed** | Measured `scrolls: false` at both `1920` and `1366` px on **all** desktop tables: `/` (`655/655`), `/detections` (`655/655`, `ACTION`/`Report` visible — `BBox` moved to `2xl+` + always shown in preview card), `/reports` (`1012/1012`, `Open`/`CSV`/Delete all visible, crisp ellipsis on `<Link>`). Mobile `390` px tables remain intentionally horizontally scrollable inside `tabIndex={0}` `role="region"` wrappers. |
| 2 | High | Modals & mobile drawer lack `Escape`, focus trap, focus return, and accessible names | **Fixed** | New shared `ModalDialog` (`frontend/src/components/ui/modal-dialog.tsx`) applied to `Sidebar` drawer, `ComparisonView` lightbox, `CloudConsentDialog`, `InspectionReports` delete dialog, and `InspectionDetail` delete dialog. Verified via real CDP `Escape` key: all 4 dialogs closed and returned focus to exact trigger (`Run close-up cloud scan`, `Delete istockphoto-929942316-612x612.jpg`, `Expand annotated image`, `Open navigation menu`). *(Screen-reader announcement itself: Not verified.)* |
| 3 | High | Missing `color-scheme: dark` breaks native date icons & consent checkbox | **Fixed** | Added `color-scheme: light` / `color-scheme: dark` in `frontend/src/index.css`. Verified light-colored native calendar icons in `detections_1366.png` & `reports_1366.png` and dark unchecked checkbox in `inspect_cloud_consent_1366.png`. |
| 4 | Medium | `outline-none` on filter controls overrides `:where(...):focus-visible` | **Fixed** | Removed `:where()` wrapper in `index.css` and removed `outline-none` from all filter `<input>`/`<select>` elements in `DetectionResults.tsx` and `InspectionReports.tsx`. Real CDP `Tab` test confirmed `#det-mode`: `outlineStyle: "solid"`, `outlineWidth: "2px"`, `outlineColor: "rgb(143, 175, 150)"`. |
| 5 | Medium | Detection table rows mouse-only | **Fixed** | Added `tabIndex={0}`, `aria-selected`, `onKeyDown` (`Enter`/`Space`), and inset focus outline on `DetectionResults.tsx` rows. CDP test verified `changedOnEnter: true`, `changedBackOnSpace: true`. |
| 6 | Medium | Refresh button `20×20` (`<24` px) & color-only mobile status | **Fixed** | `BackendStatusBadge.tsx` refresh button resized to `28×28` (`size-7`, confirmed in telemetry across all 22 checks); wrapped in `role="status" aria-live="polite"` with `max-sm:sr-only` status label. *(Visual screen-reader test: Not verified.)* |
| 7 | Medium | `ComparisonView` expand button squishes horizontally | **Fixed** | Added `shrink-0` to both expand buttons (and lightbox close button). Telemetry confirms `36×36 px` at `1920`, `1366`, and `390` px (`detail_local_390.png`). |
| 8 | Medium | Light-mode contrast failures & blank Recharts SVGs on theme toggle; dark `--border` `1.72:1` | **Fixed** | Python contrast check passed **13/13** updated pairs: dark `--border` `3.70:1` (`#557863` on `#0D1712`) & `3.31:1` (on card), dark `--input` `4.25:1`, light `--border` `3.69:1`, light `--input` `3.97:1`, light active nav `5.91:1`, badge text `6.10–7.32:1`, muted `6.70–7.71:1`. Recharts `useChartTheme()` resolves CSS variables via `MutationObserver` + theme `key`. Verified crisp rendered charts on BOTH `overview_light_dynamic_toggle_1366.png` and `overview_light_fresh_boot_1366.png` (`colorScheme: "light"`, `bg: "rgb(245, 248, 244)"`, `chartRects: 5`). *(Note: headless Chrome `--disable-gpu` with `captureBeyondViewport` + `clip` intermittently culled Recharts' `0×0` `overflow: visible` SVG wrapper on light background; unclipped viewport captures rendered all 3 charts cleanly every time.)* |
| 9 | Medium | History caps at `.slice(0, 12)` in `/severity` and `.slice(0, 6)` in `/inspect` | **Fixed** | `SeverityPrioritization.tsx` now fetches paginated `page_size: 100` with `Load more inspections` button + `<select>` dropdown + scrollable chip list — zero 12-item cap. Verified `severity15Reachable: 15` (`mock_severity_medium_15_1366.png`). `/inspect` retains compact 6-chip preview with explicit `View all reports` link to `/reports`. |
| 10 | Medium | Outdated copy in `ModeSelector.tsx` & stale benchmarks in `AboutModel.tsx` | **Fixed** | Zero `"session analytics"` matches left anywhere in `frontend/src/`. `AboutModel.tsx` updated (`2026-12-25`) with Phase 6E frozen baseline metrics from `docs/PHASE_6E_BASELINE_RESULTS.md`: close-up unseen Domain B `D40` pothole recall **`33.3%`** (`52/156`), `AP@50` **`40.1%`**, `AP@50-95` **`20.5%`**, precision `67.5%`, large pothole recall `32.1%` (`34/106`), `24.0 ms` p50; Domain A `mAP@50` `97.8%` explicitly labeled **likely RDD2022 training-split overlap — not an independent generalization result or accuracy score**. Phase 6F pilot results omitted. |
| 11 | Medium | Missing `favicon.ico` causes `404` | **Fixed** | Added `frontend/public/favicon.svg` (Caledon Green road mark) + `<link rel="icon">` in `frontend/index.html`. Verified `FAILED_REQS: 0`. |
| 12 | Low | Bar chart x-axis truncates `"alligator cracking"` | **Fixed** | Replaced with horizontal `layout="vertical"` bar charts with wide Y-axes (`144` px local, `148` px cloud). Verified `"Longitudinal crack"`, `"Transverse crack"`, `"Alligator crack"`, `"Pothole"`, `"Repair"`, and `"Alligator cracking"` all fit on single untruncated lines (`overview_1366.png`, `overview_light_fresh_boot_1366.png`). |
| 13 | Low | Duplicate `H1`/`H2` headings & inverted scale | **Fixed** | Topbar title changed to `<p>`; telemetry confirms **`h1Count: 1`** across all 22 route × width checks, styled consistently `text-2xl font-semibold`. |
| 14 | Low | Header badge/CTA wrapping inconsistencies | **Fixed** | `flex-wrap items-start justify-between` + `shrink-0` badges/CTAs across Overview, Detections, Reports, Detail (`lg:flex-row lg:mt-8`), and Model Info. Verified clean alignment on `1366` px screenshots. |
| 15 | Low | Capped score (`100`) not explained on `/severity` | **Fixed** | Computes raw weighted sum `sum(w × c) × 25` without changing the formula; displays `"Raw weighted score: 107.05, capped at 100."` on `f68ad834` (`severity_local_1366.png`). |
| 16 | Low | Minor inconsistencies (cloud button variant, `CloudResultsPanel` raw table/bbox, recent chips, progressbar ARIA, skip link, `CardTitle` leading, mobile drawer footer, unused `csv.ts`) | **Fixed** | Cloud action button uses `variant="sage"` (`inspect_cloud_selected_1366.png`); `CloudResultsPanel` uses shared `Table` + `formatBbox` (`cloudUsesSharedTable: true`, `mock_cloud_result_panel_1366.png`); recent chips use uniform `Local · N` / `Cloud · N` + `View all reports`; priority bar has `role="progressbar"` + `aria-value*`; skip-to-content link verified via real `Tab` (`169×36 px`, `Enter` focuses `#main-content`, `skip_link_focused_1366.png`); `CardTitle` updated to `leading-snug`; mobile drawer footer matches desktop (`Persistent Dual-Model`); confirmed `utils/csv.ts` had 0 imports and removed it. |

### Phase 2 — Overview Redesign Items

| Requirement | Status | Evidence |
| --- | :---: | --- |
| One heading: `"Overview"` | **Fixed** | `h1s: ["Overview"]` across 1920/1366/390 |
| Four KPI cards (High-severity local, Inspections local · cloud, Detections local · cloud, Not assessed) | **Fixed** | Verified `overview_1366.png`, `overview_1920.png`, `overview_390.png` (values strictly from API) |
| Recent inspections (`2/3` width) w/ thumbnail, short name, model, count, priority, date, `Open` | **Fixed** | Verified `overview_1366.png` (`655/655`, `scrolls: false`); thumbnail falls back to original image or icon on error |
| Beside it (`1/3` width): High/Medium/Low stacked bar (local only) | **Fixed** | Verified on live data (`High 3 / Med 0 / Low 0`) and mocked multi-band data (`mock_overview_bands_1366.png`, `overviewBands: true`) |
| Below: separate local & cloud horizontal bar charts w/ readable labels | **Fixed** | `Longitudinal crack`, `Transverse crack`, `Alligator crack`, `Pothole`, `Repair` + verbatim cloud labels |
| Remove Model Usage donut, backend status panel, SQLite badge | **Fixed** | Removed from `Overview.tsx` and unused donut exports deleted from `SessionCharts.tsx` |

### Phase 3 — Road Inspection Redesign Items

| Requirement | Status | Evidence |
| --- | :---: | --- |
| Upload area visible without scrolling at `1366×768` | **Fixed** | Measured: Standard `dropBottom: 568 / 768` (`inspect_standard_viewport_1366x768.png`); Cloud `dropBottom: 654 / 768` (`inspect_cloud_viewport_1366x768.png`) |
| Selected mode has strong border & check icon | **Fixed** | `border-2` + `CheckmarkCircle02Icon` on active radio card |
| Cloud notice 1–2 lines w/ `Details` toggle, mentions external service | **Fixed** | Single line + `Details` (`aria-expanded`), verified expanded state in `inspect_cloud_details_open_1366.png` |
| `"Browse image"` is primary; cloud scan uses `sage` variant | **Fixed** | `variant="default"` on Browse image, `variant="sage"` on `Run close-up cloud scan` (`inspect_cloud_selected_1366.png`) |
| Class tags must not look clickable | **Fixed** | Plain static `<span>` tags (`cursor-default select-text`) in `/inspect` Details and `/model` |
| Plain language; move model IDs & settings to Model Info; remove `"session analytics"` | **Fixed** | Technical IDs/defaults live on `/model` (linked from `/inspect`); zero `"session analytics"` matches |
| Consistent recent-inspection chips & link to all reports | **Fixed** | Uniform `Local · 3` / `Cloud · 8` chips + `View all reports` link to `/reports` |

### Mocked States & Flows Verified / Not Verified

| State / Flow | Status | Evidence |
| --- | :---: | --- |
| Empty Overview (`0` inspections) | **Fixed / Verified** | `mock_overview_empty_1366.png` |
| Error Overview (`HTTP 500`) | **Fixed / Verified** | `mock_overview_error_1366.png` |
| Offline state (`/inspect` + badge) | **Fixed / Verified** | `mock_inspect_offline_1366.png` |
| Mocked `Low` / `Medium` / `Informational` bands (`15` records) | **Fixed / Verified** | `mock_overview_bands_1366.png`, `mock_severity_medium_15_1366.png` |
| Mocked Local `Medium (47)` result | **Fixed / Verified** | `mock_local_medium_result_1366.png` |
| Mocked Cloud result panel (`Table` + `formatBbox` + consent gate) | **Fixed / Verified** | `mock_cloud_result_panel_1366.png` (`cloudUsesSharedTable: true`) |
| Loading skeleton (`isAnalyzing = true` / delayed overview summary) | **Not verified visually** | Audited in code; overview mock fulfilled immediately after delay without intermediate screenshot capture |
| Real Delete execution & live CSV/JSON file downloads | **Not verified** | Blocked by hard rule prohibiting real mutations; dialog open/cancel/`Escape` verified |
| Screen-reader announcements (NVDA / VoiceOver) | **Not verified** | Only ARIA attributes/roles and keyboard focus mechanics verified in headless Chrome |
| Tab-trapping full cycle across every control inside all 4 dialogs | **Not verified exhaustively** | Escape close + focus return verified on all 4 dialogs; `Tab`/`Shift+Tab` trap logic reviewed in `modal-dialog.tsx` |

---

## 3. Changed Files

**Modified (`frontend/`):**
- `frontend/index.html`
- `frontend/src/index.css`
- `frontend/src/components/ui/card.tsx`
- `frontend/src/components/ui/table.tsx`
- `frontend/src/components/layout/AppShell.tsx`
- `frontend/src/components/layout/Topbar.tsx`
- `frontend/src/components/layout/Sidebar.tsx`
- `frontend/src/components/layout/BackendStatusBadge.tsx`
- `frontend/src/components/dashboard/SessionCharts.tsx`
- `frontend/src/components/inspection/ModeSelector.tsx`
- `frontend/src/components/inspection/ImageDropzone.tsx`
- `frontend/src/components/inspection/CloudConsentDialog.tsx`
- `frontend/src/components/inspection/CloudResultsPanel.tsx`
- `frontend/src/components/inspection/ComparisonView.tsx`
- `frontend/src/pages/Overview.tsx`
- `frontend/src/pages/RoadInspection.tsx`
- `frontend/src/pages/DetectionResults.tsx`
- `frontend/src/pages/SeverityPrioritization.tsx`
- `frontend/src/pages/InspectionReports.tsx`
- `frontend/src/pages/InspectionDetail.tsx`
- `frontend/src/pages/AboutModel.tsx`
- `frontend/src/utils/formatting.ts`

**Added:**
- `frontend/src/components/ui/modal-dialog.tsx`
- `frontend/public/favicon.svg`
- `docs/UI_FIX_REPORT.md`
- `docs/ui_screenshots_after/` (**39 PNGs**)

**Deleted:**
- `frontend/src/utils/csv.ts` (confirmed 0 imports across `frontend/src/`)

---

## 4. Remaining Risks & Notes

1. **No automated lint or unit-test suite in `frontend/`:** Only TypeScript (`tsc --noEmit`) and Vite production builds verify changes; regressions in keyboard trapping or theme contrast require manual/browser checks unless ESLint / Vitest / Playwright are added later.
2. **Dark/light toggle persistence:** There is no user-facing theme switcher button (`.dark` remains default in `index.html`); light mode is verified to work cleanly both on fresh `.light` load and dynamic class toggle.
3. **Long-tail Recharts v3 `--disable-gpu` clipping quirk:** In headless Chromium with `--disable-gpu`, `Page.captureScreenshot` with explicit `clip` intermittently culled Recharts' `overflow: visible` inside its `0×0` wrapper on light backgrounds. Unclipped captures painted all 3 charts cleanly; verify once in a normal GPU-accelerated browser window during demo prep.
4. **Live backend dataset size:** Because `InspectionContext` requests `page_size: 100`, `Overview`'s Recent Inspections shows the latest server summary slice while `/severity` supports `Load more inspections` pagination beyond 100 records.
5. **Cloud annotated image overlapping boxes:** Overlapping red label text inside stored cloud JPEGs comes from backend annotation rendering and is outside this frontend-only scope.

---

## 5. After Screenshots (`docs/ui_screenshots_after/`)

- **Desktop Wide (`1920` px):** `overview_1920.png`, `inspect_1920.png`, `detections_1920.png`, `severity_1920.png`, `reports_1920.png`, `detail_local_1920.png`, `model_1920.png`
- **Laptop Baseline (`1366×768`):** `overview_1366.png`, `skip_link_focused_1366.png`, `overview_light_dynamic_toggle_1366.png`, `overview_light_fresh_boot_1366.png`, `inspect_standard_viewport_1366x768.png`, `inspect_standard_full_1366.png`, `inspect_cloud_viewport_1366x768.png`, `inspect_cloud_details_open_1366.png`, `inspect_cloud_selected_1366.png`, `inspect_cloud_consent_1366.png`, `inspect_cloud_light_fresh_1366.png`, `detections_1366.png`, `severity_local_1366.png`, `reports_1366.png`, `detail_local_1366.png`, `detail_cloud_1366.png`, `model_1366.png`
- **Mobile (`390×844`):** `overview_390.png`, `inspect_390.png`, `detections_390.png`, `severity_390.png`, `reports_390.png`, `detail_local_390.png`, `model_390.png`, `mobile_drawer_390.png`
- **Mocked States (`1366` px):** `mock_overview_bands_1366.png`, `mock_severity_medium_15_1366.png`, `mock_overview_empty_1366.png`, `mock_overview_error_1366.png`, `mock_inspect_offline_1366.png`, `mock_cloud_result_panel_1366.png`, `mock_local_medium_result_1366.png`
