import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  net,
  protocol,
  shell,
} from 'electron';
import {
  IPC_CHANNELS,
  type AppInfo,
  type DatabaseHealthSummary,
} from '../shared/ipc';
import type { SettingsState, StorageStatus } from '../shared/settings';
import type { AppRouteTarget, EntityChangedEvent, EntityDomain } from '../shared/workspace';
import {
  CalendarRepository,
  EntityLinkRepository,
  FileRepository,
  MetadataRepository,
  MigrationRunner,
  NoteRepository,
  ProjectRepository,
  SearchRepository,
  SettingsRepository,
  SqliteAdapter,
  TaskRepository,
  WidgetRepository,
  WorkspaceToolsRepository,
  type DatabaseAdapter,
} from './db';
import { seedStarterTasksIfNeeded } from './db/seed/seed-tasks';
import { entityBus } from './events/entity-bus';
import { registerCalendarIpc } from './ipc/calendar-ipc';
import { registerExplorerIpc } from './ipc/explorer-ipc';
import { registerNotesIpc } from './ipc/notes-ipc';
import { registerProjectsIpc } from './ipc/projects-ipc';
import { registerSearchIpc } from './ipc/search-ipc';
import {
  registerSettingsIpc,
  registerStorageRecoveryIpc,
} from './ipc/settings-ipc';
import { registerTasksIpc } from './ipc/tasks-ipc';
import { registerWidgetsIpc } from './ipc/widgets-ipc';
import { registerWorkspaceToolsIpc } from './ipc/workspace-tools-ipc';
import { FileService } from './services/file-service';
import { NotificationService } from './services/notification-service';
import { StorageMigrationService } from './services/storage-migration-service';
import { SystemMetricsService } from './services/system-metrics-service';
import { TrayService } from './services/tray-service';
import { WidgetWindowManager } from './services/widget-window-manager';
import {
  resolveStorageConfig,
  StorageDriveUnavailableError,
  writeStorageConfig,
  type StorageConfig,
} from './storage/storage-config';
import { ensureStorageDirectories, getStorageDirectoryPath } from './storage/storage-paths';

// Register custom workspace asset scheme before app.whenReady()
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'twh-asset',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

if (process.platform === 'win32') {
  app.setAppUserModelId('com.twh.desk');
}

const isDev = process.argv.includes('--dev');
const DEV_SERVER_URL =
  process.env.VITE_DEV_SERVER_URL ?? (isDev ? 'http://localhost:5173' : undefined);

const ALL_ENTITY_DOMAINS: readonly EntityDomain[] = [
  'tasks',
  'projects',
  'milestones',
  'notes',
  'folders',
  'files',
  'links',
  'calendar',
  'settings',
  'widgets',
  'inbox',
  'time_entries',
  'focus_state',
];

let mainWindow: BrowserWindow | null = null;
let isQuitting = false;
let shortcutRegistered = false;

let dbAdapter: DatabaseAdapter | null = null;
let activeStorageConfig: StorageConfig | null = null;
let storageStatus: StorageStatus = {
  ok: false,
  dataRoot: '',
  isCustomLocation: false,
  error: 'Storage has not been initialized yet.',
};
let cachedSettings: SettingsState | null = null;

let metadataRepo: MetadataRepository | null = null;
let taskRepo: TaskRepository | null = null;
let projectRepo: ProjectRepository | null = null;
let entityLinkRepo: EntityLinkRepository | null = null;
let noteRepo: NoteRepository | null = null;
let fileRepo: FileRepository | null = null;
let calendarRepo: CalendarRepository | null = null;
let searchRepo: SearchRepository | null = null;
let settingsRepo: SettingsRepository | null = null;
let widgetRepo: WidgetRepository | null = null;
let workspaceToolsRepo: WorkspaceToolsRepository | null = null;

let fileService: FileService | null = null;
let widgetWindowManager: WidgetWindowManager | null = null;
let storageMigrationService: StorageMigrationService | null = null;
let notificationService: NotificationService | null = null;
let trayService: TrayService | null = null;
let focusController: { dispose: () => void } | null = null;

