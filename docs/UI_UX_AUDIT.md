# RoadVision — UI/UX Audit (Documentation Only)

**Date:** 2026-12-25  
**Scope:** Read-only inspection of `frontend/src/` and the live running app (`http://localhost:5173` backed by `http://127.0.0.1:8000` with existing SQLite history: **3 inspections / 19 detections**).  
**Constraints respected:** Zero source modifications, zero training started, zero git commits, zero new inference, zero cloud scans, zero deletions (`MUTATIONS: []` verified via CDP network monitor; `CONSOLE_ERRORS: 0`).  
**Screenshot directory:** [`docs/ui_screenshots/`](ui_screenshots/) (**31 PNGs** captured with headless Google Chrome CDP `--disable-gpu`, leaving GPU VRAM untouched).  
**Live history records used for read-only verification:**
- Local (`standard`): `f68ad834-7233-41bd-9046-7630666e8116` (`istockphoto-929942316-612x612.jpg`, 3 detections: `D40` 48.0%, `D20` 43.2%, `D40` 26.6%; priority `100` High)
- Cloud (`experimental_cloud`): `1c250b64-d228-4f70-af63-361183b18d41` (`istockphoto-929942316-612x612.jpg`, 8 detections: 7 `pothole`, 1 `alligator cracking`; `Severity Not Assessed`)
- Cloud (`experimental_cloud`): `c7fb7302-12e1-42bb-9292-b4a31b07e0f8` (`istockphoto-465926255-1024x1024.jpg`, 8 `pothole` detections; `Severity Not Assessed`)

---

## Verification Scope & What Could Not Be Verified

Because this audit strictly prohibited modifying code, triggering inference, calling the cloud API, or mutating SQLite:

| Item | Status | Notes |
| --- | --- | --- |
| All 7 routes rendered with real SQLite history (`1920`, `1366`, `390` px) | Verified | 31 screenshots + DOM telemetry captured |
| Light-mode initial page load (`.light` present before React mount) | **Not verified** | Dynamic toggle `.dark` → `.light` rendered empty Recharts SVGs (`overview_light_mode_1366.png`); fresh `.light` boot not tested because it requires editing `index.html` |
| Live inference loading skeleton (`isAnalyzing = true`) | **Not verified visually** | Audited in code (`RoadInspection.tsx:447-467`); triggering requires running inference |
| Local & cloud fresh result banners (`successMessage`), zero-detection box, `Repair`-only priority, `Low`/`Medium` priority bands | **Not verified visually** | Existing DB contains only `High (100)` local and `Not Assessed` cloud records; audited in code |
| `API Offline` / `Model Unavailable` / `ROBOFLOW_API_KEY Missing` UI states | **Not verified visually** | Live backend returned `status: "ok"`, `device: "cuda:0"`, `configured: true`; audited in code |
| Real keyboard `Tab` `:focus-visible` ring visuals & screen-reader announcements | **Not verified** | Audited CSS rules & ARIA attributes only; programmatic `.focus()` did not activate `:focus-visible` heuristic in headless Chrome |
| Delete completion & live CSV/JSON file download | **Not verified** | Delete dialog opened & cancelled (`reports_delete_dialog_1366.png`); downloads not clicked |
| Hover states (cards, rows, buttons, chart tooltips) | **Not verified visually** | Audited Tailwind hover classes in source |
| `Local`/`Cloud` filter clicks on Overview & `Pagination` (`total_pages > 1`) | **Not verified visually** | Only 3 inspections / 19 detections exist (`page_size` 15 / 20), so pagination controls are hidden |

---

## 1. Pages & Routes

Defined in `frontend/src/App.tsx`:

| Route | Component | Purpose | Main Action |
| --- | --- | --- | --- |
| `/` | `Overview` (`pages/Overview.tsx`) | Unified KPI, chart, recent activity, and backend/cloud health dashboard backed by SQLite | Inspect telemetry / click `New Inspection` (`/inspect`) or open a recent report |
| `/inspect` | `RoadInspection` (`pages/RoadInspection.tsx`) | Upload a road photo, choose Local YOLOv12s or opt-in Experimental Cloud scan, and view fresh results | Select image & click `Analyze Road` or `Run Experimental Cloud Scan` |
| `/detections` | `DetectionResults` (`pages/DetectionResults.tsx`) | Searchable, filterable cross-model detection browser with side-by-side image preview | Filter detections, click a row to preview annotated/original image, open full report |
| `/severity` | `SeverityPrioritization` (`pages/SeverityPrioritization.tsx`) | Prototype severity score & maintenance recommendation inspector (strictly separates unassessed cloud records) | Select an inspection chip and review weighted score breakdown / formula |
| `/reports` | `InspectionReports` (`pages/InspectionReports.tsx`) | Full persistent SQLite history with search, filters, sorting, CSV export, and delete confirmation | Search/filter history, export CSV, open report, or delete record |
| `/inspections/:id` | `InspectionDetail` (`pages/InspectionDetail.tsx`) | Single persisted inspection report with original vs annotated comparison, lightbox, metadata, detections table, exports, and delete | Compare images, download CSV/JSON, or delete inspection |
| `/model` | `AboutModel` (`pages/AboutModel.tsx`) | Technical profiles, class mappings, licensing, publisher vs measured observations, and limitations for both models | Review model provenance, live classes, and external model links |
| `*` | `<Navigate to="/" replace />` | Catch-all fallback redirecting unknown paths to `/` | Redirect to Overview |

---

## 2. Page Layouts (Top to Bottom)

### Shared Shell (`AppShell.tsx`, `Sidebar.tsx`, `Topbar.tsx`, `BackendStatusBadge.tsx`)
- **Desktop Sidebar (`md+`, `sticky top-0 h-screen`, `bg-sidebar`):**
  - Expanded: **`256 px`** (`w-64`). Collapsed: **`74 px`** (`w-[74px]`).
  - Header (`64 px`): `BrandMark` (`Road01Icon` tile + `RoadVision` / `Infrastructure AI`) + collapse button (`SidebarLeft01Icon`).
  - Body (`flex-1 overflow-y-auto`): `WORKSPACE` micro-label + 6 nav links (`Overview`, `Inspection`, `Detections`, `Severity`, `Reports`, `Model Info`), `h-10`.
  - Footer: Expanded info card (`Persistent Dual-Model` / SQLite note). Collapsed: expand toggle button.
- **Mobile Drawer (`<md`, `role="dialog" aria-modal="true"`):**
  - `fixed inset-0 z-50` black/60 backdrop + `w-72 max-w-[85vw]` slide-over panel with close button (`Cancel01Icon`), nav list, and shorter footer (`SQLite-backed dual-model history on localhost`).
