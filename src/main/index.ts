import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  nativeImage,
  net,
  protocol,
  shell,
} from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  IPC_CHANNELS,
  type AppInfo,
  type DatabaseHealthSummary,
} from '../shared/ipc';
import {
  createDatabaseAdapter,
  MigrationRunner,
  ProjectRepository,
  TaskRepository,
  type DatabaseAdapter,
} from './db';
import { seedStarterTasksIfNeeded } from './db/seed/seed-tasks';
import { seedStarterProjectsIfNeeded } from './db/seed/seed-projects';
import { ensureProjectsSchema } from './db/migrations/ensure-projects-schema';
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
let projectRepo: ProjectRepository | null = null;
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
    (_e, input: CreateProjectInput) => requireProjectRepo().create(input)
  );
  ipcMain.handle(
    IPC_CHANNELS.PROJECTS_UPDATE,
    (_e, id: string, input: UpdateProjectInput) =>
      requireProjectRepo().update(id, input)
  );
  ipcMain.handle(IPC_CHANNELS.PROJECTS_DELETE, (_e, id: string) =>
    requireProjectRepo().delete(id)
  );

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
    (_e, input: CreateMilestoneInput) => requireProjectRepo().addMilestone(input)
  );
  ipcMain.handle(IPC_CHANNELS.MILESTONES_TOGGLE, (_e, id: string) =>
    requireProjectRepo().toggleMilestone(id)
  );
  ipcMain.handle(
    IPC_CHANNELS.MILESTONES_UPDATE,
    (_e, id: string, input: UpdateMilestoneInput) =>
      requireProjectRepo().updateMilestone(id, input)
  );
  ipcMain.handle(IPC_CHANNELS.MILESTONES_DELETE, (_e, id: string) =>
    requireProjectRepo().deleteMilestone(id)
  );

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
  await ensureProjectsSchema(adapter);
  await seedStarterTasksIfNeeded(adapter);
  await seedStarterProjectsIfNeeded(adapter);

  dbAdapter = adapter;
  taskRepo = new TaskRepository(adapter);
  projectRepo = new ProjectRepository(adapter);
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
