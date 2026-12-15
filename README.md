# TWH Desk

**TWH Desk** is an open-source, offline-first personal productivity and Windows desktop workspace management application. It unifies tasks, projects, rich notes, a Windows File Explorer–style content browser, calendar scheduling, settings, and live Windows Desktop Widgets around a single local source of truth.

> **Project Status:** Phase 1–6 Discovery & Architecture Documentation complete (pending resolution of Stitch screen HTML export/inspection and user sign-off on architecture before code generation).

---

## Key Capabilities

- **Dashboard**: Customizable productivity command center with today's tasks, upcoming deadlines, active projects, recent notes, quick actions, and widget arrangement.
- **My Tasks**: Full task management with List, Board, and Calendar views, full-page Task Details, subtasks, priorities, separate `due_date` and `scheduled_date`, estimated vs. actual duration, recurring tasks, tags/categories, and completion/reopen lifecycle.
- **Projects**: Project workspaces in Grid, List, and Board views with full-page Project Details, progress tracking, linked tasks, milestones, resources/attachments, custom emoji/uploaded icons, and cover images.
- **Notes**: Rich text + Markdown editor with code blocks, templates, folders, tags, pinning/favorites, attachments, autosave, and export.
- **File Explorer**: Genuine Windows File Explorer–style browser inside TWH Desk with Grid/List/Details views, breadcrumb navigation, context menus, file previews, and live **Project Folders** backed by single-source-of-truth database relationships (never duplicated).
- **Calendar**: Month, Week, Day, and Agenda views alongside a 3D analog clock, live digital clock, scheduled tasks, task deadlines, events, milestones, and daily completion statistics.
- **Windows Desktop Widgets**: Real desktop-overlay widgets (3D Analog Clock, Digital Clock, Flip Clock, Mini Calendar, Today's Tasks, Upcoming Events, Focus Timer, Quick Notes, Project Progress, Daily Productivity, System Monitor, Network Monitor, and optional YouTube widgets) with drag/resize, transparency, always-on-top, position lock, layout/style presets, and Windows startup integration.
- **Settings**: Persistent local configuration across 13 categories (General, Appearance, Dashboard, Tasks, Projects, Notes & Files, Calendar, Notifications, Desktop Widgets, Data & Storage, Privacy & Security, Integrations, About & Updates).
- **Planned / Unresolved Scope Modules**: Inbox, Time Tracker, and Insights (see [DECISIONS.md](docs/DECISIONS.md)).

---

## Documentation Index

| Document | Purpose |
| :--- | :--- |
| [docs/DESIGN.md](docs/DESIGN.md) | Design system, color/typography/spacing tokens, and canonical components extracted from Google Stitch (`TWH Desk - Design System`) |
| [docs/SCREEN_INVENTORY.md](docs/SCREEN_INVENTORY.md) | Complete audit of Stitch screens, retrieved metadata, missing screens, and blocked HTML inspections |
| [docs/FEATURE_SPEC.md](docs/FEATURE_SPEC.md) | Functional requirements for every module, clearly separating confirmed specs from unresolved items |
| [docs/INTERACTION_SPEC.md](docs/INTERACTION_SPEC.md) | Detailed interaction rules for controls, views, shortcuts, completion lifecycle, File Explorer clicks, and Desktop Widgets |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Environment audit, framework comparison, recommended architecture, single-source-of-truth SQLite schema, and Windows integration |
| [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) | Phased development roadmap (Phase 0 through Phase 11) with dependencies and verification gates |
| [docs/TEST_PLAN.md](docs/TEST_PLAN.md) | Unit, integration, E2E, widget, and moderate-hardware performance testing strategy |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Confirmed decisions, open architectural choices awaiting approval, and unresolved product questions |

---

## Current Workspace Assets

- `Logo.png` — Primary TWH triangular metallic purple/cyan emblem
- `Neon Hooded TWH Cyber Shield.png` — Alternate cyber shield TWH branding emblem

---

## Development Setup (Target)

> Application scaffolding has **not** started yet per project instructions. Setup commands will be finalized once the desktop framework (`Electron` vs. `Tauri v2`) is approved in [DECISIONS.md](docs/DECISIONS.md).

Verified host toolchain currently available:
- **OS:** Windows 11 Pro (`10.0.26300`, 64-bit)
- **Node.js:** `v24.19.0` with `pnpm 12.14.0`
- **Python:** `3.14.7` with `uv`
- **Git:** `2.45.1.windows.1`
- **Edge WebView2 Runtime:** `158.0.4370.61`
