import type { Migration } from './types';
import { CALENDAR_STATEMENTS } from './ensure-calendar-schema';

export const calendarMigration008: Migration = {
  version: 8,
  name: '008_calendar',
  statements: CALENDAR_STATEMENTS.map((sql) => ({ sql })),
};
