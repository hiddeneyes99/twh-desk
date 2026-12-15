import type { DatabaseAdapter, DatabaseConnectionConfig } from './adapter';
import { SqliteAdapter } from './sqlite/sqlite-adapter';

export function createDatabaseAdapter(
  config: DatabaseConnectionConfig,
  options?: { sqliteWorkerPath?: string }
): DatabaseAdapter {
  switch (config.dialect) {
    case 'sqlite':
      return new SqliteAdapter(config.filePath, options?.sqliteWorkerPath);
    case 'postgres':
    case 'mysql':
      throw new Error(
        `External SQL adapter ("${config.dialect}") is not implemented in Phase 1. Use local SQLite.`
      );
  }
}
