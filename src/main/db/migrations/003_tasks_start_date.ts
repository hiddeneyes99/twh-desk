import type { Migration } from './types';

export const migration003TasksStartDate: Migration = {
  version: 3,
  name: '003_tasks_start_date',
  statements: [
    {
      sql: 'ALTER TABLE tasks ADD COLUMN start_date TEXT NULL;',
    },
    {
      sql: 'CREATE INDEX IF NOT EXISTS idx_tasks_start_date ON tasks (start_date);',
    },
  ],
};