const systemMetricsService = new SystemMetricsService();

function getPreloadPath(): string {
  return path.join(__dirname, '..', 'preload', 'index.js');
}

function getWidgetHtmlPath(): string {
  return path.join(__dirname, '..', '..', 'dist', 'widget.html');
}

function getAppIconPath(): string {
  return path.join(app.getAppPath(), 'Logo.png');
}

function requireValue<T>(value: T | null, name: string): T {
  if (!value) {
    throw new Error(`${name} is not initialized (storage may be in recovery mode).`);
  }
  return value;
}

function clearRepositories(): void {
  dbAdapter = null;
  metadataRepo = null;
  taskRepo = null;
  projectRepo = null;
  entityLinkRepo = null;
  noteRepo = null;
  fileRepo = null;
  calendarRepo = null;
  searchRepo = null;
  settingsRepo = null;
  widgetRepo = null;
  workspaceToolsRepo = null;
  fileService = null;
  cachedSettings = null;
}

function emitWorkspaceSynced(): void {
  for (const domain of ALL_ENTITY_DOMAINS) {
    entityBus.emitChange(domain, 'synced');
  }
}

async function refreshCachedSettings(): Promise<SettingsState | null> {
  if (!settingsRepo) {
    cachedSettings = null;
    return null;
  }
  try {
    cachedSettings = await settingsRepo.getAll();
  } catch {
    // Keep last known settings on transient DB failure
  }
  return cachedSettings;
}

async function syncSettingsSideEffects(event: EntityChangedEvent): Promise<void> {
  const settings = await refreshCachedSettings();
  if (!settings) return;
  if (
    widgetWindowManager &&
    (event.entityId === 'widgets' || event.action === 'synced') &&
    widgetWindowManager.isGlobalVisible() !== settings.widgets.globalWidgetsVisible
  ) {
    await widgetWindowManager.setGlobalVisible(
      settings.widgets.globalWidgetsVisible
    );
  }
}

function installEntityBusSettingsHook(): void {
  const originalEmitEvent = entityBus.emitEvent.bind(entityBus);
  entityBus.emitEvent = (event: EntityChangedEvent): void => {
    originalEmitEvent(event);
    if (event.domain === 'settings') {
      void syncSettingsSideEffects(event);
    }
  };
}

async function openAdapter(config: StorageConfig): Promise<DatabaseAdapter> {
  ensureStorageDirectories(config.dataRoot);

  const adapter = new SqliteAdapter(config.databaseFile);
  await adapter.initialize();

  try {
    const runner = new MigrationRunner(adapter);
    await runner.run();
    await seedStarterTasksIfNeeded(adapter);
  } catch (err) {
    await adapter.close().catch(() => undefined);
    throw err;
  }

  activeStorageConfig = config;
  dbAdapter = adapter;

  metadataRepo = new MetadataRepository(adapter);
  taskRepo = new TaskRepository(adapter);
  projectRepo = new ProjectRepository(adapter);
  entityLinkRepo = new EntityLinkRepository(adapter);
  noteRepo = new NoteRepository(adapter);
  fileRepo = new FileRepository(adapter);
  calendarRepo = new CalendarRepository(adapter);
  searchRepo = new SearchRepository(adapter);
  settingsRepo = new SettingsRepository(adapter);
  widgetRepo = new WidgetRepository(adapter);
  workspaceToolsRepo = new WorkspaceToolsRepository(adapter);

  fileService = new FileService({
    db: adapter,
    fileRepo,
    getDataRoot: () => requireValue(activeStorageConfig, 'StorageConfig').dataRoot,
  });

  cachedSettings = await settingsRepo.getAll();

  widgetWindowManager?.closeAll();
  widgetWindowManager = new WidgetWindowManager({
    widgetRepo,
    entityBus,
    systemMetricsService,
    getPreloadPath,
    getWidgetHtmlPath,
    getDevServerUrl: () => DEV_SERVER_URL,
    initialGlobalVisible: cachedSettings.widgets.globalWidgetsVisible,
  });

  storageStatus = {
    ok: true,
    dataRoot: config.dataRoot,
    isCustomLocation: config.isCustomLocation,
  };

  return adapter;
}

