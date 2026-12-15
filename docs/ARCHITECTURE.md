# TWH Desk — Architecture & Technology Stack (`ARCHITECTURE.md`)

---

## 1. Host Environment & Hardware Audit (Verified)

Before recommending a technology stack, the target development machine was inspected directly:

- **OS:** Microsoft Windows 11 Pro (`10.0.26300`, 64-bit)
- **CPU:** AMD Ryzen 3 3200G with Radeon Vega Graphics (`4 Cores / 4 Threads`)
- **RAM:** `13.9 GB` usable
- **Installed Runtimes & Tools:**
  - `Node.js v24.19.0` + `npm` + `pnpm 12.14.0`
  - `Python 3.14.7` + `uv`
  - `Git 2.45.1.windows.1`
  - `Microsoft Edge WebView2 Runtime 158.0.4370.61`
  - `winget` available
- **Missing Build Toolchains (Not Currently Installed):**
  - `Rust` (`rustc` / `cargo` / `tauri-cli`): **Not installed**
  - `Visual Studio C++ Build Tools` (`vswhere`, `msbuild`, `cmake`, MSVC): **Not installed**
  - `.NET SDK`: `dotnet.exe` is present, **0 SDKs installed** (`dotnet --list-sdks` empty)

---

## 2. Desktop Framework Evaluation & Trade-Offs

| Option | Runtime / UI | Memory on Moderate HW | Stitch Design Fidelity | Windows Desktop Widgets | Current Machine Readiness |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Option A: Electron + React + TypeScript + Tailwind + SQLite** *(Recommended for immediate execution)* | Chromium + Node.js (`v24` compatible) + React 19 + Tailwind CSS | ~180–280 MB base (+ ~35–55 MB per lightweight widget window if optimized) | **Near-100% Fidelity** — Stitch Design System uses HTML + Tailwind utility classes (`Mulish`, `Instrument Sans`, `Spline Sans Mono`) | Native multi-window `BrowserWindow` (`transparent: true`, `frame: false`, `skipTaskbar: true`, `alwaysOnTop`), plus `koffi` Win32 FFI for desktop-level pinning (`SetWindowPos`) without MSVC | **Ready immediately** (`Node v24.19.0`, `pnpm 12.14.0`, zero C++ compiler needed using prebuilt binaries / `node:sqlite`) |
| **Option B: Tauri v2 (Rust + WebView2) + React + TypeScript + Tailwind + SQLite** | Rust backend + Edge WebView2 (`158.x`) + React + Tailwind | **Lowest (~50–95 MB base)**, smallest installer (~10–15 MB) | **Near-100% Fidelity** (same React + Tailwind frontend) | Multi-window transparent WebView2 windows + direct `windows-rs` Win32 APIs (`HWND_BOTTOM` desktop pinning, tray, startup) | **Requires prerequisite setup**: must install Visual Studio C++ Build Tools (~4–6 GB) + Rust toolchain (~1.5 GB) first |
| **Option C: .NET 8/9 WinUI 3 / WPF** | C# + XAML | ~60–120 MB | **Lower / Slower** — manual XAML translation of Tailwind/HTML Stitch designs | Native Win32/WPF windows | **Blocked**: no `.NET SDK` installed |
| **Option D: Python + PySide6 / Qt6** | Python 3.14 + Qt Widgets/QML | ~90–150 MB | **Lower** — Qt/QML styling diverges from Stitch Tailwind tokens | Transparent Qt tool windows | Python 3.14 + `uv` available, but weaker rich-text/React ecosystem & distribution |

### Recommendation & Architectural Portability Strategy

1. **Primary Recommendation: Option A (Electron + React + TypeScript + Tailwind CSS + SQLite)** if we want zero-friction setup on the current toolchain while maintaining 100% Stitch HTML/Tailwind fidelity and rapid iteration across 11 modules + multi-window Desktop Widgets.
2. **Alternative (Option B: Tauri v2)** is strictly superior in RAM footprint (~50–95 MB vs. ~200+ MB) and installer size for moderate hardware (`4C/4T`, `13.9 GB` RAM), **if** you are willing to install Rust + VS C++ Build Tools first.
3. **Decoupled Frontend Advantage:** Regardless of Option A or Option B, the entire React + TypeScript UI communicates through a thin, typed `WorkspaceAPI` service interface (`src/shared/ipc-contract.ts`). Business logic, validation, and SQL schemas remain cleanly separated from the desktop shell.

