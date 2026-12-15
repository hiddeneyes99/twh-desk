import crypto from 'node:crypto';
import type {
  ExplorerEntry,
  ExplorerLocation,
  FileRecord,
} from '../../../shared/explorer';
import type { TaskPriority } from '../../../shared/tasks';
import type { SqlOperation } from '../adapter';
import { BaseRepository } from './base-repository';

interface RawFileRow extends Record<string, unknown> {
  id: string;
  folder_id: string | null;
  display_name: string;
  storage_path: string;
  original_path: string | null;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  created_at: string;
  updated_at: string;
}

interface RawFolderRow extends Record<string, unknown> {
  id: string;
  parent_id: string | null;
  name: string;
  kind: string;
  created_at: string;
  updated_at: string;
}

interface RawProjectSummaryRow extends Record<string, unknown> {
  id: string;
  name: string;
  status: string;
  priority: string;
  updated_at: string;
  task_count: number;
  note_count: number;
  file_count: number;
}

interface RawProjectRow extends Record<string, unknown> {
  id: string;
  name: string;
  status: string;
  priority: string;
  updated_at: string;
}

interface RawMilestoneRow extends Record<string, unknown> {
  id: string;
  project_id: string;
  title: string;
  target_date: string | null;
  status: string;
  updated_at: string;
}

interface RawTaskSummaryRow extends Record<string, unknown> {
  id: string;
  project_id: string | null;
  project_name: string | null;
  title: string;
  status: string;
  priority: string;
  due_date: string | null;
  updated_at: string;
  subtask_count: number;
}

interface RawSubtaskProjectRow extends Record<string, unknown> {
  id: string;
  task_id: string;
  title: string;
  is_completed: number;
  due_date: string | null;
  updated_at: string;
  parent_title: string;
  parent_priority: string;
}

interface RawNoteRow extends Record<string, unknown> {
  id: string;
  folder_id: string | null;
  title: string;
  is_pinned: number;
  is_favorite: number;
  updated_at: string;
}

export interface CreateFileInput {
  id?: string;
  folderId?: string | null;
  displayName: string;
  storagePath: string;
  originalPath?: string | null;
  mimeType?: string;
  sizeBytes?: number;
  sha256?: string;
}

export function buildAssetUrl(storagePath: string): string {
  const normalized = storagePath
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  const encoded = normalized
    .split('/')
    .filter((segment) => segment.length > 0)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `twh-asset://local/${encoded}`;
}

