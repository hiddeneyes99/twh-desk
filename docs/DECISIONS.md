# TWH Desk — Decisions, Blockers & Unresolved Questions (`DECISIONS.md`)

---

## 1. Critical Blocker Observed in Phase 1 (Requires Attention Before UI Implementation)

### B-001: Stitch Screen HTML Retrieval Blocked by MCP Frame Limit
- **What succeeded:** Connected to `StitchMCP`, retrieved project `TWH Desk Productivity Workspace` (`projects/14886200128863074834`), listed all 6 screens, read `get_screen` metadata for all 6, and extracted the complete `TWH Desk - Design System` (`designMd`, tokens, and 4 component sticker sheets).
- **What failed:** Calling `download_file` on the Stitch screens' `htmlCode` / thumbnail screenshot failed with:
  `inbound JSON-RPC frame exceeded the configured maximum line length`, which closed the `StitchMCP` connection. Additionally, `screenshot` objects on all 6 screens in `list_screens` / `get_screen` were empty (`{}`).
- **Impact:** We have the full **Design System** (`DESIGN.md`), but we have **not** seen the internal HTML/layout of the 6 Stitch screens (`Reference Fidelity`, `Task Management`, `Projects Management`, `Notes Management`, `Calendar Management`, `Settings & Desktop Widgets`).
- **Resolution Options:**
  1. Export/download the HTML or screenshots directly from `https://stitch.withgoogle.com` into a local reference folder (e.g., `docs/stitch-reference/`), **or**
  2. Fix/increase the MCP frame line-length limit / restart StitchMCP and retry downloading one screen at a time (if the individual HTMLs are under the limit and only the thumbnail PNG or batch caused the failure).

---

## 2. Confirmed Decisions

| ID | Decision | Source |
| :--- | :--- | :--- |
| **D-001** | Dark-first `"TWH Desk — Command Center"` palette (`#080D1B` canvas, `#111A2E` container, `#7545F5` primary, `#36C5F0` cyan tertiary, `#34D399` success) | Stitch Design System |
| **D-002** | Typography: `Mulish` (display/titles), `Instrument Sans` (body/labels), `Spline Sans Mono` (shortcuts/metadata) with `tabular-nums` | Stitch Design System |
| **D-003** | Layout shell: `1600×900` baseline window, collapsible `240px` left rail, `56px` top command bar, `120ms`/`200ms`/`150ms` motion timings | Stitch Design System |
| **D-004** | Local-first embedded SQLite single source of truth; zero duplicated records across Projects, Tasks, Notes, Calendar, and File Explorer Project Folders | Phase 4 Requirements |
| **D-005** | Strict Task Completion behavior (green indicator, `Completed` badge, hidden from active views, kept in `All Tasks > Completed` with completion date, reopenable) | Phase 3.B Requirements |
| **D-006** | Separate `due_date` and `scheduled_date` properties on tasks | Phase 3.F Requirements |
| **D-007** | Brand assets `Logo.png` and `Neon Hooded TWH Cyber Shield.png` retained in workspace for app branding | Workspace Inspection |
| **D-008** | **Performance First:** Moderate hardware target — low idle CPU, controlled RAM, fast startup, lazy module loading, indexed non-blocking DB queries, minimal polling, pause hidden widgets, no mandatory cloud/AI | Approved Product Constraint |
| **D-009** | **Flexible Database Architecture:** Repository/Adapter pattern; Phase 1 prioritizes local **SQLite** on user-selected drive; **PostgreSQL/MySQL** designed as future optional adapter; no large file blobs in DB | Approved Product Constraint |
| **D-010** | **User-Selectable Storage:** Independent Windows install path (`C:`/`D:`/`E:`/custom) and Data Location (`Database`, `Attachments`, `Project Files`, `Notes Assets`, `Widget Assets`, `Backups`, `Cache`, `Exports`); minimize `C:` usage; never silently create an empty DB if drive is unavailable; 5-step safe migration | Approved Product Constraint |
| **D-011** | **Incremental Workflow:** One small, verifiable task/module at a time; reuse existing docs; test each phase before advancing; no full Stitch re-audits | Approved Product Constraint |
| **D-012** | **Phase 1 Complete & Framework Approved:** Electron `45.7.0` + React + TypeScript + Vite + off-thread `node:sqlite` foundation verified complete (`pnpm run build`, 7/7 DB tests, Windows 11 launch) | Verified Phase 1 |

---

