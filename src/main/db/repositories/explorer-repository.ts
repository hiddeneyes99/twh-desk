import crypto from 'node:crypto';
import { BaseRepository } from './base-repository';
import type {
  CreateWorkspaceFolderInput,
  ExplorerSnapshot,
  ExplorerStorageMode,
  UpdateWorkspaceFileInput,
  UpdateWorkspaceFolderInput,
  WorkspaceFileRecord,
  WorkspaceFolderRecord,
} from '../../../shared/explorer';

interface RawFolderRow extends Record<string, unknown> {
  id: string;
  parent_id: string | null;
  project_id: string | null;
  name: string;
  icon: string;
  color: string;
  created_at: string;
  updated_at: string;
}

interface RawFileRow extends Record<string, unknown> {
  id: string;
  folder_id: string | null;
  project_id: string | null;
  task_id: string | null;
  name: string;
  file_path: string;
  storage_mode: string;
  mime_type: string;
  extension: string;
  size_bytes: number;
  created_at: string;
  updated_at: string;
}

function mapFolder(r: RawFolderRow): WorkspaceFolderRecord {
  return {
    id: r.id,
    parentId: r.parent_id,
    projectId: r.project_id,
    name: r.name,
    icon: r.icon,
    color: r.color,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapFile(r: RawFileRow): WorkspaceFileRecord {
  return {
    id: r.id,
    folderId: r.folder_id,
    projectId: r.project_id,
    taskId: r.task_id,
    name: r.name,
    filePath: r.file_path,
    storageMode: (r.storage_mode === 'linked'
      ? 'linked'
      : 'copied') as ExplorerStorageMode,
    mimeType: r.mime_type,
    extension: r.extension,
    sizeBytes: Number(r.size_bytes),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export class ExplorerRepository extends BaseRepository {
  public async list(): Promise<ExplorerSnapshot> {
    const [folderRows, fileRows] = await Promise.all([
      this.db.query<RawFolderRow>(
        `SELECT id, parent_id, project_id, name, icon, color, created_at, updated_at
         FROM workspace_folders
         ORDER BY name ASC;`
      ),
      this.db.query<RawFileRow>(
        `SELECT id, folder_id, project_id, task_id, name, file_path, storage_mode,
                mime_type, extension, size_bytes, created_at, updated_at
         FROM workspace_files
         ORDER BY updated_at DESC;`
      ),
    ]);
    return {
      folders: folderRows.map(mapFolder),
      files: fileRows.map(mapFile),
    };
  }

  public async createFolder(
    input: CreateWorkspaceFolderInput
  ): Promise<WorkspaceFolderRecord> {
    const name = input.name.trim();
    if (!name) throw new Error('Folder name is required.');

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    await this.db.execute(
      `INSERT INTO workspace_folders (
        id, parent_id, project_id, name, icon, color, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        input.parentId ?? null,
        input.projectId ?? null,
        name,
        input.icon ?? 'folder',
        input.color ?? '#36C5F0',
        now,
        now,
      ]
    );
    const row = await this.db.queryOne<RawFolderRow>(
      `SELECT id, parent_id, project_id, name, icon, color, created_at, updated_at
       FROM workspace_folders WHERE id = ?;`,
      [id]
    );
    if (!row) throw new Error('Failed to create workspace folder.');
    return mapFolder(row);
  }

  public async updateFolder(
    id: string,
    input: UpdateWorkspaceFolderInput
  ): Promise<WorkspaceFolderRecord> {
    const existing = await this.db.queryOne<RawFolderRow>(
      `SELECT id, parent_id, project_id, name, icon, color, created_at, updated_at
       FROM workspace_folders WHERE id = ?;`,
      [id]
    );
    if (!existing) throw new Error(`Workspace folder not found: ${id}`);

    const nextName =
      input.name !== undefined ? input.name.trim() : existing.name;
    if (!nextName) throw new Error('Folder name cannot be empty.');

    const now = new Date().toISOString();
    await this.db.execute(
      `UPDATE workspace_folders
       SET name = ?, parent_id = ?, icon = ?, color = ?, updated_at = ?
       WHERE id = ?;`,
      [
        nextName,
        input.parentId !== undefined ? input.parentId : existing.parent_id,
        input.icon ?? existing.icon,
        input.color ?? existing.color,
        now,
        id,
      ]
    );

    const updated = await this.db.queryOne<RawFolderRow>(
      `SELECT id, parent_id, project_id, name, icon, color, created_at, updated_at
       FROM workspace_folders WHERE id = ?;`,
      [id]
    );
    if (!updated) throw new Error('Failed to reload workspace folder.');
    return mapFolder(updated);
  }

  public async deleteFolder(id: string): Promise<boolean> {
    const res = await this.db.execute(
      'DELETE FROM workspace_folders WHERE id = ?;',
      [id]
    );
    return res.changes > 0;
  }

  public async addFile(input: {
    folderId?: string | null;
    projectId?: string | null;
    taskId?: string | null;
    name: string;
    filePath: string;
    storageMode: ExplorerStorageMode;
    mimeType?: string;
    extension?: string;
    sizeBytes?: number;
  }): Promise<WorkspaceFileRecord> {
    const name = input.name.trim();
    if (!name || !input.filePath.trim()) {
      throw new Error('File name and path are required.');
    }

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    await this.db.execute(
      `INSERT INTO workspace_files (
        id, folder_id, project_id, task_id, name, file_path, storage_mode,
        mime_type, extension, size_bytes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        input.folderId ?? null,
        input.projectId ?? null,
        input.taskId ?? null,
        name,
        input.filePath,
        input.storageMode,
        input.mimeType ?? '',
        input.extension ?? '',
        input.sizeBytes ?? 0,
        now,
        now,
      ]
    );

    const row = await this.db.queryOne<RawFileRow>(
      `SELECT id, folder_id, project_id, task_id, name, file_path, storage_mode,
              mime_type, extension, size_bytes, created_at, updated_at
       FROM workspace_files WHERE id = ?;`,
      [id]
    );
    if (!row) throw new Error('Failed to register workspace file.');
    return mapFile(row);
  }

  public async updateFile(
    id: string,
    input: UpdateWorkspaceFileInput
  ): Promise<WorkspaceFileRecord> {
    const existing = await this.db.queryOne<RawFileRow>(
      `SELECT id, folder_id, project_id, task_id, name, file_path, storage_mode,
              mime_type, extension, size_bytes, created_at, updated_at
       FROM workspace_files WHERE id = ?;`,
      [id]
    );
    if (!existing) throw new Error(`Workspace file not found: ${id}`);

    const nextName =
      input.name !== undefined ? input.name.trim() : existing.name;
    if (!nextName) throw new Error('File name cannot be empty.');

    const now = new Date().toISOString();
    await this.db.execute(
      `UPDATE workspace_files
       SET name = ?, folder_id = ?, project_id = ?, task_id = ?, updated_at = ?
       WHERE id = ?;`,
      [
        nextName,
        input.folderId !== undefined ? input.folderId : existing.folder_id,
        input.projectId !== undefined ? input.projectId : existing.project_id,
        input.taskId !== undefined ? input.taskId : existing.task_id,
        now,
        id,
      ]
    );

    const updated = await this.db.queryOne<RawFileRow>(
      `SELECT id, folder_id, project_id, task_id, name, file_path, storage_mode,
              mime_type, extension, size_bytes, created_at, updated_at
       FROM workspace_files WHERE id = ?;`,
      [id]
    );
    if (!updated) throw new Error('Failed to reload workspace file.');
    return mapFile(updated);
  }

  public async getFileById(id: string): Promise<WorkspaceFileRecord | null> {
    const row = await this.db.queryOne<RawFileRow>(
      `SELECT id, folder_id, project_id, task_id, name, file_path, storage_mode,
              mime_type, extension, size_bytes, created_at, updated_at
       FROM workspace_files WHERE id = ?;`,
      [id]
    );
    return row ? mapFile(row) : null;
  }

  public async deleteFile(id: string): Promise<boolean> {
    const res = await this.db.execute(
      'DELETE FROM workspace_files WHERE id = ?;',
      [id]
    );
    return res.changes > 0;
  }
}
