import type { Migration } from './types';
import { REMINDERS_STATEMENTS } from './ensure-reminders-schema';

export const remindersMigration009: Migration = {
  version: 9,
  name: '009_reminders',
  statements: REMINDERS_STATEMENTS.map((sql) => ({ sql })),
};
