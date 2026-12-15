import type { Migration } from './types';

export const migration004ProjectsAndLinks: Migration = {
  version: 4,
  name: '004_projects_and_links',
  statements: [
    {
      sql: `
        CREATE TABLE IF NOT EXISTS projects (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'active',
          priority TEXT NOT NULL DEFAULT 'medium',
          icon_type TEXT NOT NULL DEFAULT 'emoji',
          icon_value TEXT NOT NULL DEFAULT '📁',
          cover_image_path TEXT NULL,
          progress_mode TEXT NOT NULL DEFAULT 'tasks',
          manual_progress INTEGER NOT NULL DEFAULT 0,
          start_date TEXT NULL,
          target_date TEXT NULL,
          archived_at TEXT NULL,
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
        CREATE TABLE IF NOT EXISTS milestones (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          target_date TEXT NULL,
          status TEXT NOT NULL DEFAULT 'open',
          completed_at TEXT NULL,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_milestones_project_order
        ON milestones (project_id, sort_order);
      `,
    },
    {
      sql: `
        CREATE TABLE IF NOT EXISTS entity_links (
          id TEXT PRIMARY KEY,
          source_type TEXT NOT NULL,
          source_id TEXT NOT NULL,
          target_type TEXT NOT NULL,
          target_id TEXT NOT NULL,
          link_role TEXT NOT NULL DEFAULT 'related',
          created_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE UNIQUE INDEX IF NOT EXISTS ux_entity_links_pair
        ON entity_links (source_type, source_id, target_type, target_id, link_role);
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_entity_links_source
        ON entity_links (source_type, source_id);
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_entity_links_target
        ON entity_links (target_type, target_id);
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
    {
      sql: 'ALTER TABLE tasks ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;',
    },
    {
      sql: "ALTER TABLE tasks ADD COLUMN reminder TEXT NOT NULL DEFAULT 'none';",
    },
  ],
};
