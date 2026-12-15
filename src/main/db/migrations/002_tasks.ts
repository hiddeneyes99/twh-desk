import type { Migration } from './types';

export const migration002Tasks: Migration = {
  version: 2,
  name: '002_tasks',
  statements: [
    {
      sql: `
        CREATE TABLE IF NOT EXISTS tasks (
          id TEXT PRIMARY KEY,
          project_id TEXT NULL,
          milestone_id TEXT NULL,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'todo',
          priority TEXT NOT NULL DEFAULT 'medium',
          category TEXT NOT NULL DEFAULT '',
          due_date TEXT NULL,
          scheduled_date TEXT NULL,
          estimated_minutes INTEGER NULL,
          actual_minutes INTEGER NOT NULL DEFAULT 0,
          recurrence_rule TEXT NOT NULL DEFAULT 'none',
          completed_at TEXT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_tasks_status_completed_at
        ON tasks (status, completed_at);
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_tasks_due_date
        ON tasks (due_date);
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_tasks_scheduled_date
        ON tasks (scheduled_date);
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_tasks_priority
        ON tasks (priority);
      `,
    },
    {
      sql: `
        CREATE TABLE IF NOT EXISTS subtasks (
          id TEXT PRIMARY KEY,
          task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          is_completed INTEGER NOT NULL DEFAULT 0,
          completed_at TEXT NULL,
          due_date TEXT NULL,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_subtasks_task_id
        ON subtasks (task_id, sort_order);
      `,
    },
    {
      sql: `
        CREATE TABLE IF NOT EXISTS tags (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL UNIQUE,
          color TEXT NOT NULL DEFAULT '#7545F5',
          created_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE TABLE IF NOT EXISTS entity_tags (
          tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
          entity_type TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          PRIMARY KEY (tag_id, entity_type, entity_id)
        );
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_entity_tags_lookup
        ON entity_tags (entity_type, entity_id);
      `,
    },
  ],
};
