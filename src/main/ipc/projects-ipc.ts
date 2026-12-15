import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { dialog, type BrowserWindow, type IpcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc';
import type {
  CreateEntityLinkInput,
  CreateMilestoneInput,
  CreateProjectInput,
  EntityType,
  UpdateMilestoneInput,
  UpdateProjectInput,
} from '../../shared/projects';
import type { EntityLinkRepository } from '../db/repositories/entity-link-repository';
import type { ProjectRepository } from '../db/repositories/project-repository';
import type { EntityBus } from '../events/entity-bus';
import { getStorageDirectoryPath } from '../storage/storage-paths';

export interface ProjectsIpcDeps {
  ipcMain: IpcMain;
  getProjectRepo: () => ProjectRepository;
  getLinkRepo: () => EntityLinkRepository;
  getDataRoot: () => string;
  getMainWindow?: () => BrowserWindow | null;
  entityBus: EntityBus;
}

const ALLOWED_IMAGE_EXTS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.svg',
  '.gif',
]);

function removeStoredProjectAssetIfLocal(
  dataRoot: string,
  relPath: string | null | undefined
): void {
  if (!relPath || relPath.startsWith('preset:')) return;
  const projectFilesDir = path.resolve(
    getStorageDirectoryPath(dataRoot, 'Project Files')
  );
  const candidate = path.resolve(dataRoot, relPath);
  const rel = path.relative(projectFilesDir, candidate);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return;
  try {
    if (fs.existsSync(candidate)) {
      fs.unlinkSync(candidate);
    }
  } catch {
    // Ignore transient file lock on cleanup
  }
}

