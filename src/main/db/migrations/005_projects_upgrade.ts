import type { Migration } from './types';

export const migration005ProjectsUpgrade: Migration = {
  version: 5,
  name: '005_projects_upgrade',
  statements: [
    {
      sql: `
        CREATE TABLE IF NOT EXISTS project_notes (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          content TEXT NOT NULL DEFAULT '',
          is_pinned INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_project_notes_project
        ON project_notes (project_id, is_pinned, updated_at);
      `,
    },
  ],
};
