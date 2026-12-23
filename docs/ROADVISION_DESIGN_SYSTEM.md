# RoadVision — Design System & Visual Identity Specification

**Direction:** Enterprise AI Infrastructure Intelligence
**Brand Theme:** **Caledon Green — Forest Green, Caledon, Sage & Eucalyptus** *(replaces previous Midnight Navy + Electric Blue + Cyan theme)*
**Date:** 2026-12-23
**Source of truth:** [index.css](file:///c:/Users/muzam/Desktop/RoadVision/frontend/src/index.css)

---

## 1. Design Philosophy

RoadVision communicates trust, technical sophistication, reliability, precision, sustainability, and modern infrastructure intelligence through muted forest greens, Caledon green, sage, and soft eucalyptus — avoiding neon greens, heavy gradients, or generic admin-dashboard styling.

Semantic colors stay decoupled from branding:
- **Green (`--success`)** — online health, clean road, `Informational` / `Repair`.
- **Amber (`--warning`)** — genuine warnings, experimental notices, `Medium` severity.
- **Red (`--destructive`)** — destructive actions, `High` severity, errors, `AGPL-3.0` disclosure.
- **Blue (`--info`)** — strictly informational status / `Low` severity (never primary branding, navigation, CTAs, or decorative card accents).

---

## 2. Approved Brand & Semantic Color Palette

### Dark Theme (`.dark` — Default)

| Token | CSS Variable | Hex | Usage |
| --- | --- | --- | --- |
| Primary Background | `--background` | `#0D1712` | Deep forest page canvas |
| Card Surface | `--card`, `--popover` | `#14231B` | Cards, dialogs, dropdown popovers |
| Elevated Surface | `--secondary`, `--muted`, `--accent` | `#1E3226` | Table headers, hover surfaces, muted chips |
| Sidebar Surface | `--sidebar` | `#101D15` | Forest navigation rail |
| Primary Brand Green | `--primary` / `--primary-hover` | `#477659` / `#3F7552` | Primary buttons, active navigation fill, local model identity |
| Soft Green Accent / Text | `--eucalyptus`, `--primary-text` | `#ACE1AF` | Accessible soft green links/labels/codes on `#14231B` |
| Secondary Green | `--sage`, `--sage-text`, `--ring` | `#8FAF96` | Secondary brand actions, cloud model emphasis, keyboard focus ring |
| Primary Text | `--foreground` | `#F1F5F0` | Headings, body text, KPI figures |
| Secondary Text | `--muted-foreground` | `#B0BDB3` | Descriptions, timestamps, table headers |
| Borders & Inputs | `--border`, `--input`, `--sidebar-border` | `#2B4435` | Card outlines, dividers, form fields |
| Success | `--success` / `--success-text` | `#16A34A` / `#4ADE80` | Online status, clean road, `Informational` / `Repair` |
| Warning | `--warning` / `--warning-text` | `#D97706` / `#FBBF24` | Genuine warnings, experimental caveats, `Medium` severity |
| Danger | `--destructive` / `--destructive-text` | `#DC2626` / `#F87171` | Destructive actions, `High` severity, errors |
| Information | `--info` / `--info-text` | `#0EA5E9` / `#38BDF8` | Informational status & `Low` severity only |

### Approved Light Theme (`:root` / `.light`)

Coordinated light-mode tokens live in `frontend/src/index.css` so removing `.dark` from `<html>` switches the entire design system seamlessly:

| Token | CSS Variable | Hex | Usage |
| --- | --- | --- | --- |
| Primary Background | `--background` | `#F5F8F4` | Soft sage-tinted canvas |
| Card Surface | `--card`, `--popover` | `#FFFFFF` | Cards, popovers, dialogs |
| Elevated Surface | `--secondary`, `--muted`, `--accent`, `--sidebar` | `#EAF1EA` | Elevated surfaces, table headers, sidebar |
| Primary Green | `--primary` / `--primary-hover` | `#38664A` / `#2F5D40` | Primary buttons, focus ring, primary text accent |
| Accent Green | `--sage`, `--eucalyptus` | `#477659` | Secondary brand accent (`--sage-text`: `#2F5D40`) |
| Primary Text | `--foreground` | `#17251B` | Headings, body text, KPI figures |
| Secondary Text | `--muted-foreground` | `#526357` | Descriptions, timestamps, table headers |
| Borders & Inputs | `--border`, `--input`, `--sidebar-border` | `#CEDCCF` | Card outlines, dividers, form fields |

*Note: the app does not include an interactive Light/Dark toggle in the UI (`index.html` defaults to `<html lang="en" class="dark">`). Light-mode tokens are defined and CSS-verified.*

---

## 3. WCAG AA Contrast Verification (Exact Ratios)

Computed mathematically from sRGB relative luminance:

### Dark Mode

| Foreground on Background | Ratio | WCAG Status |
| --- | :---: | --- |
| `#F1F5F0` on `#0D1712` (primary text on canvas) | **`16.60:1`** | Pass (AAA) |
| `#F1F5F0` on `#14231B` (primary text on card) | **`14.82:1`** | Pass (AAA) |
| `#F1F5F0` on `#1E3226` (primary text on elevated) | **`12.38:1`** | Pass (AAA) |
| `#F1F5F0` on `#101D15` (primary text on sidebar) | **`15.77:1`** | Pass (AAA) |
| `#B0BDB3` on `#0D1712` (secondary text on canvas) | **`9.38:1`** | Pass (AAA) |
| `#B0BDB3` on `#14231B` (secondary text on card) | **`8.38:1`** | Pass (AAA) |
| `#B0BDB3` on `#1E3226` (secondary text on elevated) | **`7.00:1`** | Pass (AAA) |
| `#FFFFFF` on `#477659` (primary button) | **`5.25:1`** | Pass (AA) |
| `#FFFFFF` on `#3F7552` (primary button hover) | **`5.42:1`** | Pass (AA) |
| `#0D1712` on `#8FAF96` (sage secondary button) | **`7.61:1`** | Pass (AAA) |
| `#0D1712` on `#ACE1AF` (dark text on soft eucalyptus) | **`12.32:1`** | Pass (AAA) |
| `#ACE1AF` on `#14231B` (`--primary-text` links/codes) | **`11.00:1`** | Pass (AAA) |
| `#ACE1AF` on `#1F3628` (active nav pill `#477659`/28% on `#101D15`) | **`8.75:1`** | Pass (AAA) |
| `#8FAF96` on `#14231B` (`--sage-text` / focus ring) | **`6.80:1`** | Pass (AA+) |
| `#8FAF96` on `#25372C` (sage badge `#8FAF96`/14% on `#14231B`) | **`5.26:1`** | Pass (AA) |
| `#FFFFFF` on `#DC2626` (destructive button) | **`4.83:1`** | Pass (AA) *(vs. `#F1F5F0` = `4.38:1`, avoided!)* |
| `#F87171` on `#14231B` (`--destructive-text`) | **`5.90:1`** | Pass (AA) |
| `#4ADE80` on `#14231B` (`--success-text`) | **`9.37:1`** | Pass (AAA) |
| `#FBBF24` on `#14231B` (`--warning-text`) | **`9.78:1`** | Pass (AAA) |
| `#38BDF8` on `#14231B` (`--info-text`) | **`7.62:1`** | Pass (AAA) |

### Light Mode

| Foreground on Background | Ratio | WCAG Status |
| --- | :---: | --- |
| `#17251B` on `#F5F8F4` (primary text on canvas) | **`14.90:1`** | Pass (AAA) |
| `#17251B` on `#FFFFFF` (primary text on card) | **`15.95:1`** | Pass (AAA) |
| `#17251B` on `#EAF1EA` (primary text on elevated) | **`13.87:1`** | Pass (AAA) |
| `#526357` on `#F5F8F4` (secondary text on canvas) | **`5.98:1`** | Pass (AA) |
| `#526357` on `#FFFFFF` (secondary text on card) | **`6.40:1`** | Pass (AA+) |
| `#526357` on `#EAF1EA` (secondary text on elevated) | **`5.57:1`** | Pass (AA) |
| `#FFFFFF` on `#38664A` (primary button) | **`6.63:1`** | Pass (AA+) |
| `#FFFFFF` on `#2F5D40` (primary button hover) | **`7.61:1`** | Pass (AAA) |
| `#FFFFFF` on `#477659` (accent button) | **`5.25:1`** | Pass (AA) |
| `#38664A` on `#E7EDE9` (primary badge on light) | **`5.58:1`** | Pass (AA) |
| `#2F5D40` on `#E9EFEB` (sage badge on light) | **`6.52:1`** | Pass (AA+) |
| `#FFFFFF` on `#DC2626` (destructive button) | **`4.83:1`** | Pass (AA) |

*Color is never used alone to communicate status: every badge, indicator dot, and alert pairs color with explicit labels and Hugeicons.*

---

## 4. Typography, Spacing & Elevation

- **UI Font:** `Inter`, system-ui fallback stack (`400`, `500`, `600`, `700`).
- **Monospace Font:** `JetBrains Mono` (`400`, `500`) — class codes (`D00`–`D40`), bounding boxes, UUIDs, confidence values, thresholds, and latency.
- **Numeric alignment:** `tabular-nums` on KPI counters, scores, confidence percentages, and numeric columns.
- **Radius:** Base `--radius: 0.625rem` (`10px`): inputs/buttons `rounded-lg`, badges `rounded-md`, cards/dialogs `rounded-xl`.
- **Elevation:** Restrained border-defined surfaces with subtle `--card-shadow` (`0 1px 2px rgba(6, 12, 9, 0.55)`) — zero neon glows or heavy decorative gradients.
- **Focus States:** Global `:where(a, button, input, select, textarea, [tabindex]):focus-visible` ring (`2px solid var(--ring)`, `2px` offset) using `#8FAF96` (dark) and `#38664A` (light). Form inputs/selects use `focus:border-ring`.

---

## 5. Component & Chart Token Conventions

- **Sidebar & Topbar:** Recessed forest rail (`--sidebar`), active nav item uses `bg-primary/28 text-primary-text ring-1 ring-inset ring-eucalyptus/25`. Topbar resolves `/inspections/:id` as **Inspection Report**.
- **Buttons (`button.tsx`):** `default` (Caledon Green `#477659` + `#FFFFFF` text), `sage` (secondary brand/cloud confirm `#8FAF96` + `#0D1712` dark text), `secondary`, `outline`, `ghost`, `destructive` (`#DC2626` + `#FFFFFF` text).
- **Badges (`badge.tsx`):** `default` (Forest/Eucalyptus), `sage`, `secondary`, `success`, `warning`, `danger`, `info`, `muted`.
- **Model Identity Separation:**
  - **Local `YOLOv12s`:** Primary Caledon Forest Green (`primary` / `primary-text`).
  - **Cloud `Road Damage DET`:** Muted Sage (`sage` / `sage-text`), paired with a separate amber `Experimental` warning badge where risk caveats apply.
- **Charts (`SessionCharts.tsx`):**
  - Centralized botanical palette `--chart-1`..`--chart-7` (Forest `#477659`, Moss `#63936E`, Sage `#8FAF96`, Eucalyptus `#ACE1AF`, Slate-Sage `#6E8276`, Fern `#7CA984`, Mist `#B0BDB3` in dark; Deep Pine `#2F5D40` through Sage-Slate `#6B8073` in light). Every series exceeds `3:1` non-text contrast against its card surface.
  - **Model Usage:** Local = `var(--primary)`, Cloud = `var(--chart-cloud-slice)` (`#8FAF96` dark / `#6D9477` light).
  - **Local RDD2022 Categories:** Botanical category colors (`D00` `--chart-3`, `D10` `--chart-4`, `D20` `--chart-2`, `D40` `--chart-1`, `Repair` `--chart-5`) — brand green never implies damage severity.
  - **Cloud Original Categories:** Coordinated `--chart-1`..`--chart-7` scale (zero rainbow or residual blue branding).
  - **Assessed Local Severity:** Strictly semantic (`High` `--destructive`, `Medium` `--warning`, `Low` `--info`, `Informational` `--success`).

---

## 6. Icons

- **Exclusive library:** **Hugeicons** (`@hugeicons/react` + `@hugeicons/core-free-icons`).
- Verified zero references to `lucide`, `lucide-react`, `font-awesome`, or deprecated `hugeicons-react`.
