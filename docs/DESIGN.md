# TWH Desk — Design System (`DESIGN.md`)

**Source:** Retrieved directly via Google Stitch MCP (`list_design_systems`) from project `TWH Desk Productivity Workspace` (`projects/14886200128863074834`), design system node `assets/canvas_node_node_6574599279426027441` (`TWH Desk - Design System`).

> **Inspection Note:** All design tokens, typography, layout rules, motion specs, and 4 canonical component sticker sheets below were retrieved directly from Stitch. Individual screen HTML files (`download_file`) could not be retrieved due to an MCP transport error (`inbound JSON-RPC frame exceeded the configured maximum line length`), so screen-specific overrides or custom widgets inside those 6 screens have not yet been visually verified.

---

## 1. Design Identity & Overview

- **System Name:** `TWH Desk — Command Center`
- **Summary:** Sophisticated, minimal, futuristic dark-mode desktop productivity design system for TWH Desk on Windows 11.
- **Visual Philosophy:**
  - Deep nocturnal navy surfaces paired with restrained electric purple and cyan accents, inspired by Linear, Notion, and modern native desktop command centers.
  - Prioritizes high-contrast legibility, crisp alignment, and calm focus — avoiding oversized cards, heavy glows, or marketing clutter.
- **Voice & Copy Strategy:**
  - Concise, practical, action-oriented.
  - Navigation labels use Title Case (`My Tasks`, `Focus Mode`).
  - Task titles and quick actions use crisp verb-first phrases (`Start Focus`, `Add Task`, `Complete TWH 4.0 planning`).
  - Dates use `Monday, 14 December 2026` in full greetings and `16 Dec` in compact upcoming rows.

---

## 2. Brand Assets (Local Workspace)

The following verified brand assets exist in the repository root:
1. `Logo.png` — Angular metallic silver/purple/cyan `TWH` triangular emblem (suitable for app icon, compact sidebar header mark, splash/about screen).
2. `Neon Hooded TWH Cyber Shield.png` — Hooded cyber-mask shield with `TWH` wordmark and padlock circuit motif (suitable for About modal, welcome/profile branding, or alternate dark theme accent).

---

## 3. Color Palette

Surface theme tokens in Stitch are configured identically for dark-first command center presentation (`background: #080D1B`, `surface: #111A2E`, `foreground: #F1F3FA`, `onSurface: #929BB0`, `outline: #1B253D`).

| Token | Hex | Role / Usage | Paired Foreground |
| :--- | :--- | :--- | :--- |
| `surface` | `#080D1B` | Deep nocturnal navy root canvas | `#F1F3FA` (`on-surface`) |
| `on-surface` | `#F1F3FA` | Primary text and crisp off-white headings | — |
| `on-surface-variant` | `#929BB0` | Secondary metadata, timestamps, muted labels | — |
| `surface-container-low` | `#0C1224` | Recessed input backgrounds, subtle wells | — |
| `surface-container` | `#111A2E` | Primary card, panel, and sidebar container surface | — |
| `surface-container-high` | `#17223B` | Hover surfaces, elevated popovers | — |
| `surface-container-highest` | `#1E2C4A` | Active/selected containers, nested highlights | — |
| `primary` | `#7545F5` | Electric purple primary actions, focus borders | `#FFFFFF` (`on-primary`) |
| `primary-container` | `#24174D` | Active nav pill / tinted purple container | `#E8DEFF` (`on-primary-container`) |
| `secondary` | `#A78BFA` | Soft violet accent, focus ring (`ring-secondary`) | `#080D1B` (`on-secondary`) |
| `tertiary` | `#36C5F0` | Cyan highlight for progress indicators & live sync dots | `#080D1B` (`on-tertiary`) |
| `outline` | `#2C3957` | Standard interactive borders (buttons, inputs on hover) | — |
| `outline-variant` | `#1B253D` | Subtle `1px` ghost borders on cards & rails | — |
| `success` | `#34D399` | Low priority badge, task completion indicator | `#080D1B` (`on-success`) |
| `warning` | `#FBBF24` | Medium priority badge, caution states | `#080D1B` (`on-warning`) |
| `error` | `#F87171` | High priority badge, numeric alert badges, danger actions | `#080D1B` (`on-error`) |

---

## 4. Typography Scale

- **Display / Headings:** `Mulish` (geometric authority)
- **Body / UI / Labels:** `Instrument Sans` (crisp legibility)
- **Monospace:** `Spline Sans Mono` (keyboard shortcuts like `Ctrl + K`, timestamps, version tags)
- **Numeric rule:** Numeric metrics and progress percentages must use `tabular-nums` (tabular numerals).

| Token | Font Family | Size | Weight | Line Height | Letter Spacing |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `display-md` | `Mulish` | `36px` | `700` | `44px` | `-0.5px` |
| `display-md-mobile` | `Mulish` | `28px` | `700` | `34px` | `-0.25px` |
| `headline-lg` | `Mulish` | `28px` | `700` | `34px` | `-0.25px` |
| `headline-md` | `Mulish` | `20px` | `700` | `28px` | `-0.15px` |
| `title-lg` | `Mulish` | `16px` | `700` | `24px` | `0px` |
| `title-md` | `Instrument Sans` | `15px` | `600` | `22px` | `0px` |
| `body-md` | `Instrument Sans` | `14px` | `400` | `20px` | `0px` |
| `body-sm` | `Instrument Sans` | `13px` | `400` | `18px` | `0px` |
| `label-lg` | `Instrument Sans` | `13px` | `600` | `18px` | `0.1px` |
| `label-sm` | `Instrument Sans` | `11px` | `600` | `16px` | `0.25px` |
| `mono-sm` | `Spline Sans Mono` | `11px` | `500` | `16px` | `0px` |

