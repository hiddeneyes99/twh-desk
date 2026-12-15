# TWH Desk — Feature Specification (`FEATURE_SPEC.md`)

This document specifies all required functionality for TWH Desk based on the approved product requirements (Phases 2–4) and the extracted Stitch Design System. Items whose exact UI layout or product scope remains unresolved are explicitly flagged.

---

## 1. Cross-Cutting Product Principles

1. **Single Source of Truth:** Projects, Tasks, Subtasks, Notes, Milestones, Calendar items, and Project Folders share persistent relational IDs. Never duplicate records to show them in multiple views.
2. **Offline-First Local Persistence:** All data persists locally in an embedded database and survives app restarts with zero cloud dependency.
3. **Explicit UI States:** Every module and async/IO action implements Loading, Empty, Error, and Success states, plus input validation.
4. **No Dead Controls:** Every visible button, dropdown, menu item, and toggle must have a wired implementation.

---

## 2. Module Specifications

### Module 1: Dashboard (Phase 2)
- **Customizable Layout:** Users can toggle visibility and rearrange dashboard cards/modules; layout persists across restarts.
- **Productivity Overview:** Daily summary metrics (tasks completed today, active streak/focus minutes, pending deadlines) using tabular numerals.
- **Today's Tasks:** Interactive list of tasks scheduled or due today, with direct completion toggle and click-through to Task Details.
- **Upcoming Deadlines:** Chronological list of upcoming due dates (`16 Dec` compact format).
- **Active Projects:** Cards showing active project title, icon/emoji, progress %, and linked item counts.
- **Recent Notes:** Recently edited notes with snippet, relative update time (`Updated 14m ago`), and click-through to Note Editor.
- **Quick Actions:** Fast triggers for `Add Task`, `New Note`, `New Project`, `Start Focus`, and `Ctrl + K` command palette.

---

### Module 2: My Tasks (Phase 3)
- **Views:** List View, Board View (Kanban grouped by status/priority), and Calendar View.
- **Task Properties:**
  - `id` (UUID), `title`, `description` (Markdown/rich text)
  - `status` (`todo`, `in_progress`, `blocked`, `completed`, `archived` — exact status column labels pending Stitch HTML verification)
  - `priority` (`high`, `medium`, `low`, `none`)
  - `due_date` (deadline, optional) and `scheduled_date` (when planned to work on it, optional — kept strictly separate!)
  - `estimated_minutes` and `actual_minutes`
  - `recurrence_rule` (e.g., daily, weekly, monthly, custom) — *exact RRULE scope to be confirmed in DECISIONS.md*
  - `project_id` (nullable FK to Project)
  - `tags` / `category`
  - `completed_at` (timestamp, nullable)
