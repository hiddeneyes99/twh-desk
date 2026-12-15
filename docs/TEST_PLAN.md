# TWH Desk — Test Plan (`TEST_PLAN.md`)

---

## 1. Testing Pyramid & Tooling

| Layer | Target Scope | Recommended Tools |
| :--- | :--- | :--- |
| **Unit Tests** | Domain logic, date/recurrence math, validation schemas, progress calculation, state reducers | `Vitest` |
| **Integration Tests** | SQLite migrations, single-source-of-truth queries, cascade/link behavior, Settings persistence, IPC handlers | `Vitest` + real ephemeral SQLite DBs |
| **Component / UI Tests** | Design system components, loading/empty/error states, keyboard navigation, form validation | `Vitest` + `@testing-library/react` |
| **End-to-End (E2E) Tests** | Multi-screen flows inside the running desktop window + multi-window Desktop Widget sync | `Playwright` (Electron / WebView2 target) |
| **Manual Windows Verification** | Desktop-level Z-order (`Win+D`), multi-monitor DPI scaling, System Tray, Start with Windows, installer | Windows 11 Pro (`10.0.26300`) checklist |

---

## 2. Critical Acceptance & Regression Scenarios

### A. Single Source of Truth (Phase 4 Rule)
- **T-SSOT-01:** Create Project `TWH OSINT V2`, link 2 Tasks (`Improve domain lookup`, `Fix API rate limiting`) and 2 Notes (`Domain lookup architecture`, `API documentation`).
  - *Assert:* Same IDs appear in Project Details, My Tasks, Notes, and File Explorer → `Projects > TWH OSINT V2`. Database row count for each task/note equals `1`.
- **T-SSOT-02:** Rename a note in Note Editor → *Assert* title updates immediately in Project Details, Task Details, and File Explorer without refresh.

### B. Task Completion & Reopen Lifecycle (Phase 3.B Rule)
- **T-TASK-01:** Mark an active task as `Completed`.
  - *Assert:* Green completion indicator & `Completed` badge shown; `completed_at` populated; task disappears from Dashboard Today's Tasks and active My Tasks List/Board views; task appears in `All Tasks > Completed` with completion date.
- **T-TASK-02:** Click `Reopen` on a completed task.
  - *Assert:* `completed_at` cleared; task returns to active views and recalculates parent project progress.
- **T-TASK-03:** Set `due_date = 2026-12-20` and `scheduled_date = 2026-12-16`.
  - *Assert:* Changing `scheduled_date` leaves `due_date` untouched; Calendar shows both entries with distinct labels/badges.

### C. File Explorer Click & Preview Semantics (Phase 3.E Rule)
- **T-EXP-01:** Single-click any item → selects item without navigating/opening.
- **T-EXP-02:** Double-click Folder → navigates inside and updates breadcrumb trail.
- **T-EXP-03:** Double-click Note → opens Note Editor; Double-click Task → opens Task Details; Double-click Subtask → opens Subtask Details; Double-click Project Folder → opens Project Workspace; Double-click File (PNG/MD/PDF) → opens built-in File Preview.

### D. Notes Autosave & Export
- **T-NOTE-01:** Edit note body → verify debounced autosave persists after simulated app restart.
- **T-NOTE-02:** Export note to `.md`, `.txt`, `.html`, `.pdf` → verify non-empty valid output files.

### E. Settings & Restart Persistence
- **T-SET-01:** Modify settings across all 13 categories → restart application → verify every setting retained in UI and SQLite.

### F. Windows Desktop Widgets
- **T-WDG-01:** Spawn widget from Widget Gallery → drag & resize → restart app → verify exact bounds, opacity, lock state, and preset restored.
- **T-WDG-02:** Toggle `Lock Position` → verify widget cannot be dragged/resized.
- **T-WDG-03:** Complete a task inside `Today's Tasks` Desktop Widget → verify main app Dashboard/My Tasks/Project Progress update live.
- **T-WDG-04:** Switch Layout Presets → verify old preset windows close/reposition cleanly and new preset layout applies.
- **T-WDG-05:** Press `Win + D` (Show Desktop) → verify desktop-mode widgets remain visible where supported and document behavior.

### G. Error, Empty & Loading States
- **T-STATE-01:** Fresh workspace with 0 projects/tasks/notes → verify every module displays designed Empty State (no blank screen or uncaught error).
- **T-STATE-02:** Invalid form inputs (empty task title, invalid image upload, negative duration) → verify inline validation blocks submission gracefully.

---

## 3. Performance Budgets (Moderate Hardware Target: Ryzen 3 3200G / 14 GB RAM)

- **Cold Launch (Main Window interactive):** `< 2.5s`
- **SQLite Search (`Ctrl+K` across 5,000 tasks + 2,000 notes):** `< 50ms`
- **Idle CPU (App + 4 active widgets including System/Network Monitor):** `< 2%` average CPU
- **UI Interaction Responsiveness:** View switches and drawer opens complete smoothly (`120ms–200ms` per Stitch motion tokens) without dropped frames.