- **Topbar (`sticky top-0 z-30 h-16`, `bg-background/90 backdrop-blur-md`):**
  - Left: Mobile hamburger (`md:hidden`) + page `<h1>` + subtitle (`hidden sm:block`).
  - Right: `BackendStatusBadge` (status dot + label `hidden sm:inline` + refresh icon) + `New Inspection` primary CTA (hidden on `/inspect`; icon-only on `<sm`).
- **Main container:** `px-4 py-6 md:px-6 lg:px-8` → centered `max-w-[1400px] flex-col gap-6`.

### `/` — Overview (`overview_1366.png`, `overview_1920.png`, `overview_390.png`)
1. Header row: `Unified Inspection Overview` (`<h2>`) + subtitle | `Persistent SQLite` badge + `Refresh` button.
2. Conditional error alert (`historyError`, `role="alert"`).
3. KPI grid (`sm:grid-cols-2 xl:grid-cols-5`, or 5 `h-28` skeletons while loading): Total Inspections · Local YOLOv12s · Cloud Road DET · Total Defects · Cloud Unassessed.
4. Charts row 1 (`lg:grid-cols-2`): `Model Usage Distribution` donut + legend | `Local Severity Distribution` donut + legend.
5. Charts row 2 (`lg:grid-cols-2`): `Local RDD2022 Categories` bar chart | `Cloud Original Categories` bar chart.
6. Bottom row (`lg:grid-cols-3`):
   - Left (`lg:col-span-2`): `Recent Inspection Activity` card (All/Local/Cloud tabs + `All Reports` link + 6-column table or empty state).
   - Right: `Backend & Model Status` card (refresh icon, FastAPI Backend badge, Local device, Cloud API key, Local Model ID, Experimental Cloud Model ID, error box if any, Last checked timestamp).

### `/inspect` — Road Inspection (`inspect_standard_1366.png`, `inspect_cloud_1366.png`, `inspect_cloud_selected_1366.png`, `inspect_cloud_consent_1366.png`, `inspect_standard_390.png`)
1. Header row: `Road Inspection Workspace` (`<h2>`) + dynamic mode subtitle | right status badge (`Ready on cuda:0` / `Backend offline` / `Cloud Key Configured` / `ROBOFLOW_API_KEY Missing` / `Checking cloud config…`).
2. Conditional `Backend offline` alert banner (`connectionState === "offline"`).
3. `Select Inspection Mode` card: 2-column `ModeSelector` (`radiogroup`) — Standard Road Inspection vs Experimental Close-Up Pothole Scan.
4. Conditional (Cloud mode only): `Experimental Cloud Model Notice` card (`Close-Up Domain Only` badge, `Refresh Status` button, External processing & API status callouts, 7 supported class chips).
5. Upload card: `ImageDropzone` (empty dotted dropzone or selected photo preview + metadata + Analyze/Choose Another/Remove buttons) + conditional `errorMessage` (`role="alert"`) and `successMessage` (`role="status"`).
6. Results slot: 2-column `aspect-[4/3]` skeleton (`aria-busy="true"` while analyzing) **OR** `CloudResultsPanel` (`role="note"` banner + `ComparisonView` + metrics/raw table card) **OR** Local `ComparisonView` + `DetectionSummaryCard` **OR** `EmptyState`.
7. Conditional `Recent Saved Inspections (N)` card (`inspections.slice(0, 6)` quick-link chips).
8. Modal: `CloudConsentDialog` (when `consentOpen` is true).

### `/detections` — Detection Results (`detections_1366.png`, `detections_1920.png`, `detections_390.png`, `detections_empty_filter_1366.png`)
1. Header row: `Detection Results` (`<h2>`) + subtitle | `N total detections` badge.
2. `Filter Detections` card (`sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6`): Search · Source Model · Original Class (`<optgroup>` Local / Cloud) · Min Confidence · From Date · To Date; `Reset Filters` button when any filter active.
3. Conditional error alert (`role="alert"`).
4. Main split (`lg:grid-cols-3`):
   - Left (`lg:col-span-2`): 7-column detections table + pagination (`total_pages > 1`) / skeleton / empty state.
   - Right (`h-fit`): `Selected Detection Preview` card (Annotated/Original toggle, `aspect-[4/3]` image, 4-row metadata summary, `Open Full Inspection Report` button).

### `/severity` — Severity Prioritization (`severity_local_1366.png`, `severity_cloud_1366.png`, `severity_1920.png`, `severity_390.png`)
1. Header: `Severity Prioritization` (`<h2>`) + subtitle.
2. 2-column summary KPI cards (`sm:grid-cols-2`): `Assessed Local Inspections` | `Unassessed Experimental Cloud`.
3. Warning disclaimer card: `Preliminary Visual-Risk Assessment`.
4. Inspection selector pill row (`inspections.slice(0, 12)`).
5. Active record panel:
   - Loading state (`Loading persisted inspection details…`).
   - If cloud: `Severity Not Assessed` card (warning explanation + 4-column unassessed detection table).
   - If local: `lg:grid-cols-3` row (`Overall Priority Score` + segmented progress bar + `Open Full Report` | `lg:col-span-2` recommendation title/summary/bullet list) + `Individual Detection Severity Breakdown` 7-column table.
   - If no inspections: `EmptyState`.
6. Reference card: `Local Damage Category Weights & Formula` (formula box + 5-row class weights table).

### `/reports` — Inspection Reports (`reports_1366.png`, `reports_1920.png`, `reports_390.png`, `reports_delete_dialog_1366.png`)
1. Header row: `Inspection Reports` (`<h2>`) + subtitle | `Export Filtered CSV` primary/outline button.
2. `Search & Filter Reports` card (6-column filter grid): Search · Model / Mode · Status · From Date · To Date · Sort Order + conditional `Reset Filters`.
3. Conditional error alert (`role="alert"`).
4. `Persistent Inspection History (N)` card: description (includes PDF-unavailable note) + 7-column table + pagination (`total_pages > 1`) / skeleton / empty state.
5. Conditional Delete confirmation modal (`role="dialog" aria-modal="true"`).

### `/inspections/:id` — Inspection Detail (`detail_local_1366.png`, `detail_cloud_1366.png`, `detail_lightbox_1366.png`, `detail_not_found_1366.png`, `detail_local_390.png`)
*(Loading shows title + 2 `aspect-[4/3]` + table skeletons; error/404 shows Back button + `EmptyState`.)*
1. Header row: `Back to Reports` ghost link, filename (`<h2>`), model badge, severity badge, UUID + timestamp | action buttons (`Download CSV`, `Download JSON`, `Delete`).
2. Conditional (cloud only): `role="note"` experimental warning banner (+ upload consent timestamp).
3. `ComparisonView`: 2-column Original vs Annotated `aspect-[4/3]` image cards with expand-to-lightbox icon buttons.
4. 4-card metadata strip (`sm:grid-cols-2 lg:grid-cols-4`): Source Model · Detections (+ conf/IoU) · Timing (wall + compute) · Severity Status.
5. `Persisted Detections (N)` card: 8-column table (or zero-detection notice) + confidence non-comparability disclaimer.
6. Conditional Delete confirmation modal + Lightbox modal.

