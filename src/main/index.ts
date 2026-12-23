import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  net,
  Notification,
  protocol,
  shell,
  Tray,
} from 'electron';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  IPC_CHANNELS,
  type AppInfo,
  type DatabaseHealthSummary,
  type SystemTelemetrySnapshot,
} from '../shared/ipc';
import {
  CalendarRepository,
  createDatabaseAdapter,
  ExplorerRepository,
  MetadataRepository,
  MigrationRunner,
  NoteRepository,
  ProjectRepository,
  ReminderRepository,
  TaskRepository,
  type DatabaseAdapter,
} from './db';
import { ensureProjectsSchema } from './db/migrations/ensure-projects-schema';
import { ensureNotesSchema } from './db/migrations/ensure-notes-schema';
import { ensureExplorerSchema } from './db/migrations/ensure-explorer-schema';
import { ensureCalendarSchema } from './db/migrations/ensure-calendar-schema';
import { ensureRemindersSchema } from './db/migrations/ensure-reminders-schema';
import { DesktopWidgetManager } from './widgets/widget-manager';
import type { DesktopWidgetInstance } from '../shared/settings';
import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type StorageBackupItem,
} from '../shared/settings';
import type {
  CreateCalendarEventInput,
  UpdateCalendarEventInput,
} from '../shared/calendar';
import type {
  CreateReminderInput,
  ReminderTargetType,
  UpdateReminderInput,
} from '../shared/reminders';
import type {
  CreateSubtaskInput,
  CreateTaskInput,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from '../shared/tasks';
import type {
  CreateMilestoneInput,
  CreateProjectInput,
  CreateProjectNoteInput,
  CreateResourceInput,
  UpdateMilestoneInput,
  UpdateProjectInput,
  UpdateProjectNoteInput,
} from '../shared/projects';
import type {
  CreateNoteAttachmentInput,
  CreateNoteFolderInput,
  CreateNoteInput,
  NoteExportFormat,
  UpdateNoteFolderInput,
  UpdateNoteInput,
} from '../shared/notes';
import type {
  CreateWorkspaceFolderInput,
  CreateWorkspaceTextFileInput,
  ImportWorkspaceFilesInput,
  UpdateWorkspaceFileInput,
  UpdateWorkspaceFolderInput,
  WorkspaceFileRecord,
} from '../shared/explorer';
import {
  resolveStorageConfig,
  type StorageConfig,
} from './storage/storage-config';

const isDev = process.argv.includes('--dev');
const DEV_SERVER_URL =
  process.env.VITE_DEV_SERVER_URL ?? (isDev ? 'http://localhost:5173' : undefined);
let mainWindow: BrowserWindow | null = null;
let appTray: Tray | null = null;
let isQuitting = false;
let cachedSettings: AppSettings = DEFAULT_APP_SETTINGS;
let dbAdapter: DatabaseAdapter | null = null;
let taskRepo: TaskRepository | null = null;
let projectRepo: ProjectRepository | null = null;
let noteRepo: NoteRepository | null = null;
let explorerRepo: ExplorerRepository | null = null;
let calendarRepo: CalendarRepository | null = null;
let reminderRepo: ReminderRepository | null = null;
let widgetManager: DesktopWidgetManager | null = null;
let activeStorageConfig: StorageConfig | null = null;

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'twh-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
  {
    scheme: 'twh-file',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
    },
  },
]);

function isAllowedNavigation(targetUrl: string): boolean {
  if (DEV_SERVER_URL && targetUrl.startsWith(DEV_SERVER_URL)) {
    return true;
  }
  return targetUrl.startsWith('file://');
}

function resolveWindowIcon() {
  const icoPath = path.join(app.getAppPath(), 'assets', 'icon.ico');
  const pngPath = path.join(app.getAppPath(), 'assets', 'icon-256.png');
  const fallbackPath = path.join(app.getAppPath(), 'Logo.png');
  const target = process.platform === 'win32' ? icoPath : pngPath;
  const img = nativeImage.createFromPath(target);
  if (!img.isEmpty()) return img;
  return nativeImage.createFromPath(fallbackPath);
}

function createMainWindow(): BrowserWindow {
  const appIcon = resolveWindowIcon();
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'TWH Desk',
    backgroundColor: '#080D1B',
    frame: false,
    show: false,
    autoHideMenuBar: true,
    icon: appIcon,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  win.once('ready-to-show', () => {
    if (!appIcon.isEmpty() && process.platform === 'win32') {
      win.setIcon(appIcon);
    }
    const launchedMinimized =
      process.argv.includes('--minimized') ||
      (cachedSettings.general.startWithWindows &&
        cachedSettings.general.launchMinimized);
    if (launchedMinimized) {
      if (cachedSettings.general.minimizeToTray) {
        ensureTray();
      } else {
        win.showInactive();
        win.minimize();
      }
    } else {
      win.show();
    }
  });

  win.on('close', (event) => {
    if (
      !isQuitting &&
      cachedSettings.general.minimizeToTray &&
      cachedSettings.general.closeBehaviour === 'Minimize to Tray'
    ) {
      event.preventDefault();
      win.hide();
      ensureTray();
    }
  });

  // Open safe external http(s) links in default browser while denying unexpected popup windows
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Prevent navigation to external origins
  win.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigation(url)) {
      event.preventDefault();
    }
  });

  // Route Windows mouse back/forward and media nav commands to renderer history
  win.on('app-command', (event, cmd) => {
    if (cmd === 'browser-backward') {
      event.preventDefault();
      win.webContents.send(IPC_CHANNELS.APP_NAV_COMMAND, 'back');
    } else if (cmd === 'browser-forward') {
      event.preventDefault();
      win.webContents.send(IPC_CHANNELS.APP_NAV_COMMAND, 'forward');
    }
  });

  // Enable Ctrl+R / Cmd+R / F5 hard refresh inside frameless Electron window
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const key = input.key.toLowerCase();
    if (
      key === 'f5' ||
      ((input.control || input.meta) && !input.alt && key === 'r')
    ) {
      event.preventDefault();
      win.webContents.reloadIgnoringCache();
    }
  });

  if (DEV_SERVER_URL) {
    void win.loadURL(DEV_SERVER_URL);
  } else {
    void win.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
  }

  win.on('closed', () => {
    mainWindow = null;
  });

  return win;
}