> **Approval Gate:** Please confirm **Option A (Electron)** or **Option B (Tauri v2)** before Phase 1 scaffolding begins (tracked in [DECISIONS.md](DECISIONS.md)).

---

## 3. Proposed Technology Stack (Layered)

- **UI & Styling:** React 19 + TypeScript (strict mode) + Vite + Tailwind CSS (mapped 1:1 to Stitch tokens in `DESIGN.md`) with **lazy-loaded module routes** (`React.lazy` / code-splitting) for fast startup and controlled RAM.
- **UI Primitives & Accessibility:** Radix UI / custom accessible primitives matching Stitch `components/*.html` (`Button`, `Card`, `Badge`, `InputField`, Dialog, DropdownMenu, ContextMenu, Tooltip).
- **Icons & Fonts:** Local bundled `Mulish`, `Instrument Sans`, `Spline Sans Mono` + `Material Symbols Outlined` / `lucide-react` (offline-safe — never depend on CDN fonts at runtime, **no mandatory cloud or AI dependency**).
- **State Management:**
  - Server/DB cache & reactive queries: **TanStack Query** (invalidated via IPC events so Desktop Widgets and Main Window stay synced in real time).
  - Ephemeral UI state (active modals, sidebar collapse, drag preview): **Zustand**.
- **Database Layer (Approved Constraint — Adapter / Repository Pattern):**
  - Clean `DatabaseAdapter` + domain **Repository interfaces** (`TaskRepository`, `ProjectRepository`, `NoteRepository`, `FileRepository`, `CalendarRepository`, `WidgetRepository`, `SettingsRepository`) so the underlying SQL engine can be swapped without rewriting application features.
  - **Mode 1 — Default (Phase 1 Priority):** Local **SQLite** stored on the user's selected drive (`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;`), with **indexed tables** and **non-blocking execution** (Node worker/utility thread so DB queries never block the UI thread).
  - **Mode 2 — Optional (Future Implementation):** External SQL database connection supporting **PostgreSQL** and/or **MySQL** via the same repository contracts.
  - **No Large Blobs in DB:** Large attachments, project files, note assets, and widget assets are stored on disk under the user-selected Data Location; only metadata, checksums, and relationships live in the database.
  - Schema migrations versioned under `src/main/db/migrations/*.sql`.
- **Rich Text / Markdown Editor:** TipTap (ProseMirror-based) with Markdown serialization, syntax-highlighted code blocks (Lowlight/Shiki), slash commands, and local image/file attachment handling.
- **3D Analog Clock & Animations:** Lightweight SVG/CSS-3D layered bezel + GPU-friendly `transform`/`opacity` animations (zero heavy WebGL overhead on moderate hardware).

---

## 4. High-Level System Architecture

```
┌──────────────────────────────────────────────────────────────────────────┐
│                        RENDERER WINDOWS (React + TS)                     │
│  ┌────────────────────────────────┐  ┌────────────────────────────────┐  │
│  │   Main TWH Desk Window         │  │  Desktop Widget Windows (N)    │  │
│  │   (1600×900 Command Center)    │  │  (Frameless, Transparent,      │  │
│  │   Dashboard / Tasks / Projects │  │   Always-on-Top / Desktop Pin) │  │
│  │   Notes / Explorer / Calendar  │  └───────────────┬────────────────┘  │
│  └───────────────┬────────────────┘                  │                   │
└──────────────────┼───────────────────────────────────┼───────────────────┘
                   │   Typed Preload Bridge (IPC)      │
┌──────────────────▼───────────────────────────────────▼───────────────────┐
│                     DESKTOP MAIN PROCESS (Single Instance)               │
│  ┌─────────────────────┐  ┌─────────────────────┐  ┌──────────────────┐  │
│  │  Domain Services    │  │  Widget Window Mgr  │  │ Windows OS Bridge│  │
│  │  - Tasks & Recurrence│ │  - Spawn/Close      │  │ - System Tray    │  │
│  │  - Projects & Links │  │  - Bounds & Opacity │  │ - Login Startup  │  │
│  │  - Notes & Export   │  │  - Style/Layout     │  │ - Global Hotkeys │  │
│  │  - File Explorer    │  │    Presets          │  │ - Notifications  │  │
│  │  - Calendar & Stats │  │  - Win32 Z-Order    │  │ - Sys/Net Metrics│  │
│  └──────────┬──────────┘  └──────────┬──────────┘  └──────────────────┘  │
│             │                        │                                   │
│  ┌──────────▼────────────────────────▼────────────────────────────────┐  │
│  │       Repository / DatabaseAdapter Layer (Off UI Thread)           │  │
│  │       - Default: Local SQLite (WAL + Indexes + FKs)                │  │
│  │       - Future Optional: PostgreSQL / MySQL Adapter                │  │
│  │       + User-Selected Data Root (<Drive>:\...\TWHDeskData\)        │  │
│  │       + Event Bus (broadcasts mutations to Main + Widget Host)     │  │
│  └────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────┘
```

