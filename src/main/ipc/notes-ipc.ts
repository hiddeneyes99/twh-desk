import { dialog, type BrowserWindow, type IpcMain } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { FileRecord } from '../../shared/explorer';
import { IPC_CHANNELS } from '../../shared/ipc';
import type {
  CreateFolderInput,
  CreateNoteInput,
  CreateNoteTemplateInput,
  FolderKind,
  NoteExportFormat,
  NotesListFilter,
  UpdateNoteInput,
} from '../../shared/notes';
import type { DatabaseAdapter } from '../db/adapter';
import type { NoteRepository } from '../db/repositories/note-repository';
import type { EntityBus } from '../events/entity-bus';
import { NoteExportService } from '../services/note-export-service';
import { getStorageDirectoryPath } from '../storage/storage-paths';

export interface NotesIpcDeps {
  ipcMain: IpcMain;
  getNoteRepo: () => NoteRepository;
  getDb: () => DatabaseAdapter;
  getDataRoot: () => string;
  getMainWindow: () => BrowserWindow | null;
  entityBus: EntityBus;
  exportService?: NoteExportService;
}

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.json': 'application/json',
  '.csv': 'text/csv',
  '.html': 'text/html',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.zip': 'application/zip',
};

const EXT_BY_MIME: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
  'image/bmp': '.bmp',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'text/markdown': '.md',
};

function sanitizeAssetFilename(rawName: string, fallbackExt = ''): string {
  const base = path
    .basename(rawName || 'asset')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '-');
  const ext = path.extname(base);
  if (!ext && fallbackExt) {
    return `${base}${fallbackExt}`;
  }
  return base || `asset${fallbackExt}`;
}

function buildAssetUrl(storagePath: string): string {
  const encoded = storagePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `twh-asset://local/${encoded}`;
}