function mapFileRow(row: RawFileRow): FileRecord {
  const normalizedStoragePath = row.storage_path.replace(/\\/g, '/');
  return {
    id: row.id,
    folderId: row.folder_id,
    displayName: row.display_name,
    storagePath: normalizedStoragePath,
    assetUrl: buildAssetUrl(normalizedStoragePath),
    originalPath: row.original_path,
    mimeType: row.mime_type || 'application/octet-stream',
    sizeBytes: Number(row.size_bytes ?? 0),
    sha256: row.sha256 || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class FileRepository extends BaseRepository {
  public async listFiles(folderId?: string | null): Promise<FileRecord[]> {
    let rows: RawFileRow[];
    if (folderId === undefined) {
      rows = await this.db.query<RawFileRow>(
        'SELECT * FROM files ORDER BY display_name ASC, created_at DESC;'
      );
    } else if (folderId === null) {
      rows = await this.db.query<RawFileRow>(
        'SELECT * FROM files WHERE folder_id IS NULL ORDER BY display_name ASC, created_at DESC;'
      );
    } else {
      rows = await this.db.query<RawFileRow>(
        'SELECT * FROM files WHERE folder_id = ? ORDER BY display_name ASC, created_at DESC;',
        [folderId]
      );
    }
    return rows.map(mapFileRow);
  }

  public async getById(id: string): Promise<FileRecord | null> {
    const row = await this.db.queryOne<RawFileRow>(
      'SELECT * FROM files WHERE id = ?;',
      [id]
    );
    return row ? mapFileRow(row) : null;
  }

  public async create(input: CreateFileInput): Promise<FileRecord> {
    const displayName = input.displayName.trim();
    if (!displayName) {
      throw new Error('File display name is required.');
    }
    const storagePath = input.storagePath.trim().replace(/\\/g, '/');
    if (!storagePath) {
      throw new Error('File storage path is required.');
    }

    const id = input.id ?? crypto.randomUUID();
    const now = new Date().toISOString();

    await this.db.execute(
      `
        INSERT INTO files (
          id, folder_id, display_name, storage_path, original_path,
          mime_type, size_bytes, sha256, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
      `,
      [
        id,
        input.folderId ?? null,
        displayName,
        storagePath,
        input.originalPath ?? null,
        input.mimeType ?? 'application/octet-stream',
        Math.max(0, Number(input.sizeBytes ?? 0)),
        input.sha256 ?? '',
        now,
        now,
      ]
    );

    const created = await this.getById(id);
    if (!created) {
      throw new Error('Failed to load created file record.');
    }
    return created;
  }

  public async rename(id: string, displayName: string): Promise<FileRecord> {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error(`File "${id}" not found.`);
    }
    const nextName = displayName.trim();
    if (!nextName) {
      throw new Error('File display name cannot be empty.');
    }

    const now = new Date().toISOString();
    await this.db.execute(
      'UPDATE files SET display_name = ?, updated_at = ? WHERE id = ?;',
      [nextName, now, id]
    );

    const updated = await this.getById(id);
    if (!updated) {
      throw new Error('Failed to load renamed file record.');
    }
    return updated;
  }

  public async move(id: string, folderId: string | null): Promise<FileRecord> {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error(`File "${id}" not found.`);
    }

    const now = new Date().toISOString();
    await this.db.execute(
      'UPDATE files SET folder_id = ?, updated_at = ? WHERE id = ?;',
      [folderId, now, id]
    );

    const updated = await this.getById(id);
    if (!updated) {
      throw new Error('Failed to load moved file record.');
    }
    return updated;
  }

  public async countByStoragePath(storagePath: string): Promise<number> {
    const normalized = storagePath.replace(/\\/g, '/');
    const row = await this.db.queryOne<{ count: number }>(
      'SELECT COUNT(*) AS count FROM files WHERE storage_path = ?;',
      [normalized]
    );
    return Number(row?.count ?? 0);
  }

  public async delete(id: string): Promise<boolean> {
    const ops: SqlOperation[] = [
      {
        sql: "DELETE FROM entity_tags WHERE entity_type = 'file' AND entity_id = ?;",
        params: [id],
      },
      {
        sql: `
          DELETE FROM entity_links
          WHERE (source_type = 'file' AND source_id = ?)
             OR (target_type = 'file' AND target_id = ?);
        `,
        params: [id, id],
      },
      {
        sql: 'DELETE FROM files WHERE id = ?;',
        params: [id],
      },
    ];

    const results = await this.db.runInTransaction(ops);
    return (results[results.length - 1]?.changes ?? 0) > 0;
  }

  public async listExplorerEntries(
    location: ExplorerLocation
  ): Promise<ExplorerEntry[]> {
    if (location === 'root') {
      return this.listRootEntries();
    }
    if (location === 'projects') {
      return this.listProjectFolderEntries();
    }
    if (location === 'notes') {
      return this.listNotesRootEntries();
    }
    if (location === 'tasks') {
      return this.listTasksRootEntries();
    }
    if (location === 'attachments') {
      return this.listAttachmentsRootEntries();
    }
    if (location.startsWith('project:')) {
      const projectId = location.slice('project:'.length);
      return this.listSingleProjectEntries(projectId);
    }
    if (location.startsWith('folder:')) {
      const folderId = location.slice('folder:'.length);
      return this.listFolderEntries(folderId);
    }
    return [];
  }

  private async listRootEntries(): Promise<ExplorerEntry[]> {
    const now = new Date().toISOString();
    const [countsRow, workspaceFolders] = await Promise.all([
      this.db.queryOne<{
        project_count: number;
        note_count: number;
        active_task_count: number;
        file_count: number;
        latest_project: string | null;
        latest_note: string | null;
        latest_task: string | null;
        latest_file: string | null;
      }>(`
        SELECT
          (SELECT COUNT(*) FROM projects WHERE status != 'archived') AS project_count,
          (SELECT COUNT(*) FROM notes) AS note_count,
          (SELECT COUNT(*) FROM tasks WHERE status != 'completed') AS active_task_count,
          (SELECT COUNT(*) FROM files) AS file_count,
          (SELECT MAX(updated_at) FROM projects) AS latest_project,
          (SELECT MAX(updated_at) FROM notes) AS latest_note,
          (SELECT MAX(updated_at) FROM tasks) AS latest_task,
          (SELECT MAX(updated_at) FROM files) AS latest_file;
      `),
      this.db.query<RawFolderRow>(
        `SELECT * FROM folders
         WHERE parent_id IS NULL AND kind = 'workspace'
         ORDER BY name ASC;`
      ),
    ]);

    const roots: ExplorerEntry[] = [
      {
        kind: 'virtual_root',
        id: 'root-projects',
        name: 'Projects',
        subtitle: `${Number(countsRow?.project_count ?? 0)} active projects`,
        modifiedAt: countsRow?.latest_project ?? now,
        sizeBytes: null,
        targetLocation: 'projects',
      },
      {
        kind: 'virtual_root',
        id: 'root-notes',
        name: 'Notes',
        subtitle: `${Number(countsRow?.note_count ?? 0)} notes`,
        modifiedAt: countsRow?.latest_note ?? now,
        sizeBytes: null,
        targetLocation: 'notes',
      },
      {
        kind: 'virtual_root',
        id: 'root-tasks',
        name: 'Tasks',
        subtitle: `${Number(countsRow?.active_task_count ?? 0)} active tasks`,
        modifiedAt: countsRow?.latest_task ?? now,
        sizeBytes: null,
        targetLocation: 'tasks',
      },
      {
        kind: 'virtual_root',
        id: 'root-attachments',
        name: 'Attachments',
        subtitle: `${Number(countsRow?.file_count ?? 0)} workspace files`,
        modifiedAt: countsRow?.latest_file ?? now,
        sizeBytes: null,
        targetLocation: 'attachments',
      },
    ];

    const folderEntries: ExplorerEntry[] = workspaceFolders.map((folder) => ({
      kind: 'folder',
      id: folder.id,
      name: folder.name,
      subtitle: 'Workspace Folder',
      modifiedAt: folder.updated_at,
      sizeBytes: null,
      targetLocation: `folder:${folder.id}`,
    }));

    return [...roots, ...folderEntries];
  }

  private async listProjectFolderEntries(): Promise<ExplorerEntry[]> {
    const rows = await this.db.query<RawProjectSummaryRow>(`
      SELECT
        p.id,
        p.name,
        p.status,
        p.priority,
        p.updated_at,
        (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS task_count,
        (
          SELECT COUNT(DISTINCT el.id)
          FROM entity_links el
          WHERE (el.source_type = 'project' AND el.source_id = p.id AND el.target_type = 'note')
             OR (el.target_type = 'project' AND el.target_id = p.id AND el.source_type = 'note')
        ) AS note_count,
        (
          SELECT COUNT(DISTINCT el.id)
          FROM entity_links el
          WHERE (el.source_type = 'project' AND el.source_id = p.id AND el.target_type = 'file')
             OR (el.target_type = 'project' AND el.target_id = p.id AND el.source_type = 'file')
        ) AS file_count
      FROM projects p
      ORDER BY
        CASE WHEN p.status = 'archived' THEN 1 ELSE 0 END ASC,
        p.updated_at DESC,
        p.name ASC;
    `);

    return rows.map((p) => ({
      kind: 'project_folder',
      id: p.id,
      name: p.name,
      subtitle: `Project Folder • ${p.task_count} tasks, ${p.note_count} notes, ${p.file_count} files`,
      modifiedAt: p.updated_at,
      sizeBytes: null,
      status: p.status,
      priority: (p.priority || 'medium') as TaskPriority,
      projectId: p.id,
      projectName: p.name,
      targetLocation: `project:${p.id}`,
    }));
  }

  private async listSingleProjectEntries(
    projectId: string
  ): Promise<ExplorerEntry[]> {
    const project = await this.db.queryOne<RawProjectRow>(
      'SELECT id, name, status, priority, updated_at FROM projects WHERE id = ?;',
      [projectId]
    );
    if (!project) {
      return [];
    }

    const [milestones, tasks, subtasks, notes, files] = await Promise.all([
      this.db.query<RawMilestoneRow>(
        `SELECT id, project_id, title, target_date, status, updated_at
         FROM milestones
         WHERE project_id = ?
         ORDER BY sort_order ASC, target_date ASC, created_at ASC;`,
        [projectId]
      ),
      this.db.query<RawTaskSummaryRow>(
        `SELECT
           t.id,
           t.project_id,
           ? AS project_name,
           t.title,
           t.status,
           t.priority,
           t.due_date,
           t.updated_at,
           (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id) AS subtask_count
         FROM tasks t
         WHERE t.project_id = ?
         ORDER BY
           CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END ASC,
           t.sort_order ASC,
           t.updated_at DESC;`,
        [project.name, projectId]
      ),
      this.db.query<RawSubtaskProjectRow>(
        `SELECT
           s.id,
           s.task_id,
           s.title,
           s.is_completed,
           s.due_date,
           s.updated_at,
           t.title AS parent_title,
           t.priority AS parent_priority
         FROM subtasks s
         INNER JOIN tasks t ON t.id = s.task_id
         WHERE t.project_id = ?
         ORDER BY s.is_completed ASC, s.sort_order ASC, s.updated_at DESC;`,
        [projectId]
      ),
      this.db.query<RawNoteRow>(
        `SELECT DISTINCT n.id, n.folder_id, n.title, n.is_pinned, n.is_favorite, n.updated_at
         FROM notes n
         INNER JOIN entity_links el ON (
           (el.source_type = 'project' AND el.source_id = ? AND el.target_type = 'note' AND el.target_id = n.id)
           OR
           (el.target_type = 'project' AND el.target_id = ? AND el.source_type = 'note' AND el.source_id = n.id)
         )
         ORDER BY n.is_pinned DESC, n.updated_at DESC;`,
        [projectId, projectId]
      ),
      this.db.query<RawFileRow>(
        `SELECT DISTINCT f.*
         FROM files f
         INNER JOIN entity_links el ON (
           (el.source_type = 'project' AND el.source_id = ? AND el.target_type = 'file' AND el.target_id = f.id)
           OR
           (el.target_type = 'project' AND el.target_id = ? AND el.source_type = 'file' AND el.source_id = f.id)
         )
         ORDER BY f.display_name ASC, f.updated_at DESC;`,
        [projectId, projectId]
      ),
    ]);

    const entries: ExplorerEntry[] = [];

    for (const m of milestones) {
      entries.push({
        kind: 'milestone',
        id: m.id,
        name: m.title,
        subtitle: m.target_date
          ? `Milestone • Due ${m.target_date}`
          : 'Milestone',
        modifiedAt: m.updated_at,
        sizeBytes: null,
        status: m.status,
        projectId: project.id,
        projectName: project.name,
      });
    }

    for (const t of tasks) {
      const subLabel =
        Number(t.subtask_count) > 0 ? ` • ${t.subtask_count} subtasks` : '';
      const dueLabel = t.due_date ? ` • Due ${t.due_date}` : '';
      entries.push({
        kind: 'task',
        id: t.id,
        name: t.title,
        subtitle: `Task${subLabel}${dueLabel}`,
        modifiedAt: t.updated_at,
        sizeBytes: null,
        status: t.status,
        priority: (t.priority || 'medium') as TaskPriority,
        projectId: project.id,
        projectName: project.name,
      });
    }

    for (const s of subtasks) {
      entries.push({
        kind: 'subtask',
        id: s.id,
        name: s.title,
        subtitle: `Subtask of ${s.parent_title}`,
        modifiedAt: s.updated_at,
        sizeBytes: null,
        status: Number(s.is_completed) === 1 ? 'completed' : 'todo',
        priority: (s.parent_priority || 'medium') as TaskPriority,
        projectId: project.id,
        projectName: project.name,
      });
    }

    for (const n of notes) {
      const badges: string[] = ['Note'];
      if (Number(n.is_pinned) === 1) badges.push('Pinned');
      if (Number(n.is_favorite) === 1) badges.push('Favorite');
      entries.push({
        kind: 'note',
        id: n.id,
        name: n.title,
        subtitle: badges.join(' • '),
        modifiedAt: n.updated_at,
        sizeBytes: null,
        projectId: project.id,
        projectName: project.name,
      });
    }

    for (const f of files) {
      const mapped = mapFileRow(f);
      entries.push({
        kind: 'file',
        id: mapped.id,
        name: mapped.displayName,
        subtitle: mapped.mimeType,
        modifiedAt: mapped.updatedAt,
        sizeBytes: mapped.sizeBytes,
        mimeType: mapped.mimeType,
        assetUrl: mapped.assetUrl,
        projectId: project.id,
        projectName: project.name,
      });
    }

    return entries;
  }

  private async listNotesRootEntries(): Promise<ExplorerEntry[]> {
    const [folders, notes] = await Promise.all([
      this.db.query<RawFolderRow>(
        `SELECT * FROM folders
         WHERE parent_id IS NULL AND kind = 'notes'
         ORDER BY name ASC;`
      ),
      this.db.query<RawNoteRow>(
        `SELECT id, folder_id, title, is_pinned, is_favorite, updated_at
         FROM notes
         WHERE folder_id IS NULL
         ORDER BY is_pinned DESC, updated_at DESC;`
      ),
    ]);

    return [
      ...folders.map(
        (f): ExplorerEntry => ({
          kind: 'folder',
          id: f.id,
          name: f.name,
          subtitle: 'Notes Folder',
          modifiedAt: f.updated_at,
          sizeBytes: null,
          targetLocation: `folder:${f.id}`,
        })
      ),
      ...notes.map(
        (n): ExplorerEntry => ({
          kind: 'note',
          id: n.id,
          name: n.title,
          subtitle: [
            'Note',
            Number(n.is_pinned) === 1 ? 'Pinned' : '',
            Number(n.is_favorite) === 1 ? 'Favorite' : '',
          ]
            .filter(Boolean)
            .join(' • '),
          modifiedAt: n.updated_at,
          sizeBytes: null,
        })
      ),
    ];
  }

  private async listTasksRootEntries(): Promise<ExplorerEntry[]> {
    const rows = await this.db.query<RawTaskSummaryRow>(`
      SELECT
        t.id,
        t.project_id,
        p.name AS project_name,
        t.title,
        t.status,
        t.priority,
        t.due_date,
        t.updated_at,
        (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id) AS subtask_count
      FROM tasks t
      LEFT JOIN projects p ON p.id = t.project_id
      ORDER BY
        CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END ASC,
        t.sort_order ASC,
        t.updated_at DESC;
    `);

    return rows.map((t) => {
      const parts = ['Task'];
      if (t.project_name) parts.push(t.project_name);
      if (Number(t.subtask_count) > 0) parts.push(`${t.subtask_count} subtasks`);
      if (t.due_date) parts.push(`Due ${t.due_date}`);
      return {
        kind: 'task',
        id: t.id,
        name: t.title,
        subtitle: parts.join(' • '),
        modifiedAt: t.updated_at,
        sizeBytes: null,
        status: t.status,
        priority: (t.priority || 'medium') as TaskPriority,
        projectId: t.project_id,
        projectName: t.project_name,
      };
    });
  }

  private async listAttachmentsRootEntries(): Promise<ExplorerEntry[]> {
    const [folders, files] = await Promise.all([
      this.db.query<RawFolderRow>(
        `SELECT * FROM folders
         WHERE parent_id IS NULL AND kind = 'files'
         ORDER BY name ASC;`
      ),
      this.db.query<RawFileRow>(
        `SELECT * FROM files
         WHERE folder_id IS NULL
         ORDER BY display_name ASC, updated_at DESC;`
      ),
    ]);

    return [
      ...folders.map(
        (f): ExplorerEntry => ({
          kind: 'folder',
          id: f.id,
          name: f.name,
          subtitle: 'Files Folder',
          modifiedAt: f.updated_at,
          sizeBytes: null,
          targetLocation: `folder:${f.id}`,
        })
      ),
      ...files.map((row): ExplorerEntry => {
        const f = mapFileRow(row);
        return {
          kind: 'file',
          id: f.id,
          name: f.displayName,
          subtitle: f.mimeType,
          modifiedAt: f.updatedAt,
          sizeBytes: f.sizeBytes,
          mimeType: f.mimeType,
          assetUrl: f.assetUrl,
        };
      }),
    ];
  }

  private async listFolderEntries(folderId: string): Promise<ExplorerEntry[]> {
    const [subfolders, notes, files] = await Promise.all([
      this.db.query<RawFolderRow>(
        'SELECT * FROM folders WHERE parent_id = ? ORDER BY name ASC;',
        [folderId]
      ),
      this.db.query<RawNoteRow>(
        `SELECT id, folder_id, title, is_pinned, is_favorite, updated_at
         FROM notes
         WHERE folder_id = ?
         ORDER BY is_pinned DESC, updated_at DESC;`,
        [folderId]
      ),
      this.db.query<RawFileRow>(
        `SELECT * FROM files
         WHERE folder_id = ?
         ORDER BY display_name ASC, updated_at DESC;`,
        [folderId]
      ),
    ]);

    return [
      ...subfolders.map(
        (f): ExplorerEntry => ({
          kind: 'folder',
          id: f.id,
          name: f.name,
          subtitle: 'Folder',
          modifiedAt: f.updated_at,
          sizeBytes: null,
          targetLocation: `folder:${f.id}`,
        })
      ),
      ...notes.map(
        (n): ExplorerEntry => ({
          kind: 'note',
          id: n.id,
          name: n.title,
          subtitle: [
            'Note',
            Number(n.is_pinned) === 1 ? 'Pinned' : '',
            Number(n.is_favorite) === 1 ? 'Favorite' : '',
          ]
            .filter(Boolean)
            .join(' • '),
          modifiedAt: n.updated_at,
          sizeBytes: null,
        })
      ),
      ...files.map((row): ExplorerEntry => {
        const f = mapFileRow(row);
        return {
          kind: 'file',
          id: f.id,
          name: f.displayName,
          subtitle: f.mimeType,
          modifiedAt: f.updatedAt,
          sizeBytes: f.sizeBytes,
          mimeType: f.mimeType,
          assetUrl: f.assetUrl,
        };
      }),
    ];
  }
}
