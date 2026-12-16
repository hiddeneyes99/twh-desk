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
  const cols = await db.query<{ name: string }>(
    `PRAGMA table_info(calendar_events);`
  );

  if (cols.length > 0 && !cols.some((c) => c.name === 'event_date')) {
    // Legacy 001_foundation calendar_events table had start_at/end_at NOT NULL without event_date.
    await db.execute(`ALTER TABLE calendar_events RENAME TO calendar_events_legacy;`);
    await db.execute(CALENDAR_STATEMENTS[0]);
    await db.execute(`
      INSERT INTO calendar_events (
        id, title, description, event_date, start_time, end_time,
        is_all_day, category, color, project_id, task_id, created_at, updated_at
      )
      SELECT
        id,
        title,
        COALESCE(description, ''),
        substr(start_at, 1, 10),
        CASE WHEN COALESCE(all_day, 0) = 1 THEN NULL ELSE substr(start_at, 12, 5) END,
        CASE WHEN COALESCE(all_day, 0) = 1 THEN NULL ELSE substr(end_at, 12, 5) END,
        COALESCE(all_day, 1),
        'meeting',
        COALESCE(color, '#7545F5'),
        project_id,
        NULL,
        created_at,
        updated_at
      FROM calendar_events_legacy;
    `);
    await db.execute(`DROP TABLE calendar_events_legacy;`);
  }

  for (const sql of CALENDAR_STATEMENTS) {
    await db.execute(sql);
  }
}