async function closeAdapter(): Promise<void> {
  widgetWindowManager?.closeAll();
  widgetWindowManager = null;

  const adapterToClose = dbAdapter;
  clearRepositories();

  if (adapterToClose) {
    await adapterToClose.close();
  }
}

async function initializeDatabaseFoundation(): Promise<void> {
  const storage = resolveStorageConfig({
    userDataDir: app.getPath('userData'),
  });
  await openAdapter(storage);
}

function isAllowedNavigation(targetUrl: string): boolean {
  if (DEV_SERVER_URL && targetUrl.startsWith(DEV_SERVER_URL)) {
    return true;
  }
  return targetUrl.startsWith('file://');
}

function registerAssetProtocol(): void {
  protocol.handle('twh-asset', (req) => {
    if (!activeStorageConfig) {
      return new Response('Storage is unavailable', { status: 503 });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(req.url);
    } catch {
      return new Response('Invalid URL', { status: 400 });
    }

    if (parsedUrl.hostname !== 'local') {
      return new Response('Forbidden host', { status: 403 });
    }

    let relPath: string;
    try {
      relPath = decodeURIComponent(parsedUrl.pathname).replace(/^\/+/, '');
    } catch {
      return new Response('Malformed path encoding', { status: 400 });
    }

    if (!relPath) {
      return new Response('Not found', { status: 404 });
    }

    const normalizedRoot = path.resolve(activeStorageConfig.dataRoot);
    const resolved = path.resolve(normalizedRoot, relPath);
    const rel = path.relative(normalizedRoot, resolved);

    if (
      !rel ||
      rel === '..' ||
      rel.startsWith(`..${path.sep}`) ||
      rel.startsWith('../') ||
      path.isAbsolute(rel)
    ) {
      return new Response('Forbidden path', { status: 403 });
    }

    try {
      if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
        return new Response('Not found', { status: 404 });
      }
    } catch {
      return new Response('Not found', { status: 404 });
    }

    return net.fetch(pathToFileURL(resolved).toString());
  });
}

function showAndFocusMainWindow(): BrowserWindow {
  if (!mainWindow || mainWindow.isDestroyed()) {
    mainWindow = createMainWindow();
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
  trayService?.rebuildMenu();
  return mainWindow;
}

function navigateMainWindow(target: AppRouteTarget): void {
  const win = showAndFocusMainWindow();
  if (win.webContents.isDestroyed()) return;
  if (win.webContents.isLoading()) {
    win.webContents.once('did-finish-load', () => {
      if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
        win.webContents.send(IPC_CHANNELS.NAVIGATE_ROUTE, target);
      }
    });
  } else {
    win.webContents.send(IPC_CHANNELS.NAVIGATE_ROUTE, target);
  }
}

async function toggleGlobalWidgets(): Promise<void> {
  if (!widgetWindowManager || !settingsRepo) return;
  const nextVisible = await widgetWindowManager.setGlobalVisible();
  await settingsRepo.updateSection('widgets', {
    globalWidgetsVisible: nextVisible,
  });
  cachedSettings = await settingsRepo.getAll();
  entityBus.emitChange('widgets', 'synced');
  entityBus.emitChange('settings', 'updated', 'widgets');
}

function registerWidgetShortcut(): void {
  if (shortcutRegistered) return;
  try {
    shortcutRegistered = globalShortcut.register('CommandOrControl+Alt+W', () => {
      void toggleGlobalWidgets();
    });
  } catch {
    shortcutRegistered = false;
  }
}

async function startWorkspaceServices(): Promise<void> {
  if (!storageStatus.ok) return;

  if (widgetWindowManager) {
    await widgetWindowManager.syncAllWindows();
  }
  registerWidgetShortcut();
  notificationService?.start();
  trayService?.rebuildMenu();
}