### `/model` — About the Model (`model_1366.png`, `model_1920.png`, `model_390.png`)
1. Header row: `Model Information` (`<h2>`) + subtitle | `Profiles last verified: 2026-12-22` badge.
2. `Local Production Model: YOLOv12s RDD2022` card: header + live status badge, 4 stat tiles, source/defaults/live class badges + HF link, 5-row class table, 2-column observations vs limitations/license cards.
3. `Experimental Cloud Model: Road Damage DET` card: header + API key badge, 4 stat tiles, 7 raw class chips, 2-column publisher metrics vs Phase 5A–5C observations, privacy/severity warning notice, Roboflow Universe link.

---

## 3. Components & States Matrix

| Component | File | Default | Hover | Selected / Active | Disabled | Loading | Empty | Error | Success |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `Button` | `ui/button.tsx` | 6 variants (`default`, `sage`, `secondary`, `outline`, `ghost`, `destructive`), 4 sizes (`default` h-10, `sm` h-8, `lg` h-11, `icon` 36×36) | Darker primary / `bg-secondary` / `/90` | N/A | `opacity-50 pointer-events-none` | Handled by callers (spinner icon) | N/A | N/A | N/A |
| `Badge` | `ui/badge.tsx` | 8 variants (`default`, `sage`, `secondary`, `success`, `warning`, `danger`, `info`, `muted`) | Static | Static | N/A | N/A | N/A | `danger` | `success` |
| `Card` | `ui/card.tsx` | `rounded-xl border bg-card rv-card-surface` | Static | Static | N/A | Skeleton used externally | Externally | Border tint override | N/A |
| `Table` | `ui/table.tsx` | Scroll wrapper `.rv-table-scroll`, uppercase `12px` `<th>` | Row `hover:bg-secondary/35` | Row `bg-primary/14` in `DetectionResults` | N/A | Skeleton bars externally | `EmptyState` externally | Externally | N/A |
| `EmptyState` | `ui/empty-state.tsx` | Dashed border, `48×48` icon tile, `h3`, desc, optional CTA | Static | Static | N/A | N/A | Yes | Reused for 404 detail | N/A |
| `Skeleton` / `Separator` | `ui/skeleton.tsx` | `animate-pulse bg-secondary/80` / `1px bg-border` | N/A | N/A | N/A | Yes | N/A | N/A | N/A |
| `Sidebar` | `layout/Sidebar.tsx` | `w-64` expanded (`bg-sidebar`) | `hover:bg-sidebar-accent` | `bg-primary/28 text-primary-text ring-1 ring-eucalyptus/25` | N/A | N/A | N/A | N/A | N/A |
| `BackendStatusBadge` | `layout/BackendStatusBadge.tsx` | Pill border, 8px dot, label, refresh btn | Refresh `hover:bg-secondary` | N/A | N/A | `checking`: pulsed dot + spinning icon + `Checking API...` | N/A | `offline` (red) / `degraded` (amber) | `online` (green) |
| `ModeSelector` | `inspection/ModeSelector.tsx` | 2 `role="radio"` cards | `hover:border-primary/60` / `sage/45` | `border-primary bg-primary/16` (local) / `border-sage bg-sage/10` (cloud) | `disabled:opacity-60 cursor-not-allowed` | N/A | `cloudStatus === null` → `Cloud API` badge | `Key Missing` muted badge | `Offline · cuda:0` success / `API Key Set` sage |
| `ImageDropzone` | `inspection/ImageDropzone.tsx` | Dotted `.rv-dot-surface` box + `Browse Image` | `hover:border-sage/55` | Drag-over `border-sage bg-primary/14` + selected photo card | `isAnalyzing` or `analyzeDisabled` | `Loading03Icon animate-spin` + `analyzingLabel` | Dropzone prompt | `previewError` fallback tile + client validation callback | Image preview + metadata (`px`, size, MIME) |
| `CloudConsentDialog` | `inspection/CloudConsentDialog.tsx` | Modal, checkbox unchecked | Cancel / ghost close hover | Checkbox checked enables `Confirm & Upload to Cloud` | Confirm disabled while unchecked | Closes on confirm | N/A | N/A | N/A |
| `ComparisonView` | `inspection/ComparisonView.tsx` | 2 `aspect-[4/3]` cards + expand btns | Ghost icon hover | Lightbox overlay open | N/A | Browser img load | N/A | `annotatedError` fallback card (hides expand btn) | Both images + box count badge |
| `DetectionSummaryCard` | `inspection/DetectionSummaryCard.tsx` | 3 KPI boxes + category grid | Link buttons | N/A | N/A | N/A | `0` detections green banner | N/A | Populated breakdown + priority badge |
| `CloudResultsPanel` | `inspection/CloudResultsPanel.tsx` | Note banner + `ComparisonView` + 4 KPIs + raw table | Static | N/A | N/A | N/A | `total_detections === 0` notice | N/A | Raw table + limitation notice |
| `SessionCharts` | `dashboard/SessionCharts.tsx` | 4 Recharts SVGs (`isAnimationActive={false}`) | Tooltip popover (`EnterpriseTooltip`) | N/A | N/A | N/A | Handled in `Overview.tsx` | N/A *(light toggle issue — see §9)* | Populated charts |

---

## 4. Design Tokens (`frontend/src/index.css` & `frontend/index.html`)

### Color Palette (Caledon Green — 0 hardcoded hex colors in `.ts`/`.tsx`)

