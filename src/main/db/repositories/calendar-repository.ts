import { randomUUID } from 'node:crypto';
import { BaseRepository } from './base-repository';
import type {
  CalendarEventCategory,
  CalendarEventRecord,
  CreateCalendarEventInput,
  UpdateCalendarEventInput,
} from '../../../shared/calendar';

interface CalendarEventRow extends Record<string, unknown> {
  id: string;
  title: string;
  description: string;
  event_date: string;
  start_time: string | null;
  end_time: string | null;
  is_all_day: number;
  category: string;
  color: string;
  project_id: string | null;
  task_id: string | null;
  created_at: string;
  updated_at: string;
}

const VALID_CATEGORIES = new Set<CalendarEventCategory>([
  'meeting',
  'focus',
  'deadline',
  'reminder',
  'personal',
]);

function mapRow(row: CalendarEventRow): CalendarEventRecord {
  const cat = VALID_CATEGORIES.has(row.category as CalendarEventCategory)
    ? (row.category as CalendarEventCategory)
    : 'meeting';
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    eventDate: row.event_date,
    startTime: row.start_time,
    endTime: row.end_time,
    isAllDay: Boolean(row.is_all_day),
    category: cat,
    color: row.color || '#7545F5',
    projectId: row.project_id,
    taskId: row.task_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class CalendarRepository extends BaseRepository {
  async listEvents(): Promise<CalendarEventRecord[]> {
    const rows = await this.db.query<CalendarEventRow>(
      `SELECT * FROM calendar_events ORDER BY event_date ASC, COALESCE(start_time, '00:00') ASC, created_at ASC`
    );
    return rows.map(mapRow);
  }

  async createEvent(
    input: CreateCalendarEventInput
  ): Promise<CalendarEventRecord> {
    const title = input.title.trim();
    if (!title) {
      throw new Error('Event title is required.');
    }
    const eventDate = input.eventDate.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
      throw new Error('Event date must be in YYYY-MM-DD format.');
    }

    const id = randomUUID();
    const now = new Date().toISOString();
    const isAllDay = input.isAllDay ?? (!input.startTime && !input.endTime);
    const category: CalendarEventCategory =
      input.category && VALID_CATEGORIES.has(input.category)
        ? input.category
        : 'meeting';
    const color = input.color?.trim() || '#7545F5';

    await this.db.execute(
      `INSERT INTO calendar_events (
        id, title, description, event_date, start_time, end_time,
        is_all_day, category, color, project_id, task_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        title,
        input.description?.trim() ?? '',
        eventDate,
        isAllDay ? null : (input.startTime ?? null),
        isAllDay ? null : (input.endTime ?? null),
        isAllDay ? 1 : 0,
        category,
        color,
        input.projectId ?? null,
        input.taskId ?? null,
        now,
        now,
      ]
    );

    const rows = await this.db.query<CalendarEventRow>(
      `SELECT * FROM calendar_events WHERE id = ?`,
      [id]
    );
    if (!rows[0]) throw new Error('Failed to create calendar event.');
    return mapRow(rows[0]);
  }

  async updateEvent(
    id: string,
    input: UpdateCalendarEventInput
  ): Promise<CalendarEventRecord> {
    const existingRows = await this.db.query<CalendarEventRow>(
      `SELECT * FROM calendar_events WHERE id = ?`,
      [id]
    );
    const existing = existingRows[0];
    if (!existing) throw new Error(`Calendar event not found: ${id}`);

    const title =
      input.title !== undefined ? input.title.trim() : existing.title;
    if (!title) throw new Error('Event title cannot be empty.');

    const eventDate =
      input.eventDate !== undefined ? input.eventDate.trim() : existing.event_date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
      throw new Error('Event date must be in YYYY-MM-DD format.');
    }

    const isAllDay =
      input.isAllDay !== undefined ? input.isAllDay : Boolean(existing.is_all_day);
    const startTime = isAllDay
      ? null
      : input.startTime !== undefined
      ? input.startTime
      : existing.start_time;
    const endTime = isAllDay
      ? null
      : input.endTime !== undefined
      ? input.endTime
      : existing.end_time;
    const category =
      input.category && VALID_CATEGORIES.has(input.category)
        ? input.category
        : existing.category;
    const color =
      input.color !== undefined ? input.color.trim() || '#7545F5' : existing.color;
    const description =
      input.description !== undefined
        ? input.description.trim()
        : existing.description;
    const projectId =
      input.projectId !== undefined ? input.projectId : existing.project_id;
    const taskId = input.taskId !== undefined ? input.taskId : existing.task_id;
    const now = new Date().toISOString();

    await this.db.execute(
      `UPDATE calendar_events
       SET title = ?, description = ?, event_date = ?, start_time = ?, end_time = ?,
           is_all_day = ?, category = ?, color = ?, project_id = ?, task_id = ?, updated_at = ?
       WHERE id = ?`,
      [
        title,
        description,
        eventDate,
        startTime,
        endTime,
        isAllDay ? 1 : 0,
        category,
        color,
        projectId,
        taskId,
        now,
        id,
      ]
    );

    const updatedRows = await this.db.query<CalendarEventRow>(
      `SELECT * FROM calendar_events WHERE id = ?`,
      [id]
    );
    if (!updatedRows[0]) throw new Error('Failed to load updated calendar event.');
    return mapRow(updatedRows[0]);
  }

  async deleteEvent(id: string): Promise<boolean> {
    const res = await this.db.execute(
      `DELETE FROM calendar_events WHERE id = ?`,
      [id]
    );
    return res.changes > 0;
  }
}
