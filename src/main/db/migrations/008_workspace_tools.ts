import type { Migration } from './types';

export const migration008WorkspaceTools: Migration = {
  version: 8,
  name: '008_workspace_tools',
  statements: [
    {
      sql: `
        CREATE TABLE IF NOT EXISTS inbox_items (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          body TEXT NOT NULL DEFAULT '',
          source TEXT NOT NULL DEFAULT 'manual',
          status TEXT NOT NULL DEFAULT 'inbox',
          converted_entity_type TEXT NULL,
          converted_entity_id TEXT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE TABLE IF NOT EXISTS time_entries (
          id TEXT PRIMARY KEY,
          task_id TEXT NULL REFERENCES tasks(id) ON DELETE SET NULL,
          project_id TEXT NULL REFERENCES projects(id) ON DELETE SET NULL,
          label TEXT NOT NULL DEFAULT 'Focus Session',
          started_at TEXT NOT NULL,
          ended_at TEXT NULL,
          duration_minutes INTEGER NOT NULL DEFAULT 0,
          is_focus_session INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_time_entries_task
        ON time_entries (task_id);
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_time_entries_started
        ON time_entries (started_at);
      `,
    },
  ],
};