function createMainWindow(): BrowserWindow {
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
    icon: getAppIconPath(),
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  entityBus.registerWindow(win);
  systemMetricsService.registerBroadcastWindow(win);

  win.once('ready-to-show', () => {
    if (win.isDestroyed()) return;
    if (cachedSettings?.general.launchMinimized) {
      win.showInactive();
      win.minimize();
    } else {
      win.show();
    }
    trayService?.rebuildMenu();
  });

  // Deny unexpected popup windows from renderer content
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  // Prevent navigation to external origins
  win.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigation(url)) {
      event.preventDefault();
    }
  });

  win.on('close', (event) => {
    if (!isQuitting && cachedSettings?.general.closeToTray) {
      event.preventDefault();
      win.hide();
      trayService?.rebuildMenu();
    }
  });

  win.on('show', () => trayService?.rebuildMenu());
  win.on('hide', () => trayService?.rebuildMenu());
  win.on('minimize', () => trayService?.rebuildMenu());
  win.on('restore', () => trayService?.rebuildMenu());

  if (DEV_SERVER_URL) {
    void win.loadURL(DEV_SERVER_URL);
  } else {
    void win.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
  }

  win.on('closed', () => {
    mainWindow = null;
    trayService?.rebuildMenu();
  });

  return win;
}