| Token | Dark Mode (Active default on `<html>`) | Light Mode (`.light` / `:root`) | Usage |
| --- | --- | --- | --- |
| `--background` | `#0d1712` | `#f5f8f4` | App canvas |
| `--foreground` | `#f1f5f0` | `#17251b` | Primary text |
| `--card` / `--popover` | `#14231b` | `#ffffff` | Cards, dialogs, chart tooltips |
| `--sidebar` | `#101d15` | `#eaf1ea` | Sidebar & mobile drawer |
| `--sidebar-accent` / `--secondary` / `--muted` / `--accent` | `#1e3226` | `#eaf1ea` (`#dfeae0` sidebar-accent) | Elevated surfaces, table headers, secondary btns |
| `--muted-foreground` | `#b0bdb3` | `#526357` | Secondary text, labels, metadata |
| `--primary` / `--primary-hover` | `#477659` / `#3f7552` | `#38664a` / `#2f5d40` | Primary buttons, local model accent |
| `--primary-foreground` | `#ffffff` | `#ffffff` | Text on `--primary` |
| `--primary-text` | `#ace1af` | `#38664a` | Active nav, class codes, links |
| `--sage` / `--sage-foreground` / `--sage-text` | `#8faf96` / `#0d1712` / `#8faf96` | `#477659` / `#ffffff` / `#2f5d40` | Cloud accent, confirm btn |
| `--eucalyptus` / `--eucalyptus-foreground` | `#ace1af` / `#0d1712` | `#477659` / `#ffffff` | Soft ring highlight |
| `--destructive` / `-fg` / `-text` | `#dc2626` / `#ffffff` / `#f87171` | `#dc2626` / `#ffffff` / `#b91c1c` | High severity, delete, errors |
| `--success` / `--success-text` | `#16a34a` / `#4ade80` | `#16a34a` / `#15803d` | Online, Informational, Low-risk success |
| `--warning` / `--warning-text` | `#d97706` / `#fbbf24` | `#d97706` / `#b45309` | Medium severity, experimental badges |
| `--info` / `--info-text` | `#0ea5e9` / `#38bdf8` | `#0284c7` / `#0369a1` | Low severity semantic badge/chart |
| `--border` / `--input` | `#2b4435` | `#cedccf` | Borders & scrollbars |
| `--ring` | `#8faf96` | `#38664a` | Keyboard focus ring |
| `--chart-1` .. `--chart-7` | `#477659`, `#63936e`, `#8faf96`, `#ace1af`, `#6e8276`, `#7ca984`, `#b0bdb3` | `#2f5d40`, `#38664a`, `#477659`, `#5a8263`, `#526357`, `#466b54`, `#6b8073` | Botanical chart series |
| `--chart-cloud-slice` | `#8faf96` | `#6d9477` | Cloud slice in donut chart |
| `--chart-grid` / `--chart-cursor` | `rgba(176,189,179,0.14)` / `rgba(143,175,150,0.12)` | `rgba(23,37,27,0.09)` / `rgba(56,102,74,0.08)` | Chart gridlines & hover band |

### Typography (Verified loaded via `document.fonts`)
- **Primary font:** `Inter` (weights loaded: `400`, `500`, `600`, `700`) — fetched from Google Fonts (`frontend/index.html`).
- **Monospace font:** `JetBrains Mono` (weights loaded: `400`, `500`) — used for class codes, IDs, confidences, bboxes, timestamps/code.
- **Computed scale sampled at `1366 px` (`Overview`):**
  - `body`: `16px / 24px` (`400`)
  - `h1` (Topbar): `16px / 24px` (`600`) — **smaller than `h2`!**
  - `h2` (Page title): `20px / 28px` (`600`)
  - `h3` (`CardTitle`): `16px / 16px` (`600`, `leading-none`)
  - `th`: `12px / 16px` (`500`, uppercase) · `td`: `14px / 20px` (`500` inherited / `400`)
  - KPI values: `24px` (`text-2xl font-semibold tabular-nums`) · Score hero: `36px` (`text-4xl`).
  - Micro-labels (`[10px]`, `[11px]`): timestamps, labels, class captions.

### Spacing, Radii, Shadows & Icons
- **Radii (`--radius: 0.625rem` = `10px`):** `rounded-md` `8px` (badges, small buttons), `rounded-lg` `10px` (inputs, standard buttons, inner tiles), `rounded-xl` `14px` (cards, computed `14px`, dialogs), `rounded-full` (status badge, progress bar).
- **Spacing:** `h-16` (`64px`) topbar/sidebar header; `p-5` (`20px`) card header/content; `px-4 py-3.5` (`14px 16px`) table cells; `gap-6` (`24px`) vertical section gap; `gap-4` (`16px`) grid gap; `max-w-[1400px]` inner content width.
- **Card shadow (dark):** `0 1px 2px rgba(6, 12, 9, 0.55), 0 0 0 1px rgba(43, 68, 53, 0.18)`.
- **Dot surface (`.rv-dot-surface`):** `18px × 18px` radial dot grid at 14% `--primary`.
- **Icons:** **100% Hugeicons exclusive** (`@hugeicons/react` + `@hugeicons/core-free-icons`, **42 unique icons imported**; zero `lucide-react`, Font Awesome, Heroicons, or deprecated `hugeicons-react`). Standard sizes: `11–12px` (badges), `14–16px` (buttons/inline), `18–20px` (nav/cards), `22–26px` (empty/dropzone).

---

## 5. Visible Text Inventory (All Pages)

### Global Chrome (`Sidebar.tsx`, `Topbar.tsx`, `BackendStatusBadge.tsx`)
- Brand: `RoadVision` / `Infrastructure AI`
- Nav items: `WORKSPACE`, `Overview`, `Inspection`, `Detections`, `Severity`, `Reports`, `Model Info`
- Sidebar footer (desktop): `Persistent Dual-Model` / `Saved locally in SQLite. Local YOLOv12s is default; cloud scans are opt-in.`
- Sidebar footer (mobile): `SQLite-backed dual-model history on localhost`
- Topbar subtitles:
  - `/`: `Overview Dashboard` — `Unified persistent telemetry across local and cloud inspection modes`
  - `/inspect`: `Road Inspection` — `Local YOLOv12s default and opt-in experimental cloud pothole scan`
  - `/detections`: `Detection Results` — `Browse detections from both models with original class labels`
  - `/severity`: `Severity Prioritization` — `Local prototype scores alongside unassessed experimental cloud records`
  - `/reports`: `Inspection Reports` — `Persistent dual-model history with search, filters, and CSV/JSON exports`
  - `/inspections/:id`: `Inspection Report` — `Persisted inspection details, imagery, and exports`
  - `/model`: `About the Model` — `Technical profiles, verified metrics, licensing, and limitations for both models`
- Status pill: `API Online · cuda:0` / `Model Unavailable` / `API Offline` / `Checking API...` | CTA: `New Inspection`

### `/` — Overview
- Header: `Unified Inspection Overview`, `Persistent SQLite metrics across both Local YOLOv12s and Experimental Cloud Road Damage DET inspections.`, badge `Persistent SQLite`, button `Refresh`
- KPIs: `Total Inspections` (`3 completed`), `Local YOLOv12s` (`3 detections · assessed`), `Cloud Road DET` (`16 detections · experimental`), `Total Defects` (`Separate taxonomies`), `Cloud Unassessed` (`Awaiting severity validation`)
- Charts: `Model Usage Distribution` (`Share of persisted inspections by originating model.`), `Local Severity Distribution` (`Strictly assessed Local YOLOv12s detections (unassessed cloud records excluded).`), `Local RDD2022 Categories` (`Native classes from YOLOv12s (D00, D10, D20, D40, Repair) — never mixed with cloud.`), `Cloud Original Categories` (`Raw classes from road-damage-det-us3xf/1 (preserved verbatim, separate chart).`)
- Activity table: `Recent Inspection Activity`, `Latest persistent records across both models.`, tabs `All` / `Local` / `Cloud`, link `All Reports`, headers `Image`, `Model`, `Det.`, `Severity / Priority`, `Analyzed`, action `Open`
- Status panel: `Backend & Model Status`, `Live local + cloud configuration check.`, `FastAPI Backend` (`Connected`/`Degraded`/`Checking`/`Offline`), `Local device`, `Cloud API key` (`Configured`/`Not set`/`Unknown`), `Local Model`, `Experimental Cloud Model`, `Last checked: <timestamp>`

