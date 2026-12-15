import type { DatabaseAdapter } from '../adapter';

interface TableInfoRow extends Record<string, unknown> {
  name: string;
}

const REQUIRED_PROJECT_COLUMNS: readonly { name: string; ddl: string }[] = [
  { name: 'description', ddl: "TEXT NOT NULL DEFAULT ''" },
  { name: 'brief', ddl: "TEXT NOT NULL DEFAULT ''" },
  { name: 'tags', ddl: "TEXT NOT NULL DEFAULT '[]'" },
  { name: 'status', ddl: "TEXT NOT NULL DEFAULT 'active'" },
  { name: 'priority', ddl: "TEXT NOT NULL DEFAULT 'medium'" },
  { name: 'start_date', ddl: 'TEXT NULL' },
  { name: 'target_date', ddl: 'TEXT NULL' },
  { name: 'icon_type', ddl: "TEXT NOT NULL DEFAULT 'icon'" },
  { name: 'icon_value', ddl: "TEXT NOT NULL DEFAULT 'folder_special'" },
  { name: 'cover_image', ddl: "TEXT NOT NULL DEFAULT 'preset:cyber-indigo'" },
  {
    name: 'cover_settings',
    ddl: 'TEXT NOT NULL DEFAULT \'{"posY":50,"zoom":100,"overlay":35}\'',
  },
  { name: 'is_pinned', ddl: 'INTEGER NOT NULL DEFAULT 0' },
  { name: 'accent_color', ddl: "TEXT NOT NULL DEFAULT '#7545F5'" },
  { name: 'created_at', ddl: "TEXT NOT NULL DEFAULT ''" },
  { name: 'updated_at', ddl: "TEXT NOT NULL DEFAULT ''" },
];

export async function ensureProjectsSchema(
  adapter: DatabaseAdapter
): Promise<void> {
  const cols = await adapter.query<TableInfoRow>('PRAGMA table_info(projects);');
  const existing = new Set(cols.map((c) => c.name));

  for (const col of REQUIRED_PROJECT_COLUMNS) {
    if (!existing.has(col.name)) {
      await adapter.exec(
        `ALTER TABLE projects ADD COLUMN ${col.name} ${col.ddl};`
      );
    }
  }

  await adapter.exec(`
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
    CREATE INDEX IF NOT EXISTS idx_project_milestones_project
    ON project_milestones (project_id, sort_order);
    CREATE TABLE IF NOT EXISTS project_resources (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      resource_type TEXT NOT NULL DEFAULT 'file',
      path_or_url TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_project_resources_project
    ON project_resources (project_id);
    CREATE TABLE IF NOT EXISTS project_notes (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      is_pinned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_project_notes_project
    ON project_notes (project_id, is_pinned, updated_at);
  `);
}
