# TWH Desk — Interaction Specification (`INTERACTION_SPEC.md`)

This document defines the behavioral contract for primary buttons, dropdowns, modals, menus, keyboard shortcuts, and navigation transitions across TWH Desk.

> **Stitch Verification Note:** Because Stitch screen HTML files (`download_file`) could not be retrieved due to the MCP JSON-RPC line-length error, exact button placements and modal structures inside the 6 Stitch screens remain uninspected. Where an interaction is specified by product requirements or the Stitch Design System, it is documented below; unresolved visual triggers are flagged as `[Verify Against Stitch HTML]`.

---

## 1. Global Application Shell Interactions

| Control / Trigger | Action & Expected Behavior | State & Persistence |
| :--- | :--- | :--- |
| **Left Navigation Rail Toggle** | Collapses/expands `240px` rail (`surface-enter` `200ms` transition) | Persists collapsed state in `settings` |
| **Nav Rail Items** | Navigates to module (`Dashboard`, `My Tasks`, `Projects`, `Notes`, `File Explorer`, `Calendar`, `Desktop Widgets`, `Settings`, plus approved modules) | Highlights active item with `primary-container` (`#24174D`) |
| **Global Search / Command Bar (`Ctrl + K`)** | Opens unified command palette / focuses top search input (`56px` bar); live-searches Tasks, Subtasks, Projects, Notes, and Files | Pressing `Enter` navigates to selected entity; `Esc` closes |
| **Quick Action: `+ Add Task`** | Opens Quick Create Task modal from any screen (or inline quick-add on Dashboard/My Tasks) | Validates non-empty title; saves to SQLite immediately |
| **Quick Action: `Start Focus`** | Launches Focus Timer session (syncs with Focus Timer Desktop Widget if active) | Persists active session state |
| **Sync / Status Dot (`badge-dot`)** | Displays `"Local workspace synced"` (`tertiary` `#36C5F0`) or saving/error feedback | Tooltip shows last database write timestamp |
| **Window Controls / Close (`X`)** | Respects `close_to_tray` setting (minimizes to Windows System Tray if enabled, keeping Desktop Widgets & timers alive) | System tray menu: Open TWH Desk, Toggle Widgets, Quit |

---

## 2. Dashboard Interactions

- **Customize Dashboard Button:** Enters Edit Layout mode where cards show visibility toggles and drag handles (`reorder`). Clicking `Done` persists layout JSON to `settings`.
- **Today's Tasks Row:**
  - Clicking checkbox toggles completion (triggers strict Task Completion behavior).
  - Clicking row title opens full-page **Task Details**.
- **Upcoming Deadlines Row:** Clicking navigates to **Task Details** or **Project Details** (for milestones).
- **Active Project Card (`card-interactive`):** Clicking opens **Project Details** workspace.
- **Recent Note Card (`card-interactive`):** Clicking opens **Note Editor** for that note.

---

## 3. My Tasks & Task Details Interactions

- **View Switcher (`List` / `Board` / `Calendar`):** Switches active task visualization while preserving current search and filters.
- **Tab / Scope Filter (`Today` / `Upcoming` / `All Tasks` / `Completed`):**
  - Active views (`Today`, `Upcoming`, `All Tasks > Active`, `Board`) **exclude** tasks with `status = 'completed'`.
  - `All Tasks > Completed` displays completed tasks sorted by `completed_at DESC`, showing completion date and green `Completed` badge.
- **Task Completion Checkbox / Mark Complete Button:**
  1. Immediately transitions task to `completed`, sets `completed_at = ISO timestamp`.
  2. Displays green indicator (`#34D399`) + `Completed` badge + non-blocking toast with **Undo** (`5s`).
  3. Animates/removes task from active views (`surface-exit` `150ms`), updates parent Project progress bar, and moves it to `All Tasks > Completed`.
- **Reopen Task Button (in `All Tasks > Completed` or `Task Details`):**
  - Clears `completed_at`, restores status to `todo` (or prior active status), and makes task immediately visible in active views again.
- **Board View Drag-and-Drop:** Dragging a task card across status columns updates `status` in SQLite; dragging into `Completed` column triggers the full completion lifecycle.
- **Date Pickers (`Due Date` vs. `Scheduled Date`):** Two distinct controls in Task Details and Quick Create modal so changing `scheduled_date` never overwrites `due_date`.
- **Task Details Linked Sections:**
  - **Subtasks:** Inline add, reorder, toggle complete, double-click/expand to open **Subtask Details**.
  - **Project Dropdown:** Links/unlinks task to an existing Project (immediately updates Project Details & Project Folder).
  - **Linked Notes:** Attach existing note or click `+ New Linked Note` (creates note already linked to this task & its project).

---

## 4. Projects & Project Details Interactions

- **View Switcher (`Grid` / `List` / `Board`):** Switches Project directory layout; preference saved in `settings`.
- **Create / Edit Project Modal:**
  - Inputs: Name (required), Description, Status, Priority, Start/Target Dates.
  - Visual Picker: Tabbed selector for **Emoji**, **Preset Icon**, **Upload Custom Icon** (file dialog validating PNG/SVG/JPG/WebP), and **Cover Image** (preset gradient or uploaded image).
- **Project Details Workspace:**
  - **Tabs / Sections:** Overview, Tasks, Milestones, Notes, Resources/Attachments, Open in File Explorer.
  - **Add Task / Note / Milestone inside Project:** Pre-populates `project_id` so the entity is automatically linked (single source of truth).
  - **Milestone Toggle:** Completing a milestone updates project timeline and progress metrics.