### `/inspect` — Road Inspection
- Header: `Road Inspection Workspace`, dynamic subtitle (local vs cloud), status badge (`Ready on cuda:0` / `Backend offline` / `Cloud Key Configured` / `ROBOFLOW_API_KEY Missing` / `Checking cloud config…`)
- Mode selector:
  - `Standard Road Inspection` / `Local YOLOv12s · RDD2022` / `Default` / `Offline · cuda:0` — *"Production pipeline with full severity scoring, session analytics, and CSV reporting. Images stay strictly on this computer. Best for forward-facing dashcam views."* *(stale "session analytics" copy)*
  - `Experimental Close-Up Pothole Scan` / `Cloud Road Damage DET · YOLOv8n` / `Experimental` / `API Key Set` — *"Opt-in external Roboflow scan for close-up pothole views. Requires internet, server-side API key, and upload consent. Predictions stay separate from local analytics and severity."* *(partially stale copy)*
- Cloud notice card: `Experimental Cloud Model Notice`, `Close-Up Domain Only`, `Refresh Status`, `External processing`, `API status`, `Supported Original Cloud Classes (7)` + 7 raw class chips
- Dropzone: `Upload Road Photograph` / `Upload Close-Up Road Photograph`, `Drag & drop a road photograph here`, `Browse Image`, `Dimensions:`, `File size:`, `Type:`, `Analyze Road` / `Run Experimental Cloud Scan`, `Choose Another Image`
- Empty states: `Ready to analyze a road image` / `No experimental cloud scan run in this view`
- Consent dialog: `Confirm External Cloud Upload`, `Explicit permission required before leaving local inference`, `1 Cloud Request`, 3 privacy/quota/SQLite bullets, checkbox *"I understand this image will be sent to Roboflow Serverless Cloud API for one experimental inference request and may consume API credits."*, buttons `Cancel`, `Confirm & Upload to Cloud`
- Recent strip: `Recent Saved Inspections (3)`, `Click any record to open its full persisted report (both models).`

### `/detections` — Detection Results
- Header: `Detection Results`, `Unified detection browser across both Local YOLOv12s and Cloud Road Damage DET — original class labels preserved without mixing taxonomies.`, `19 total detections`
- Filters: `Filter Detections`, `Reset Filters`, `Search filename / ID` (`e.g. pothole...`), `Source Model`, `Original Class`, `Min Confidence (0–1)` (`e.g. 0.50`), `From Date`, `To Date`
- Table: `Detections (19 shown of 19)`, `Click any row to preview its original and annotated images on the right.`, columns `Image & Date`, `Model`, `Original Class`, `Conf.`, `BBox [x1,y1,x2,y2]`, `Severity`, `Report`
- Preview card: `Selected Detection Preview`, `Annotated` / `Original`, `Model`, `Original Class`, `Confidence`, `Severity`, `Open Full Inspection Report`
- Empty filter state: `No detections match your filters`, `Try broadening or resetting the active filters.`, `Reset Filters`

### `/severity` — Severity Prioritization
- Header: `Severity Prioritization`, `Assessed Local YOLOv12s inspections use the backend prototype formula. Experimental cloud inspections are displayed transparently as Severity Not Assessed.`
- KPIs: `Assessed Local Inspections` (`Scored via prototype severity.py heuristic`), `Unassessed Experimental Cloud` (`Excluded from severity scores and charts`)
- Notice: `Preliminary Visual-Risk Assessment: Local scores are prototype heuristics — not certified engineering assessments...`
- Selector: `Select inspection:` + chips
- Local panel: `Overall Priority Score` (`100 / 100`, `High`, ticks `0`, `30 Low`, `65 Med`, `100 High`, `Open Full Report`), `High inspection priority` + 4 action bullets, `Individual Detection Severity Breakdown` (7 columns incl. `Weighted Term (w × c)`)
- Cloud panel: `Severity Not Assessed` (`Experimental Cloud`), `Open Full Report`, unvalidated 7-class explanation, 4-column table
- Formula card: `Local Damage Category Weights & Formula`, `score = min(100, round(sum(weight × confidence) × 25))`, 5-row class table (`D00`..`Repair`)

### `/reports` — Inspection Reports
- Header: `Inspection Reports`, `Persistent SQLite history covering both Local YOLOv12s and Experimental Cloud Road Damage DET inspections. Survives browser refresh and backend restart.`, button `Export Filtered CSV`
- Filters: `Search & Filter Reports`, `Search filename / ID` (`Filename or UUID…`), `Model / Mode`, `Status`, `From Date`, `To Date`, `Sort Order` (`Newest First`/`Oldest First`)
- Table card: `Persistent Inspection History (3)`, PDF-unavailable note, columns `ID & Timestamp`, `Image`, `Model / Provider`, `Det.`, `Severity / Priority`, `Report` (`Annotated` / `Original`), `Actions` (`Open`, `CSV`, delete icon)
- Delete modal: `Delete Inspection Report?`, permanent deletion warning, `Cancel`, `Confirm Delete`

### `/inspections/:id` — Inspection Detail
- Header: `Back to Reports`, filename, model badge, priority/unassessed badge, `ID: <uuid>`, timestamp, `Download CSV`, `Download JSON`, `Delete`
- Cloud note: `Experimental Cloud Model — Severity Not Assessed:` + backend `warning_text` + `Explicit upload consent recorded: <timestamp>`
- Image cards: `Original Road Image`, `Annotated Detection Output` (`N boxes`)
- Metadata strip: `Source Model`, `Detections` (`conf 0.25 · IoU 0.45`), `Timing` (`Compute: ...`), `Severity Status`
- Table: `Persisted Detections (N)`, 8 columns, confidence non-comparability disclaimer
- 404 state: `Inspection report unavailable` / `Invalid inspection ID format. Expected a UUID.` / `Return to Inspection Reports`
- Lightbox modal: `Annotated — <filename>` / `Original — <filename>`