function registerCoreAndAllIpcModules(): void {
  const userDataDir = app.getPath('userData');

  storageMigrationService = new StorageMigrationService({
    userDataDir,
    getAdapter: () => requireValue(dbAdapter, 'DatabaseAdapter'),
    getStorageConfig: () => requireValue(activeStorageConfig, 'StorageConfig'),
    closeAdapter,
    openAdapter,
    appVersion: app.getVersion(),
    onStorageConfigUpdated: (config) => {
      activeStorageConfig = config;
      storageStatus = {
        ok: true,
        dataRoot: config.dataRoot,
        isCustomLocation: config.isCustomLocation,
      };
    },
    onWorkspaceChanged: () => {
      void refreshCachedSettings();
      void widgetWindowManager?.syncAllWindows();
      emitWorkspaceSynced();
      trayService?.rebuildMenu();
    },
  });

  notificationService = new NotificationService({
    iconPath: getAppIconPath(),
    getAdapter: () => dbAdapter,
    getSettings: async () => {
      if (!settingsRepo) {
        throw new Error('Settings repository is not initialized.');
      }
      const settings = await settingsRepo.getAll();
      cachedSettings = settings;
      return settings;
    },
    onNavigate: navigateMainWindow,
  });

  // App, Health, Window & External Shell IPC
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
      const adapter = requireValue(dbAdapter, 'DatabaseAdapter');
      const config = requireValue(activeStorageConfig, 'StorageConfig');
      const health = await adapter.healthCheck();
      return {
        ok: health.ok,
        dialect: health.dialect,
        journalMode: health.journalMode,
        foreignKeys: health.foreignKeys,
        integrityOk: health.integrityOk,
        schemaVersion: health.schemaVersion,
        dataRoot: config.dataRoot,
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

  ipcMain.handle(
    IPC_CHANNELS.SHELL_OPEN_EXTERNAL,
    async (_e, rawUrl: string): Promise<boolean> => {
      if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
        return false;
      }
      let parsed: URL;
      try {
        parsed = new URL(rawUrl.trim());
      } catch {
        return false;
      }
      if (
        parsed.protocol !== 'http:' &&
        parsed.protocol !== 'https:' &&
        parsed.protocol !== 'mailto:'
      ) {
        return false;
      }

      const settings = settingsRepo
        ? await settingsRepo.getAll()
        : cachedSettings;
      if (settings?.privacySecurity.lockExternalLinks) {
        return false;
      }

      await shell.openExternal(parsed.toString());
      return true;
    }
  );

  // 1. Storage Recovery IPC
  registerStorageRecoveryIpc({
    ipcMain,
    getMainWindow: () => mainWindow,
    getStorageStatus: () => storageStatus,
    retryStorageMount: async (): Promise<StorageStatus> => {
      try {
        await closeAdapter();
        await initializeDatabaseFoundation();
        await startWorkspaceServices();
        emitWorkspaceSynced();
        return storageStatus;
      } catch (err) {
        if (err instanceof StorageDriveUnavailableError) {
          storageStatus = {
            ok: false,
            dataRoot: err.configuredRoot,
            isCustomLocation: true,
            configuredRoot: err.configuredRoot,
            error: err.message,
          };
          return storageStatus;
        }
        storageStatus = {
          ok: false,
          dataRoot: storageStatus.dataRoot,
          isCustomLocation: storageStatus.isCustomLocation,
          configuredRoot: storageStatus.configuredRoot,
          error: err instanceof Error ? err.message : String(err),
        };
        return storageStatus;
      }
    },
    reinitializeWorkspace: async (dataRoot: string): Promise<StorageStatus> => {
      const trimmed = typeof dataRoot === 'string' ? dataRoot.trim() : '';
      if (!trimmed) {
        throw new Error('Workspace folder path is required.');
      }
      const resolvedRoot = path.resolve(trimmed);
      const rootDrive = path.parse(resolvedRoot).root;
      if (rootDrive && !fs.existsSync(rootDrive)) {
        throw new Error(`Destination drive "${rootDrive}" is unavailable.`);
      }

      ensureStorageDirectories(resolvedRoot);
      await closeAdapter();
      const nextConfig = writeStorageConfig(userDataDir, resolvedRoot);
      await openAdapter(nextConfig);
      await startWorkspaceServices();
      emitWorkspaceSynced();
      return storageStatus;
    },
  });

  // 2. Tasks & Subtasks IPC
  registerTasksIpc({
    ipcMain,
    getTaskRepo: () => requireValue(taskRepo, 'TaskRepository'),
    entityBus,
  });

  // 3. Projects, Milestones & Entity Links IPC
  registerProjectsIpc({
    ipcMain,
    getProjectRepo: () => requireValue(projectRepo, 'ProjectRepository'),
    getLinkRepo: () => requireValue(entityLinkRepo, 'EntityLinkRepository'),
    getDataRoot: () => requireValue(activeStorageConfig, 'StorageConfig').dataRoot,
    getMainWindow: () => mainWindow,
    entityBus,
  });

  // 4. Folders, Notes & Templates IPC
  registerNotesIpc({
    ipcMain,
    getNoteRepo: () => requireValue(noteRepo, 'NoteRepository'),
    getDb: () => requireValue(dbAdapter, 'DatabaseAdapter'),
    getDataRoot: () => requireValue(activeStorageConfig, 'StorageConfig').dataRoot,
    getMainWindow: () => mainWindow,
    entityBus,
  });

  // 5. File Explorer IPC
  registerExplorerIpc({
    ipcMain,
    getFileRepo: () => requireValue(fileRepo, 'FileRepository'),
    getFileService: () => requireValue(fileService, 'FileService'),
    getMainWindow: () => mainWindow,
    entityBus,
  });

  // 6. Calendar IPC
  registerCalendarIpc({
    ipcMain,
    getCalendarRepo: () => requireValue(calendarRepo, 'CalendarRepository'),
    entityBus,
  });

  // 7. Settings, Storage Management & Notifications IPC
  registerSettingsIpc({
    ipcMain,
    getMainWindow: () => mainWindow,
    getSettingsRepo: () => requireValue(settingsRepo, 'SettingsRepository'),
    getMigrationService: () =>
      requireValue(storageMigrationService, 'StorageMigrationService'),
    getNotificationService: () =>
      requireValue(notificationService, 'NotificationService'),
    entityBus,
  });

  // 8. Global Search IPC
  registerSearchIpc({
    ipcMain,
    getSearchRepo: () => requireValue(searchRepo, 'SearchRepository'),
  });

  // 9. Desktop Widgets & System Metrics IPC
  registerWidgetsIpc({
    ipcMain,
    getWidgetRepo: () => requireValue(widgetRepo, 'WidgetRepository'),
    getWidgetWindowManager: () =>
      requireValue(widgetWindowManager, 'WidgetWindowManager'),
    getSystemMetricsService: () => systemMetricsService,
    entityBus,
    onGlobalVisibilityChanged: async (visible) => {
      if (!settingsRepo) return;
      await settingsRepo.updateSection('widgets', {
        globalWidgetsVisible: visible,
      });
      cachedSettings = await settingsRepo.getAll();
      entityBus.emitChange('settings', 'updated', 'widgets');
    },
  });

  // 10. Workspace Tools (Inbox, Time Tracker, Insights, Focus Timer) IPC
  // Keep defaultBroadcastFocusTick so FOCUS_TICK reaches both mainWindow and widgetWindowManager.
  focusController = registerWorkspaceToolsIpc({
    ipcMain,
    getWorkspaceRepo: () =>
      requireValue(workspaceToolsRepo, 'WorkspaceToolsRepository'),
    getSettingsRepo: () => requireValue(settingsRepo, 'SettingsRepository'),
    getNotificationService: () =>
      requireValue(notificationService, 'NotificationService'),
    entityBus,
  });
}