### Real-Time Cross-Window Synchronization
When a user checks off a task in the `Today's Tasks` **Desktop Widget**, the widget sends an IPC mutation → Main Process updates SQLite → Main Process emits `entity:changed` (`tasks`) → both the Main Window (Dashboard, My Tasks, Project Details, File Explorer, Calendar) and any other active widgets re-query/update automatically with **zero duplicate records**.

---

## 5. Single-Source-of-Truth Database Schema (SQLite)

Every core entity has a canonical UUID `id` and foreign-key / join-table relationships:

```mermaid
erDiagram
    PROJECTS ||--o{ TASKS : "owns (project_id)"
    PROJECTS ||--o{ MILESTONES : "tracks"
    TASKS ||--o{ SUBTASKS : "contains"
    FOLDERS ||--o{ FOLDERS : "parent_id"
    FOLDERS ||--o{ NOTES : "folder_id"
    FOLDERS ||--o{ FILES : "folder_id"
    PROJECTS ||--o{ ENTITY_LINKS : "linked via source/target"
    TASKS ||--o{ ENTITY_LINKS : "linked via source/target"
    NOTES ||--o{ ENTITY_LINKS : "linked via source/target"
    FILES ||--o{ ENTITY_LINKS : "linked via source/target"
    TAGS ||--o{ ENTITY_TAGS : "tags entities"
```

### Core Tables
1. `projects` (`id`, `name`, `description`, `status`, `priority`, `icon_type`, `icon_value`, `cover_image_path`, `start_date`, `target_date`, `created_at`, `updated_at`, `archived_at`)
2. `milestones` (`id`, `project_id` FK, `title`, `description`, `target_date`, `status`, `completed_at`, `sort_order`)
3. `tasks` (`id`, `project_id` nullable FK, `milestone_id` nullable FK, `title`, `description`, `status`, `priority`, `due_date`, `scheduled_date`, `estimated_minutes`, `actual_minutes`, `recurrence_rule`, `completed_at`, `created_at`, `updated_at`)
4. `subtasks` (`id`, `task_id` FK CASCADE, `title`, `description`, `is_completed`, `completed_at`, `due_date`, `sort_order`, `created_at`, `updated_at`)
5. `folders` (`id`, `parent_id` nullable FK, `name`, `kind` [`workspace` | `notes` | `files`], `created_at`, `updated_at`)
6. `notes` (`id`, `folder_id` nullable FK, `title`, `content_markdown`, `content_json`, `is_pinned`, `is_favorite`, `template_id`, `created_at`, `updated_at`)
7. `files` (`id`, `folder_id` nullable FK, `display_name`, `storage_path`, `original_path`, `mime_type`, `size_bytes`, `sha256`, `created_at`, `updated_at`)
8. `calendar_events` (`id`, `title`, `description`, `start_at`, `end_at`, `all_day`, `project_id` nullable FK, `location`, `color`, `recurrence_rule`, `created_at`, `updated_at`)
9. `entity_links` (`id`, `source_type`, `source_id`, `target_type`, `target_id`, `link_role`, `created_at`) — Unique composite index prevents duplicate links; allows linking any Note ↔ Project, Note ↔ Task, File ↔ Project, File ↔ Task, File ↔ Note without duplicating entities.
10. `tags` & `entity_tags` (`tag_id`, `entity_type`, `entity_id`)
11. `widget_layout_presets` (`id`, `name`, `is_active`, `created_at`, `updated_at`)
12. `widget_style_presets` (`id`, `name`, `config_json`, `is_builtin`)
13. `widget_instances` (`id`, `preset_id` FK, `widget_type`, `title`, `x`, `y`, `width`, `height`, `opacity`, `z_mode` [`always_on_top` | `desktop` | `normal`], `is_locked`, `is_visible`, `style_preset_id`, `settings_json`)
14. `settings` (`key` PK, `value_json`, `updated_at`)
15. *(Phase 10, pending scope)* `time_entries`, `inbox_items`

