# TWH Desk

**TWH Desk** is an offline-first personal productivity and Windows desktop workspace application. It unifies **Tasks**, **Projects**, **Markdown Notes**, a **Windows-style File Explorer**, **Calendar Scheduling**, **Live Notifications**, **Desktop Overlay Widgets**, and **Local Settings/Backups** around a single local SQLite database (`WAL` mode).

> **Project Status:** Version `1.0.0` built, verified (`typecheck`, production `vite` + `tsc` build, `9/9` test suites / `55/55` tests passing), and packaged as a customizable Windows x64 NSIS installer (`TWH Desk Setup 1.0.0.exe`).

---

## Implemented Modules & Current Progress

| Module | Status | Key Capabilities |
| :--- | :--- | :--- |
| **Dashboard** | Complete | Smart Greeting (custom name, honorific title, auto time-of-day, dynamic icon, custom placeholders), banner presets/uploads, Today's Tasks, Active Projects, Recent Notes, Upcoming Deadlines |
| **My Tasks** | Complete | List / Board / Calendar views, full Task Details, subtasks, priorities, due & scheduled dates, recurring tasks, custom categories, `overdueHighlight`, `completedDisplay`, `completionBehaviour` |
| **Projects** | Complete | Grid / List / Board views, full Project Details, cover banner cropper & presets, milestones, resources, project notes, `defaultPriority`, weighted/task/manual `progressCalc`, `completionConfirm`, 30-day `archiveBehaviour` |
| **Notes** | Complete | Split / Write / Preview Markdown editor, fenced code blocks (`monospaceCode` toggle), templates (`defaultTemplate`), folders, tags, attachments, autosave, export (`.md` / `.html` / `.pdf`) |
| **File Explorer** | Complete | Grid / List / Details views, marquee drag-selection, drag & drop (`link` / `copy` default), sorting, 3D icons, project/task/note virtual folders, `windowsExplorerShell` integration |
| **Calendar & Clock** | Complete | Month / Week / Day / Agenda views, `AnalogClock3D` (`3D Analog + Digital` / `Digital Only` / `Compact Header`), ISO week numbers, working days/hours, event & task scheduling |
| **Desktop Widgets** | Complete | Transparent frameless desktop widgets (3D Analog & Mountain/Glass Clock faces, Digital Clock faces, System Monitor, Today's Briefing, Today's Tasks, Agenda & Schedule, Project Progress, Quick Notes with global `Ctrl+Q`), spawned before main window on startup |
| **Notifications** | Complete | 30s background reminder poller (`taskDeadlines`, `upcomingEvents`, `milestones`, `reminderMinutesBefore`), Quiet Hours, Web Audio studio chimes (`Subtle Pulse` / `Chime` / `Silent`), frosted-glass in-app HUD banners & Windows Native Toast |
| **Data, Storage & Security** | Complete | SQLite off-thread worker with WAL, manual & `Daily` / `Weekly` / `On Exit` auto-backups, integrity check, restore, full JSON export/import, `scrypt` App Lock PIN + inactivity `autoLock`, `hideSensitive` masking |

### Planned / Future Connectors
- **GitHub & YouTube Studio**: Local connector toggles exist in Settings; external OAuth/API sync is not yet implemented.
- **Google Calendar Sync & Notion Importer**: Marked as `Coming Soon` in Integrations.

---

## Tech Stack & Architecture

- **Desktop Shell**: Electron (`45.7.0`) with `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`
- **Renderer UI**: React `19`, TypeScript `5.7`, Tailwind CSS `3.4`, Vite `6`
- **Database**: Local SQLite (`node:sqlite` off-thread worker adapter) with versioned migrations in `src/main/db/migrations/`
- **IPC Bridge**: Typed channels in `src/shared/ipc.ts` exposed via `src/preload/index.ts`
- **Testing**: Vitest (`tests/db/`, `tests/widgets/`)

---

## Developer Setup & Commands

```bash
# 1. Install dependencies
pnpm install

# 2. Run in development (Vite + Electron)
pnpm dev

# 3. Typecheck & test suite
pnpm run typecheck
pnpm test

# 4. Production build (renderer + main)
pnpm run build

# 5. Build Windows NSIS installer (.exe placed in project root)
pnpm run dist:win
```

### Windows Installer Notes
- Running `pnpm run dist:win` builds `TWH Desk Setup 1.0.0.exe` and places it directly in the project root (`TWH Desk Setup 1.0.0.exe`).
- Configured with `oneClick: false` and `allowToChangeInstallationDirectory: true` so users can choose their own installation drive/folder.
- `deleteAppDataOnUninstall: false` preserves local SQLite data and settings across reinstalls/upgrades.
- Upgrades automatically run a pre-update WAL checkpoint and safety SQLite snapshot backup before applying schema migrations.

---

## Project Structure

```text
src/
├── main/           # Electron main process, SQLite worker/repos, backups, desktop widget manager
├── preload/        # Context-isolated window.twhDesk bridge
├── renderer/       # React UI (dashboard, tasks, projects, notes, explorer, calendar, widgets, settings)
└── shared/         # Shared TypeScript contracts, IPC channel constants, default settings
tests/              # Vitest repository, migration, backup, and widget telemetry tests
docs/               # Design system, feature specs, architecture, and decisions
assets/             # Windows app icons (icon.ico, icon-256.png)
```
