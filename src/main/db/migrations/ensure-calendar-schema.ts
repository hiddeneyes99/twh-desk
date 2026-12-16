import type { DatabaseAdapter } from '../adapter';

export const CALENDAR_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS calendar_events (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    event_date TEXT NOT NULL,
    start_time TEXT,
    end_time TEXT,
    is_all_day INTEGER NOT NULL DEFAULT 1,
    category TEXT NOT NULL DEFAULT 'meeting',
    color TEXT NOT NULL DEFAULT '#7545F5',
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS idx_calendar_events_date ON calendar_events(event_date);`,
  `CREATE INDEX IF NOT EXISTS idx_calendar_events_project ON calendar_events(project_id);`,
];

export async function ensureCalendarSchema(db: DatabaseAdapter): Promise<void> {
  for (const sql of CALENDAR_STATEMENTS) {
    await db.execute(sql);
  }
}