- **Subtasks:** Ordered child checklist/subtask items under a task, each with title, status/completion state, optional dates/details (supports opening Subtask Details from File Explorer).
- **Search, Filter & Sort:** Instant search by title/description/tags; filter by status, priority, project, tag, scheduled/due range; sort by priority, due date, scheduled date, created/updated time.
- **Full-Page Task Details:** Dedicated view to edit all task fields, manage subtasks, inspect/add linked notes, view project link, log/view estimated vs. actual duration, and change recurrence.
- **Strict Task Completion Behavior:**
  1. Marking a task `Completed` sets `completed_at = now()`.
  2. Displays a **green completion indicator** (`#34D399` `success`) and a **Completed badge**.
  3. **Removes** the task from active task views (Dashboard Today's Tasks, active List/Board columns).
  4. Keeps the task visible under **All Tasks > Completed** (and project completed filter if applicable).
  5. Displays its **completion date**.
  6. Supports **Reopening** (clears/archives completion state, restores to active status, updates views immediately).

---

### Module 3: Projects (Phase 4)
- **Views:** Grid View, List View, and Board View.
- **Project Properties:**
  - `id`, `name`, `description`, `status` (`active`, `planned`, `on_hold`, `completed`, `archived`), `priority`
  - `start_date`, `target_date`
  - Visual customization: **Custom Emoji**, **Custom/Preset Icon**, **Uploaded Project Icon** (local image stored in app data), **Custom Cover Image**
- **Full-Page Project Details (Project Workspace):**
  - Automatic **Project Progress** calculation (based on linked tasks/milestones completion, with optional manual override — *confirm rule in DECISIONS.md*).
  - **Linked Tasks:** Live query of tasks where `project_id = project.id` (plus many-to-many links if supported). Creating a task inside Project Details links it automatically; completing it updates project progress immediately.
  - **Linked Notes:** Live query of notes associated with this project.
  - **Milestones:** Named target checkpoints with target date, status, and linked tasks.
  - **Resources & Attachments:** Local files, external URLs, and workspace documents attached to the project.

---

### Module 4: Notes (Phase 5)
- **Editor:** Rich text editor with **Markdown support** (shortcuts & import/export), **syntax-highlighted Code Blocks** (language selector + copy button), checklists, headings, lists, links, tables, and blockquotes.
- **Organization:** Hierarchical **Folders**, **Tags**, **Pin** (top of list), and **Favorites**.
- **Templates:** Built-in & user-created reusable note templates (e.g., Meeting Notes, Architecture Doc, Daily Log).
- **Attachments:** Embed or attach local images/files stored safely in local workspace storage.
- **Linking:** Link a note to one or more Projects and/or Tasks so it appears automatically in their related-information sections.
- **Autosave & Search:** Debounced autosave with clear saved status indicator; full-text search across title, content, tags, and folder.
- **Export:** Export notes to Markdown (`.md`), Plain Text (`.txt`), HTML, and PDF *(PDF print-to-PDF via desktop engine)*.

---

### Module 5: File Explorer (Phase 6)
A genuine Windows File Explorer–style unified content browser inside TWH Desk.
- **Navigation:**
  - Root workspace tree (`My Workspace`, `Projects`, `Notes`, `Tasks`, `Attachments/Files`, or custom root folders — *exact hierarchy of virtual vs. real OS folders to be finalized in DECISIONS.md*).
  - Nested folders with expand/collapse sidebar tree and clickable breadcrumb bar (`Root > Projects > TWH OSINT V2`).
  - Back / Forward / Up navigation history.
- **Display Modes:** Grid View (icons/thumbnails), List View, and Details View (Name, Type, Modified Date, Size/Status, Linked Project).
- **Search & Sorting:** Folder-scoped or global search; sort by Name, Type, Date Modified, Status/Priority.
- **Context Menus:** Right-click actions tailored to item type (Open, Rename, Move, Duplicate where valid, Link to Project/Task, Delete/Archive, Properties, Reveal in Windows Explorer for physical files).
- **Project Folders (Single Source of Truth):**
  - Every Project automatically surfaces as a dynamic **Project Folder** containing its live linked Tasks (with Subtasks), Notes, Milestones, and Resources/Attachments.
  - Never creates duplicate copies of tasks, notes, or project records.
- **Selection & Opening Semantics:**
  - **Single-click:** Selects the item (supports keyboard arrow navigation and `Ctrl`/`Shift` multi-select where applicable) and optionally updates an inspector/status bar.
  - **Double-click (or `Enter`):**
    - **Folder:** Navigate inside.
    - **Note:** Open Note Editor.
    - **Task:** Open Task Details.
    - **Subtask:** Open Subtask Details.
    - **Project Folder:** Open Project Workspace (Project Details or browse Project Folder contents — *see DECISIONS.md*).
    - **File:** Open built-in File Preview (images, PDF, Markdown/code/text, audio/video) or launch via OS default handler if unsupported.

---

### Module 6: Calendar (Phase 7)
- **Views:** Month, Week, Day, and Agenda views.
- **Clocks:**
  - **3D Analog Clock:** Smooth, hardware-accelerated animated analog clock with subtle 3D depth/bezel matching the dark command center palette.
  - **Live Digital Clock:** Real-time tabular-numeral digital clock with date & timezone display.
- **Data Sources Displayed Together (Differentiated Visually):**
  - **Today's Schedule & Upcoming Events** (time-blocked calendar events).
  - **Scheduled Tasks** (`task.scheduled_date` — when you plan to work on it).
  - **Task Deadlines** (`task.due_date` — when it is due).
  - **Project Milestones** (`milestone.target_date`).
- **Daily Completion Statistics:** Daily/selected-day summary of completed vs. planned tasks.

---

### Module 7: Settings (Phase 8)
All 13 sections persisted locally across restarts:
1. **General:** Workspace name, default startup page, language/date/time format (`12h`/`24h`), start with Windows, close-to-tray behavior.
2. **Appearance:** Accent customization within TWH palette, UI density (Compact/Comfortable), font scale, reduced motion toggle, sidebar default collapsed state.
3. **Dashboard:** Card visibility toggles, card order/layout reset, greeting toggle.
4. **Tasks:** Default priority, default view (List/Board/Calendar), default duration, completed task retention/visibility rules, confirmation prompts.
5. **Projects:** Default project view (Grid/List/Board), progress calculation mode, archive behavior.
6. **Notes & Files:** Autosave interval, default editor mode (Rich/Markdown), default export format, spellcheck, File Explorer default view (Grid/List/Details).
7. **Calendar:** First day of week (Monday/Sunday), working hours range, 3D clock style/second-hand toggle, show/hide completed tasks on calendar.
8. **Notifications:** Due-date reminders, event alerts, Focus Timer completion sound/toast, Windows native Toast integration, Do Not Disturb schedule.
9. **Desktop Widgets:** Master widget engine enable/disable, auto-start widgets with Windows, default opacity/theme, snap-to-grid/screen-edges, global lock/hide shortcut.
10. **Data & Storage:** Local database path info, attachment storage usage, JSON/SQLite backup & restore, export all data, reset workspace (with double confirmation).
11. **Privacy & Security:** Telemetry policy (off/local-only by default), optional app lock / PIN (*if approved*), credential storage status (OS Credential Manager — never plaintext).
12. **Integrations:** Optional external integrations (e.g., YouTube API configuration for YouTube desktop widgets, local calendar ICS import/export).
13. **About & Updates:** App version, TWH Desk branding (`Neon Hooded TWH Cyber Shield.png` / `Logo.png`), open-source license, GitHub repository link, changelog, manual update check.

---

### Module 8: Windows Desktop Widgets (Phase 9)
**Genuine desktop-level Windows overlay windows** (separate from in-app Dashboard cards):
- **Initial Widget Catalog (12+ Widgets):**
  1. `3D Analog Clock`
  2. `Digital Clock`
  3. `Flip Clock`
  4. `Mini Calendar`
  5. `Today's Tasks` (live interactive completion synced with SQLite!)
  6. `Upcoming Events`
  7. `Focus Timer` (Pomodoro / custom countdown synced with app Focus Mode)
  8. `Quick Notes` (live scratchpad / pinned note synced with Notes)
  9. `Project Progress` (live progress bar & milestone countdown for selected project)
  10. `Daily Productivity` (completion ring & focus time stats)
  11. `System Monitor` (live CPU %, RAM usage, disk/uptime via native OS metrics)
  12. `Network Monitor` (live upload/download throughput & connection status)
  13. `YouTube Widgets` *(Pending API scope approval: subscriber/view stats, channel analytics, or video tracker — requires user-provided YouTube Data API v3 key stored outside repo)*
- **Widget Engine Features:**
  - Drag and reposition anywhere on multi-monitor Windows desktop (bounds persisted).
  - Resize with min/max constraints per widget type.
  - Custom appearance & **Style Presets** (e.g., Nocturnal Glass, Solid Navy, Minimal Transparent, Cyber Purple).
  - Per-widget **Transparency / Opacity** slider and blur/acrylic styling where supported on Windows 11.
  - **Always on Top** vs. **Desktop Level** (pinned above wallpaper, below normal windows).
  - **Lock Position** (prevents accidental drag/resize; optional click-through mode).
  - **Start with Windows** (restores active preset on Windows boot/login).
  - **Layout Presets** (save/switch/restore full multi-widget desktop layouts, e.g., "Deep Work", "System Command", "Minimal Clock").
  - **Widget Gallery** & **Individual Widget Settings** panel inside TWH Desk (`Desktop Widgets` section).

---

### Module 9: Proposed / Pending Approval Modules (Phase 10)
Per Phase 2 ("Some proposed modules and their exact scope may still require approval. Clearly identify unresolved product decisions rather than assuming they are finalized."):
- **Inbox:** Quick-capture buffer for uncategorized thoughts, reminders, and overdue alerts waiting to be triaged into Tasks, Notes, or Projects.
- **Time Tracker:** Dedicated session timer, manual time-entry log linked to Tasks/Projects, and comparison against `estimated_minutes`.
- **Insights:** Historical productivity charts (completion velocity, focus hours by project, overdue trends, tag distribution).

*Exact scope and inclusion in v1.0 vs. v1.1 require user confirmation in [DECISIONS.md](DECISIONS.md).*
