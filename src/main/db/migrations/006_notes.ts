import type { Migration } from './types';

export const migration006Notes: Migration = {
  version: 6,
  name: '006_notes',
  statements: [
    {
      sql: `
        CREATE TABLE IF NOT EXISTS note_folders (
          id TEXT PRIMARY KEY,
          parent_id TEXT NULL REFERENCES note_folders(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          icon TEXT NOT NULL DEFAULT 'folder',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_note_folders_parent
        ON note_folders (parent_id);
      `,
    },
    {
      sql: `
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
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_notes_folder
        ON notes (folder_id);
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_notes_project
        ON notes (project_id);
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_notes_task
        ON notes (task_id);
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_notes_sort
        ON notes (is_pinned, is_favorite, updated_at);
      `,
    },
    {
      sql: `
        CREATE TABLE IF NOT EXISTS note_attachments (
          id TEXT PRIMARY KEY,
          note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          file_path TEXT NOT NULL,
          mime_type TEXT NOT NULL DEFAULT '',
          size_bytes INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_note_attachments_note
        ON note_attachments (note_id);
      `,
    },
  ],
};
