import type { Migration } from './types';

export const migration005FoldersNotesFiles: Migration = {
  version: 5,
  name: '005_folders_notes_files',
  statements: [
    {
      sql: `
        CREATE TABLE IF NOT EXISTS folders (
          id TEXT PRIMARY KEY,
          parent_id TEXT NULL REFERENCES folders(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          kind TEXT NOT NULL DEFAULT 'workspace',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_folders_parent_kind
        ON folders (parent_id, kind);
      `,
    },
    {
      sql: `
        CREATE TABLE IF NOT EXISTS notes (
          id TEXT PRIMARY KEY,
          folder_id TEXT NULL REFERENCES folders(id) ON DELETE SET NULL,
          title TEXT NOT NULL,
          content_markdown TEXT NOT NULL DEFAULT '',
          content_json TEXT NULL,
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
        CREATE INDEX IF NOT EXISTS idx_notes_folder_pinned_updated
        ON notes (folder_id, is_pinned DESC, updated_at DESC);
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_notes_favorite
        ON notes (is_favorite);
      `,
    },
    {
      sql: `
        CREATE TABLE IF NOT EXISTS note_templates (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          content_markdown TEXT NOT NULL,
          is_builtin INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(
          note_id UNINDEXED,
          title,
          content_markdown,
          tokenize='porter unicode61'
        );
      `,
    },
    {
      sql: `
        CREATE TABLE IF NOT EXISTS files (
          id TEXT PRIMARY KEY,
          folder_id TEXT NULL REFERENCES folders(id) ON DELETE SET NULL,
          display_name TEXT NOT NULL,
          storage_path TEXT NOT NULL,
          original_path TEXT NULL,
          mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
          size_bytes INTEGER NOT NULL DEFAULT 0,
          sha256 TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_files_folder_name
        ON files (folder_id, display_name);
      `,
    },
  ],
};