### `/model` — About the Model
- Header: `Model Information`, `Verified technical profiles for both RoadVision inspection models. Publisher-reported metrics are separated from our measured observations.`, badge `Profiles last verified: 2026-12-22`
- Local card: `Local Production Model: YOLOv12s RDD2022` (`Default · Offline`, `loaded · cuda:0`), stats (`YOLOv12-small (A2C2f)`, `9.26M params · 18.97 MB .pt`, `RDD2022`, `25–50 ms/img`, `AGPL-3.0 (runtime/ckpt)`), live classes, Hugging Face link, 5-row class table, `Our Measured Observations (Phases 1 & 5A)`, `Known Limitations & License Note`
- Cloud card: `Experimental Cloud Model: Road Damage DET` (`Opt-In Only`, `API Key Configured`), stats (`YOLOv8n`, `road-damage-det-us3xf/1`, `1.45–3.02 s RTT`, `CC BY 4.0`), 7 class chips, `Publisher-Reported v1 Metrics (NOT Our Benchmark)`, `Our Actual Measured Observations (Phases 5A–5C)`, `Privacy, Severity & Generalization Notice`, Roboflow Universe link

---

## 6. User Flows

1. **Upload (client-side only):** On `/inspect`, user drops or clicks `Browse Image` → `validateClientImageFile` checks `.jpg/.jpeg/.png`, size `> 0` and `<= 15 MB`. Generates `URL.createObjectURL`, probes natural dimensions, renders preview card with filename, dimensions, size, MIME, primary action button, `Choose Another Image`, and `×` remove. *(Verified visually in `inspect_cloud_selected_1366.png`; validation error path not triggered.)*
2. **Local Inspection (`standard` mode):** Default mode on `/inspect`. Clicking `Analyze Road` calls `POST /api/predict` (no dialog) → backend persists to SQLite → renders `ComparisonView` + `DetectionSummaryCard` + refreshes Overview/History context (`refreshAll()`). *(NOT executed during audit.)*
3. **Cloud Consent & Scan (`experimental_cloud` mode):** User clicks Experimental radio card → sees domain warning + API key status + 7 class chips → selects image → clicks `Run Experimental Cloud Scan` → **zero network request**; opens `CloudConsentDialog` with unchecked checkbox & disabled Confirm button (`inspect_cloud_consent_1366.png`). Checking box enables `Confirm & Upload to Cloud` → sends exactly 1 `POST /api/experiments/close-up-pothole-scan` request with `consent_timestamp`. Cancel closes cleanly with zero network traffic. *(Opened and cancelled only; scan NOT executed.)*
4. **Results & Detail Inspection:** Fresh results appear inline on `/inspect` with `Open Full Report` linking to `/inspections/:id`. Existing records can be opened from Overview, Detections, Severity, Inspection recent strip, or Reports. `ComparisonView` supports expand-to-lightbox (`detail_lightbox_1366.png`). *(Verified using existing SQLite records.)*
5. **Cross-Model History & Filtering:** `/detections` queries `GET /api/detections` (`page_size=20`) with server-side filters and updates right-side preview; `/reports` queries `GET /api/inspections` (`page_size=15`) with sort/status/mode/date/search filters. Empty filter state cleanly offers `Reset Filters` (`detections_empty_filter_1366.png`). *(Verified.)*
6. **Reports & Deletion:** Single-record CSV/JSON links hit `GET /api/inspections/:id/report?format=csv|json`; filtered combined export hits `GET /api/inspections/export.csv`. Clicking Delete opens a confirmation dialog (`reports_delete_dialog_1366.png`). Confirm deletes from SQLite & disk and calls `refreshAll()`. *(Dialog opened and cancelled only; no export downloaded or deletion executed.)*

---

## 7. Responsive Behavior (`1920`, `1366`, and `390` px)

Zero document-level horizontal overflow (`docSW === vw`, `bodySW === vw`) was detected on **all 19 route × width checks**, and `brokenImgs: []` on every check. However, **internal table overflow** occurs widely:

| Route | Width | `asideW` | `mainW` | Doc Overflow | Table `clientW` / `scrollW` | Visually Clipped? |
| --- | :---: | :---: | :---: | :---: | :---: | --- |
| `/` | `1920` | `256` | `1664` | No | `886 / 886` | No |
| `/` | `1366` | `256` | `1110` | No | **`650 / 821`** | **Yes** — `ANALYZED` cut mid-digit; `Open` hidden |
| `/` | `390` | `0` | `390` | No | **`316 / 821`** | **Yes** — only `IMAGE` & `MODEL` fit |
| `/inspect` | `1366` | `256` | `1110` | No | — | No (`inspect_standard_1366.png`, `inspect_cloud_1366.png`) |
| `/inspect` | `390` | `0` | `390` | No | — | No (`inspect_standard_390.png`) |
| `/detections` | `1920` | `256` | `1664` | No | **`886 / 913`** | Minor (`27px` scroll; `Report` sits tight against edge in `detections_1920.png`) |
| `/detections` | `1366` | `256` | `1110` | No | **`650 / 913`** | **Yes** — `BBOX`, `SEVERITY`, `Report` cut off (`detections_1366.png`) |
| `/detections` | `390` | `0` | `390` | No | **`316 / 913`** | **Yes** — horizontal scroll required |
| `/severity` | `1920` | `256` | `1664` | No | `1358 / 1358` (×2) | No |
| `/severity` | `1366` | `256` | `1110` | No | `1004 / 1004` (×2) | No (`severity_local_1366.png`) |
| `/severity` | `390` | `0` | `390` | No | **`316 / 757`, `316 / 664`** | **Yes** — horizontal scroll required |
| `/reports` | `1920` | `256` | `1664` | No | `1358 / 1358` | No |
| `/reports` | `1366` | `256` | `1110` | No | **`1004 / 1092`** | **Yes** — `CSV` clipped to `C`, `Delete` hidden (`reports_1366.png`) |
| `/reports` | `390` | `0` | `390` | No | **`316 / 1092`** | **Yes** — only `ID` & half of `IMAGE` visible (`reports_390.png`) |
| `/inspections/:id` | `1366` | `256` | `1110` | No | `1004 / 1004` | No (except squished expand button — §9) |
| `/inspections/:id` | `390` | `0` | `390` | No | **`316 / 858`** | **Yes** — table scrolls; expand button squished to `20×36` |
| `/model` | `1920` | `256` | `1664` | No | `1358 / 1358` | No |
| `/model` | `1366` | `256` | `1110` | No | `1004 / 1004` | No |
| `/model` | `390` | `0` | `390` | No | **`316 / 603`** | **Yes** — class table scrolls |

*(Note: `1920px` was not captured separately for `/inspect` or `/inspections/:id`, and collapsed-sidebar screenshots were captured only on `/` at `1366px` — `sidebar_collapsed_1366.png`.)*

---

## 8. Accessibility Audit

### Contrast Ratios (WCAG 2.1 AA: `4.5:1` text, `3.0:1` UI components/focus)