- **Iconography:** Stitch components reference `material-symbols-outlined` (at `18px` inside `h-9` buttons and search inputs).

---

## 5. Layout, Spacing, Elevation & Shapes

### Desktop Frame Architecture
- **Target Desktop Resolution:** `1600×900` Windows 11 desktop window (responsive to resize).
- **Left Navigation Rail:** Collapsible `240px` rail.
- **Top Command Bar:** `56px` height.
- **Main Workspace:** Modular 12-column fluid grid inside the workspace body.
- **Grid Base:** `8px` base grid with `4px` half-steps.

### Spacing Tokens
| Token | Value |
| :--- | :--- |
| `gutter-xs` | `4px` |
| `gutter-sm` | `8px` |
| `gutter-md` | `12px` |
| `gutter-lg` | `16px` |
| `gutter-xl` | `20px` |
| `section` | `24px` |
| `page-margin` | `24px` |

### Elevation & Depth
- Hierarchy uses **tonal surface stepping**: `surface` (`#080D1B`) → `surface-container` (`#111A2E`) → `surface-container-high` (`#17223B`).
- Paired with subtle `1px` ghost borders (`outline-variant`: `#1B253D`) and delicate top-edge glass highlights.
- Drop shadows remain soft and restrained (`shadow-sm`), avoiding heavy neon bloom.

### Border Radius (`rounded`)
| Token | Value | Intended Usage |
| :--- | :--- | :--- |
| `sm` | `6px` | Compact chips, small controls |
| `DEFAULT` | `8px` | Buttons, navigation items |
| `md` | `12px` | Nested focus panels, input boxes |
| `lg` | `16px` | Dashboard module cards |
| `xl` | `20px` | Large elevated panels / modals |
| `full` | `9999px` | Priority pills, numeric badges, progress bars, status dots |

---

## 6. Motion & Micro-interactions

Only `transform`, `opacity`, and `color` should animate.

| Token | Duration | Delay | Timing Function | Usage |
| :--- | :--- | :--- | :--- | :--- |
| `state-change` | `120ms` | `0ms` | `ease-out` | Hover, selection, focus rings |
| `surface-enter` | `200ms` | `0ms` | `cubic-bezier(0.2, 0, 0, 1)` | Panel expansions, sidebar toggle, modals |
| `surface-exit` | `150ms` | `0ms` | `cubic-bezier(0.3, 0, 1, 1)` | Closing panels, dismissing popovers |

---

## 7. Canonical Component Sticker Sheets (Extracted from Stitch)

The Stitch Design System defines 4 core component groups (`components/*.html`):

### A. Badge (`badge`)
- **`badge-numeric`**: `inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-error px-1.5 text-on-error` with `label-sm`.
- **`badge-priority-high`**: `rounded-full border border-error/30 bg-error/15 px-2.5 py-0.5 text-error`.
- **`badge-priority-medium`**: `rounded-full border border-warning/30 bg-warning/15 px-2.5 py-0.5 text-warning`.
- **`badge-priority-low`**: `rounded-full border border-success/30 bg-success/15 px-2.5 py-0.5 text-success`.
- **`badge-dot`**: `inline-block h-2 w-2 rounded-full bg-tertiary` (e.g., `"Local workspace synced"`).

### B. Button (`button`)
Shared base: `inline-flex h-9 items-center justify-center gap-2 rounded`, `label-lg`, `transition-all duration-state-change`, `focus-visible:ring-2 focus-visible:ring-secondary`, `disabled:opacity-40 disabled:pointer-events-none`.
- **`button-primary`** (`twh-btn-primary`): `px-4 text-on-primary` (styled with `primary` `#7545F5`).
- **`button-secondary`** (`twh-btn-secondary`): `border border-outline bg-surface-container px-4 text-on-surface hover:border-secondary/50 hover:bg-surface-container-high`.
- **`button-danger`** (`twh-btn-danger`): `border border-error/40 bg-error/15 px-4 text-error hover:bg-error hover:text-on-error`.
- **`button-ghost`** (`twh-btn-ghost`): `px-3 text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface`.
- **`button-icon`** (`twh-btn-icon`): `h-9 w-9 rounded border border-outline-variant bg-surface-container text-on-surface-variant hover:border-secondary/40 hover:bg-surface-container-high hover:text-on-surface`.

### C. Card (`card`)
- **`card-elevated`**: `rounded-lg border border-outline-variant bg-surface-container p-gutter-xl shadow-sm` with `header` + `body` slots.
- **`card-action`**: `card-elevated` structure plus `footer` (`actions` / `action-buttons` slots) with primary action button (`bg-primary px-4 py-2 text-on-primary`).
- **`card-interactive` / `card-interactive-2`**: `rounded-lg border border-outline-variant bg-surface-container p-gutter-lg transition-colors duration-state-change hover:border-outline hover:bg-surface-container-high focus-visible:ring-2 focus-visible:ring-secondary`.

### D. Input Field (`input-field`)
- **`input-field-text`**: Vertical label stack (`gap-1.5`), `label-lg` label, input with `rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-1 focus:ring-primary`, plus `body-sm` supporting hint text.
- **`input-field-icon`**: Search input with leading `18px` `search` icon (`left-3`), `bg-surface-container py-2 pl-10 pr-20 text-body-sm` (leaving right padding for keyboard shortcut pill like `Ctrl + K`).
