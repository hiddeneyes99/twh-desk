import { app, BrowserWindow, dialog, ipcMain, nativeImage } from 'electron';
import path from 'node:path';
import {
  IPC_CHANNELS,
  type AppInfo,
  type DatabaseHealthSummary,
} from '../shared/ipc';
import {
  createDatabaseAdapter,
  MigrationRunner,
  TaskRepository,
  type DatabaseAdapter,
} from './db';
import { seedStarterTasksIfNeeded } from './db/seed/seed-tasks';
import type {
  CreateSubtaskInput,
  CreateTaskInput,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from '../shared/tasks';
import {
  resolveStorageConfig,
  type StorageConfig,
} from './storage/storage-config';

const isDev = process.argv.includes('--dev');
const DEV_SERVER_URL =
  process.env.VITE_DEV_SERVER_URL ?? (isDev ? 'http://localhost:5173' : undefined);
let mainWindow: BrowserWindow | null = null;
let dbAdapter: DatabaseAdapter | null = null;
let taskRepo: TaskRepository | null = null;
let activeStorageConfig: StorageConfig | null = null;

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
    win.show();
  });

  // Deny unexpected popup windows from renderer content
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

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
    mainWindow?.close();
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_IS_MAXIMIZED, () => {
    return mainWindow?.isMaximized() ?? false;
  });

  const requireTaskRepo = (): TaskRepository => {
    if (!taskRepo) throw new Error('Task repository is not initialized.');
    return taskRepo;
  };

  ipcMain.handle(IPC_CHANNELS.TASKS_LIST, () => requireTaskRepo().list());
  ipcMain.handle(IPC_CHANNELS.TASKS_GET, (_e, id: string) =>
    requireTaskRepo().getById(id)
  );
  ipcMain.handle(IPC_CHANNELS.TASKS_CREATE, (_e, input: CreateTaskInput) =>
    requireTaskRepo().create(input)
  );
  ipcMain.handle(
    IPC_CHANNELS.TASKS_UPDATE,
    (_e, id: string, input: UpdateTaskInput) => requireTaskRepo().update(id, input)
  );
  ipcMain.handle(IPC_CHANNELS.TASKS_COMPLETE, (_e, id: string) =>
    requireTaskRepo().completeTask(id)
  );
  ipcMain.handle(IPC_CHANNELS.TASKS_REOPEN, (_e, id: string) =>
    requireTaskRepo().reopenTask(id)
  );
  ipcMain.handle(IPC_CHANNELS.TASKS_DELETE, (_e, id: string) =>
    requireTaskRepo().delete(id)
  );
  ipcMain.handle(
    IPC_CHANNELS.SUBTASKS_CREATE,
    (_e, input: CreateSubtaskInput) => requireTaskRepo().addSubtask(input)
  );
  ipcMain.handle(IPC_CHANNELS.SUBTASKS_TOGGLE, (_e, id: string) =>
    requireTaskRepo().toggleSubtask(id)
  );
  ipcMain.handle(
    IPC_CHANNELS.SUBTASKS_UPDATE,
    (_e, id: string, input: UpdateSubtaskInput) =>
      requireTaskRepo().updateSubtask(id, input)
  );
  ipcMain.handle(IPC_CHANNELS.SUBTASKS_DELETE, (_e, id: string) =>
    requireTaskRepo().deleteSubtask(id)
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

  const runner = new MigrationRunner(adapter);
  await runner.run();
  await seedStarterTasksIfNeeded(adapter);

  dbAdapter = adapter;
  taskRepo = new TaskRepository(adapter);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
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
    mainWindow = createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow();
      }
    });
  });

  app.on('will-quit', (event) => {
    if (dbAdapter) {
      const adapterToClose = dbAdapter;
      dbAdapter = null;
      event.preventDefault();
      void adapterToClose.close().finally(() => {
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
