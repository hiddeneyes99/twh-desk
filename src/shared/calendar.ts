import type { RecurrenceRule, TaskPriority } from './tasks';

export interface CalendarEventRecord {
  id: string;
  title: string;
  description: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  projectId: string | null;
  location: string;
  color: string;
  recurrenceRule: RecurrenceRule;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCalendarEventInput {
  title: string;
  description?: string;
  startAt: string;
  endAt: string;
  allDay?: boolean;
  projectId?: string | null;
  location?: string;
  color?: string;
  recurrenceRule?: RecurrenceRule;
}

export interface UpdateCalendarEventInput {
  title?: string;
  description?: string;
  startAt?: string;
  endAt?: string;
  allDay?: boolean;
  projectId?: string | null;
  location?: string;
  color?: string;
  recurrenceRule?: RecurrenceRule;
}

export interface CalendarRange {
  startAt?: string;
  endAt?: string;
}

export type CalendarUnifiedItemKind =
  | 'event'
  | 'scheduled_task'
  | 'due_task'
  | 'milestone';

export interface CalendarUnifiedItem {
  id: string;
  entityId: string;
  kind: CalendarUnifiedItemKind;
  title: string;
  date: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  color: string;
  status?: string;
  priority?: TaskPriority;
  projectId?: string | null;
  location?: string;
}

export interface DailyCompletionStats {
  date: string;
  completedTasks: number;
  totalScheduledOrDue: number;
  focusMinutes: number;
}
