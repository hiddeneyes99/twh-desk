import crypto from 'node:crypto';
import type {
  CalendarEventRecord,
  CalendarRange,
  CalendarUnifiedItem,
  CreateCalendarEventInput,
  DailyCompletionStats,
  UpdateCalendarEventInput,
} from '../../../shared/calendar';
import type { RecurrenceRule, TaskPriority } from '../../../shared/tasks';
import type { SqlOperation, SqlValue } from '../adapter';
import { BaseRepository } from './base-repository';

interface RawCalendarEventRow extends Record<string, unknown> {
  id: string;
  title: string;
  description: string;
  start_at: string;
  end_at: string;
  all_day: number;
  project_id: string | null;
  location: string;
  color: string;
  recurrence_rule: string;
  created_at: string;
  updated_at: string;
}

interface RawTaskCalendarRow extends Record<string, unknown> {
  id: string;
  project_id: string | null;
  title: string;
  status: string;
  priority: string;
  scheduled_date: string | null;
  due_date: string | null;
}

interface RawMilestoneCalendarRow extends Record<string, unknown> {
  id: string;
  project_id: string;
  title: string;
  status: string;
  target_date: string | null;
}

const DEFAULT_EVENT_COLOR = '#7545F5';
const SCHEDULED_TASK_COLOR = '#A78BFA';
const DUE_TASK_COLOR = '#36C5F0';
const MILESTONE_COLOR = '#FBBF24';

const VALID_RECURRENCE_RULES: ReadonlySet<RecurrenceRule> = new Set([
  'none',
  'daily',
  'weekdays',
  'weekly',
  'monthly',
]);

function normalizeRecurrenceRule(rule?: RecurrenceRule): RecurrenceRule {
  if (!rule || !VALID_RECURRENCE_RULES.has(rule)) return 'none';
  return rule;
}