### How File Explorer Uses Single Source of Truth
- **Virtual Project Folders** are projected dynamically from `projects` + `tasks` + `subtasks` + `notes` + `entity_links` + `files`.
- No row is ever copied into a `project_folders` cache table. Renaming a task in My Tasks or completing it in a Desktop Widget immediately reflects inside the File Explorer Project Folder and Project Details.

---

## 6. Storage Architecture & Windows Native Integration *(Approved Product Constraints)*

### A. Independent Installation & Data Locations
1. **Installation Location:** Windows installer (NSIS/WiX) must allow choosing `C:`, `D:`, `E:`, or any custom directory.
2. **User-Selectable Data Location:** Independent from the install directory (defaulting to a user-chosen drive/folder rather than forcing `C:\Users\...\AppData`), organized into:
   - `Database/` — Local SQLite `.db` + WAL/SHM files
   - `Attachments/` — Task/general file attachments
   - `Project Files/` — Project resources & uploaded project icons/covers
   - `Notes Assets/` — Embedded note images & exported/attached note assets
   - `Widget Assets/` — Custom widget assets & presets
   - `Backups/` — Manual & scheduled workspace backups
   - `Cache/` — Rebuildable thumbnails/previews (kept off `C:` whenever possible)
   - `Exports/` — User-triggered `.md`, `.html`, `.pdf`, `.json` exports
3. **Unavoidable Windows System & Temporary Storage (Explicitly Documented):**
   - A tiny bootstrap pointer config (`storage-config.json` holding the active `dataRoot` path) and OS crash/update metadata in `%LOCALAPPDATA%` / `%APPDATA%`.
   - Windows Startup registry entry (`HKCU\Software\Microsoft\Windows\CurrentVersion\Run`) when `Start with Windows` is enabled.
   - Electron/WebView2 runtime GPU/shader & ephemeral OS temp files during execution (minimized by redirecting app `Cache/` to the user's selected Data Location where supported).
4. **Drive-Unavailable Safety Rule:** On startup, if the configured `dataRoot` drive/path is missing or unmounted (e.g., disconnected external/secondary drive), **never silently create an empty database**. Show a clear recovery dialog allowing the user to reconnect the drive, pick an existing data folder, or explicitly initialize a new workspace.
5. **Safe Data Directory Migration Flow:**
   1. Verify destination (exists, writable, sufficient free space).
   2. Copy database (using SQLite online backup / consistent snapshot) and all asset folders.
   3. Verify integrity (`PRAGMA integrity_check;` + file/hash counts).
   4. Atomically update `storage-config.json` to activate the new location.
   5. Preserve old data intact until the user confirms or cleans it up.

### B. Windows Desktop Widget Architecture (Performance-First Evaluation)
- **Constraint:** Creating an independent heavy `BrowserWindow` for every widget can multiply Chromium renderer memory/CPU overhead on moderate hardware (`4C/4T`, `13.9 GB` RAM).
- **Evaluation Plan (Required Before Finalizing Phase 9):**
  1. **Option 1 — Shared Widget Host:** A single lightweight transparent full-desktop/virtual-screen overlay host window (with `WS_EX_TRANSPARENT` / per-widget hit-test regions) OR a single shared renderer process group hosting multiple lightweight widget surfaces.
  2. **Option 2 — Pooled/Minimal Multi-Window:** Minimal `BrowserWindow` instances sharing one renderer process/session partition, with timers/polling paused when hidden or occluded.
  - **Mandatory Gate:** Benchmark idle CPU, RAM per widget, and `Win+D` / multi-monitor behavior before locking the final widget host design.

### C. Native OS Integrations
1. **System Tray & Background Keep-Alive:** Tray icon (`Logo.png`) keeps scheduled reminders, Focus Timer, and Desktop Widgets alive when the main window closes to tray (no unnecessary background processes).
2. **Start with Windows:** Cleanly managed Windows Startup entry.
3. **Desktop Widget Z-Order:** `Always on Top` + `Desktop Level` (`HWND_BOTTOM` / WorkerW pinning via `koffi` or `windows-rs`).
4. **System & Network Monitors:** Collected in Main Process at minimal intervals (`1s–2s`) **only** when those specific widgets are active and visible; paused automatically when hidden.
5. **Credentials & Secrets:** External API keys (e.g., optional YouTube Data API v3 or future external DB passwords) stored exclusively in Windows Credential Manager / Electron `safeStorage` (DPAPI encrypted), never in plaintext or Git.
