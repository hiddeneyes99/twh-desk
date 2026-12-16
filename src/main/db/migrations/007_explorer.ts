import type { Migration } from './types';

export const migration007Explorer: Migration = {
  version: 7,
  name: '007_explorer',
  statements: [
    {
      sql: `
        CREATE TABLE IF NOT EXISTS workspace_folders (
          id TEXT PRIMARY KEY,
          parent_id TEXT NULL REFERENCES workspace_folders(id) ON DELETE CASCADE,
          project_id TEXT NULL REFERENCES projects(id) ON DELETE SET NULL,
          name TEXT NOT NULL,
          icon TEXT NOT NULL DEFAULT 'folder',
          color TEXT NOT NULL DEFAULT '#36C5F0',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_workspace_folders_parent
        ON workspace_folders (parent_id, project_id);
      `,
    },
    {
      sql: `
        CREATE TABLE IF NOT EXISTS workspace_files (
          id TEXT PRIMARY KEY,
          folder_id TEXT NULL REFERENCES workspace_folders(id) ON DELETE SET NULL,
          project_id TEXT NULL REFERENCES projects(id) ON DELETE SET NULL,
          task_id TEXT NULL REFERENCES tasks(id) ON DELETE SET NULL,
          name TEXT NOT NULL,
          file_path TEXT NOT NULL,
          storage_mode TEXT NOT NULL DEFAULT 'copied',
          mime_type TEXT NOT NULL DEFAULT '',
          extension TEXT NOT NULL DEFAULT '',
          size_bytes INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_workspace_files_lookup
        ON workspace_files (folder_id, project_id, task_id);
      `,
    },
  ],
};
