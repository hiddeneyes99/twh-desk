import type { DatabaseAdapter } from '../adapter';

export const REMINDERS_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS notification_reminders (
    id TEXT PRIMARY KEY,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    parent_id TEXT,
    title TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    frequency TEXT NOT NULL DEFAULT 'once',
    remind_date TEXT NOT NULL,
    remind_time TEXT NOT NULL,
    repeat_interval_minutes INTEGER NOT NULL DEFAULT 30,
    stop_rule TEXT NOT NULL DEFAULT 'once',
    max_count INTEGER,
    fire_count INTEGER NOT NULL DEFAULT 0,
    last_fired_at TEXT,
    next_fire_at TEXT,
    is_enabled INTEGER NOT NULL DEFAULT 1,
    is_completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS idx_reminders_target ON notification_reminders(target_type, target_id);`,
  `CREATE INDEX IF NOT EXISTS idx_reminders_due ON notification_reminders(is_enabled, is_completed, next_fire_at);`,
];

export async function ensureRemindersSchema(db: DatabaseAdapter): Promise<void> {
  for (const sql of REMINDERS_STATEMENTS) {
    await db.execute(sql);
  }
}
