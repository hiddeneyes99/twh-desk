import type { Migration } from './types';

export const migration006Calendar: Migration = {
  version: 6,
  name: '006_calendar',
  statements: [
    {
      sql: `
        CREATE TABLE IF NOT EXISTS calendar_events (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          start_at TEXT NOT NULL,
          end_at TEXT NOT NULL,
          all_day INTEGER NOT NULL DEFAULT 0,
          project_id TEXT NULL REFERENCES projects(id) ON DELETE SET NULL,
          location TEXT NOT NULL DEFAULT '',
          color TEXT NOT NULL DEFAULT '#7545F5',
          recurrence_rule TEXT NOT NULL DEFAULT 'none',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_calendar_events_range
        ON calendar_events (start_at, end_at);
      `,
    },
  ],
};