| Mode | Pairing | Ratio | Result |
| --- | --- | :---: | :---: |
| Dark | `#F1F5F0` on `#0D1712` / `#14231B` | `16.60:1` / `14.82:1` | PASS (AAA) |
| Dark | `#B0BDB3` on `#0D1712` / `#14231B` / `#1E3226` / `#101D15` | `9.38` / `8.38` / `7.00` / `8.92:1` | PASS (AAA) |
| Dark | `#FFFFFF` on `--primary #477659` / hover `#3F7552` | `5.25:1` / `5.42:1` | PASS (AA) |
| Dark | `#ACE1AF` on `#14231B` / active nav / default badge | `11.00` / `8.75` / `8.81:1` | PASS (AAA) |
| Dark | `#8FAF96` on `#14231B` / `sage/14` / `#0D1712` on `#8FAF96` | `6.80` / `5.28` / `7.61:1` | PASS (AA/AAA) |
| Dark | `#FFFFFF` on `#DC2626` / `#F87171` on `destructive/14` | `4.83:1` / `5.47:1` | PASS (AA) |
| Dark | `#4ADE80` on `success/14` / `#FBBF24` on `warning/14` / `#38BDF8` on `info/14` | `7.72` / `8.17` / `6.14:1` | PASS (AA+) |
| Dark | `--ring #8FAF96` on `#14231B` | `6.80:1` | PASS (1.4.11) |
| Dark | **`--border #2B4435` on `#0D1712`** (outline btns, inputs, cards) | **`1.72:1`** | **FAIL** (`<3.0:1` 1.4.11) |
| Light | `#17251B` on `#F5F8F4` / `#526357` on `#FFFFFF` / `#EAF1EA` | `14.90` / `6.40` / `5.57:1` | PASS |
| Light | `#FFFFFF` on `#38664A` / `#477659` / `#DC2626` | `6.63` / `5.25` / `4.83:1` | PASS |
| Light | **`#38664A` on `primary/28` over `#EAF1EA`** (active nav) | **`3.86:1`** | **FAIL** (`<4.5:1`) |
| Light | **`#B45309` on `warning/14` over `#FFFFFF`** (warning badge) | **`4.32:1`** | **FAIL** (`<4.5:1`) |
| Light | **`#15803D` on `success/14` over `#FFFFFF`** (success badge) | **`4.29:1`** | **FAIL** (`<4.5:1`) |
| Light | **`--border #CEDCCF` on `#FFFFFF`** | **`1.42:1`** | **FAIL** (`<3.0:1` 1.4.11) |

### Keyboard Navigation, Focus Styles, Labels & Targets
- **Global focus-visible bug:** `frontend/src/index.css:228-231` uses `:where(a, button, input, select, textarea, [tabindex]):focus-visible` (CSS specificity `0`). Filter inputs/selects in `DetectionResults.tsx` and `InspectionReports.tsx` apply `outline-none focus:border-ring`, which overrides the global outline and leaves only a faint 1px border color change.
- **Unreachable row selection by keyboard:** `DetectionResults.tsx:328-335` binds `onClick={() => setSelectedRow(det)}` directly to `<tr>` without `tabIndex`, `role`, `onKeyDown`, or `aria-selected`.
- **Modals missing standard dialog semantics & keyboard handling:**
  - `Sidebar.tsx:204` (mobile drawer): `role="dialog" aria-modal="true"` has **no `aria-label`/`aria-labelledby`**, no `Escape` handler, no focus trap, no focus return.
  - `ComparisonView.tsx:119` (lightbox): no `aria-label`/`aria-labelledby`, no `Escape` handler, no focus trap.
  - `CloudConsentDialog.tsx:48`: has `aria-labelledby`, **but** no `Escape` handler, no focus trap/initial focus.
  - `InspectionReports.tsx:456` & `InspectionDetail.tsx:332` (delete dialogs): no `aria-labelledby`, no `Escape` handler, no focus trap.
- **Color-only status on mobile:** `BackendStatusBadge.tsx:31-34` hides the status text (`hidden sm:inline`), leaving only an `8×8` colored dot with zero `sr-only` text or `aria-label` on the indicator.
- **Missing landmark & heading semantics:** No "Skip to main content" link in `AppShell.tsx`. Topbar `<h1>` (`16px`) is visually smaller than page `<h2>` (`20px`) and duplicates the exact title on `/detections`, `/severity`, and `/reports`. `CardTitle` always renders `<h3>` (acceptable under `<h2>`, though `leading-none` clips wrapped titles tightly).
- **Small interactive targets (`<32px` height or width observed in telemetry):**
  - `BackendStatusBadge.tsx:35-40`: refresh button **`20×20 px`** (below WCAG 2.2 Target Size `24×24` AA minimum!).
  - `ComparisonView.tsx:47-55, 82-92`: expand button squishes to **`30×36 px`** (`1366`) and **`20×36 px`** (`390`) because it lacks `shrink-0`.
  - `Overview.tsx:287-299`: All/Local/Cloud filter tabs are **`26px` tall**.
  - `DetectionResults.tsx:434-457`: Annotated/Original toggle buttons are **`30px` tall**.
  - Inline links in `Reports` (`Annotated`/`Original` `16px` tall) and `Model` external links (`16px` tall) lack vertical hit padding.
- **Progress bar semantics:** `SeverityPrioritization.tsx:295-303` priority score bar has no `role="progressbar"`, `aria-valuenow`, `aria-valuemin`, or `aria-valuemax`.
- **Native date & checkbox theme mismatch:** `.dark` lacks `color-scheme: dark`, making `<input type="date">` calendar icons black-on-dark (`detections_1366.png`, `reports_1366.png`) and the unchecked checkbox in `CloudConsentDialog.tsx:124-129` a harsh solid white box (`inspect_cloud_consent_1366.png`).

---

## 9. Known UI Problems (Ranked by Severity)

### High
1. **Horizontal table clipping hides primary actions at `1366 px` laptop width (and even `1920 px` on `/detections`)**
   - Files: `frontend/src/pages/Overview.tsx:313-375`, `frontend/src/pages/DetectionResults.tsx:311-389`, `frontend/src/pages/InspectionReports.tsx:309-419`, `frontend/src/components/ui/table.tsx:6`
   - Evidence: `overview_1366.png` (`ANALYZED` clipped mid-character, `Open` hidden), `detections_1366.png` (`BBOX`, `SEVERITY`, `Report` hidden; `detections_1920.png` still overflows by `27px`), `reports_1366.png` (`CSV` cut to `C`, `Delete` completely hidden), `sidebar_collapsed_1366.png` (`Open` clipped to `O`). Tables lack sticky right action columns, tighter responsive column visibility, or scroll-shadow affordances, and `.rv-table-scroll` is not keyboard-focusable (`tabIndex={0}`).