## 3. Technical Decisions Requiring User Approval

### T-001: Desktop Application Framework (`Electron` — **APPROVED**)
- **Decision:** **Option A — Electron (`45.7.0`) + React + TypeScript + Vite + SQLite** approved and verified in Phase 1.

### T-002: Rich Text / Markdown Storage Format
- **Proposed:** Store canonical Markdown (`content_markdown`) + optional ProseMirror JSON AST (`content_json`) in SQLite so notes remain human-readable, exportable, and searchable via FTS5.
- **Decision needed:** Confirm TipTap (WYSIWYG + Markdown shortcuts) vs. split-pane raw Markdown + preview.

### T-003: Windows Desktop Widget Host & Pinning (`Shared Host` vs. `Multi-Window`)
- **Approved Constraint:** Evaluate a **shared widget host** vs. independent `BrowserWindow` per widget, and **benchmark CPU/RAM** on moderate hardware (`Ryzen 3 3200G / 13.9 GB RAM`) before finalizing Phase 9.
- **Pinning Modes:** Support both `Always on Top` and `Desktop Overlay` (`HWND_BOTTOM` / WorkerW desktop pinning on Windows 11 `26300`), plus a global `"Show/Hide Widgets"` hotkey (`Ctrl+Alt+W`) and tray toggle.
- **Decision needed:** Confirm whether Desktop Widgets should stay visible during `Win+D` (Show Desktop) if Windows 11 desktop parenting requires Win32 WorkerW hooking.

---

## 4. Unresolved Product & Scope Questions (Need Clarification Before Coding)

| ID | Area | Unresolved Question | Proposed Default (If Approved) |
| :--- | :--- | :--- | :--- |
| **P-001** | **Missing Stitch Screens** | Stitch has 6 screens (`Reference Fidelity`, `Task Management`, `Projects Management`, `Notes Management`, `Calendar Management`, `Settings & Desktop Widgets`), but **File Explorer**, **Inbox**, **Time Tracker**, **Insights**, and standalone **Subtask Details** have no dedicated Stitch screen titles. Should we generate/design them in Stitch first, or follow `TWH Desk - Design System` tokens directly? | Design missing screens strictly using `TWH Desk - Design System` (`DESIGN.md`) tokens and review layout wireframes before building. |
| **P-002** | **File Explorer Scope** | Should TWH Desk's File Explorer browse **only** TWH Desk's unified virtual workspace (`Projects`, `Notes`, `Tasks`, `Uploaded Files/Attachments`) OR also allow mounting/browsing arbitrary local Windows folders (e.g., `C:\Users\...\Documents`)? | Virtual TWH Workspace root (`Projects`, `Notes`, `Tasks`, `Attachments`) in v1.0 + optional `"Mount Local Folder"` shortcuts if desired. |
| **P-003** | **Double-Click Project Folder** | In File Explorer, double-clicking a **Project Folder** says `"Open Project Workspace"`. Should it navigate **inside** the Project Folder in File Explorer (to browse its linked tasks/notes/files) OR jump directly to the full-page **Project Details** screen (with an `"Open Folder"` action)? | Single-click selects; Double-click navigates into the Project Folder inside File Explorer **OR** opens Project Details (please pick your preference!). |
| **P-004** | **Projects Progress Calculation** | How should Project Progress % be calculated? | Automatic `(completed_tasks / total_tasks) * 100` by default, with optional toggle per project to calculate by Milestones or manual %. |
| **P-005** | **YouTube Desktop Widgets** | Which specific YouTube widgets are desired (e.g., Channel Subscriber/View Counter, Latest Video Stats, Embedded/Now-Playing Info), and will users supply their own YouTube Data API v3 key (or public channel URL/RSS)? | Channel Stats + Latest Videos widget via user-provided API key stored in Windows Credential Manager (never in repo), with RSS fallback if no key. |
| **P-006** | **Phase 10 Modules (`Inbox`, `Time Tracker`, `Insights`)** | Should all 3 be included in v1.0 release, or shipped in Phase 10 after Core Modules (Phases 1–9) are verified? | Keep them in the roadmap as Phase 10 after Phases 1–9 are solid and tested (with Focus Timer feeding Time Tracker data early). |
| **P-007** | **Recurring Tasks Behavior** | When a recurring task is marked Completed, should the next occurrence be generated immediately upon completion? | Yes: mark current instance `Completed` (moves to `All Tasks > Completed`) and spawn the next scheduled occurrence cleanly. |