function ensureTray(): void {
  if (appTray) return;
  const icon = resolveWindowIcon();
  appTray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon);
  appTray.setToolTip('TWH Desk — Command Center');
  const menu = Menu.buildFromTemplate([
    {
      label: 'Open TWH Desk',
      click: () => {
        if (mainWindow) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Exit TWH Desk',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  appTray.setContextMenu(menu);
  appTray.on('double-click', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

const SETTINGS_KEY = 'app.settings.v1';
const PIN_KEY = 'app.security.pin.v1';
const APP_VERSION_KEY = 'app.version.v1';

function mergeSettings(raw: string | null): AppSettings {
  const defaultNotesLoc = activeStorageConfig
    ? path.join(activeStorageConfig.dataRoot, 'Notes Assets')
    : '';
  if (!raw) {
    return {
      ...DEFAULT_APP_SETTINGS,
      notes: {
        ...DEFAULT_APP_SETTINGS.notes,
        storageLocation: defaultNotesLoc,
      },
    };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      general: { ...DEFAULT_APP_SETTINGS.general, ...parsed.general },
      appearance: { ...DEFAULT_APP_SETTINGS.appearance, ...parsed.appearance },
      dashboard: {
        ...DEFAULT_APP_SETTINGS.dashboard,
        ...parsed.dashboard,
        bannerPresets:
          parsed.dashboard?.bannerPresets ??
          DEFAULT_APP_SETTINGS.dashboard.bannerPresets,
        sectionImages:
          parsed.dashboard?.sectionImages ??
          DEFAULT_APP_SETTINGS.dashboard.sectionImages,
        sectionOrder:
          parsed.dashboard?.sectionOrder ??
          DEFAULT_APP_SETTINGS.dashboard.sectionOrder,
      },
      tasks: { ...DEFAULT_APP_SETTINGS.tasks, ...parsed.tasks },
      projects: { ...DEFAULT_APP_SETTINGS.projects, ...parsed.projects },
      notes: {
        ...DEFAULT_APP_SETTINGS.notes,
        ...parsed.notes,
        storageLocation: parsed.notes?.storageLocation || defaultNotesLoc,
      },
      calendar: {
        ...DEFAULT_APP_SETTINGS.calendar,
        ...parsed.calendar,
        workingDays:
          parsed.calendar?.workingDays ??
          DEFAULT_APP_SETTINGS.calendar.workingDays,
      },
      notifications: {
        ...DEFAULT_APP_SETTINGS.notifications,
        ...parsed.notifications,
        history:
          parsed.notifications?.history ??
          DEFAULT_APP_SETTINGS.notifications.history,
      },
      widgets: {
        ...DEFAULT_APP_SETTINGS.widgets,
        ...parsed.widgets,
        global: {
          ...DEFAULT_APP_SETTINGS.widgets.global,
          ...parsed.widgets?.global,
        },
        savedLayouts: {
          ...DEFAULT_APP_SETTINGS.widgets.savedLayouts,
          ...parsed.widgets?.savedLayouts,
        },
      },
      storage: { ...DEFAULT_APP_SETTINGS.storage, ...parsed.storage },
      privacy: { ...DEFAULT_APP_SETTINGS.privacy, ...parsed.privacy },
      integrations: {
        ...DEFAULT_APP_SETTINGS.integrations,
        ...parsed.integrations,
        services:
          parsed.integrations?.services ??
          DEFAULT_APP_SETTINGS.integrations.services,
      },
    };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

function applyOsSettings(s: AppSettings): void {
  try {
    if (process.platform === 'win32' || process.platform === 'darwin') {
      app.setLoginItemSettings({
        openAtLogin: s.general.startWithWindows,
        path: app.isPackaged ? process.execPath : undefined,
        args: s.general.launchMinimized ? ['--minimized'] : [],
      });
    }
  } catch {
    // Ignore in unpackaged dev mode if OS rejects login item registration
  }
  if (s.appearance.theme === 'dark') {
    nativeTheme.themeSource = 'dark';
  } else if (s.appearance.theme === 'light') {
    nativeTheme.themeSource = 'light';
  } else {
    nativeTheme.themeSource = 'system';
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.APP_GET_INFO, (): AppInfo => ({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform,
    arch: process.arch,
    electronVersion: process.versions.electron,
    nodeVersion: process.versions.node,
    chromiumVersion: process.versions.chrome,
  }));

  ipcMain.handle(
    IPC_CHANNELS.DB_GET_HEALTH,
    async (): Promise<DatabaseHealthSummary> => {
      if (!dbAdapter || !activeStorageConfig) {
        throw new Error('Database adapter is not initialized.');
      }
      const health = await dbAdapter.healthCheck();
      return {
        ok: health.ok,
        dialect: health.dialect,
        journalMode: health.journalMode,
        foreignKeys: health.foreignKeys,
        integrityOk: health.integrityOk,
        schemaVersion: health.schemaVersion,
        dataRoot: activeStorageConfig.dataRoot,
      };
    }
  );

  ipcMain.handle(IPC_CHANNELS.WINDOW_MINIMIZE, () => {
    mainWindow?.minimize();
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_TOGGLE_MAXIMIZE, () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
    return mainWindow.isMaximized();
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_CLOSE, () => {
    if (
      cachedSettings.general.minimizeToTray &&
      cachedSettings.general.closeBehaviour === 'Minimize to Tray'
    ) {
      mainWindow?.hide();
      ensureTray();
    } else {
      isQuitting = true;
      mainWindow?.close();
    }
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_IS_MAXIMIZED, () => {
    return mainWindow?.isMaximized() ?? false;
  });

  const broadcastDataChanged = (): void => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        win.webContents.send(IPC_CHANNELS.APP_DATA_CHANGED);
      }
    }
  };

  const requireTaskRepo = (): TaskRepository => {
    if (!taskRepo) throw new Error('Task repository is not initialized.');
    return taskRepo;
  };

  ipcMain.handle(IPC_CHANNELS.TASKS_LIST, () => requireTaskRepo().list());
  ipcMain.handle(IPC_CHANNELS.TASKS_GET, (_e, id: string) =>
    requireTaskRepo().getById(id)
  );
  ipcMain.handle(IPC_CHANNELS.TASKS_CREATE, async (_e, input: CreateTaskInput) => {
    const res = await requireTaskRepo().create(input);
    broadcastDataChanged();
    return res;
  });
  ipcMain.handle(
    IPC_CHANNELS.TASKS_UPDATE,
    async (_e, id: string, input: UpdateTaskInput) => {
      const res = await requireTaskRepo().update(id, input);
      if (input.status !== undefined) {
        await reminderRepo?.syncTargetCompleted(
          'task',
          id,
          res.status === 'completed'
        );
      }
      broadcastDataChanged();
      return res;
    }
  );
  ipcMain.handle(IPC_CHANNELS.TASKS_COMPLETE, async (_e, id: string) => {
    const res = await requireTaskRepo().completeTask(id);
    await reminderRepo?.syncTargetCompleted('task', id, true);
    broadcastDataChanged();
    return res;
  });
  ipcMain.handle(IPC_CHANNELS.TASKS_REOPEN, async (_e, id: string) => {
    const res = await requireTaskRepo().reopenTask(id);
    await reminderRepo?.syncTargetCompleted('task', id, false);
    broadcastDataChanged();
    return res;
  });
  ipcMain.handle(IPC_CHANNELS.TASKS_DELETE, async (_e, id: string) => {
    const res = await requireTaskRepo().delete(id);
    await reminderRepo?.deleteByTarget('task', id);
    broadcastDataChanged();
    return res;
  });
  ipcMain.handle(
    IPC_CHANNELS.SUBTASKS_CREATE,
    async (_e, input: CreateSubtaskInput) => {
      const res = await requireTaskRepo().addSubtask(input);
      broadcastDataChanged();
      return res;
    }
  );
  ipcMain.handle(IPC_CHANNELS.SUBTASKS_TOGGLE, async (_e, id: string) => {
    const res = await requireTaskRepo().toggleSubtask(id);
    await reminderRepo?.syncTargetCompleted('subtask', id, res.isCompleted);
    broadcastDataChanged();
    return res;
  });
  ipcMain.handle(
    IPC_CHANNELS.SUBTASKS_UPDATE,
    async (_e, id: string, input: UpdateSubtaskInput) => {
      const res = await requireTaskRepo().updateSubtask(id, input);
      if (input.isCompleted !== undefined) {
        await reminderRepo?.syncTargetCompleted('subtask', id, res.isCompleted);
      }
      broadcastDataChanged();
      return res;
    }
  );
  ipcMain.handle(IPC_CHANNELS.SUBTASKS_DELETE, async (_e, id: string) => {
    const res = await requireTaskRepo().deleteSubtask(id);
    await reminderRepo?.deleteByTarget('subtask', id);
    broadcastDataChanged();
    return res;
  });

  const requireProjectRepo = (): ProjectRepository => {
    if (!projectRepo) {
      throw new Error('ProjectRepository is not initialized.');
    }
    return projectRepo;
  };

  ipcMain.handle(IPC_CHANNELS.PROJECTS_LIST, () =>
    requireProjectRepo().list()
  );
  ipcMain.handle(IPC_CHANNELS.PROJECTS_GET, (_e, id: string) =>
    requireProjectRepo().getById(id)
  );
  ipcMain.handle(
    IPC_CHANNELS.PROJECTS_CREATE,
    async (_e, input: CreateProjectInput) => {
      const res = await requireProjectRepo().create(input);
      broadcastDataChanged();
      return res;
    }
  );
  ipcMain.handle(
    IPC_CHANNELS.PROJECTS_UPDATE,
    async (_e, id: string, input: UpdateProjectInput) => {
      const res = await requireProjectRepo().update(id, input);
      if (input.status !== undefined) {
        await reminderRepo?.syncTargetCompleted(
          'project',
          id,
          res.status === 'completed' || res.status === 'archived'
        );
      }
      broadcastDataChanged();
      return res;
    }
  );
  ipcMain.handle(IPC_CHANNELS.PROJECTS_DELETE, async (_e, id: string) => {
    const res = await requireProjectRepo().delete(id);
    await reminderRepo?.deleteByTarget('project', id);
    broadcastDataChanged();
    return res;
  });

  ipcMain.handle(IPC_CHANNELS.PROJECTS_PICK_IMAGE, async () => {
    if (!activeStorageConfig) return null;
    const res = await dialog.showOpenDialog(mainWindow ?? undefined!, {
      title: 'Select Project Image',
      properties: ['openFile'],
      filters: [
        {
          name: 'Images',
          extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg'],
        },
      ],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const srcPath = res.filePaths[0];
    const ext = path.extname(srcPath).toLowerCase() || '.png';
    const assetsDir = path.join(path.join(activeStorageConfig.dataRoot, 'Project Files'), 'assets');
    await fs.mkdir(assetsDir, { recursive: true });
    const filename = `${crypto.randomUUID()}${ext}`;
    await fs.copyFile(srcPath, path.join(assetsDir, filename));
    return `twh-media://assets/${filename}`;
  });

  ipcMain.handle(
    IPC_CHANNELS.PROJECTS_SAVE_CROPPED_IMAGE,
    async (_e, dataUrl: string) => {
      if (!activeStorageConfig) {
        throw new Error('Storage is not initialized.');
      }
      const match = /^data:image\/(png|jpeg|webp);base64,(.+)$/i.exec(dataUrl);
      if (!match) {
        throw new Error('Invalid cropped image payload.');
      }
      const ext =
        match[1].toLowerCase() === 'jpeg'
          ? '.jpg'
          : `.${match[1].toLowerCase()}`;
      const buffer = Buffer.from(match[2], 'base64');
      const assetsDir = path.join(
        activeStorageConfig.dataRoot,
        'Project Files',
        'assets'
      );
      await fs.mkdir(assetsDir, { recursive: true });
      const filename = `${crypto.randomUUID()}${ext}`;
      await fs.writeFile(path.join(assetsDir, filename), buffer);
      return `twh-media://assets/${filename}`;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.PROJECTS_LOAD_IMAGE_DATA,
    async (_e, imageSrc: string) => {
      const src = imageSrc.trim();
      if (src.startsWith('data:')) return src;

      if (src.startsWith('twh-media://assets/')) {
        if (!activeStorageConfig) {
          throw new Error('Storage is not initialized.');
        }
        const fileName = path.basename(decodeURIComponent(new URL(src).pathname));
        const assetsDir = path.join(
          activeStorageConfig.dataRoot,
          'Project Files',
          'assets'
        );
        const resolved = path.resolve(assetsDir, fileName);
        if (!resolved.startsWith(path.resolve(assetsDir))) {
          throw new Error('Invalid asset path.');
        }
        const bytes = await fs.readFile(resolved);
        const ext = path.extname(resolved).toLowerCase();
        const mime =
          ext === '.jpg' || ext === '.jpeg'
            ? 'image/jpeg'
            : ext === '.webp'
            ? 'image/webp'
            : ext === '.svg'
            ? 'image/svg+xml'
            : 'image/png';
        return `data:${mime};base64,${bytes.toString('base64')}`;
      }

      if (/^https?:\/\//i.test(src)) {
        const res = await net.fetch(src);
        if (!res.ok) {
          throw new Error(`Failed to fetch image (${res.status}).`);
        }
        const contentType = res.headers.get('content-type') || 'image/png';
        const arrayBuf = await res.arrayBuffer();
        if (arrayBuf.byteLength > 10 * 1024 * 1024) {
          throw new Error('Image exceeds 10 MB limit.');
        }
        const b64 = Buffer.from(arrayBuf).toString('base64');
        return `data:${contentType.split(';')[0]};base64,${b64}`;
      }

      throw new Error('Unsupported image source.');
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.MILESTONES_CREATE,
    async (_e, input: CreateMilestoneInput) => {
      const res = await requireProjectRepo().addMilestone(input);
      broadcastDataChanged();
      return res;
    }
  );
  ipcMain.handle(IPC_CHANNELS.MILESTONES_TOGGLE, async (_e, id: string) => {
    const res = await requireProjectRepo().toggleMilestone(id);
    broadcastDataChanged();
    return res;
  });
  ipcMain.handle(
    IPC_CHANNELS.MILESTONES_UPDATE,
    async (_e, id: string, input: UpdateMilestoneInput) => {
      const res = await requireProjectRepo().updateMilestone(id, input);
      broadcastDataChanged();
      return res;
    }
  );
  ipcMain.handle(IPC_CHANNELS.MILESTONES_DELETE, async (_e, id: string) => {
    const res = await requireProjectRepo().deleteMilestone(id);
    broadcastDataChanged();
    return res;
  });

  ipcMain.handle(
    IPC_CHANNELS.RESOURCES_CREATE,
    (_e, input: CreateResourceInput) => requireProjectRepo().addResource(input)
  );
  ipcMain.handle(IPC_CHANNELS.RESOURCES_DELETE, (_e, id: string) =>
    requireProjectRepo().deleteResource(id)
  );
  ipcMain.handle(IPC_CHANNELS.RESOURCES_PICK_FILE, async () => {
    const res = await dialog.showOpenDialog(mainWindow ?? undefined!, {
      title: 'Attach Project Resource',
      properties: ['openFile'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const filePath = res.filePaths[0];
    return {
      title: path.basename(filePath),
      pathOrUrl: filePath,
    };
  });
  ipcMain.handle(
    IPC_CHANNELS.RESOURCES_OPEN_PATH,
    async (_e, pathOrUrl: string) => {
      const trimmed = pathOrUrl.trim();
      if (!trimmed) return;
      if (/^https?:\/\//i.test(trimmed)) {
        await shell.openExternal(trimmed);
      } else {
        await shell.openPath(trimmed);
      }
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.PROJECT_NOTES_CREATE,
    (_e, input: CreateProjectNoteInput) =>
      requireProjectRepo().addNote(input)
  );
  ipcMain.handle(
    IPC_CHANNELS.PROJECT_NOTES_UPDATE,
    (_e, id: string, input: UpdateProjectNoteInput) =>
      requireProjectRepo().updateNote(id, input)
  );
  ipcMain.handle(IPC_CHANNELS.PROJECT_NOTES_DELETE, (_e, id: string) =>
    requireProjectRepo().deleteNote(id)
  );

  const requireNoteRepo = (): NoteRepository => {
    if (!noteRepo) {
      throw new Error('NoteRepository is not initialized.');
    }
    return noteRepo;
  };

  ipcMain.handle(IPC_CHANNELS.NOTES_LIST, () => requireNoteRepo().list());
  ipcMain.handle(IPC_CHANNELS.NOTES_GET, (_e, id: string) =>
    requireNoteRepo().getById(id)
  );
  ipcMain.handle(IPC_CHANNELS.NOTES_CREATE, async (_e, input: CreateNoteInput) => {
    const res = await requireNoteRepo().create(input);
    broadcastDataChanged();
    return res;
  });
  ipcMain.handle(
    IPC_CHANNELS.NOTES_UPDATE,
    async (_e, id: string, input: UpdateNoteInput) => {
      const res = await requireNoteRepo().update(id, input);
      broadcastDataChanged();
      return res;
    }
  );
  ipcMain.handle(IPC_CHANNELS.NOTES_DELETE, async (_e, id: string) => {
    const res = await requireNoteRepo().delete(id);
    await reminderRepo?.deleteByTarget('note', id);
    broadcastDataChanged();
    return res;
  });
  ipcMain.handle(IPC_CHANNELS.NOTE_FOLDERS_LIST, () =>
    requireNoteRepo().listFolders()
  );
  ipcMain.handle(
    IPC_CHANNELS.NOTE_FOLDERS_CREATE,
    (_e, input: CreateNoteFolderInput) => requireNoteRepo().createFolder(input)
  );
  ipcMain.handle(
    IPC_CHANNELS.NOTE_FOLDERS_UPDATE,
    (_e, id: string, input: UpdateNoteFolderInput) =>
      requireNoteRepo().updateFolder(id, input)
  );
  ipcMain.handle(IPC_CHANNELS.NOTE_FOLDERS_DELETE, (_e, id: string) =>
    requireNoteRepo().deleteFolder(id)
  );

  ipcMain.handle(IPC_CHANNELS.NOTE_ATTACHMENTS_PICK, async () => {
    if (!activeStorageConfig) return null;
    const res = await dialog.showOpenDialog(mainWindow ?? undefined!, {
      title: 'Attach File to Note',
      properties: ['openFile'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const srcPath = res.filePaths[0];
    const baseName = path.basename(srcPath);
    const notesAssetsDir = path.join(activeStorageConfig.dataRoot, 'Notes Assets');
    await fs.mkdir(notesAssetsDir, { recursive: true });
    const destName = `${crypto.randomUUID()}-${baseName}`;
    const destPath = path.join(notesAssetsDir, destName);
    await fs.copyFile(srcPath, destPath);
    const stat = await fs.stat(destPath);
    return {
      title: baseName,
      filePath: destPath,
      mimeType: path.extname(baseName).toLowerCase(),
      sizeBytes: stat.size,
    };
  });

  ipcMain.handle(
    IPC_CHANNELS.NOTE_ATTACHMENTS_CREATE,
    (_e, input: CreateNoteAttachmentInput) =>
      requireNoteRepo().addAttachment(input)
  );
  ipcMain.handle(IPC_CHANNELS.NOTE_ATTACHMENTS_DELETE, (_e, id: string) =>
    requireNoteRepo().deleteAttachment(id)
  );

  ipcMain.handle(
    IPC_CHANNELS.NOTES_EXPORT,
    async (
      _e,
      input: {
        title: string;
        content: string;
        htmlBody: string;
        format: NoteExportFormat;
      }
    ) => {
      const safeTitle = (input.title || 'note')
        .replace(/[<>:"/\\|?*]+/g, '-')
        .trim();
      const res = await dialog.showSaveDialog(mainWindow ?? undefined!, {
        title: `Export Note (${input.format.toUpperCase()})`,
        defaultPath: `${safeTitle}.${input.format}`,
        filters: [
          {
            name: input.format.toUpperCase(),
            extensions: [input.format],
          },
        ],
      });
      if (res.canceled || !res.filePath) return null;

      if (input.format === 'md') {
        await fs.writeFile(
          res.filePath,
          `# ${input.title}\n\n${input.content}`,
          'utf8'
        );
      } else if (input.format === 'txt') {
        const plain = `${input.title}\n${'='.repeat(input.title.length)}\n\n${input.content
          .replace(/^#{1,6}\s+/gm, '')
          .replace(/```[\s\S]*?```/g, (m) => m.replace(/```\w*\n?/g, ''))}`;
        await fs.writeFile(res.filePath, plain, 'utf8');
      } else {
        const fullHtml = `<!doctype html><html><head><meta charset="utf-8"><title>${input.title}</title><style>body{font-family:Segoe UI,sans-serif;max-width:800px;margin:40px auto;padding:0 24px;color:#111827;line-height:1.6}pre{background:#0f172a;color:#e2e8f0;padding:14px;border-radius:8px;overflow:auto}code{font-family:Consolas,monospace}</style></head><body><h1>${input.title}</h1>${input.htmlBody}</body></html>`;
        if (input.format === 'html') {
          await fs.writeFile(res.filePath, fullHtml, 'utf8');
        } else {
          const pdfWin = new BrowserWindow({ show: false });
          try {
            await pdfWin.loadURL(
              `data:text/html;charset=utf-8,${encodeURIComponent(fullHtml)}`
            );
            const pdfData = await pdfWin.webContents.printToPDF({
              printBackground: true,
            });
            await fs.writeFile(res.filePath, pdfData);
          } finally {
            pdfWin.destroy();
          }
        }
      }
      return res.filePath;
    }
  );

  const requireExplorerRepo = (): ExplorerRepository => {
    if (!explorerRepo) {
      throw new Error('ExplorerRepository is not initialized.');
    }
    return explorerRepo;
  };

  ipcMain.handle(IPC_CHANNELS.EXPLORER_LIST, () =>
    requireExplorerRepo().list()
  );
  ipcMain.handle(
    IPC_CHANNELS.EXPLORER_CREATE_FOLDER,
    async (_e, input: CreateWorkspaceFolderInput) => {
      const res = await requireExplorerRepo().createFolder(input);
      broadcastDataChanged();
      return res;
    }
  );
  ipcMain.handle(
    IPC_CHANNELS.EXPLORER_UPDATE_FOLDER,
    async (_e, id: string, input: UpdateWorkspaceFolderInput) => {
      const res = await requireExplorerRepo().updateFolder(id, input);
      broadcastDataChanged();
      return res;
    }
  );
  ipcMain.handle(IPC_CHANNELS.EXPLORER_DELETE_FOLDER, async (_e, id: string) => {
    const res = await requireExplorerRepo().deleteFolder(id);
    broadcastDataChanged();
    return res;
  });

  ipcMain.handle(
    IPC_CHANNELS.EXPLORER_IMPORT_FILES,
    async (_e, input: ImportWorkspaceFilesInput) => {
      if (!activeStorageConfig) {
        throw new Error('Storage is not initialized.');
      }
      let paths = input.filePaths ?? [];
      if (paths.length === 0) {
        const res = await dialog.showOpenDialog(mainWindow ?? undefined!, {
          title:
            input.mode === 'link'
              ? 'Link Files / Videos from PC'
              : 'Copy Files into Workspace',
          properties: ['openFile', 'multiSelections'],
        });
        if (res.canceled || res.filePaths.length === 0) return [];
        paths = res.filePaths;
      }

      const workspaceDir = path.join(
        activeStorageConfig.dataRoot,
        'Project Files',
        'workspace'
      );
      if (input.mode === 'copy') {
        await fs.mkdir(workspaceDir, { recursive: true });
      }

      const created: WorkspaceFileRecord[] = [];
      for (const srcPath of paths) {
        const stat = await fs.stat(srcPath);
        if (!stat.isFile()) continue;
        const baseName = path.basename(srcPath);
        const ext = path.extname(baseName).toLowerCase();
        let finalPath = srcPath;
        if (input.mode === 'copy') {
          const destName = `${crypto.randomUUID()}-${baseName}`;
          finalPath = path.join(workspaceDir, destName);
          await fs.copyFile(srcPath, finalPath);
        }
        const rec = await requireExplorerRepo().addFile({
          folderId: input.folderId ?? null,
          projectId: input.projectId ?? null,
          name: baseName,
          filePath: finalPath,
          storageMode: input.mode === 'link' ? 'linked' : 'copied',
          extension: ext,
          sizeBytes: stat.size,
        });
        created.push(rec);
      }
      return created;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.EXPLORER_CREATE_TEXT_FILE,
    async (_e, input: CreateWorkspaceTextFileInput) => {
      if (!activeStorageConfig) {
        throw new Error('Storage is not initialized.');
      }
      const rawName = input.name.trim() || 'untitled.md';
      const safeName = rawName.includes('.') ? rawName : `${rawName}.md`;
      const workspaceDir = path.join(
        activeStorageConfig.dataRoot,
        'Project Files',
        'workspace'
      );
      await fs.mkdir(workspaceDir, { recursive: true });
      const destPath = path.join(workspaceDir, `${crypto.randomUUID()}-${safeName}`);
      const content = input.content ?? '';
      await fs.writeFile(destPath, content, 'utf8');
      const stat = await fs.stat(destPath);
      return requireExplorerRepo().addFile({
        folderId: input.folderId ?? null,
        projectId: input.projectId ?? null,
        name: safeName,
        filePath: destPath,
        storageMode: 'copied',
        extension: path.extname(safeName).toLowerCase(),
        sizeBytes: stat.size,
      });
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.EXPLORER_UPDATE_FILE,
    async (_e, id: string, input: UpdateWorkspaceFileInput) => {
      const res = await requireExplorerRepo().updateFile(id, input);
      broadcastDataChanged();
      return res;
    }
  );
  ipcMain.handle(IPC_CHANNELS.EXPLORER_DELETE_FILE, async (_e, id: string) => {
    const res = await requireExplorerRepo().deleteFile(id);
    broadcastDataChanged();
    return res;
  });
  ipcMain.handle(IPC_CHANNELS.EXPLORER_REVEAL_FILE, (_e, filePath: string) => {
    shell.showItemInFolder(filePath);
  });
  ipcMain.handle(
    IPC_CHANNELS.EXPLORER_READ_TEXT,
    async (_e, filePath: string) => {
      const handle = await fs.open(filePath, 'r');
      try {
        const buf = Buffer.alloc(32768);
        const { bytesRead } = await handle.read(buf, 0, 32768, 0);
        return buf.subarray(0, bytesRead).toString('utf8');
      } finally {
        await handle.close();
      }
    }
  );
  ipcMain.handle(
    IPC_CHANNELS.EXPLORER_WRITE_TEXT,
    async (_e, filePath: string, content: string) => {
      await fs.writeFile(filePath, content, 'utf8');
    }
  );

  const requireCalendarRepo = (): CalendarRepository => {
    if (!calendarRepo) {
      throw new Error('CalendarRepository is not initialized.');
    }
    return calendarRepo;
  };

  ipcMain.handle(IPC_CHANNELS.CALENDAR_LIST, () =>
    requireCalendarRepo().listEvents()
  );
  ipcMain.handle(
    IPC_CHANNELS.CALENDAR_CREATE,
    async (_e, input: CreateCalendarEventInput) => {
      const res = await requireCalendarRepo().createEvent(input);
      broadcastDataChanged();
      return res;
    }
  );
  ipcMain.handle(
    IPC_CHANNELS.CALENDAR_UPDATE,
    async (_e, id: string, input: UpdateCalendarEventInput) => {
      const res = await requireCalendarRepo().updateEvent(id, input);
      broadcastDataChanged();
      return res;
    }
  );
  ipcMain.handle(IPC_CHANNELS.CALENDAR_DELETE, async (_e, id: string) => {
    const res = await requireCalendarRepo().deleteEvent(id);
    broadcastDataChanged();
    return res;
  });

  // Scheduled Notification Reminders (v1.1.0)
  const requireReminderRepo = (): ReminderRepository => {
    if (!reminderRepo) {
      throw new Error('ReminderRepository is not initialized.');
    }
    return reminderRepo;
  };

  ipcMain.handle(IPC_CHANNELS.REMINDERS_LIST, () =>
    requireReminderRepo().list()
  );
  ipcMain.handle(
    IPC_CHANNELS.REMINDERS_LIST_BY_TARGET,
    (_e, targetType: ReminderTargetType, targetId: string) =>
      requireReminderRepo().listByTarget(targetType, targetId)
  );
  ipcMain.handle(
    IPC_CHANNELS.REMINDERS_CREATE,
    async (_e, input: CreateReminderInput) => {
      const res = await requireReminderRepo().create(input);
      broadcastDataChanged();
      return res;
    }
  );
  ipcMain.handle(
    IPC_CHANNELS.REMINDERS_UPDATE,
    async (_e, id: string, input: UpdateReminderInput) => {
      const res = await requireReminderRepo().update(id, input);
      broadcastDataChanged();
      return res;
    }
  );
  ipcMain.handle(IPC_CHANNELS.REMINDERS_DELETE, async (_e, id: string) => {
    const res = await requireReminderRepo().delete(id);
    broadcastDataChanged();
    return res;
  });
  ipcMain.handle(IPC_CHANNELS.REMINDERS_RECORD_FIRED, async (_e, id: string) => {
    const res = await requireReminderRepo().recordFired(id);
    broadcastDataChanged();
    return res;
  });

  // Settings & Storage Management (Phase 8)
  const getDirStats = async (
    dirPath: string
  ): Promise<{ bytes: number; count: number }> => {
    try {
      const entries = await fs.readdir(dirPath, { withFileTypes: true });
      let bytes = 0;
      let count = 0;
      for (const entry of entries) {
        const full = path.join(dirPath, entry.name);
        if (entry.isDirectory()) {
          const sub = await getDirStats(full);
          bytes += sub.bytes;
          count += sub.count;
        } else if (entry.isFile()) {
          const st = await fs.stat(full).catch(() => null);
          if (st) {
            bytes += st.size;
            count += 1;
          }
        }
      }
      return { bytes, count };
    } catch {
      return { bytes: 0, count: 0 };
    }
  };

  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, async () => {
    if (!dbAdapter) return DEFAULT_APP_SETTINGS;
    const meta = new MetadataRepository(dbAdapter);
    const [rec, pinRec] = await Promise.all([
      meta.get(SETTINGS_KEY),
      meta.get(PIN_KEY),
    ]);
    const merged = mergeSettings(rec?.value ?? null);
    merged.privacy.pinConfigured = Boolean(pinRec?.value);
    if (!merged.privacy.pinConfigured) {
      merged.privacy.appLockEnabled = false;
    }
    cachedSettings = merged;
    return merged;
  });

  ipcMain.handle(
    IPC_CHANNELS.SETTINGS_SAVE,
    async (_e, next: AppSettings) => {
      if (!dbAdapter) throw new Error('Database is not initialized.');
      const meta = new MetadataRepository(dbAdapter);
      const pinRec = await meta.get(PIN_KEY);
      const merged = mergeSettings(JSON.stringify(next));
      merged.privacy.pinConfigured = Boolean(pinRec?.value);
      if (!merged.privacy.pinConfigured) {
        merged.privacy.appLockEnabled = false;
      }
      await meta.set(SETTINGS_KEY, JSON.stringify(merged));
      cachedSettings = merged;
      applyOsSettings(merged);
      return merged;
    }
  );

  ipcMain.handle(IPC_CHANNELS.SETTINGS_RESET, async () => {
    if (!dbAdapter) return DEFAULT_APP_SETTINGS;
    const meta = new MetadataRepository(dbAdapter);
    const pinRec = await meta.get(PIN_KEY);
    const reset = mergeSettings(null);
    reset.privacy.pinConfigured = Boolean(pinRec?.value);
    await meta.set(SETTINGS_KEY, JSON.stringify(reset));
    cachedSettings = reset;
    applyOsSettings(reset);
    return reset;
  });

  ipcMain.handle(IPC_CHANNELS.STORAGE_GET_STATS, async () => {
    if (!activeStorageConfig || !dbAdapter) {
      throw new Error('Storage or database unavailable.');
    }
    const backupsDir = path.join(activeStorageConfig.dataRoot, 'Backups');
    const notesAssetsDir = path.join(activeStorageConfig.dataRoot, 'Notes Assets');
    const projectAssetsDir = path.join(
      activeStorageConfig.dataRoot,
      'Project Files',
      'assets'
    );
    const cacheDir = path.join(app.getPath('userData'), 'Cache');

    const [health, dbStat, backupEntries, notesStats, projStats, cacheStats] =
      await Promise.all([
        dbAdapter.healthCheck(),
        fs.stat(activeStorageConfig.databaseFile).catch(() => null),
        fs.readdir(backupsDir).catch(() => []),
        getDirStats(notesAssetsDir),
        getDirStats(projectAssetsDir),
        getDirStats(cacheDir),
      ]);

    const dbBackups = backupEntries.filter((f) => f.endsWith('.db'));
    let backupsBytes = 0;
    for (const f of dbBackups) {
      const st = await fs.stat(path.join(backupsDir, f)).catch(() => null);
      if (st) backupsBytes += st.size;
    }

    return {
      dataRoot: activeStorageConfig.dataRoot,
      databaseFile: activeStorageConfig.databaseFile,
      databaseBytes: dbStat?.size ?? 0,
      attachmentsBytes: notesStats.bytes + projStats.bytes,
      attachmentsCount: notesStats.count + projStats.count,
      backupsDir,
      backupsCount: dbBackups.length,
      backupsBytes,
      cacheBytes: cacheStats.bytes,
      schemaVersion: health.schemaVersion,
      journalMode: health.journalMode,
      integrityOk: health.integrityOk,
    };
  });

  ipcMain.handle(IPC_CHANNELS.STORAGE_CREATE_BACKUP, async () => {
    if (!activeStorageConfig || !dbAdapter) throw new Error('Storage unavailable.');
    await dbAdapter.exec('PRAGMA wal_checkpoint(TRUNCATE);').catch(() => undefined);
    const backupsDir = path.join(activeStorageConfig.dataRoot, 'Backups');
    await fs.mkdir(backupsDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const dest = path.join(backupsDir, `twh-desk-backup-${stamp}.db`);
    await fs.copyFile(activeStorageConfig.databaseFile, dest);
    return dest;
  });

  ipcMain.handle(
    IPC_CHANNELS.STORAGE_LIST_BACKUPS,
    async (): Promise<StorageBackupItem[]> => {
      if (!activeStorageConfig) return [];
      const backupsDir = path.join(activeStorageConfig.dataRoot, 'Backups');
      const entries = await fs.readdir(backupsDir).catch(() => []);
      const items: StorageBackupItem[] = [];
      for (const name of entries) {
        if (!name.endsWith('.db')) continue;
        const full = path.join(backupsDir, name);
        const st = await fs.stat(full).catch(() => null);
        if (!st) continue;
        items.push({
          name,
          filePath: full,
          sizeBytes: st.size,
          createdAt: st.mtime.toISOString(),
        });
      }
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return items;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.STORAGE_RESTORE_BACKUP,
    async (_e, filePath: string) => {
      if (!activeStorageConfig || !dbAdapter) {
        throw new Error('Storage or database unavailable.');
      }
      const backupsDir = path.resolve(activeStorageConfig.dataRoot, 'Backups');
      const resolved = path.resolve(filePath);
      if (!resolved.startsWith(backupsDir) || !resolved.endsWith('.db')) {
        throw new Error('Invalid backup file path.');
      }
      await fs.access(resolved);
      const oldAdapter = dbAdapter;
      dbAdapter = null;
      await oldAdapter.close();
      await fs.rm(`${activeStorageConfig.databaseFile}-wal`, { force: true }).catch(() => undefined);
      await fs.rm(`${activeStorageConfig.databaseFile}-shm`, { force: true }).catch(() => undefined);
      await fs.copyFile(resolved, activeStorageConfig.databaseFile);

      const newAdapter = createDatabaseAdapter({
        dialect: 'sqlite',
        filePath: activeStorageConfig.databaseFile,
      });
      await newAdapter.initialize();
      const runner = new MigrationRunner(newAdapter);
      await runner.run();
      await ensureProjectsSchema(newAdapter);
      await ensureNotesSchema(newAdapter);
      await ensureExplorerSchema(newAdapter);
      await ensureCalendarSchema(newAdapter);
      await ensureRemindersSchema(newAdapter);

      dbAdapter = newAdapter;
      taskRepo = new TaskRepository(newAdapter);
      projectRepo = new ProjectRepository(newAdapter);
      noteRepo = new NoteRepository(newAdapter);
      explorerRepo = new ExplorerRepository(newAdapter);
      calendarRepo = new CalendarRepository(newAdapter);
      reminderRepo = new ReminderRepository(newAdapter);

      const meta = new MetadataRepository(newAdapter);
      const [rec, pinRec] = await Promise.all([
        meta.get(SETTINGS_KEY),
        meta.get(PIN_KEY),
      ]);
      const reloaded = mergeSettings(rec?.value ?? null);
      reloaded.privacy.pinConfigured = Boolean(pinRec?.value);
      if (!reloaded.privacy.pinConfigured) {
        reloaded.privacy.appLockEnabled = false;
      }
      cachedSettings = reloaded;
      applyOsSettings(reloaded);
      broadcastDataChanged();

      return {
        ok: true,
        message: `Restored backup ${path.basename(resolved)} successfully.`,
      };
    }
  );

  ipcMain.handle(IPC_CHANNELS.STORAGE_VERIFY_INTEGRITY, async () => {
    if (!dbAdapter) throw new Error('Database unavailable.');
    const health = await dbAdapter.healthCheck();
    return {
      ok: health.integrityOk,
      message: health.integrityOk
        ? `SQLite integrity_check passed (schema v${health.schemaVersion}, ${health.journalMode.toUpperCase()} mode).`
        : 'SQLite integrity_check reported an issue.',
    };
  });

  ipcMain.handle(IPC_CHANNELS.STORAGE_CLEAR_CACHE, async () => {
    const cacheDir = path.join(app.getPath('userData'), 'Cache');
    const before = await getDirStats(cacheDir);
    if (mainWindow) {
      await mainWindow.webContents.session.clearCache().catch(() => undefined);
    }
    const after = await getDirStats(cacheDir);
    return {
      ok: true,
      freedBytes: Math.max(0, before.bytes - after.bytes),
    };
  });

  ipcMain.handle(IPC_CHANNELS.STORAGE_OPEN_DATA_FOLDER, async () => {
    if (!activeStorageConfig) throw new Error('Storage unavailable.');
    await shell.openPath(activeStorageConfig.dataRoot);
  });

  ipcMain.handle(IPC_CHANNELS.STORAGE_PICK_DIRECTORY, async () => {
    const res = await dialog.showOpenDialog(mainWindow ?? undefined!, {
      title: 'Select Attachment Storage Directory',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  ipcMain.handle(IPC_CHANNELS.STORAGE_EXPORT_JSON, async () => {
    if (!taskRepo || !projectRepo || !noteRepo || !explorerRepo || !calendarRepo) {
      throw new Error('Repositories not initialized.');
    }
    const res = await dialog.showSaveDialog(mainWindow ?? undefined!, {
      title: 'Export TWH Desk Workspace (JSON)',
      defaultPath: `twh-desk-export-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'JSON Backup', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return null;

    const [tasks, projects, notes, explorer, calendarEvents] = await Promise.all([
      taskRepo.list(),
      projectRepo.list(),
      noteRepo.list(),
      explorerRepo.list(),
      calendarRepo.listEvents(),
    ]);
    await fs.writeFile(
      res.filePath,
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          version: app.getVersion(),
          tasks,
          projects,
          notes,
          explorer,
          calendarEvents,
        },
        null,
        2
      ),
      'utf8'
    );
    return res.filePath;
  });

  ipcMain.handle(IPC_CHANNELS.STORAGE_IMPORT_JSON, async () => {
    if (!taskRepo || !noteRepo || !calendarRepo) {
      throw new Error('Repositories not initialized.');
    }
    const res = await dialog.showOpenDialog(mainWindow ?? undefined!, {
      title: 'Import TWH Desk Workspace (JSON)',
      properties: ['openFile'],
      filters: [{ name: 'JSON Export', extensions: ['json'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const raw = await fs.readFile(res.filePaths[0], 'utf8');
    const parsed = JSON.parse(raw) as {
      tasks?: Array<{
        title: string;
        priority?: string;
        description?: string;
        notes?: string;
      }>;
      projects?: Array<{
        name: string;
        description?: string;
        priority?: string;
      }>;
      notes?: Array<{ title: string; content?: string }>;
      calendarEvents?: Array<{
        title: string;
        eventDate: string;
        startTime?: string;
        endTime?: string;
        isAllDay?: boolean;
      }>;
    };
    let importedCount = 0;
    if (Array.isArray(parsed.projects) && projectRepo) {
      for (const p of parsed.projects.slice(0, 50)) {
        if (p && typeof p.name === 'string' && p.name.trim()) {
          await projectRepo.create({
            name: p.name.trim(),
            description: typeof p.description === 'string' ? p.description : '',
            priority:
              p.priority === 'urgent' ||
              p.priority === 'high' ||
              p.priority === 'medium' ||
              p.priority === 'low'
                ? p.priority
                : 'medium',
          });
          importedCount += 1;
        }
      }
    }
    if (Array.isArray(parsed.tasks)) {
      for (const t of parsed.tasks.slice(0, 100)) {
        if (t && typeof t.title === 'string' && t.title.trim()) {
          const desc =
            typeof t.description === 'string'
              ? t.description
              : typeof t.notes === 'string'
              ? t.notes
              : '';
          await taskRepo.create({
            title: t.title.trim(),
            priority:
              t.priority === 'urgent' ||
              t.priority === 'high' ||
              t.priority === 'medium' ||
              t.priority === 'low'
                ? t.priority
                : 'medium',
            description: desc,
          });
          importedCount += 1;
        }
      }
    }
    if (Array.isArray(parsed.notes)) {
      for (const n of parsed.notes.slice(0, 100)) {
        if (n && typeof n.title === 'string' && n.title.trim()) {
          await noteRepo.create({
            title: n.title.trim(),
            content: typeof n.content === 'string' ? n.content : '',
          });
          importedCount += 1;
        }
      }
    }
    if (Array.isArray(parsed.calendarEvents)) {
      for (const ev of parsed.calendarEvents.slice(0, 100)) {
        if (
          ev &&
          typeof ev.title === 'string' &&
          ev.title.trim() &&
          typeof ev.eventDate === 'string' &&
          ev.eventDate.trim()
        ) {
          await calendarRepo.createEvent({
            title: ev.title.trim(),
            eventDate: ev.eventDate.trim(),
            startTime: typeof ev.startTime === 'string' ? ev.startTime : null,
            endTime: typeof ev.endTime === 'string' ? ev.endTime : null,
            isAllDay: Boolean(ev.isAllDay),
          });
          importedCount += 1;
        }
      }
    }
    broadcastDataChanged();
    return {
      ok: true,
      message: `Imported ${importedCount} items from ${path.basename(res.filePaths[0])}.`,
    };
  });

  ipcMain.handle(IPC_CHANNELS.STORAGE_CLEAR_ALL_DATA, async () => {
    if (!dbAdapter) throw new Error('Database not initialized.');
    await dbAdapter.runInTransaction([
      { sql: 'DELETE FROM subtasks;', params: [] },
      { sql: 'DELETE FROM tasks;', params: [] },
      { sql: 'DELETE FROM project_milestones;', params: [] },
      { sql: 'DELETE FROM project_resources;', params: [] },
      { sql: 'DELETE FROM project_notes;', params: [] },
      { sql: 'DELETE FROM projects;', params: [] },
      { sql: 'DELETE FROM note_attachments;', params: [] },
      { sql: 'DELETE FROM notes;', params: [] },
      { sql: 'DELETE FROM note_folders;', params: [] },
      { sql: 'DELETE FROM workspace_files;', params: [] },
      { sql: 'DELETE FROM workspace_folders;', params: [] },
      { sql: 'DELETE FROM calendar_events;', params: [] },
      { sql: 'DELETE FROM notification_reminders;', params: [] },
    ]);

    const meta = new MetadataRepository(dbAdapter);
    await Promise.all([
      meta.set('seed.tasks.v1', 'cleared'),
      meta.set('seed.projects.v1', 'cleared'),
      meta.set('seed.notes.v1', 'cleared'),
    ]);

    cachedSettings = {
      ...cachedSettings,
      notifications: {
        ...cachedSettings.notifications,
        history: [],
      },
    };
    await meta.set(SETTINGS_KEY, JSON.stringify(cachedSettings));
    await dbAdapter.exec('PRAGMA wal_checkpoint(TRUNCATE);').catch(() => undefined);
    broadcastDataChanged();

    return {
      ok: true,
      message: 'All workspace tasks, projects, notes, files, and calendar events cleared.',
    };
  });

  ipcMain.handle(IPC_CHANNELS.PRIVACY_SET_PIN, async (_e, pin: string) => {
    if (!dbAdapter) throw new Error('Database not initialized.');
    if (!/^\d{4,8}$/.test(pin)) {
      throw new Error('PIN must be 4 to 8 digits.');
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(pin, salt, 32).toString('hex');
    const meta = new MetadataRepository(dbAdapter);
    await meta.set(PIN_KEY, JSON.stringify({ salt, hash }));
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.PRIVACY_VERIFY_PIN, async (_e, pin: string) => {
    if (!dbAdapter) return false;
    const meta = new MetadataRepository(dbAdapter);
    const rec = await meta.get(PIN_KEY);
    if (!rec?.value) return false;
    try {
      const { salt, hash } = JSON.parse(rec.value) as {
        salt: string;
        hash: string;
      };
      const derived = crypto.scryptSync(pin, salt, 32);
      const expected = Buffer.from(hash, 'hex');
      return (
        derived.length === expected.length &&
        crypto.timingSafeEqual(derived, expected)
      );
    } catch {
      return false;
    }
  });

  ipcMain.handle(IPC_CHANNELS.PRIVACY_CLEAR_PIN, async () => {
    if (!dbAdapter) return false;
    const meta = new MetadataRepository(dbAdapter);
    await meta.delete(PIN_KEY);
    return true;
  });

  const deliverDesktopNotification = (title: string, body: string) => {
    if (!cachedSettings.notifications.enabled) {
      return {
        delivered: false,
        reason: 'Notifications are disabled in Settings.',
      };
    }
    if (cachedSettings.notifications.quietHours) {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      const start = cachedSettings.notifications.quietStart;
      const end = cachedSettings.notifications.quietEnd;
      const inQuiet =
        start <= end
          ? hhmm >= start && hhmm <= end
          : hhmm >= start || hhmm <= end;
      if (inQuiet) {
        return {
          delivered: false,
          reason: `Suppressed during Quiet Hours (${start}–${end}).`,
        };
      }
    }
    if (
      cachedSettings.notifications.desktopStyle === 'Windows Native Toast' &&
      Notification.isSupported()
    ) {
      new Notification({
        title,
        body: cachedSettings.privacy.hideSensitive
          ? 'You have an active reminder.'
          : body,
        silent: cachedSettings.notifications.sound === 'Silent',
      }).show();
      return { delivered: true };
    }
    return {
      delivered: true,
      reason: 'In-App Banner delivered.',
    };
  };

  ipcMain.handle(IPC_CHANNELS.NOTIFICATIONS_TEST, () =>
    deliverDesktopNotification(
      'TWH Desk',
      'Desktop notifications are active and working.'
    )
  );

  ipcMain.handle(
    IPC_CHANNELS.NOTIFICATIONS_SEND,
    (_e, payload: { title: string; body: string }) =>
      deliverDesktopNotification(payload.title, payload.body)
  );

  ipcMain.handle(
    IPC_CHANNELS.WIDGETS_SYNC,
    (
      _e,
      widgets: DesktopWidgetInstance[],
      enabled: boolean,
      globalAlwaysOnTop = false
    ) => {
      if (!widgetManager) return 0;
      return widgetManager.syncWidgets(widgets, enabled, globalAlwaysOnTop);
    }
  );

  ipcMain.handle(IPC_CHANNELS.WIDGETS_CLOSE_ONE, (_e, id: string) => {
    widgetManager?.closeOne(id);
    const activeName = cachedSettings.widgets.activeLayoutName;
    const list = cachedSettings.widgets.savedLayouts[activeName] ?? [];
    if (list.some((w) => w.id === id && w.pinnedToDesktop)) {
      cachedSettings = {
        ...cachedSettings,
        widgets: {
          ...cachedSettings.widgets,
          savedLayouts: {
            ...cachedSettings.widgets.savedLayouts,
            [activeName]: list.map((w) =>
              w.id === id ? { ...w, pinnedToDesktop: false } : w
            ),
          },
        },
      };
      if (dbAdapter) {
        const meta = new MetadataRepository(dbAdapter);
        void meta.set('app.settings.v1', JSON.stringify(cachedSettings));
      }
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC_CHANNELS.SETTINGS_UPDATED, cachedSettings);
      }
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.WIDGETS_RESIZE_ONE,
    (_e, id: string, width: number, height: number, dx = 0, dy = 0) => {
      const result = widgetManager?.resizeOne(id, width, height, dx, dy) ?? null;
      if (!result) return null;

      const activeName = cachedSettings.widgets.activeLayoutName;
      const list = cachedSettings.widgets.savedLayouts[activeName] ?? [];
      if (list.some((w) => w.id === id)) {
        cachedSettings = {
          ...cachedSettings,
          widgets: {
            ...cachedSettings.widgets,
            savedLayouts: {
              ...cachedSettings.widgets.savedLayouts,
              [activeName]: list.map((w) =>
                w.id === id
                  ? {
                      ...w,
                      width: result.width,
                      height: result.height,
                      x: result.x,
                      y: result.y,
                    }
                  : w
              ),
            },
          },
        };
        if (dbAdapter) {
          const meta = new MetadataRepository(dbAdapter);
          void meta.set('app.settings.v1', JSON.stringify(cachedSettings));
        }
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send(IPC_CHANNELS.SETTINGS_UPDATED, cachedSettings);
        }
      }
      return result;
    }
  );

  ipcMain.on(
    IPC_CHANNELS.WIDGETS_MOVE_ONE,
    (_e, id: string, dx = 0, dy = 0, commit = false) => {
      const pos = widgetManager?.moveOne(id, dx, dy);
      if (!pos || !commit) return;

      const activeName = cachedSettings.widgets.activeLayoutName;
      const list = cachedSettings.widgets.savedLayouts[activeName] ?? [];
      if (list.some((w) => w.id === id)) {
        cachedSettings = {
          ...cachedSettings,
          widgets: {
            ...cachedSettings.widgets,
            savedLayouts: {
              ...cachedSettings.widgets.savedLayouts,
              [activeName]: list.map((w) =>
                w.id === id ? { ...w, x: pos.x, y: pos.y } : w
              ),
            },
          },
        };
        if (dbAdapter) {
          const meta = new MetadataRepository(dbAdapter);
          void meta.set('app.settings.v1', JSON.stringify(cachedSettings));
        }
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send(IPC_CHANNELS.SETTINGS_UPDATED, cachedSettings);
        }
      }
    }
  );

  ipcMain.handle(IPC_CHANNELS.APP_CHECK_UPDATES, async () => {
    const currentVersion = app.getVersion();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await net.fetch(
        'https://api.github.com/repos/technicalwhitehat-yt/twh-desk/releases/latest',
        {
          headers: { 'User-Agent': `TWH-Desk/${currentVersion}` },
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (!res.ok) {
        return {
          currentVersion,
          latestVersion: null,
          hasUpdate: false,
          releaseUrl: 'https://github.com/technicalwhitehat-yt/twh-desk/releases',
          notes: null,
          error: res.status === 404 ? 'No public release published yet.' : `GitHub returned ${res.status}.`,
        };
      }
      const data = (await res.json()) as {
        tag_name?: string;
        html_url?: string;
        body?: string;
      };
      const latestRaw = (data.tag_name ?? '').replace(/^v/i, '').trim();
      const cmp = (a: string, b: string) => {
        const pa = a.split('.').map((x) => parseInt(x, 10) || 0);
        const pb = b.split('.').map((x) => parseInt(x, 10) || 0);
        for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
          if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
        }
        return 0;
      };
      const hasUpdate = Boolean(latestRaw && cmp(latestRaw, currentVersion) > 0);
      return {
        currentVersion,
        latestVersion: latestRaw || null,
        hasUpdate,
        releaseUrl:
          data.html_url ??
          'https://github.com/technicalwhitehat-yt/twh-desk/releases',
        notes: data.body ?? null,
      };
    } catch {
      return {
        currentVersion,
        latestVersion: null,
        hasUpdate: false,
        releaseUrl: 'https://github.com/technicalwhitehat-yt/twh-desk/releases',
        notes: null,
        error: 'Offline or unable to reach GitHub Releases.',
      };
    }
  });

  ipcMain.handle(IPC_CHANNELS.APP_APPLY_UPDATE, async () => {
    const res = await dialog.showOpenDialog(mainWindow ?? undefined!, {
      title: 'Select New TWH Desk Installer (.exe)',
      properties: ['openFile'],
      filters: [{ name: 'TWH Desk Installer', extensions: ['exe'] }],
    });
    if (res.canceled || res.filePaths.length === 0) {
      return { ok: false, message: 'Update cancelled.' };
    }
    const installerPath = res.filePaths[0];
    if (activeStorageConfig && dbAdapter) {
      await dbAdapter.exec('PRAGMA wal_checkpoint(TRUNCATE);').catch(() => undefined);
      const backupsDir = path.join(activeStorageConfig.dataRoot, 'Backups');
      await fs.mkdir(backupsDir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      await fs.copyFile(
        activeStorageConfig.databaseFile,
        path.join(backupsDir, `twh-desk-preupdate-${stamp}.db`)
      );
    }
    spawn(installerPath, [], { detached: true, stdio: 'ignore' }).unref();
    isQuitting = true;
    setTimeout(() => app.quit(), 250);
    return {
      ok: true,
      message: 'Safety backup created and updater launched. Closing TWH Desk safely...',
    };
  });

  ipcMain.handle(IPC_CHANNELS.APP_UNINSTALL, async () => {
    if (!app.isPackaged) {
      return {
        ok: false,
        message: 'Uninstall is available once installed via TWH Desk Setup .exe.',
      };
    }
    const installDir = path.dirname(process.execPath);
    const entries = await fs.readdir(installDir).catch(() => []);
    const uninstaller =
      entries.find((n) => n.toLowerCase() === 'uninstall twh desk.exe') ??
      entries.find((n) => /^uninstall.*\.exe$/i.test(n));
    if (!uninstaller) {
      await shell.openExternal('ms-settings:appsfeatures');
      return {
        ok: true,
        message: 'Opened Windows Installed Apps so you can uninstall TWH Desk.',
      };
    }
    if (activeStorageConfig && dbAdapter) {
      await dbAdapter.exec('PRAGMA wal_checkpoint(TRUNCATE);').catch(() => undefined);
    }
    spawn(path.join(installDir, uninstaller), [], {
      detached: true,
      stdio: 'ignore',
    }).unref();
    isQuitting = true;
    setTimeout(() => app.quit(), 250);
    return {
      ok: true,
      message: 'Launching TWH Desk Uninstaller...',
    };
  });

  ipcMain.handle(
    IPC_CHANNELS.WIDGETS_GET_TELEMETRY,
    (): SystemTelemetrySnapshot => {
      return (
        widgetManager?.getTelemetry() ?? {
          cpuPercent: 0,
          cpuCores: 1,
          ramUsedGb: 0,
          ramTotalGb: 0,
          ramPercent: 0,
          uptimeSeconds: 0,
          hostname: 'localhost',
        }
      );
    }
  );
}

async function initializeDatabaseFoundation(): Promise<void> {
  const storage = resolveStorageConfig({
    userDataDir: app.getPath('userData'),
  });
  activeStorageConfig = storage;

  const adapter = createDatabaseAdapter({
    dialect: 'sqlite',
    filePath: storage.databaseFile,
  });
  await adapter.initialize();

  // Safe upgrade guard: create WAL-checkpointed backup before running migrations when version changes
  const currentVersion = app.getVersion();
  const prevVersionRec = await adapter
    .queryOne<{ value: string }>('SELECT value FROM app_metadata WHERE key = ?;', [
      APP_VERSION_KEY,
    ])
    .catch(() => null);
  if (prevVersionRec?.value && prevVersionRec.value !== currentVersion) {
    try {
      await adapter.exec('PRAGMA wal_checkpoint(TRUNCATE);').catch(() => undefined);
      const backupsDir = path.join(storage.dataRoot, 'Backups');
      await fs.mkdir(backupsDir, { recursive: true });
      const safeOld = prevVersionRec.value.replace(/[^a-zA-Z0-9.-]/g, '_');
      const safeNew = currentVersion.replace(/[^a-zA-Z0-9.-]/g, '_');
      await fs.copyFile(
        storage.databaseFile,
        path.join(backupsDir, `twh-desk-preupdate-v${safeOld}-to-v${safeNew}-${Date.now()}.db`)
      );
    } catch {
      // Non-fatal pre-update backup guard
    }
  }

  const runner = new MigrationRunner(adapter);
  await runner.run();
  await ensureProjectsSchema(adapter);
  await ensureNotesSchema(adapter);
  await ensureExplorerSchema(adapter);
  await ensureCalendarSchema(adapter);
  await ensureRemindersSchema(adapter);

  dbAdapter = adapter;
  taskRepo = new TaskRepository(adapter);
  projectRepo = new ProjectRepository(adapter);
  noteRepo = new NoteRepository(adapter);
  explorerRepo = new ExplorerRepository(adapter);
  calendarRepo = new CalendarRepository(adapter);
  reminderRepo = new ReminderRepository(adapter);

  const meta = new MetadataRepository(adapter);
  await meta.set(APP_VERSION_KEY, currentVersion);
  const [savedRec, pinRec] = await Promise.all([
    meta.get(SETTINGS_KEY).catch(() => null),
    meta.get(PIN_KEY).catch(() => null),
  ]);
  cachedSettings = mergeSettings(savedRec?.value ?? null);
  cachedSettings.privacy.pinConfigured = Boolean(pinRec?.value);
  if (!cachedSettings.privacy.pinConfigured) {
    cachedSettings.privacy.appLockEnabled = false;
  }
  applyOsSettings(cachedSettings);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (!mainWindow.isVisible()) mainWindow.show();
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  void app.whenReady().then(async () => {
    if (process.platform === 'win32') {
      app.setAppUserModelId('com.twhdesk.app');
    }
    try {
      await initializeDatabaseFoundation();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unknown database initialization error.';
      dialog.showErrorBox('TWH Desk — Storage / Database Error', message);
      app.quit();
      return;
    }

    registerIpcHandlers();

    protocol.handle('twh-media', async (request) => {
      if (!activeStorageConfig) {
        return new Response('Storage unavailable', { status: 404 });
      }
      const url = new URL(request.url);
      if (url.hostname !== 'assets') {
        return new Response('Forbidden', { status: 403 });
      }
      const fileName = path.basename(decodeURIComponent(url.pathname));
      const assetsDir = path.join(
        activeStorageConfig.dataRoot,
        'Project Files',
        'assets'
      );
      const resolved = path.resolve(assetsDir, fileName);
      if (!resolved.startsWith(path.resolve(assetsDir))) {
        return new Response('Forbidden', { status: 403 });
      }
      try {
        const bytes = await fs.readFile(resolved);
        const ext = path.extname(resolved).toLowerCase();
        const mime =
          ext === '.jpg' || ext === '.jpeg'
            ? 'image/jpeg'
            : ext === '.webp'
            ? 'image/webp'
            : ext === '.svg'
            ? 'image/svg+xml'
            : 'image/png';
        return new Response(bytes, {
          status: 200,
          headers: {
            'Content-Type': mime,
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'public, max-age=31536000',
          },
        });
      } catch {
        return new Response('Not Found', { status: 404 });
      }
    });

    protocol.handle('twh-file', async (request) => {
      try {
        const url = new URL(request.url);
        const rawPath = url.searchParams.get('path');
        if (!rawPath) return new Response('Missing path', { status: 400 });
        const resolved = path.resolve(rawPath);
        const stat = await fs.stat(resolved);
        if (!stat.isFile()) return new Response('Not a file', { status: 404 });
        return net.fetch(pathToFileURL(resolved).toString());
      } catch {
        return new Response('File not found', { status: 404 });
      }
    });

    if (process.platform === 'win32' || process.platform === 'darwin') {
      app.setLoginItemSettings({
        openAtLogin: cachedSettings.general.startWithWindows,
        path: app.isPackaged ? process.execPath : undefined,
        args: cachedSettings.general.launchMinimized ? ['--minimized'] : [],
      });
    }

    // Spawn pinned desktop widgets in their saved positions BEFORE loading the main window
    widgetManager = new DesktopWidgetManager({
      devServerUrl: DEV_SERVER_URL,
      preloadPath: path.join(__dirname, '..', 'preload', 'index.js'),
      distHtmlPath: path.join(__dirname, '..', '..', 'dist', 'index.html'),
      onWidgetPositionChanged: (widgetId, nextX, nextY) => {
        const activeName = cachedSettings.widgets.activeLayoutName;
        const list = cachedSettings.widgets.savedLayouts[activeName] ?? [];
        const updatedList = list.map((item) =>
          item.id === widgetId ? { ...item, x: nextX, y: nextY } : item
        );
        cachedSettings = {
          ...cachedSettings,
          widgets: {
            ...cachedSettings.widgets,
            savedLayouts: {
              ...cachedSettings.widgets.savedLayouts,
              [activeName]: updatedList,
            },
          },
        };
        if (dbAdapter) {
          const meta = new MetadataRepository(dbAdapter);
          void meta.set('app.settings.v1', JSON.stringify(cachedSettings));
        }
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send(IPC_CHANNELS.SETTINGS_UPDATED, cachedSettings);
        }
      },
    });

    if (cachedSettings.widgets.global.widgetsEnabled) {
      const pinnedList = (
        cachedSettings.widgets.savedLayouts[
          cachedSettings.widgets.activeLayoutName
        ] ?? []
      ).filter((w) => w.pinnedToDesktop === true);
      if (pinnedList.length > 0) {
        widgetManager.syncWidgets(
          pinnedList,
          true,
          cachedSettings.widgets.global.alwaysOnTop
        );
      }
    }

    mainWindow = createMainWindow();

    // Global Ctrl+Q shortcut: open/focus Quick Notes widget in compose mode from anywhere on PC
    globalShortcut.register('CommandOrControl+Q', () => {
      if (!widgetManager) return;
      const activeName = cachedSettings.widgets.activeLayoutName;
      const layoutList = cachedSettings.widgets.savedLayouts[activeName] ?? [];
      const pinned = layoutList.filter((w) => w.pinnedToDesktop === true);
      const existingNote = layoutList.find((w) => w.type === 'notes');
      const noteInst: DesktopWidgetInstance = existingNote
        ? { ...existingNote, pinnedToDesktop: true }
        : {
            id: `w-notes-hotkey`,
            type: 'notes',
            x: 36,
            y: 48,
            size: 'M',
            style: 'Sticky Pad',
            opacity: cachedSettings.widgets.global.transparency,
            bgColor: cachedSettings.widgets.global.bgColor,
            accent: '#F59E0B',
            radius: cachedSettings.widgets.global.borderRadius,
            shadow: cachedSettings.widgets.global.shadowIntensity,
            font: 'sans',
            fontSize: 'Standard',
            anim: 'Subtle',
            onTop: true,
            lock: false,
            extra: true,
            showDigitalTime: false,
            showDate: true,
            pinnedToDesktop: true,
          };
      widgetManager.triggerQuickNote(
        noteInst,
        pinned,
        cachedSettings.widgets.global.alwaysOnTop
      );
    });

    if (
      cachedSettings.storage.autoBackup &&
      (cachedSettings.storage.backupFreq === 'Daily' ||
        cachedSettings.storage.backupFreq === 'Weekly') &&
      activeStorageConfig &&
      dbAdapter
    ) {
      const storageCfg = activeStorageConfig;
      const adapterRef = dbAdapter;
      const maxAgeMs =
        cachedSettings.storage.backupFreq === 'Weekly'
          ? 7 * 24 * 60 * 60 * 1000
          : 24 * 60 * 60 * 1000;
      void (async () => {
        try {
          const backupsDir = path.join(storageCfg.dataRoot, 'Backups');
          await fs.mkdir(backupsDir, { recursive: true });
          const names = await fs.readdir(backupsDir);
          let latestMs = 0;
          for (const name of names) {
            if (!name.endsWith('.db')) continue;
            const st = await fs.stat(path.join(backupsDir, name));
            if (st.mtimeMs > latestMs) latestMs = st.mtimeMs;
          }
          if (Date.now() - latestMs >= maxAgeMs) {
            await adapterRef
              .exec('PRAGMA wal_checkpoint(TRUNCATE);')
              .catch(() => undefined);
            const stamp = new Date().toISOString().replace(/[:.]/g, '-');
            await fs.copyFile(
              storageCfg.databaseFile,
              path.join(backupsDir, `twh-desk-auto-${stamp}.db`)
            );
          }
        } catch {
          // Non-fatal startup backup failure
        }
      })();
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow();
      }
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
    widgetManager?.closeAll();
  });

  app.on('will-quit', (event) => {
    globalShortcut.unregisterAll();
    if (dbAdapter) {
      const adapterToClose = dbAdapter;
      dbAdapter = null;
      event.preventDefault();
      const doBackup =
        cachedSettings.storage.autoBackup &&
        cachedSettings.storage.backupFreq === 'On Application Exit' &&
        activeStorageConfig;
      const runCleanup = async () => {
        if (doBackup && activeStorageConfig) {
          await adapterToClose.exec('PRAGMA wal_checkpoint(TRUNCATE);').catch(() => undefined);
          const backupsDir = path.join(activeStorageConfig.dataRoot, 'Backups');
          await fs.mkdir(backupsDir, { recursive: true });
          const stamp = new Date().toISOString().replace(/[:.]/g, '-');
          await fs.copyFile(
            activeStorageConfig.databaseFile,
            path.join(backupsDir, `twh-desk-auto-${stamp}.db`)
          );
        }
      };
      void runCleanup()
        .catch(() => undefined)
        .finally(() => adapterToClose.close())
        .finally(() => {
          app.quit();
        });
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