2. **All modals lack Escape-key dismissal, focus trapping, and (3 of 4) accessible names**
   - Files: `frontend/src/components/layout/Sidebar.tsx:204`, `frontend/src/components/inspection/ComparisonView.tsx:119`, `frontend/src/components/inspection/CloudConsentDialog.tsx:48`, `frontend/src/pages/InspectionReports.tsx:456`, `frontend/src/pages/InspectionDetail.tsx:332`
   - Impact: Keyboard users cannot press `Escape` to close dialogs or navigate safely without tabbing behind the backdrop.
3. **Missing `color-scheme: dark` breaks native date icons and consent checkbox styling**
   - Files: `frontend/src/index.css:138`, `frontend/src/pages/DetectionResults.tsx:235-259`, `frontend/src/pages/InspectionReports.tsx:216-241`, `frontend/src/components/inspection/CloudConsentDialog.tsx:124-129`
   - Evidence: Native calendar picker icons are dark-on-dark (`detections_1366.png`, `reports_1366.png`); unchecked consent checkbox flashes solid white (`inspect_cloud_consent_1366.png`).

### Medium
4. **Filter inputs/selects kill global `:focus-visible` outlines**
   - Files: `frontend/src/index.css:228`, `frontend/src/pages/DetectionResults.tsx:150-259`, `frontend/src/pages/InspectionReports.tsx:169-255`
   - Impact: `outline-none` overrides the zero-specificity `:where(...):focus-visible` ring, leaving only a subtle border-color shift.
5. **Detection table rows are mouse-only**
   - File: `frontend/src/pages/DetectionResults.tsx:328-335`
   - Impact: Keyboard users cannot select rows to update `Selected Detection Preview`.
6. **Header refresh button below WCAG 2.2 AA `24×24` target size & color-only mobile status**
   - File: `frontend/src/components/layout/BackendStatusBadge.tsx:30-48`
   - Evidence: `20×20 px` button across all viewports; `overview_390.png` shows only a green dot + refresh icon with no accessible status text.
7. **Expand-image button squishes horizontally on `ComparisonView`**
   - File: `frontend/src/components/inspection/ComparisonView.tsx:47-55, 82-92`
   - Evidence: `detail_local_1366.png` (`30×36 px`), `detail_local_390.png` (`20×36 px`) — missing `shrink-0`.
8. **Light-mode contrast failures (latent) & empty Recharts SVGs on live class toggle**
   - Files: `frontend/src/index.css:64-135`, `frontend/src/components/dashboard/SessionCharts.tsx`
   - Evidence: `overview_light_mode_1366.png` showed empty chart bodies after toggling `.dark` → `.light` *(needs re-test on initial `.light` load)*; mathematically, active nav (`3.86:1`), warning badge (`4.32:1`), success badge (`4.29:1`), and borders (`1.42:1`) fail WCAG AA / 1.4.11 in light mode. Dark-mode `--border` (`1.72:1`) also sits below 1.4.11.
9. **Inspection history caps silently in `/severity` and `/inspect`**
   - Files: `frontend/src/pages/SeverityPrioritization.tsx:165` (`.slice(0, 12)`), `frontend/src/pages/RoadInspection.tsx:230` (`.slice(0, 6)`)
   - Impact: Once more than 12 inspections exist, older records cannot be selected from `/severity` without navigating elsewhere.
10. **Outdated copy in `ModeSelector.tsx` and stale benchmark stats in `AboutModel.tsx`**
    - Files: `frontend/src/components/inspection/ModeSelector.tsx:78, 135`, `frontend/src/pages/AboutModel.tsx:47, 92, 163-173, 227-228`
    - Impact: `ModeSelector` still says *"session analytics"* and *"separate from local analytics"* despite Phase 6B SQLite unification; `AboutModel` still shows `2026-12-22` metrics and omits Phase 6E frozen baseline figures (`Domain B D40 recall 33.3%`, `AP@50 40.1%`, `24.1 ms` p50).
11. **Missing `favicon.ico` triggers console/network 404 on every load**
    - File: `frontend/index.html`
    - Evidence: `audit_telemetry.json` → `404 http://localhost:5173/favicon.ico`.

### Low
12. **Bar chart x-axis truncation on `Cloud Original Categories`**
    - File: `frontend/src/components/dashboard/SessionCharts.tsx:105, 117-125`
    - Evidence: `overview_1366.png` & `overview_390.png` truncate `"alligator cracking"` to `"alligator cr…"` and tilt it despite plenty of horizontal room for 2 bars.
13. **Duplicate `H1`/`H2` headings & inverted visual scale (`16px` H1 vs `20px` H2)**
    - Files: `frontend/src/components/layout/Topbar.tsx:35`, `DetectionResults.tsx:104`, `SeverityPrioritization.tsx:94`, `InspectionReports.tsx:117`
14. **Header CTA / badge wrapping inconsistencies**
    - Files: `DetectionResults.tsx:102-113` (`19 total detections` wraps below subtitle), `InspectionReports.tsx:115-132` (`Export Filtered CSV` drops to row 2), `InspectionDetail.tsx:118-174` (actions stay inline on local `detail_local_1366.png` but wrap below title on cloud `detail_cloud_1366.png`), `AboutModel.tsx:37-48` (date badge wraps).
15. **Score cap not explained in `/severity` UI**
    - File: `frontend/src/pages/SeverityPrioritization.tsx:277-309`
    - Evidence: On `f68ad834` (`severity_local_1366.png`), `(1.9216 + 1.2963 + 1.0640) × 25 = 107.05` is capped to `100` with no indicator of the uncapped sum.
16. **Minor inconsistencies & missing polish**
    - `ImageDropzone.tsx:208-213`: Cloud scan button uses `variant="default"` instead of `variant="sage"` (unlike `CloudConsentDialog`).
    - `CloudResultsPanel.tsx:143-178`: Uses raw `<table>` instead of shared `Table` component and raw `[det.bbox_xyxy.join(", ")]` instead of `formatBbox`.
    - `RoadInspection.tsx:528-530`: Recent chips display detection count for local (`3`) vs model label for cloud (`Cloud`).
    - `SeverityPrioritization.tsx:295`: Score bar lacks `role="progressbar"` and `aria-value*`.
    - `AppShell.tsx`: No skip-to-content link; `Overview.tsx` KPI cards wrap unevenly to 2–3 lines at `1366px` (`overview_1366.png`); `Sidebar.tsx` mobile footer copy differs slightly from desktop.
    - `frontend/src/utils/csv.ts`: Client-side fallback CSV helpers (`downloadUnifiedHistoryCsv`, `downloadSingleUnifiedCsv`) appear unused in `src/` (dead code — exports hit backend URLs directly).
    - `frontend/src/components/ui/card.tsx:23`: `leading-none` on `CardTitle` (`<h3>`) compresses line spacing when card titles wrap.

*(Note: In `detail_cloud_1366.png`, overlapping red detection labels on the annotated JPEG originate from backend image annotation rendering, not the React UI.)*