export function registerNotesIpc({
  ipcMain,
  getNoteRepo,
  getDb,
  getDataRoot,
  getMainWindow,
  entityBus,
  exportService = new NoteExportService(),
}: NotesIpcDeps): void {
  ipcMain.handle(IPC_CHANNELS.FOLDERS_LIST, (_e, kind?: FolderKind) =>
    getNoteRepo().listFolders(kind)
  );

  ipcMain.handle(
    IPC_CHANNELS.FOLDERS_CREATE,
    async (_e, input: CreateFolderInput) => {
      const created = await getNoteRepo().createFolder(input);
      entityBus.emitChange('folders', 'created', created.id);
      return created;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.FOLDERS_RENAME,
    async (_e, id: string, name: string) => {
      const updated = await getNoteRepo().renameFolder(id, name);
      entityBus.emitChange('folders', 'updated', updated.id);
      return updated;
    }
  );

  ipcMain.handle(IPC_CHANNELS.FOLDERS_DELETE, async (_e, id: string) => {
    const deleted = await getNoteRepo().deleteFolder(id);
    if (deleted) {
      entityBus.emitChange('folders', 'deleted', id);
      entityBus.emitChange('notes', 'synced');
    }
    return deleted;
  });

  ipcMain.handle(IPC_CHANNELS.NOTES_LIST, (_e, filter?: NotesListFilter) =>
    getNoteRepo().list(filter)
  );

  ipcMain.handle(IPC_CHANNELS.NOTES_GET, (_e, id: string) =>
    getNoteRepo().getById(id)
  );

  ipcMain.handle(
    IPC_CHANNELS.NOTES_CREATE,
    async (_e, input: CreateNoteInput) => {
      const created = await getNoteRepo().create(input);
      entityBus.emitChange('notes', 'created', created.id);
      if (
        (input.linkedProjectIds && input.linkedProjectIds.length > 0) ||
        (input.linkedTaskIds && input.linkedTaskIds.length > 0)
      ) {
        entityBus.emitChange('links', 'created');
      }
      return created;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.NOTES_UPDATE,
    async (_e, id: string, input: UpdateNoteInput) => {
      const updated = await getNoteRepo().update(id, input);
      entityBus.emitChange('notes', 'updated', updated.id);
      return updated;
    }
  );

  ipcMain.handle(IPC_CHANNELS.NOTES_DELETE, async (_e, id: string) => {
    const deleted = await getNoteRepo().delete(id);
    if (deleted) {
      entityBus.emitChange('notes', 'deleted', id);
      entityBus.emitChange('links', 'deleted');
    }
    return deleted;
  });

  ipcMain.handle(IPC_CHANNELS.NOTES_SEARCH, (_e, query: string) =>
    getNoteRepo().search(query)
  );

  ipcMain.handle(IPC_CHANNELS.NOTES_LIST_TEMPLATES, () =>
    getNoteRepo().listTemplates()
  );

  ipcMain.handle(
    IPC_CHANNELS.NOTES_CREATE_TEMPLATE,
    async (_e, input: CreateNoteTemplateInput) => {
      const created = await getNoteRepo().createTemplate(input);
      entityBus.emitChange('notes', 'synced');
      return created;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.NOTES_ATTACH_FILE,
    async (
      _e,
      noteId: string,
      payload?: { fileName?: string; mimeType?: string; bytesBase64?: string }
    ): Promise<FileRecord | null> => {
      const note = await getNoteRepo().getById(noteId);
      if (!note) {
        throw new Error(`Note "${noteId}" not found.`);
      }

      const dataRoot = getDataRoot();
      const assetsDir = getStorageDirectoryPath(dataRoot, 'Notes Assets');
      fs.mkdirSync(assetsDir, { recursive: true });

      const fileId = crypto.randomUUID();
      let displayName: string;
      let mimeType: string;
      let originalPath: string | null = null;
      let fileBuffer: Buffer;

      if (payload?.bytesBase64) {
        const cleanBase64 = payload.bytesBase64.replace(
          /^data:[^;]+;base64,/,
          ''
        );
        fileBuffer = Buffer.from(cleanBase64, 'base64');
        mimeType = payload.mimeType || 'image/png';
        const fallbackExt = EXT_BY_MIME[mimeType] ?? '.png';
        displayName = sanitizeAssetFilename(
          payload.fileName || `pasted-image-${Date.now()}${fallbackExt}`,
          fallbackExt
        );
      } else {
        const win = getMainWindow();
        const openOpts = {
          title: `Attach File to "${note.title}"`,
          properties: ['openFile' as const],
        };
        const selection =
          win && !win.isDestroyed()
            ? await dialog.showOpenDialog(win, openOpts)
            : await dialog.showOpenDialog(openOpts);

        if (selection.canceled || selection.filePaths.length === 0) {
          return null;
        }

        const sourcePath = selection.filePaths[0];
        originalPath = sourcePath;
        fileBuffer = fs.readFileSync(sourcePath);
        const ext = path.extname(sourcePath).toLowerCase();
        mimeType = MIME_BY_EXT[ext] ?? 'application/octet-stream';
        displayName = sanitizeAssetFilename(path.basename(sourcePath));
      }

      const diskFileName = `${fileId}-${displayName}`;
      const destFilePath = path.join(assetsDir, diskFileName);
      fs.writeFileSync(destFilePath, fileBuffer);

      const storagePath = `Notes Assets/${diskFileName}`;
      const sizeBytes = fileBuffer.length;
      const sha256 = crypto
        .createHash('sha256')
        .update(fileBuffer)
        .digest('hex');
      const now = new Date().toISOString();
      const linkId = crypto.randomUUID();

      await getDb().runInTransaction([
        {
          sql: `
            INSERT INTO files (
              id, folder_id, display_name, storage_path, original_path,
              mime_type, size_bytes, sha256, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
          `,
          params: [
            fileId,
            note.folderId,
            displayName,
            storagePath,
            originalPath,
            mimeType,
            sizeBytes,
            sha256,
            now,
            now,
          ],
        },
        {
          sql: `
            INSERT OR IGNORE INTO entity_links (
              id, source_type, source_id, target_type, target_id, link_role, created_at
            ) VALUES (?, 'note', ?, 'file', ?, 'attachment', ?);
          `,
          params: [linkId, noteId, fileId, now],
        },
      ]);

      entityBus.emitChange('files', 'created', fileId);
      entityBus.emitChange('links', 'created', linkId);
      entityBus.emitChange('notes', 'updated', noteId);

      return {
        id: fileId,
        folderId: note.folderId,
        displayName,
        storagePath,
        assetUrl: buildAssetUrl(storagePath),
        originalPath,
        mimeType,
        sizeBytes,
        sha256,
        createdAt: now,
        updatedAt: now,
      };
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.NOTES_EXPORT,
    async (_e, noteId: string, format: NoteExportFormat) => {
      const note = await getNoteRepo().getById(noteId);
      if (!note) {
        throw new Error(`Note "${noteId}" not found.`);
      }
      return exportService.exportNote({
        note,
        format,
        dataRoot: getDataRoot(),
        parentWindow: getMainWindow(),
      });
    }
  );
}