function mapEvent(row: RawCalendarEventRow): CalendarEventRecord {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? '',
    startAt: row.start_at,
    endAt: row.end_at,
    allDay: Number(row.all_day) === 1,
    projectId: row.project_id ?? null,
    location: row.location ?? '',
    color: row.color || DEFAULT_EVENT_COLOR,
    recurrenceRule: normalizeRecurrenceRule(row.recurrence_rule as RecurrenceRule),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function compareDateStrings(a: string, b: string): number {
  const dateA = a.slice(0, 10);
  const dateB = b.slice(0, 10);
  if (dateA !== dateB) {
    return dateA.localeCompare(dateB);
  }
  const hasTimeA = a.length > 10 && a[10] === 'T';
  const hasTimeB = b.length > 10 && b[10] === 'T';
  if (hasTimeA && hasTimeB) {
    return a.slice(11, 19).localeCompare(b.slice(11, 19));
  }
  return 0;
}

function addDaysUtc(isoDate: string, days: number): string {
  const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate.slice(0, 10);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

function diffDaysUtc(startIso: string, endIso: string): number {
  const a = new Date(`${startIso.slice(0, 10)}T00:00:00Z`).getTime();
  const b = new Date(`${endIso.slice(0, 10)}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

function advanceDateUtc(isoDate: string, rule: RecurrenceRule): string {
  const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate.slice(0, 10);

  switch (rule) {
    case 'daily':
      parsed.setUTCDate(parsed.getUTCDate() + 1);
      break;
    case 'weekdays':
      do {
        parsed.setUTCDate(parsed.getUTCDate() + 1);
      } while (parsed.getUTCDay() === 0 || parsed.getUTCDay() === 6);
      break;
    case 'weekly':
      parsed.setUTCDate(parsed.getUTCDate() + 7);
      break;
    case 'monthly':
      parsed.setUTCMonth(parsed.getUTCMonth() + 1);
      break;
    case 'none':
      break;
  }

  return parsed.toISOString().slice(0, 10);
}

function replaceDatePrefix(iso: string, newDate: string): string {
  if (iso.length <= 10) return newDate;
  return `${newDate}${iso.slice(10)}`;
}

export class CalendarRepository extends BaseRepository {
  public async listEvents(range?: CalendarRange): Promise<CalendarEventRecord[]> {
    const conditions: string[] = [];
    const params: SqlValue[] = [];

    if (range?.startAt) {
      const startBound = range.startAt.trim();
      conditions.push(
        '(end_at >= ? OR (all_day = 1 AND substr(end_at, 1, 10) >= substr(?, 1, 10)))'
      );
      params.push(startBound, startBound);
    }

    if (range?.endAt) {
      const endBound = range.endAt.trim();
      if (endBound.length === 10) {
        conditions.push('substr(start_at, 1, 10) <= ?');
        params.push(endBound);
      } else {
        conditions.push(
          '(start_at <= ? OR (all_day = 1 AND substr(start_at, 1, 10) <= substr(?, 1, 10)))'
        );
        params.push(endBound, endBound);
      }
    }

    const where =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await this.db.query<RawCalendarEventRow>(
      `SELECT * FROM calendar_events ${where} ORDER BY start_at ASC, created_at ASC;`,
      params
    );

    return rows.map(mapEvent);
  }

  public async getEventById(id: string): Promise<CalendarEventRecord | null> {
    const row = await this.db.queryOne<RawCalendarEventRow>(
      'SELECT * FROM calendar_events WHERE id = ?;',
      [id]
    );
    return row ? mapEvent(row) : null;
  }

  public async createEvent(
    input: CreateCalendarEventInput
  ): Promise<CalendarEventRecord> {
    const title = input.title.trim();
    if (!title) {
      throw new Error('Calendar event title is required.');
    }

    const startAt = input.startAt.trim();
    const endAt = input.endAt.trim();
    if (!startAt || !endAt) {
      throw new Error('Event start and end times are required.');
    }
    if (compareDateStrings(endAt, startAt) < 0) {
      throw new Error('Event end time cannot be earlier than start time.');
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await this.db.execute(
      `
        INSERT INTO calendar_events (
          id, title, description, start_at, end_at, all_day,
          project_id, location, color, recurrence_rule, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
      `,
      [
        id,
        title,
        input.description ?? '',
        startAt,
        endAt,
        input.allDay ? 1 : 0,
        input.projectId ?? null,
        (input.location ?? '').trim(),
        (input.color ?? DEFAULT_EVENT_COLOR).trim() || DEFAULT_EVENT_COLOR,
        normalizeRecurrenceRule(input.recurrenceRule),
        now,
        now,
      ]
    );

    const created = await this.getEventById(id);
    if (!created) {
      throw new Error('Failed to load created calendar event.');
    }
    return created;
  }

  public async updateEvent(
    id: string,
    input: UpdateCalendarEventInput
  ): Promise<CalendarEventRecord> {
    const existing = await this.getEventById(id);
    if (!existing) {
      throw new Error(`Calendar event "${id}" not found.`);
    }

    const nextTitle =
      input.title !== undefined ? input.title.trim() : existing.title;
    if (!nextTitle) {
      throw new Error('Calendar event title cannot be empty.');
    }

    const nextStartAt =
      input.startAt !== undefined ? input.startAt.trim() : existing.startAt;
    const nextEndAt =
      input.endAt !== undefined ? input.endAt.trim() : existing.endAt;
    if (!nextStartAt || !nextEndAt) {
      throw new Error('Event start and end times are required.');
    }
    if (compareDateStrings(nextEndAt, nextStartAt) < 0) {
      throw new Error('Event end time cannot be earlier than start time.');
    }

    const now = new Date().toISOString();
    await this.db.execute(
      `
        UPDATE calendar_events SET
          title = ?,
          description = ?,
          start_at = ?,
          end_at = ?,
          all_day = ?,
          project_id = ?,
          location = ?,
          color = ?,
          recurrence_rule = ?,
          updated_at = ?
        WHERE id = ?;
      `,
      [
        nextTitle,
        input.description !== undefined ? input.description : existing.description,
        nextStartAt,
        nextEndAt,
        input.allDay !== undefined
          ? input.allDay
            ? 1
            : 0
          : existing.allDay
          ? 1
          : 0,
        input.projectId !== undefined ? input.projectId : existing.projectId,
        input.location !== undefined ? input.location.trim() : existing.location,
        input.color !== undefined
          ? input.color.trim() || DEFAULT_EVENT_COLOR
          : existing.color,
        input.recurrenceRule !== undefined
          ? normalizeRecurrenceRule(input.recurrenceRule)
          : existing.recurrenceRule,
        now,
        id,
      ]
    );

    const updated = await this.getEventById(id);
    if (!updated) {
      throw new Error('Failed to load updated calendar event.');
    }
    return updated;
  }

  public async deleteEvent(id: string): Promise<boolean> {
    const ops: SqlOperation[] = [
      {
        sql: "DELETE FROM entity_tags WHERE entity_type = 'calendar_event' AND entity_id = ?;",
        params: [id],
      },
      {
        sql: `
          DELETE FROM entity_links
          WHERE (source_type = 'calendar_event' AND source_id = ?)
             OR (target_type = 'calendar_event' AND target_id = ?);
        `,
        params: [id, id],
      },
      {
        sql: 'DELETE FROM calendar_events WHERE id = ?;',
        params: [id],
      },
    ];

    const results = await this.db.runInTransaction(ops);
    return (results[results.length - 1]?.changes ?? 0) > 0;
  }

  public async listUnified(range?: CalendarRange): Promise<CalendarUnifiedItem[]> {
    const startDate = range?.startAt ? range.startAt.trim().slice(0, 10) : null;
    const endDate = range?.endAt ? range.endAt.trim().slice(0, 10) : null;

    const eventConds: string[] = [];
    const eventParams: SqlValue[] = [];
    if (range?.startAt) {
      const startBound = range.startAt.trim();
      eventConds.push(
        "(recurrence_rule != 'none' OR end_at >= ? OR (all_day = 1 AND substr(end_at, 1, 10) >= substr(?, 1, 10)))"
      );
      eventParams.push(startBound, startBound);
    }
    if (range?.endAt) {
      const endBound = range.endAt.trim();
      if (endBound.length === 10) {
        eventConds.push('substr(start_at, 1, 10) <= ?');
        eventParams.push(endBound);
      } else {
        eventConds.push(
          '(start_at <= ? OR (all_day = 1 AND substr(start_at, 1, 10) <= substr(?, 1, 10)))'
        );
        eventParams.push(endBound, endBound);
      }
    }
    const eventWhere =
      eventConds.length > 0 ? `WHERE ${eventConds.join(' AND ')}` : '';

    const scheduledConds: string[] = ['scheduled_date IS NOT NULL'];
    const scheduledParams: SqlValue[] = [];
    if (startDate) {
      scheduledConds.push('substr(scheduled_date, 1, 10) >= ?');
      scheduledParams.push(startDate);
    }
    if (endDate) {
      scheduledConds.push('substr(scheduled_date, 1, 10) <= ?');
      scheduledParams.push(endDate);
    }

    const dueConds: string[] = ['due_date IS NOT NULL'];
    const dueParams: SqlValue[] = [];
    if (startDate) {
      dueConds.push('substr(due_date, 1, 10) >= ?');
      dueParams.push(startDate);
    }
    if (endDate) {
      dueConds.push('substr(due_date, 1, 10) <= ?');
      dueParams.push(endDate);
    }

    const milestoneConds: string[] = ['target_date IS NOT NULL'];
    const milestoneParams: SqlValue[] = [];
    if (startDate) {
      milestoneConds.push('substr(target_date, 1, 10) >= ?');
      milestoneParams.push(startDate);
    }
    if (endDate) {
      milestoneConds.push('substr(target_date, 1, 10) <= ?');
      milestoneParams.push(endDate);
    }

    const [eventRows, scheduledRows, dueRows, milestoneRows] = await Promise.all([
      this.db.query<RawCalendarEventRow>(
        `SELECT * FROM calendar_events ${eventWhere} ORDER BY start_at ASC;`,
        eventParams
      ),
      this.db.query<RawTaskCalendarRow>(
        `SELECT id, project_id, title, status, priority, scheduled_date, due_date
         FROM tasks WHERE ${scheduledConds.join(' AND ')};`,
        scheduledParams
      ),
      this.db.query<RawTaskCalendarRow>(
        `SELECT id, project_id, title, status, priority, scheduled_date, due_date
         FROM tasks WHERE ${dueConds.join(' AND ')};`,
        dueParams
      ),
      this.db.query<RawMilestoneCalendarRow>(
        `SELECT id, project_id, title, status, target_date
         FROM milestones WHERE ${milestoneConds.join(' AND ')};`,
        milestoneParams
      ),
    ]);

    const items: CalendarUnifiedItem[] = [];

    for (const row of eventRows) {
      const ev = mapEvent(row);
      const baseStartDate = ev.startAt.slice(0, 10);
      const spanDays = diffDaysUtc(ev.startAt, ev.endAt);

      if (ev.recurrenceRule !== 'none' && startDate && endDate) {
        let occDate = baseStartDate;
        let safety = 0;
        while (occDate <= endDate && safety < 400) {
          safety += 1;
          const occEndDate = addDaysUtc(occDate, spanDays);
          if (occEndDate >= startDate && occDate <= endDate) {
            const isOriginal = occDate === baseStartDate;
            items.push({
              id: isOriginal ? `event:${ev.id}` : `event:${ev.id}:${occDate}`,
              entityId: ev.id,
              kind: 'event',
              title: ev.title,
              date: occDate,
              startAt: replaceDatePrefix(ev.startAt, occDate),
              endAt: replaceDatePrefix(ev.endAt, occEndDate),
              allDay: ev.allDay,
              color: ev.color,
              projectId: ev.projectId,
              location: ev.location,
            });
          }
          const next = advanceDateUtc(occDate, ev.recurrenceRule);
          if (next <= occDate) break;
          occDate = next;
        }
      } else {
        items.push({
          id: `event:${ev.id}`,
          entityId: ev.id,
          kind: 'event',
          title: ev.title,
          date: baseStartDate,
          startAt: ev.startAt,
          endAt: ev.endAt,
          allDay: ev.allDay,
          color: ev.color,
          projectId: ev.projectId,
          location: ev.location,
        });
      }
    }

    for (const row of scheduledRows) {
      if (!row.scheduled_date) continue;
      const date = row.scheduled_date.slice(0, 10);
      items.push({
        id: `scheduled_task:${row.id}`,
        entityId: row.id,
        kind: 'scheduled_task',
        title: row.title,
        date,
        startAt: date,
        endAt: date,
        allDay: true,
        color: SCHEDULED_TASK_COLOR,
        status: row.status,
        priority: row.priority as TaskPriority,
        projectId: row.project_id,
      });
    }

    for (const row of dueRows) {
      if (!row.due_date) continue;
      const date = row.due_date.slice(0, 10);
      items.push({
        id: `due_task:${row.id}`,
        entityId: row.id,
        kind: 'due_task',
        title: row.title,
        date,
        startAt: date,
        endAt: date,
        allDay: true,
        color: DUE_TASK_COLOR,
        status: row.status,
        priority: row.priority as TaskPriority,
        projectId: row.project_id,
      });
    }

    for (const row of milestoneRows) {
      if (!row.target_date) continue;
      const date = row.target_date.slice(0, 10);
      items.push({
        id: `milestone:${row.id}`,
        entityId: row.id,
        kind: 'milestone',
        title: row.title,
        date,
        startAt: date,
        endAt: date,
        allDay: true,
        color: MILESTONE_COLOR,
        status: row.status,
        projectId: row.project_id,
      });
    }

    items.sort((a, b) => {
      const timeCmp = a.startAt.localeCompare(b.startAt);
      if (timeCmp !== 0) return timeCmp;
      if (a.kind !== b.kind) return a.kind.localeCompare(b.kind);
      return a.title.localeCompare(b.title);
    });

    return items;
  }

  public async getDailyCompletionStats(
    date: string
  ): Promise<DailyCompletionStats> {
    const normalized = date.trim().slice(0, 10);
    if (!normalized) {
      throw new Error('Date is required for daily completion statistics.');
    }

    const [totalRow, completedRow, focusRow] = await Promise.all([
      this.db.queryOne<{ cnt: number }>(
        `
          SELECT COUNT(*) AS cnt
          FROM tasks
          WHERE substr(scheduled_date, 1, 10) = ?
             OR substr(due_date, 1, 10) = ?;
        `,
        [normalized, normalized]
      ),
      this.db.queryOne<{ cnt: number }>(
        `
          SELECT COUNT(*) AS cnt
          FROM tasks
          WHERE status = 'completed'
            AND (
              substr(completed_at, 1, 10) = ?
              OR substr(scheduled_date, 1, 10) = ?
              OR substr(due_date, 1, 10) = ?
            );
        `,
        [normalized, normalized, normalized]
      ),
      this.db.queryOne<{ total_min: number }>(
        `
          SELECT COALESCE(SUM(duration_minutes), 0) AS total_min
          FROM time_entries
          WHERE substr(started_at, 1, 10) = ?
            AND is_focus_session = 1;
        `,
        [normalized]
      ),
    ]);

    return {
      date: normalized,
      completedTasks: Number(completedRow?.cnt ?? 0),
      totalScheduledOrDue: Number(totalRow?.cnt ?? 0),
      focusMinutes: Number(focusRow?.total_min ?? 0),
    };
  }
}