function clearWorkspaceCacheIfEnabled(): void {
  if (!cachedSettings?.privacySecurity.clearCacheOnExit || !activeStorageConfig) {
    return;
  }
  try {
    const cacheDir = getStorageDirectoryPath(activeStorageConfig.dataRoot, 'Cache');
    if (fs.existsSync(cacheDir)) {
      for (const entry of fs.readdirSync(cacheDir)) {
        fs.rmSync(path.join(cacheDir, entry), { recursive: true, force: true });
      }
    }
  } catch {
    // Ignore transient cache cleanup errors during shutdown
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      if (!mainWindow.isVisible()) mainWindow.show();
      mainWindow.focus();
    }
  });

  void app.whenReady().then(async () => {
    installEntityBusSettingsHook();
    registerAssetProtocol();

    try {
      await initializeDatabaseFoundation();
    } catch (err) {
      if (err instanceof StorageDriveUnavailableError) {
        storageStatus = {
          ok: false,
          dataRoot: err.configuredRoot,
          isCustomLocation: true,
          configuredRoot: err.configuredRoot,
          error: err.message,
        };
        activeStorageConfig = null;
        clearRepositories();
      } else {
        const message =
          err instanceof Error
            ? err.message
            : 'Unknown database initialization error.';
        dialog.showErrorBox('TWH Desk — Storage / Database Error', message);
        app.quit();
        return;
      }
    }

    registerCoreAndAllIpcModules();

    trayService = new TrayService({
      iconPath: getAppIconPath(),
      getMainWindow: () => mainWindow,
      onShowMainWindow: () => {
        showAndFocusMainWindow();
      },
      onHideMainWindow: () => {
        mainWindow?.hide();
        trayService?.rebuildMenu();
      },
      onToggleWidgets: () => {
        void toggleGlobalWidgets();
      },
      onQuickAddTask: () => {
        navigateMainWindow({ route: 'tasks' });
      },
      onQuit: () => {
        isQuitting = true;
        app.quit();
      },
    });
    trayService.init();

    mainWindow = createMainWindow();

    if (storageStatus.ok) {
      await startWorkspaceServices();
    }

    // Keep metadataRepo referenced as initialized foundation repository
    void metadataRepo;

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow();
      }
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('will-quit', (event) => {
    isQuitting = true;
    globalShortcut.unregisterAll();
    shortcutRegistered = false;

    focusController?.dispose();
    focusController = null;

    notificationService?.stop();
    systemMetricsService.stop();
    widgetWindowManager?.closeAll();
    widgetWindowManager = null;
    trayService?.destroy();
    trayService = null;

    clearWorkspaceCacheIfEnabled();

    if (dbAdapter) {
      event.preventDefault();
      void closeAdapter().finally(() => {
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