export function registerProjectsIpc({
  ipcMain,
  getProjectRepo,
  getLinkRepo,
  getDataRoot,
  getMainWindow,
  entityBus,
}: ProjectsIpcDeps): void {
  ipcMain.handle(IPC_CHANNELS.PROJECTS_LIST, () => getProjectRepo().list());

  ipcMain.handle(IPC_CHANNELS.PROJECTS_GET, (_e, id: string) =>
    getProjectRepo().getById(id)
  );

  ipcMain.handle(
    IPC_CHANNELS.PROJECTS_CREATE,
    async (_e, input: CreateProjectInput) => {
      const created = await getProjectRepo().create(input);
      entityBus.emitChange('projects', 'created', created.id);
      return created;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.PROJECTS_UPDATE,
    async (_e, id: string, input: UpdateProjectInput) => {
      const existing = await getProjectRepo().getById(id);
      const updated = await getProjectRepo().update(id, input);

      if (existing) {
        const dataRoot = getDataRoot();
        if (
          existing.iconType === 'custom' &&
          (updated.iconType !== 'custom' || updated.iconValue !== existing.iconValue)
        ) {
          removeStoredProjectAssetIfLocal(dataRoot, existing.iconValue);
        }
        if (
          existing.coverImagePath &&
          updated.coverImagePath !== existing.coverImagePath
        ) {
          removeStoredProjectAssetIfLocal(dataRoot, existing.coverImagePath);
        }
      }

      entityBus.emitChange('projects', 'updated', updated.id);
      return updated;
    }
  );

  ipcMain.handle(IPC_CHANNELS.PROJECTS_DELETE, async (_e, id: string) => {
    const existing = await getProjectRepo().getById(id);
    const deleted = await getProjectRepo().delete(id);
    if (deleted) {
      if (existing) {
        const dataRoot = getDataRoot();
        if (existing.iconType === 'custom') {
          removeStoredProjectAssetIfLocal(dataRoot, existing.iconValue);
        }
        if (existing.coverImagePath) {
          removeStoredProjectAssetIfLocal(dataRoot, existing.coverImagePath);
        }
      }
      entityBus.emitChange('projects', 'deleted', id);
      entityBus.emitChange('links', 'deleted');
      entityBus.emitChange('tasks', 'synced');
      entityBus.emitChange('calendar', 'synced');
    }
    return deleted;
  });

  ipcMain.handle(
    IPC_CHANNELS.PROJECTS_UPLOAD_ASSET,
    async (_e, projectId: string, kind: 'icon' | 'cover') => {
      const existing = await getProjectRepo().getById(projectId);
      if (!existing) {
        throw new Error(`Project "${projectId}" not found.`);
      }

      const parentWin = getMainWindow?.() ?? null;
      const dialogOptions: Electron.OpenDialogOptions = {
        title:
          kind === 'icon'
            ? 'Select Project Icon Image'
            : 'Select Project Cover Image',
        properties: ['openFile'],
        filters: [
          {
            name: 'Images',
            extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif'],
          },
        ],
      };

      const result = parentWin
        ? await dialog.showOpenDialog(parentWin, dialogOptions)
        : await dialog.showOpenDialog(dialogOptions);

      if (result.canceled || result.filePaths.length === 0) {
        return null;
      }

      const sourcePath = result.filePaths[0];
      const ext = path.extname(sourcePath).toLowerCase();
      if (!ALLOWED_IMAGE_EXTS.has(ext)) {
        throw new Error(
          `Unsupported image format "${ext || 'unknown'}". Use PNG, JPG, WebP, SVG, or GIF.`
        );
      }

      const dataRoot = getDataRoot();
      const projectFilesDir = getStorageDirectoryPath(dataRoot, 'Project Files');
      fs.mkdirSync(projectFilesDir, { recursive: true });

      const safeFileName = `${projectId}-${kind}-${crypto.randomUUID().slice(0, 8)}${ext}`;
      const destPath = path.join(projectFilesDir, safeFileName);
      fs.copyFileSync(sourcePath, destPath);

      const relPath = `Project Files/${safeFileName}`;
      const patch: UpdateProjectInput =
        kind === 'icon'
          ? { iconType: 'custom', iconValue: relPath }
          : { coverImagePath: relPath };

      const updated = await getProjectRepo().update(projectId, patch);

      if (kind === 'icon' && existing.iconType === 'custom') {
        removeStoredProjectAssetIfLocal(dataRoot, existing.iconValue);
      }
      if (kind === 'cover' && existing.coverImagePath) {
        removeStoredProjectAssetIfLocal(dataRoot, existing.coverImagePath);
      }

      entityBus.emitChange('projects', 'updated', updated.id);
      return updated;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.MILESTONES_CREATE,
    async (_e, input: CreateMilestoneInput) => {
      const created = await getProjectRepo().createMilestone(input);
      entityBus.emitChange('milestones', 'created', created.id);
      entityBus.emitChange('projects', 'updated', created.projectId);
      return created;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.MILESTONES_UPDATE,
    async (_e, id: string, input: UpdateMilestoneInput) => {
      const updated = await getProjectRepo().updateMilestone(id, input);
      entityBus.emitChange('milestones', 'updated', updated.id);
      entityBus.emitChange('projects', 'updated', updated.projectId);
      return updated;
    }
  );

  ipcMain.handle(IPC_CHANNELS.MILESTONES_DELETE, async (_e, id: string) => {
    const existing = await getProjectRepo().getMilestoneById(id);
    const deleted = await getProjectRepo().deleteMilestone(id);
    if (deleted) {
      entityBus.emitChange('milestones', 'deleted', id);
      if (existing) {
        entityBus.emitChange('projects', 'updated', existing.projectId);
      }
      entityBus.emitChange('links', 'deleted');
    }
    return deleted;
  });

  ipcMain.handle(
    IPC_CHANNELS.LINKS_LIST_FOR,
    (_e, entityType: EntityType, entityId: string) =>
      getLinkRepo().listFor(entityType, entityId)
  );

  ipcMain.handle(
    IPC_CHANNELS.LINKS_CREATE,
    async (_e, input: CreateEntityLinkInput) => {
      const created = await getLinkRepo().create(input);
      entityBus.emitChange('links', 'created', created.id);
      if (created.sourceType === 'project') {
        entityBus.emitChange('projects', 'updated', created.sourceId);
      } else if (created.targetType === 'project') {
        entityBus.emitChange('projects', 'updated', created.targetId);
      }
      return created;
    }
  );

  ipcMain.handle(IPC_CHANNELS.LINKS_DELETE, async (_e, id: string) => {
    const existing = await getLinkRepo().getById(id);
    const deleted = await getLinkRepo().delete(id);
    if (deleted) {
      entityBus.emitChange('links', 'deleted', id);
      if (existing?.sourceType === 'project') {
        entityBus.emitChange('projects', 'updated', existing.sourceId);
      } else if (existing?.targetType === 'project') {
        entityBus.emitChange('projects', 'updated', existing.targetId);
      }
    }
    return deleted;
  });
}
