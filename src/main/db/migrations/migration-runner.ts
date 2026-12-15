import type { DatabaseAdapter } from '../adapter';
import type { Migration } from './types';
import { migration001Foundation } from './001_foundation';
import { migration002Tasks } from './002_tasks';
import { migration003TasksStartDate } from './003_tasks_start_date';
import { migration004ProjectsAndLinks } from './004_projects_and_links';
import { migration005FoldersNotesFiles } from './005_folders_notes_files';
import { migration006Calendar } from './006_calendar';
import { migration007SettingsAndWidgets } from './007_settings_and_widgets';
import { migration008WorkspaceTools } from './008_workspace_tools';

export const CORE_MIGRATIONS: readonly Migration[] = [
  migration001Foundation,
  migration002Tasks,
  migration003TasksStartDate,
  migration004ProjectsAndLinks,
  migration005FoldersNotesFiles,
  migration006Calendar,
  migration007SettingsAndWidgets,
  migration008WorkspaceTools,
];

export class MigrationRunner {
  private readonly adapter: DatabaseAdapter;
  private readonly migrations: readonly Migration[];

  constructor(
    adapter: DatabaseAdapter,
    migrations: readonly Migration[] = CORE_MIGRATIONS
  ) {
    this.adapter = adapter;
    this.migrations = [...migrations].sort((a, b) => a.version - b.version);
  }

  public async run(): Promise<number[]> {
    await this.adapter.exec(`
      CREATE TABLE IF NOT EXISTS _migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);

    const appliedRows = await this.adapter.query<{ version: number }>(
      'SELECT version FROM _migrations ORDER BY version ASC;'
    );
    const appliedVersions = new Set(appliedRows.map((r) => Number(r.version)));
    const newlyApplied: number[] = [];

    for (const migration of this.migrations) {
      if (appliedVersions.has(migration.version)) {
        continue;
      }

      const appliedAt = new Date().toISOString();
      await this.adapter.runInTransaction([
        ...migration.statements,
        {
          sql: 'INSERT INTO _migrations (version, name, applied_at) VALUES (?, ?, ?);',
          params: [migration.version, migration.name, appliedAt],
        },
      ]);
      newlyApplied.push(migration.version);
    }

    return newlyApplied;
  }
}
