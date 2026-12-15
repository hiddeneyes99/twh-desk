import type { BrowserWindow, IpcMain } from 'electron';
import type { ExplorerLocation } from '../../shared/explorer';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { EntityType, LinkRole } from '../../shared/projects';
import type { FileRepository } from '../db/repositories/file-repository';
import type { EntityBus } from '../events/entity-bus';
import type { FileService } from '../services/file-service';

export interface ExplorerIpcDeps {
  ipcMain: IpcMain;
  getFileRepo: () => FileRepository;
  getFileService: () => FileService;
  getMainWindow: () => BrowserWindow | null;
  entityBus: EntityBus;
}

export function registerExplorerIpc({
  ipcMain,
  getFileRepo,
  getFileService,
  getMainWindow,
  entityBus,
}: ExplorerIpcDeps): void {
  ipcMain.handle(
    IPC_CHANNELS.EXPLORER_LIST_ENTRIES,
    (_e, location: ExplorerLocation) =>
      getFileRepo().listExplorerEntries(location)
  );

  ipcMain.handle(
    IPC_CHANNELS.EXPLORER_UPLOAD_FILES,
    async (
      _e,
      folderId: string | null,
      targetLink?: {
        entityType: EntityType;
        entityId: string;
        linkRole?: LinkRole;
      }
    ) => {
      const result = await getFileService().uploadWithDialog(
        getMainWindow(),
        folderId,
        targetLink
      );
      if (!result.cancelled && result.files.length > 0) {
        entityBus.emitChange('files', 'created');
        if (targetLink?.entityId) {
          entityBus.emitChange('links', 'created', targetLink.entityId);
          if (targetLink.entityType === 'project') {
            entityBus.emitChange('projects', 'updated', targetLink.entityId);
          } else if (targetLink.entityType === 'task') {
            entityBus.emitChange('tasks', 'updated', targetLink.entityId);
          } else if (targetLink.entityType === 'note') {
            entityBus.emitChange('notes', 'updated', targetLink.entityId);
          }
        }
      }
      return result;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.EXPLORER_RENAME_FILE,
    async (_e, id: string, displayName: string) => {
      const renamed = await getFileRepo().rename(id, displayName);
      entityBus.emitChange('files', 'updated', renamed.id);
      return renamed;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.EXPLORER_DELETE_FILE,
    async (_e, id: string) => {
      const deleted = await getFileService().deleteFile(id);
      if (deleted) {
        entityBus.emitChange('files', 'deleted', id);
        entityBus.emitChange('links', 'deleted', id);
      }
      return deleted;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.EXPLORER_READ_PREVIEW_TEXT,
    (_e, fileId: string) => getFileService().readPreviewText(fileId)
  );

  ipcMain.handle(IPC_CHANNELS.EXPLORER_OPEN_FILE_OS, (_e, fileId: string) =>
    getFileService().openFileInOs(fileId)
  );

  ipcMain.handle(IPC_CHANNELS.EXPLORER_REVEAL_FILE_OS, (_e, fileId: string) =>
    getFileService().revealFileInExplorer(fileId)
  );
}
