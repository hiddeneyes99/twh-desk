import type { Migration } from './types';
import { CALENDAR_STATEMENTS } from './ensure-calendar-schema';

export const calendarMigration008: Migration = {
  version: 8,
  name: '008_calendar',
  // Indexes are created by ensureCalendarSchema after upgrading any legacy 001 table.
  statements: [{ sql: CALENDAR_STATEMENTS[0] }],
};
