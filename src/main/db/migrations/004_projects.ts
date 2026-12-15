import type { Migration } from './types';

export const migration004Projects: Migration = {
  version: 4,
  name: '004_projects',
  statements: [
    {
      sql: `
        CREATE TABLE IF NOT EXISTS projects (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          brief TEXT NOT NULL DEFAULT '',
          tags TEXT NOT NULL DEFAULT '[]',
          status TEXT NOT NULL DEFAULT 'active',
          priority TEXT NOT NULL DEFAULT 'medium',
          start_date TEXT NULL,
          target_date TEXT NULL,
          icon_type TEXT NOT NULL DEFAULT 'icon',
          icon_value TEXT NOT NULL DEFAULT 'folder_special',
          cover_image TEXT NOT NULL DEFAULT 'preset:cyber-indigo',
          cover_settings TEXT NOT NULL DEFAULT '{"posY":50,"zoom":100,"overlay":35}',
          is_pinned INTEGER NOT NULL DEFAULT 0,
          accent_color TEXT NOT NULL DEFAULT '#7545F5',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_projects_status
        ON projects (status);
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_projects_target_date
        ON projects (target_date);
      `,
    },
    {
      sql: `
        CREATE TABLE IF NOT EXISTS project_milestones (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          target_date TEXT NULL,
          is_completed INTEGER NOT NULL DEFAULT 0,
          completed_at TEXT NULL,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_project_milestones_project
        ON project_milestones (project_id, sort_order);
      `,
    },
    {
      sql: `
        CREATE TABLE IF NOT EXISTS project_resources (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          resource_type TEXT NOT NULL DEFAULT 'file',
          path_or_url TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_project_resources_project
        ON project_resources (project_id);
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_tasks_project_id
        ON tasks (project_id);
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_tasks_milestone_id
        ON tasks (milestone_id);
      `,
    },
  ],
};