---

## 5. Notes & Note Editor Interactions

- **Folder Tree & Favorites/Pinned Filters:** Clicking a folder filters notes list; right-click folder offers `New Note`, `New Subfolder`, `Rename`, `Delete`.
- **Pin / Favorite Buttons:** Pin keeps note at top of current list; Favorite adds to quick-access Favorites section.
- **Editor Toolbar & Slash/Markdown Shortcuts:** Supports headings, bold/italic/strike, checklists, fenced code blocks with language dropdown, tables, file/image attachment dropzone.
- **Autosave Indicator:** Debounced (`500ms`) local save showing `Saving...` → `Saved` (or `Error saving` with retry).
- **Link to Project / Task Picker:** Multi-select modal/popover linking the note to any Project or Task without duplicating content.
- **Export Menu (`Export` dropdown):** `Markdown (.md)`, `HTML (.html)`, `Plain Text (.txt)`, `PDF (.pdf)` via native Save dialog.

---

## 6. File Explorer Interactions

- **Click Semantics (Strictly Enforced):**
  - **Single-click:** Highlights/selects item; updates status bar / optional details pane (`Name`, `Type`, `Modified`, `Linked Project`).
  - **Double-click (or `Enter` when selected):**
    - `Folder` → Navigates into folder, pushes history stack, updates breadcrumb bar.
    - `Project Folder` → Opens Project Workspace (*see [DECISIONS.md](DECISIONS.md) #3 for whether single-action opens Project Details directly or browses live Project Folder contents first*).
    - `Note` → Opens **Note Editor** for that note ID.
    - `Task` → Opens **Task Details** for that task ID.
    - `Subtask` → Opens **Subtask Details** for that subtask ID.
    - `File / Attachment` → Opens built-in **File Preview** modal/pane (Image, PDF, Markdown/Code/Text, Media) with an `"Open with Windows Default App"` fallback button.
- **Breadcrumb Bar:** Clicking any ancestor segment jumps directly to that path; `Back` / `Forward` / `Up` buttons navigate history.
- **View Switcher (`Grid` / `List` / `Details`):** Switches item renderer; `Details` columns support click-to-sort (`Name`, `Type`, `Modified`, `Status/Size`).
- **Right-Click Context Menu:** Context-aware menu (`Open`, `Preview`, `Rename`, `Link to Project`, `Copy Path / ID`, `Reveal in Windows Explorer` for physical files, `Delete`). Confirm modal required before destructive deletes.

---

## 7. Calendar Interactions

- **View Switcher (`Month` / `Week` / `Day` / `Agenda`):** Switches calendar grid.
- **Date Navigation:** `Today`, `< Prev`, `Next >`, and mini date jump.
- **Click Empty Slot / `+ New Event`:** Opens Event/Task creation modal pre-filled with clicked date/time.
- **Click Calendar Item:**
  - Calendar Event → Opens Event Details modal (edit/delete).
  - Scheduled Task (`scheduled_date`) or Task Deadline (`due_date`) → Opens **Task Details**.
  - Project Milestone → Opens **Project Details** scrolled to Milestones.
- **Filter Chips:** Toggle visibility of `Events`, `Scheduled Tasks`, `Deadlines`, `Milestones`, and `Completed Tasks`.
- **3D Analog Clock & Live Digital Clock:** Real-time `1s` tick (paused/throttled when Calendar view is hidden to save CPU on moderate hardware).

---

## 8. Desktop Widgets & Settings Interactions

- **Widget Gallery (`+ Add Widget`):** Selecting a widget spawns a real Windows overlay window at default/cascaded position and saves its instance record.
- **Live Widget Window Controls (on hover / widget header or right-click):**
  - **Drag:** Moves widget across desktop monitors (unless `Lock Position` is enabled).
  - **Resize Handles:** Resizes within per-widget min/max bounds (unless locked).
  - **Context Menu / Quick Gear:** `Widget Settings`, `Lock/Unlock Position`, `Always on Top`, `Opacity`, `Hide Widget`.
- **Style Presets & Layout Presets:**
  - Applying a **Style Preset** updates theme/opacity/border styling across selected or all widgets.
  - Saving a **Layout Preset** snapshots all active widget types, coordinates, sizes, z-order modes, and style settings; applying a Layout Preset cleanly closes/reconfigures windows to match.
- **Settings Screen:**
  - Changes save immediately or via explicit `Save` where destructive/restart-required (with clear feedback banner); `Reset to Defaults` requires confirmation modal.

---

## 9. Standard UI State Handling

Every data-driven panel and form must implement:
1. **Loading State:** Skeleton rows/cards matching Stitch dimensions (no layout shift).
2. **Empty State:** Clear icon, concise explanation, and primary CTA (e.g., `"No tasks scheduled today"` → `+ Add Task`).
3. **Error State:** Human-readable message + `Retry` button + non-intrusive logging (never crashes the window).
4. **Success Feedback:** Immediate visual transition + subtle toast notification for async/destructive/undoable actions.

---

## 10. Unverified Interactions `[Verify Against Stitch HTML]`

Once Stitch screen HTML files are recovered, verify:
- Exact sidebar navigation item order, grouping, and icons.
- Whether `Task Details`, `Project Details`, and `Note Editor` open as full routes, slide-over drawers, or split panes in the Stitch screens.
- Exact visual structure of `Settings & Desktop Widgets` (tabs vs. sub-navigation for Gallery, Style Presets, and Layout Presets).
- Exact 3D Analog Clock geometry/styling in `Calendar Management` vs. Desktop Widget.
