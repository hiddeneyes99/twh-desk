export type CalendarEventCategory =
  | 'meeting'
  | 'focus'
  | 'deadline'
  | 'reminder'
  | 'personal';

export interface CalendarEventRecord {
  id: string;
  title: string;
  description: string;
  eventDate: string; // YYYY-MM-DD
  startTime: string | null; // HH:mm
  endTime: string | null; // HH:mm
  isAllDay: boolean;
  category: CalendarEventCategory;
  color: string;
  projectId: string | null;
  taskId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCalendarEventInput {
  title: string;
  description?: string;
  eventDate: string;
  startTime?: string | null;
  endTime?: string | null;
  isAllDay?: boolean;
  category?: CalendarEventCategory;
  color?: string;
  projectId?: string | null;
  taskId?: string | null;
}

export interface UpdateCalendarEventInput {
  title?: string;
  description?: string;
  eventDate?: string;
  startTime?: string | null;
  endTime?: string | null;
  isAllDay?: boolean;
  category?: CalendarEventCategory;
  color?: string;
  projectId?: string | null;
  taskId?: string | null;
}
