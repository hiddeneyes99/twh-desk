import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  nativeImage,
  net,
  Notification,
  protocol,
  shell,
} from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  IPC_CHANNELS,
  type AppInfo,
  type DatabaseHealthSummary,
} from '../shared/ipc';
import {
  CalendarRepository,
  createDatabaseAdapter,
  ExplorerRepository,
  MetadataRepository,
  MigrationRunner,
  NoteRepository,
  ProjectRepository,
  TaskRepository,
  type DatabaseAdapter,
} from './db';
import { seedStarterTasksIfNeeded } from './db/seed/seed-tasks';
import { seedStarterProjectsIfNeeded } from './db/seed/seed-projects';
import { seedStarterNotesIfNeeded } from './db/seed/seed-notes';
import { ensureProjectsSchema } from './db/migrations/ensure-projects-schema';
import { ensureNotesSchema } from './db/migrations/ensure-notes-schema';
import { ensureExplorerSchema } from './db/migrations/ensure-explorer-schema';
import { ensureCalendarSchema } from './db/migrations/ensure-calendar-schema';
import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
} from '../shared/settings';
import type {
  CreateCalendarEventInput,
  UpdateCalendarEventInput,
} from '../shared/calendar';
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
let dbAdapter: DatabaseAdapter | null = null;
let taskRepo: TaskRepository | null = null;
let projectRepo: ProjectRepository | null = null;
let noteRepo: NoteRepository | null = null;
let explorerRepo: ExplorerRepository | null = null;
let calendarRepo: CalendarRepository | null = null;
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
  ipcMain.handle(IPC_CHANNELS.NOTES_CREATE, (_e, input: CreateNoteInput) =>
    requireNoteRepo().create(input)
  );
  ipcMain.handle(
    IPC_CHANNELS.NOTES_UPDATE,
    (_e, id: string, input: UpdateNoteInput) =>
      requireNoteRepo().update(id, input)
  );
  ipcMain.handle(IPC_CHANNELS.NOTES_DELETE, (_e, id: string) =>
    requireNoteRepo().delete(id)
  );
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
    (_e, input: CreateWorkspaceFolderInput) =>
      requireExplorerRepo().createFolder(input)
  );
  ipcMain.handle(
    IPC_CHANNELS.EXPLORER_UPDATE_FOLDER,
    (_e, id: string, input: UpdateWorkspaceFolderInput) =>
      requireExplorerRepo().updateFolder(id, input)
  );
  ipcMain.handle(IPC_CHANNELS.EXPLORER_DELETE_FOLDER, (_e, id: string) =>
    requireExplorerRepo().deleteFolder(id)
  );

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
    (_e, id: string, input: UpdateWorkspaceFileInput) =>
      requireExplorerRepo().updateFile(id, input)
  );
  ipcMain.handle(IPC_CHANNELS.EXPLORER_DELETE_FILE, (_e, id: string) =>
    requireExplorerRepo().deleteFile(id)
  );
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
    (_e, input: CreateCalendarEventInput) =>
      requireCalendarRepo().createEvent(input)
  );
  ipcMain.handle(
    IPC_CHANNELS.CALENDAR_UPDATE,
    (_e, id: string, input: UpdateCalendarEventInput) =>
      requireCalendarRepo().updateEvent(id, input)
  );
  ipcMain.handle(IPC_CHANNELS.CALENDAR_DELETE, (_e, id: string) =>
    requireCalendarRepo().deleteEvent(id)
  );

  // Settings & Storage Management (Phase 8)
  const SETTINGS_KEY = 'app.settings.v1';
  const mergeSettings = (raw: string | null): AppSettings => {
    if (!raw) return DEFAULT_APP_SETTINGS;
    try {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        general: { ...DEFAULT_APP_SETTINGS.general, ...parsed.general },
        appearance: { ...DEFAULT_APP_SETTINGS.appearance, ...parsed.appearance },
        dashboard: { ...DEFAULT_APP_SETTINGS.dashboard, ...parsed.dashboard },
        tasks: { ...DEFAULT_APP_SETTINGS.tasks, ...parsed.tasks },
        projects: { ...DEFAULT_APP_SETTINGS.projects, ...parsed.projects },
        notes: { ...DEFAULT_APP_SETTINGS.notes, ...parsed.notes },
        calendar: { ...DEFAULT_APP_SETTINGS.calendar, ...parsed.calendar },
        notifications: {
          ...DEFAULT_APP_SETTINGS.notifications,
          ...parsed.notifications,
        },
        privacy: { ...DEFAULT_APP_SETTINGS.privacy, ...parsed.privacy },
        integrations: {
          ...DEFAULT_APP_SETTINGS.integrations,
          ...parsed.integrations,
        },
      };
    } catch {
      return DEFAULT_APP_SETTINGS;
    }
  };

  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, async () => {
    if (!dbAdapter) return DEFAULT_APP_SETTINGS;
    const meta = new MetadataRepository(dbAdapter);
    const rec = await meta.get(SETTINGS_KEY);
    return mergeSettings(rec?.value ?? null);
  });

  ipcMain.handle(
    IPC_CHANNELS.SETTINGS_SAVE,
    async (_e, next: AppSettings) => {
      if (!dbAdapter) throw new Error('Database is not initialized.');
      const meta = new MetadataRepository(dbAdapter);
      const merged = mergeSettings(JSON.stringify(next));
      await meta.set(SETTINGS_KEY, JSON.stringify(merged));
      return merged;
    }
  );

  ipcMain.handle(IPC_CHANNELS.SETTINGS_RESET, async () => {
    if (!dbAdapter) return DEFAULT_APP_SETTINGS;
    const meta = new MetadataRepository(dbAdapter);
    await meta.set(SETTINGS_KEY, JSON.stringify(DEFAULT_APP_SETTINGS));
    return DEFAULT_APP_SETTINGS;
  });

  ipcMain.handle(IPC_CHANNELS.STORAGE_GET_STATS, async () => {
    if (!activeStorageConfig || !dbAdapter) {
      throw new Error('Storage or database unavailable.');
    }
    const backupsDir = path.join(activeStorageConfig.dataRoot, 'Backups');
    const [health, dbStat, backupEntries] = await Promise.all([
      dbAdapter.healthCheck(),
      fs.stat(activeStorageConfig.databaseFile).catch(() => null),
      fs.readdir(backupsDir).catch(() => []),
    ]);
    return {
      dataRoot: activeStorageConfig.dataRoot,
      databaseFile: activeStorageConfig.databaseFile,
      databaseBytes: dbStat?.size ?? 0,
      backupsDir,
      backupsCount: backupEntries.filter((f) => f.endsWith('.db')).length,
      schemaVersion: health.schemaVersion,
      journalMode: health.journalMode,
      integrityOk: health.integrityOk,
    };
  });

  ipcMain.handle(IPC_CHANNELS.STORAGE_CREATE_BACKUP, async () => {
    if (!activeStorageConfig) throw new Error('Storage unavailable.');
    const backupsDir = path.join(activeStorageConfig.dataRoot, 'Backups');
    await fs.mkdir(backupsDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const dest = path.join(backupsDir, `twh-desk-backup-${stamp}.db`);
    await fs.copyFile(activeStorageConfig.databaseFile, dest);
    return dest;
  });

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

  ipcMain.handle(IPC_CHANNELS.STORAGE_OPEN_DATA_FOLDER, async () => {
    if (!activeStorageConfig) throw new Error('Storage unavailable.');
    await shell.openPath(activeStorageConfig.dataRoot);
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

  ipcMain.handle(IPC_CHANNELS.NOTIFICATIONS_TEST, () => {
    if (!Notification.isSupported()) return false;
    new Notification({
      title: 'TWH Desk',
      body: 'Desktop notifications are active and working.',
    }).show();
    return true;
  });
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
  await ensureNotesSchema(adapter);
  await ensureExplorerSchema(adapter);
  await ensureCalendarSchema(adapter);
  await seedStarterTasksIfNeeded(adapter);
  await seedStarterProjectsIfNeeded(adapter);
  await seedStarterNotesIfNeeded(adapter);

  dbAdapter = adapter;
  taskRepo = new TaskRepository(adapter);
  projectRepo = new ProjectRepository(adapter);
  noteRepo = new NoteRepository(adapter);
  explorerRepo = new ExplorerRepository(adapter);
  calendarRepo = new CalendarRepository(adapter);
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

    mainWindow = createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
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
