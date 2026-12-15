# TWH Desk — Screen Inventory & Stitch Audit (`SCREEN_INVENTORY.md`)

**Stitch Project:** `TWH Desk Productivity Workspace` (`projects/14886200128863074834`)  
**Project Type:** `DESIGN_V2` (`origin: WEB`)  
**Last Updated in Stitch:** `2026-12-15T10:18:44.403150Z`

---

## 1. Stitch MCP Retrieval Status

| Resource Type | Status | Details |
| :--- | :--- | :--- |
| Project List (`list_projects`) | **Retrieved** | Confirmed `projects/14886200128863074834` |
| Project Details (`get_project`) | **Retrieved** | 7 canvas instances (1 Design System + 6 Screens) |
| Screen Metadata (`list_screens`, `get_screen`) | **Retrieved** | All 6 screen IDs, titles, dimensions, and `htmlCode` resource names |
| Design System (`list_design_systems`) | **Retrieved** | Complete `designMd`, tokens, and 4 component sticker sheets |
| Screen Screenshots (`screenshot` field) | **Empty in Stitch** | `screenshot: {}` on all 6 screen records |
| Screen HTML & Thumbnail (`download_file`) | **BLOCKED** | Failed with `inbound JSON-RPC frame exceeded the configured maximum line length`, which closed the `StitchMCP` transport |

> **Strict Integrity Rule:** Because the HTML source of the 6 Stitch screens could not be downloaded through Stitch MCP, internal screen sub-layouts are **not** fabricated here. They are marked `[HTML Inspection Blocked]`.

---

## 2. Nodes Present in Stitch (`projects/14886200128863074834`)

| # | Node / Screen ID | Stitch Title | Type | Dimensions | HTML Resource | Inspection Status |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| 0 | `node_6574599279426027441` | `TWH Desk - Design System` | `DESIGN_SYSTEM_INSTANCE` | `960×1440` | `assets/canvas_node_node_6574599279426027441` | **Fully Inspected** |
| 1 | `node_15284506234193354344` | `TWH Desk — Reference Fidelity` | `DESIGN` (`DESKTOP`) | `1600×1024` | `projects/14886200128863074834/files/node_15284506234193354344` | **Blocked (`download_file`)** |
| 2 | `node_12446439835694113660` | `TWH Desk — Task Management` | `DESIGN` (`DESKTOP`) | `1600×1024` | `projects/14886200128863074834/files/node_12446439835694113660` | **Blocked (`download_file`)** |
| 3 | `node_15750304449186307174` | `TWH Desk — Projects Management` | `DESIGN` (`DESKTOP`) | `1747×1022` | `projects/14886200128863074834/files/node_15750304449186307174` | **Blocked (`download_file`)** |
| 4 | `node_9808309351029351304` | `TWH Desk — Notes Management` | `DESIGN` (`DESKTOP`) | `1728×1036` | `projects/14886200128863074834/files/node_9808309351029351304` | **Blocked (`download_file`)** |
| 5 | `node_8170423902001541386` | `TWH Desk — Calendar Management` | `DESIGN` (`DESKTOP`) | `1936×1008` | `projects/14886200128863074834/files/node_8170423902001541386` | **Blocked (`download_file`)** |
| 6 | `node_9941370132259561112` | `TWH Desk — Settings & Desktop Widgets` | `DESIGN` (`DESKTOP`) | `1755×1023` | `projects/14886200128863074834/files/node_9941370132259561112` | **Blocked (`download_file`)** |

---

## 3. Audit Against Required Application Areas

The prompt lists **15 designed areas** plus **3 additional Core Modules** in Phase 2 (`Inbox`, `Time Tracker`, `Insights`). Mapping them against the 6 screens returned by Stitch:

| Required Area / Module | Expected Purpose | Mapped Stitch Screen | Audit Status |
| :--- | :--- | :--- | :--- |
| **Dashboard** | Customizable productivity command center | Likely `TWH Desk — Reference Fidelity` (`1600×1024`) | **Unverified** — HTML blocked; confirm whether Reference Fidelity is the Dashboard |
| **My Tasks** | Task list, filters, priorities, completion states | `TWH Desk — Task Management` (`1600×1024`) | **HTML Blocked** — Exists in Stitch |
| **Task Details** | Full-page task workspace (subtasks, duration, links) | Unknown (may be inside `Task Management` or missing) | **Unverified / Potentially Missing** |
| **Board View** | Kanban columns for tasks/projects | Unknown (may be inside `Task Management` / `Projects Management`) | **Unverified / Potentially Missing** |
| **Calendar View** | Month/Week/Day/Agenda + 3D clock + digital clock | `TWH Desk — Calendar Management` (`1936×1008`) | **HTML Blocked** — Exists in Stitch |
| **Projects** | Project Grid/List/Board directory | `TWH Desk — Projects Management` (`1747×1022`) | **HTML Blocked** — Exists in Stitch |
| **Project Details** | Full-page project workspace, milestones, linked tasks/notes | Unknown (may be inside `Projects Management` or missing) | **Unverified / Potentially Missing** |
| **Notes** | Notes list, folders, tags, search, pins | `TWH Desk — Notes Management` (`1728×1036`) | **HTML Blocked** — Exists in Stitch |
| **Note Editor** | Rich text, Markdown, code blocks, attachments | Unknown (may be split-pane inside `Notes Management` or missing) | **Unverified / Potentially Missing** |
| **File Explorer** | Genuine Windows File Explorer–style browser & Project Folders | **None of the 6 Stitch screen titles reference File Explorer** | **MISSING from Stitch Screen List** (unless embedded elsewhere) |
| **Settings** | 13-category persistent app configuration | `TWH Desk — Settings & Desktop Widgets` (`1755×1023`) | **HTML Blocked** — Combined with Desktop Widgets |
| **Desktop Widget Management** | Active desktop widget list, toggle, lock, always-on-top | `TWH Desk — Settings & Desktop Widgets` (`1755×1023`) | **HTML Blocked** — Combined with Settings |
| **Desktop Widget Gallery** | Browse/add 12+ desktop widget types | Unknown (may be inside `Settings & Desktop Widgets` or missing) | **Unverified / Potentially Missing** |
| **Desktop Widget Style Presets** | Visual style themes, opacity, glass/color presets | Unknown (may be inside `Settings & Desktop Widgets` or missing) | **Unverified / Potentially Missing** |
| **Desktop Widget Layout Presets** | Saved multi-widget desktop spatial arrangements | Unknown (may be inside `Settings & Desktop Widgets` or missing) | **Unverified / Potentially Missing** |
| **Inbox** *(Phase 2 Core Module)* | Unified triage / notifications / quick capture | **No Stitch screen** | **MISSING from Stitch** |
| **Time Tracker** *(Phase 2 Core Module)* | Session/focus timer & time logs | **No Stitch screen** (Focus Mode referenced in Design System) | **MISSING from Stitch** |
| **Insights** *(Phase 2 Core Module)* | Productivity analytics & completion trends | **No Stitch screen** | **MISSING from Stitch** |
| **Subtask Details** *(Phase 3.E double-click)* | Opened on double-clicking a subtask in File Explorer | **No Stitch screen** | **MISSING from Stitch** |

---

## 4. Navigation Structure (Confirmed from Design System)

From `TWH Desk - Design System`:
- **Primary Window Shell:** `1600×900` baseline desktop window.
- **Left Navigation Rail (`240px`, collapsible):** Primary module switching (`Dashboard`, `My Tasks`, `Projects`, `Notes`, `File Explorer`, `Calendar`, `Desktop Widgets`, `Settings`, plus approved Phase 10 modules `Inbox`, `Time Tracker`, `Insights`).
- **Top Command Bar (`56px`):** Global search (`Search tasks, notes, projects...` with `Ctrl + K`), quick actions, focus/sync status indicators (`Local workspace synced`).
- **Deep Linking Within Modules:**
  - Dashboard cards → open Task Details, Project Details, Note Editor, or Focus Mode.
  - File Explorer double-click → navigates directly to Folder, Note Editor, Task Details, Subtask Details, Project Workspace, or File Preview.
  - Project Details / Task Details / Note Editor → cross-navigate across linked entities via single-source-of-truth relationships.
