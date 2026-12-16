import crypto from 'node:crypto';
import { BaseRepository } from './base-repository';
import type {
  CreateNoteAttachmentInput,
  CreateNoteFolderInput,
  CreateNoteInput,
  NoteAttachmentRecord,
  NoteFolderRecord,
  NoteRecord,
  UpdateNoteFolderInput,
  UpdateNoteInput,
} from '../../../shared/notes';

interface RawFolderRow extends Record<string, unknown> {
  id: string;
  parent_id: string | null;
  name: string;
  icon: string;
  created_at: string;
  updated_at: string;
}

interface RawNoteRow extends Record<string, unknown> {
  id: string;
  folder_id: string | null;
  project_id: string | null;
  task_id: string | null;
  title: string;
  content: string;
  tags: string;
  is_pinned: number;
  is_favorite: number;
  template_id: string | null;
  created_at: string;
  updated_at: string;
}

interface RawAttachmentRow extends Record<string, unknown> {
  id: string;
  note_id: string;
  title: string;
  file_path: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
}

function parseTags(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

function mapFolder(row: RawFolderRow): NoteFolderRecord {
  return {
    id: row.id,
    parentId: row.parent_id,
    name: row.name,
    icon: row.icon,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAttachment(row: RawAttachmentRow): NoteAttachmentRecord {
  return {
    id: row.id,
    noteId: row.note_id,
    title: row.title,
    filePath: row.file_path,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    createdAt: row.created_at,
  };
}

function mapNote(
  row: RawNoteRow,
  attachments: NoteAttachmentRecord[]
): NoteRecord {
  return {
    id: row.id,
    folderId: row.folder_id,
    projectId: row.project_id,
    taskId: row.task_id,
    title: row.title,
    content: row.content,
    tags: parseTags(row.tags),
    isPinned: Number(row.is_pinned) === 1,
    isFavorite: Number(row.is_favorite) === 1,
    templateId: row.template_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    attachments,
  };
}

export class NoteRepository extends BaseRepository {
  public async listFolders(): Promise<NoteFolderRecord[]> {
    const rows = await this.db.query<RawFolderRow>(
      `SELECT id, parent_id, name, icon, created_at, updated_at
       FROM note_folders
       ORDER BY name ASC;`
    );
    return rows.map(mapFolder);
  }

  public async createFolder(
    input: CreateNoteFolderInput
  ): Promise<NoteFolderRecord> {
    const name = input.name.trim();
    if (!name) throw new Error('Folder name is required.');

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    await this.db.execute(
      `INSERT INTO note_folders (id, parent_id, name, icon, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?);`,
      [id, input.parentId ?? null, name, input.icon ?? 'folder', now, now]
    );

    const row = await this.db.queryOne<RawFolderRow>(
      `SELECT id, parent_id, name, icon, created_at, updated_at
       FROM note_folders WHERE id = ?;`,
      [id]
    );
    if (!row) throw new Error('Failed to create note folder.');
    return mapFolder(row);
  }

  public async updateFolder(
    id: string,
    input: UpdateNoteFolderInput
  ): Promise<NoteFolderRecord> {
    const existing = await this.db.queryOne<RawFolderRow>(
      `SELECT id, parent_id, name, icon, created_at, updated_at
       FROM note_folders WHERE id = ?;`,
      [id]
    );
    if (!existing) throw new Error(`Folder not found: ${id}`);

    const nextName =
      input.name !== undefined ? input.name.trim() : existing.name;
    if (!nextName) throw new Error('Folder name cannot be empty.');

    const now = new Date().toISOString();
    await this.db.execute(
      `UPDATE note_folders
       SET name = ?, parent_id = ?, icon = ?, updated_at = ?
       WHERE id = ?;`,
      [
        nextName,
        input.parentId !== undefined ? input.parentId : existing.parent_id,
        input.icon ?? existing.icon,
        now,
        id,
      ]
    );

    const updated = await this.db.queryOne<RawFolderRow>(
      `SELECT id, parent_id, name, icon, created_at, updated_at
       FROM note_folders WHERE id = ?;`,
      [id]
    );
    if (!updated) throw new Error(`Failed to reload folder: ${id}`);
    return mapFolder(updated);
  }

  public async deleteFolder(id: string): Promise<boolean> {
    const res = await this.db.execute(
      'DELETE FROM note_folders WHERE id = ?;',
      [id]
    );
    return res.changes > 0;
  }

  public async list(): Promise<NoteRecord[]> {
    const rows = await this.db.query<RawNoteRow>(
      `SELECT id, folder_id, project_id, task_id, title, content, tags,
              is_pinned, is_favorite, template_id, created_at, updated_at
       FROM notes
       ORDER BY is_pinned DESC, updated_at DESC;`
    );
    if (rows.length === 0) return [];

    const attRows = await this.db.query<RawAttachmentRow>(
      `SELECT id, note_id, title, file_path, mime_type, size_bytes, created_at
       FROM note_attachments
       ORDER BY created_at DESC;`
    );

    const attByNote = new Map<string, NoteAttachmentRecord[]>();
    for (const r of attRows) {
      const list = attByNote.get(r.note_id) ?? [];
      list.push(mapAttachment(r));
      attByNote.set(r.note_id, list);
    }

    return rows.map((r) => mapNote(r, attByNote.get(r.id) ?? []));
  }

  public async getById(id: string): Promise<NoteRecord | null> {
    const row = await this.db.queryOne<RawNoteRow>(
      `SELECT id, folder_id, project_id, task_id, title, content, tags,
              is_pinned, is_favorite, template_id, created_at, updated_at
       FROM notes WHERE id = ?;`,
      [id]
    );
    if (!row) return null;

    const attRows = await this.db.query<RawAttachmentRow>(
      `SELECT id, note_id, title, file_path, mime_type, size_bytes, created_at
       FROM note_attachments
       WHERE note_id = ?
       ORDER BY created_at DESC;`,
      [id]
    );

    return mapNote(row, attRows.map(mapAttachment));
  }

  public async create(input: CreateNoteInput): Promise<NoteRecord> {
    const title = input.title.trim() || 'Untitled Note';
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const tags = Array.from(
      new Set((input.tags ?? []).map((t) => t.trim()).filter(Boolean))
    );

    await this.db.execute(
      `INSERT INTO notes (
        id, folder_id, project_id, task_id, title, content, tags,
        is_pinned, is_favorite, template_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        input.folderId ?? null,
        input.projectId ?? null,
        input.taskId ?? null,
        title,
        input.content ?? '',
        JSON.stringify(tags),
        input.isPinned ? 1 : 0,
        input.isFavorite ? 1 : 0,
        input.templateId ?? null,
        now,
        now,
      ]
    );

    const created = await this.getById(id);
    if (!created) throw new Error('Failed to create note.');
    return created;
  }

  public async update(id: string, input: UpdateNoteInput): Promise<NoteRecord> {
    const existing = await this.getById(id);
    if (!existing) throw new Error(`Note not found: ${id}`);

    const nextTitle =
      input.title !== undefined
        ? input.title.trim() || 'Untitled Note'
        : existing.title;
    const nextTags =
      input.tags !== undefined
        ? Array.from(new Set(input.tags.map((t) => t.trim()).filter(Boolean)))
        : existing.tags;

    const now = new Date().toISOString();
    await this.db.execute(
      `UPDATE notes
       SET title = ?, content = ?, folder_id = ?, project_id = ?, task_id = ?,
           tags = ?, is_pinned = ?, is_favorite = ?, updated_at = ?
       WHERE id = ?;`,
      [
        nextTitle,
        input.content !== undefined ? input.content : existing.content,
        input.folderId !== undefined ? input.folderId : existing.folderId,
        input.projectId !== undefined ? input.projectId : existing.projectId,
        input.taskId !== undefined ? input.taskId : existing.taskId,
        JSON.stringify(nextTags),
        input.isPinned !== undefined
          ? input.isPinned
            ? 1
            : 0
          : existing.isPinned
          ? 1
          : 0,
        input.isFavorite !== undefined
          ? input.isFavorite
            ? 1
            : 0
          : existing.isFavorite
          ? 1
          : 0,
        now,
        id,
      ]
    );

    const updated = await this.getById(id);
    if (!updated) throw new Error(`Failed to reload note: ${id}`);
    return updated;
  }

  public async delete(id: string): Promise<boolean> {
    const res = await this.db.execute('DELETE FROM notes WHERE id = ?;', [id]);
    return res.changes > 0;
  }

  public async addAttachment(
    input: CreateNoteAttachmentInput
  ): Promise<NoteAttachmentRecord> {
    const title = input.title.trim();
    const filePath = input.filePath.trim();
    if (!title || !filePath) {
      throw new Error('Attachment title and path are required.');
    }

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    await this.db.runInTransaction([
      {
        sql: `INSERT INTO note_attachments (
          id, note_id, title, file_path, mime_type, size_bytes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?);`,
        params: [
          id,
          input.noteId,
          title,
          filePath,
          input.mimeType ?? '',
          input.sizeBytes ?? 0,
          now,
        ],
      },
      {
        sql: 'UPDATE notes SET updated_at = ? WHERE id = ?;',
        params: [now, input.noteId],
      },
    ]);

    const row = await this.db.queryOne<RawAttachmentRow>(
      `SELECT id, note_id, title, file_path, mime_type, size_bytes, created_at
       FROM note_attachments WHERE id = ?;`,
      [id]
    );
    if (!row) throw new Error('Failed to add attachment.');
    return mapAttachment(row);
  }

  public async deleteAttachment(id: string): Promise<boolean> {
    const res = await this.db.execute(
      'DELETE FROM note_attachments WHERE id = ?;',
      [id]
    );
    return res.changes > 0;
  }
}
