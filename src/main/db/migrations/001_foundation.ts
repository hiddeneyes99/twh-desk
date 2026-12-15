import type { Migration } from './types';

export const migration001Foundation: Migration = {
  version: 1,
  name: '001_foundation',
  statements: [
    {
      sql: `
        CREATE TABLE IF NOT EXISTS app_metadata (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE INDEX IF NOT EXISTS idx_app_metadata_updated_at
        ON app_metadata (updated_at);
      `,
    },
  ],
};
