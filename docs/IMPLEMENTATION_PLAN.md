# TWH Desk — Implementation Plan (`IMPLEMENTATION_PLAN.md`)

Development follows **incremental, one-task-at-a-time vertical slices** *(Approved Product Constraint)*:
- Reuse existing documentation; do not regenerate large files or repeat full Stitch audits.
- Implement one module/slice per task with a small, verifiable result.
- Test each completed phase before continuing to the next.

---

## Phase 0 — Prerequisites & Sign-Off *(COMPLETED — Electron 45.7.0 Approved)*
- **Dependencies:** User review of `docs/*` and `DECISIONS.md`.
- **Actions:**
  1. Resolve access to the 6 Stitch screen HTMLs (either via fresh Stitch export, smaller download chunks, or local HTML/screenshot export from `stitch.withgoogle.com`).
  2. Inspect the 6 Stitch screens and update `DESIGN.md`, `SCREEN_INVENTORY.md`, `FEATURE_SPEC.md`, and `INTERACTION_SPEC.md` with exact verified layouts.
  3. Approve desktop framework (`Electron` vs. `Tauri v2`) and unresolved product questions in `DECISIONS.md`.
- **Exit Gate:** Signed-off architecture + inspected Stitch screens.

---

## Phase 1 — Application Foundation & Database Foundation *(COMPLETE)*
- **Status:** **COMPLETE** — Verified on Windows 11 (`pnpm run build` + 7/7 `vitest` DB tests + `electron.exe` launch check).
- **Completed Deliverables:**
  - Secure Electron `45.7.0` + React `19` + TypeScript + Vite shell (`contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, typed `contextBridge` preload).
  - Off-UI-thread SQLite (`node:sqlite` in `worker_threads`) via `DatabaseAdapter` + `MigrationRunner` (`001_foundation`) + `MetadataRepository` + user-configurable `StorageConfig` (`Database/`).

---

## Phase 2 — Main Navigation Shell & Dashboard *(COMPLETE)*
- **Dependencies:** Phase 1.
- **Deliverables:**
  - `1600×900` window shell with collapsible `240px` left rail, `56px` top command bar, `Ctrl+K` global command palette, and TWH branding (`Logo.png`).
  - Customizable Dashboard grid: Productivity Overview, Today's Tasks, Upcoming Deadlines, Active Projects, Recent Notes, Quick Actions, layout visibility/reorder persistence.
- **Verification:** Sidebar collapse/expand, `Ctrl+K` search, Dashboard customization survives restart.

---

## Phase 3 — My Tasks & Full-Page Task Details *(COMPLETE)*
- **Dependencies:** Phase 1, Phase 2.
- **Deliverables:**
  - CRUD for Tasks & Subtasks with validation.
  - Separate `due_date` and `scheduled_date`, priority, estimated/actual duration, recurring task rule engine, tags/categories.
  - List View, Board View (drag-and-drop), Calendar View (task subset), Search/Filter/Sort.
  - Full-page Task Details & Subtask Details views.
  - Strict completion behavior: green indicator, `Completed` badge, hidden from active views, visible in `All Tasks > Completed` with completion date, and Reopen support.
- **Verification:** Unit + integration tests for completion/reopen transitions, recurrence generation, and view filtering.

---

## Phase 4 — Projects & Project Details *(COMPLETE)*
- **Status:** **COMPLETE** — Verified (`pnpm run build`, 18/18 Vitest tests, real SQLite Windows 11 launch check, Git commits `5c6a804`..`b4040d0`).
- **Dependencies:** Phase 3.
- **Deliverables:**
  - Projects CRUD with custom emoji, preset icons, uploaded local icons, and custom cover images.
  - Grid, List, and Board views.
  - Full-page Project Details workspace: automatic progress calculation, live linked Tasks, Milestones, live linked Notes, Resources/Attachments.
- **Verification:** Linking/completing tasks updates Project Progress automatically with zero duplicate DB rows.

---

## Phase 5 — Notes & Note Editor *(COMPLETE)*
- **Status:** **COMPLETE** — Verified (`pnpm run build`, 22/22 Vitest tests, real SQLite launch check, Git commits `d0b1a05`..`00c4b74`).
- **Dependencies:** Phase 1, Phase 4 (for project/task linking).
- **Deliverables:**
  - Notes list with Folders, Tags, Pin, Favorites, Full-text Search.
  - TipTap Rich Text + Markdown editor with syntax-highlighted Code Blocks, Templates, Attachments, and debounced Autosave.
  - Cross-linking UI to attach Notes to Projects and Tasks.
  - Export to `.md`, `.txt`, `.html`, `.pdf`.
- **Verification:** Autosave reliability, bidirectional visibility in Task Details / Project Details, and export file integrity tests.

---

## Phase 6 — File Explorer & Interconnected Records *(COMPLETE)*
- **Dependencies:** Phases 3, 4, 5.
- **Deliverables:**
  - Windows File Explorer–style UI: collapsible root tree, breadcrumb navigation, Back/Forward/Up history, Grid/List/Details views, search, sorting, right-click context menus.
  - Live **Project Folders** projected directly from SQLite relationships (zero duplication).
  - Single-click select + Double-click open routing (`Folder`, `Note`, `Task`, `Subtask`, `Project Folder`, `File`).
  - Built-in File Previews (Image, PDF, Markdown/Code/Text, Audio/Video) + OS fallback.
- **Verification:** Single-click vs. double-click E2E tests, live reflection of renamed/completed tasks and notes inside Project Folders.

---

## Phase 7 — Calendar *(COMPLETE)*
- **Dependencies:** Phases 3, 4.
- **Deliverables:**
  - Month, Week, Day, and Agenda views.
  - Events CRUD + unified rendering of Scheduled Tasks (`scheduled_date`), Deadlines (`due_date`), and Project Milestones.
  - 3D Analog Clock + Live Digital Clock + Today's Schedule + Daily Completion Statistics.
- **Verification:** `due_date` and `scheduled_date` render distinctly; editing from Calendar updates Tasks/Projects cleanly.

---

## Phase 8 — Settings, Storage Management, Notifications & System Tray *(COMPLETE)*
- **Dependencies:** Phases 2–7.
- **Deliverables:**
  - All 13 Settings categories persisted via Repository layer.
  - **Storage Management UI** (`Data & Storage`): view current data location & per-folder usage, safe 5-step data directory migration (verify destination → copy DB & assets → verify integrity → activate → preserve old data), create/restore backup, `PRAGMA integrity_check`, export/import data.
  - Windows native Toast notifications for deadlines/events/Focus Timer.
  - System Tray integration, close-to-tray, Start with Windows.
- **Verification:** Restart persistence test for all settings; 5-step data migration & backup/restore round-trip tests; drive-unavailable recovery test.

---

## Phase 9 — Windows Desktop Widgets Engine
- **Dependencies:** Phases 1, 3, 4, 5, 7, 8.
- **Deliverables:**
  - **Benchmark Gate:** Prototype and benchmark **Shared Widget Host** vs. **Multi-Window** on Ryzen 3 3200G (idle CPU, RAM per widget, `Win+D` behavior) before finalizing widget host.
  - Transparent overlay engine (`Always on Top` + `Desktop Level` pinning, multi-monitor bounds, opacity, drag/resize, lock position, Start with Windows, pause hidden widget polling/timers).
  - Widget Gallery, Style Presets, Layout Presets, and per-widget Settings inside TWH Desk.
  - Initial 12+ real widgets: 3D Analog Clock, Digital Clock, Flip Clock, Mini Calendar, Today's Tasks, Upcoming Events, Focus Timer, Quick Notes, Project Progress, Daily Productivity, System Monitor, Network Monitor (+ YouTube widgets if API scope approved).
- **Verification:** Multi-window/host sync tests, lock/opacity/preset persistence across app restart, CPU/RAM benchmark within moderate-hardware budget.

---

## Phase 10 — Inbox, Time Tracker & Insights *(Pending Scope Approval)*
- **Dependencies:** Phases 3–8 + user approval in `DECISIONS.md`.
- **Deliverables:** Quick-capture Inbox triage, Time Tracker sessions & logs tied to Tasks/Projects, Insights productivity charts.
- **Verification:** Time entry totals roll up to Task `actual_minutes`; Insights queries match SQLite truth.

---

## Phase 11 — Testing, Optimization & Open-Source Packaging
- **Dependencies:** Phases 1–10.
- **Deliverables:**
  - Full E2E + unit + integration test suite green.
  - Memory/CPU optimization pass on moderate hardware.
  - Windows installer (NSIS/WiX) with **user-selectable installation drive/directory** (`C:`, `D:`, `E:`, or custom) and post-install **Data Location** setup, `LICENSE`, `CONTRIBUTING.md`, clean open-source release checklist (zero secrets).
  - *(Optional Future Track)* External PostgreSQL/MySQL `DatabaseAdapter` implementation & connection settings.
- **Verification:** Clean install on secondary drive (`D:`/`E:`), upgrade test, and offline launch test on Windows 11.
