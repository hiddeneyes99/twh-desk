import type { DatabaseAdapter } from '../adapter';

interface TableInfoRow extends Record<string, unknown> {
  name: string;
}

const REQUIRED_NOTE_COLUMNS: readonly { name: string; ddl: string }[] = [
  { name: 'folder_id', ddl: 'TEXT NULL' },
  { name: 'project_id', ddl: 'TEXT NULL' },
  { name: 'task_id', ddl: 'TEXT NULL' },
  { name: 'content', ddl: "TEXT NOT NULL DEFAULT ''" },
  { name: 'tags', ddl: "TEXT NOT NULL DEFAULT '[]'" },
  { name: 'is_pinned', ddl: 'INTEGER NOT NULL DEFAULT 0' },
  { name: 'is_favorite', ddl: 'INTEGER NOT NULL DEFAULT 0' },
  { name: 'template_id', ddl: 'TEXT NULL' },
  { name: 'created_at', ddl: "TEXT NOT NULL DEFAULT ''" },
  { name: 'updated_at', ddl: "TEXT NOT NULL DEFAULT ''" },
];

export async function ensureNotesSchema(
  adapter: DatabaseAdapter
): Promise<void> {
  await adapter.exec(`
    CREATE TABLE IF NOT EXISTS note_folders (
      id TEXT PRIMARY KEY,
      parent_id TEXT NULL REFERENCES note_folders(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT 'folder',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_note_folders_parent
    ON note_folders (parent_id);

    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      folder_id TEXT NULL REFERENCES note_folders(id) ON DELETE SET NULL,
      project_id TEXT NULL REFERENCES projects(id) ON DELETE SET NULL,
      task_id TEXT NULL REFERENCES tasks(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      tags TEXT NOT NULL DEFAULT '[]',
      is_pinned INTEGER NOT NULL DEFAULT 0,
      is_favorite INTEGER NOT NULL DEFAULT 0,
      template_id TEXT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  const cols = await adapter.query<TableInfoRow>('PRAGMA table_info(notes);');
  const existing = new Set(cols.map((c) => c.name));

  // If legacy notes table exists with content_markdown and foreign key to old folders table,
  // rebuild it cleanly into the Phase 5 schema while preserving any existing rows.
  if (existing.has('content_markdown') && !existing.has('content')) {
    await adapter.exec(`
      CREATE TABLE notes_v6_new (
        id TEXT PRIMARY KEY,
        folder_id TEXT NULL REFERENCES note_folders(id) ON DELETE SET NULL,
        project_id TEXT NULL REFERENCES projects(id) ON DELETE SET NULL,
        task_id TEXT NULL REFERENCES tasks(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        content TEXT NOT NULL DEFAULT '',
        tags TEXT NOT NULL DEFAULT '[]',
        is_pinned INTEGER NOT NULL DEFAULT 0,
        is_favorite INTEGER NOT NULL DEFAULT 0,
        template_id TEXT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO notes_v6_new (
        id, folder_id, project_id, task_id, title, content, tags,
        is_pinned, is_favorite, template_id, created_at, updated_at
      )
      SELECT
        id, NULL, NULL, NULL, title, COALESCE(content_markdown, ''), '[]',
        COALESCE(is_pinned, 0), COALESCE(is_favorite, 0), template_id,
        created_at, updated_at
      FROM notes;
      DROP TABLE notes;
      ALTER TABLE notes_v6_new RENAME TO notes;
    `);
  } else {
    for (const col of REQUIRED_NOTE_COLUMNS) {
      if (!existing.has(col.name)) {
        await adapter.exec(
          `ALTER TABLE notes ADD COLUMN ${col.name} ${col.ddl};`
        );
      }
    }
  }

  await adapter.exec(`
    CREATE INDEX IF NOT EXISTS idx_notes_folder ON notes (folder_id);
    CREATE INDEX IF NOT EXISTS idx_notes_project ON notes (project_id);
    CREATE INDEX IF NOT EXISTS idx_notes_task ON notes (task_id);
    CREATE INDEX IF NOT EXISTS idx_notes_sort ON notes (is_pinned, is_favorite, updated_at);

    CREATE TABLE IF NOT EXISTS note_attachments (
      id TEXT PRIMARY KEY,
      note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      file_path TEXT NOT NULL,
      mime_type TEXT NOT NULL DEFAULT '',
      size_bytes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_note_attachments_note ON note_attachments (note_id);
  `);
}
