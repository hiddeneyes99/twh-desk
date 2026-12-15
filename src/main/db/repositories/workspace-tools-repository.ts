import crypto from 'node:crypto';
import type { SqlOperation, SqlValue } from '../adapter';
import type { TaskPriority } from '../../../shared/tasks';
import type {
  CreateInboxItemInput,
  CreateTimeEntryInput,
  InboxItemRecord,
  InboxItemSource,
  InboxItemStatus,
  InsightsDailyVelocity,
  InsightsProjectFocus,
  InsightsSummary,
  InsightsTagCount,
  TimeEntriesFilter,
  TimeEntryRecord,
} from '../../../shared/workspace';
import { BaseRepository } from './base-repository';

interface RawInboxRow extends Record<string, unknown> {
  id: string;
  title: string;
  body: string;
  source: string;
  status: string;
  converted_entity_type: string | null;
  converted_entity_id: string | null;
  created_at: string;
  updated_at: string;
}

interface RawTimeEntryRow extends Record<string, unknown> {
  id: string;
  task_id: string | null;
  task_title: string | null;
  project_id: string | null;
  project_name: string | null;
  label: string;
  started_at: string;
  ended_at: string | null;
  duration_minutes: number;
  is_focus_session: number;
  created_at: string;
}

function mapInboxRow(row: RawInboxRow): InboxItemRecord {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    source: (row.source || 'manual') as InboxItemSource,
    status: (row.status || 'inbox') as InboxItemStatus,
    convertedEntityType: row.converted_entity_type,
    convertedEntityId: row.converted_entity_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTimeEntryRow(row: RawTimeEntryRow): TimeEntryRecord {
  return {
    id: row.id,
    taskId: row.task_id,
    taskTitle: row.task_title ?? null,
    projectId: row.project_id,
    projectName: row.project_name ?? null,
    label: row.label,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    durationMinutes: Number(row.duration_minutes ?? 0),
    isFocusSession: Number(row.is_focus_session ?? 0) === 1,
    createdAt: row.created_at,
  };
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export class WorkspaceToolsRepository extends BaseRepository {
  // =========================================================================
  // Inbox CRUD & Single-Source-of-Truth Conversion
  // =========================================================================

  public async listInboxItems(): Promise<InboxItemRecord[]> {
    const rows = await this.db.query<RawInboxRow>(
      `
        SELECT * FROM inbox_items
        ORDER BY
          CASE status WHEN 'inbox' THEN 0 WHEN 'converted' THEN 1 ELSE 2 END ASC,
          created_at DESC;
      `
    );
    return rows.map(mapInboxRow);
  }

  public async getInboxItem(id: string): Promise<InboxItemRecord | null> {
    const row = await this.db.queryOne<RawInboxRow>(
      'SELECT * FROM inbox_items WHERE id = ?;',
      [id]
    );
    return row ? mapInboxRow(row) : null;
  }

  public async createInboxItem(
    input: CreateInboxItemInput
  ): Promise<InboxItemRecord> {
    const title = input.title.trim();
    if (!title) {
      throw new Error('Inbox item title is required.');
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const source: InboxItemSource = input.source ?? 'manual';

    await this.db.execute(
      `
        INSERT INTO inbox_items (
          id, title, body, source, status,
          converted_entity_type, converted_entity_id,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'inbox', NULL, NULL, ?, ?);
      `,
      [id, title, input.body ?? '', source, now, now]
    );

    const created = await this.getInboxItem(id);
    if (!created) throw new Error('Failed to load created inbox item.');
    return created;
  }

  public async convertInboxItem(
    id: string,
    target: 'task' | 'note',
    projectId?: string | null
  ): Promise<{ inboxItem: InboxItemRecord; createdId: string }> {
    const existing = await this.getInboxItem(id);
    if (!existing) {
      throw new Error(`Inbox item "${id}" not found.`);
    }

    // Single Source of Truth guard: never duplicate if already converted
    if (existing.status === 'converted' && existing.convertedEntityId) {
      if (existing.convertedEntityType === target) {
        return {
          inboxItem: existing,
          createdId: existing.convertedEntityId,
        };
      }
      throw new Error(
        `Inbox item "${id}" was already converted to a ${existing.convertedEntityType ?? 'workspace item'}.`
      );
    }

    const createdId = crypto.randomUUID();
    const now = new Date().toISOString();
    const cleanProjectId = projectId?.trim() ? projectId.trim() : null;
    const ops: SqlOperation[] = [];

    if (target === 'task') {
      ops.push({
        sql: `
          INSERT INTO tasks (
            id, project_id, milestone_id, title, description, status, priority,
            category, due_date, start_date, scheduled_date, estimated_minutes, actual_minutes,
            recurrence_rule, sort_order, reminder, completed_at, created_at, updated_at
          ) VALUES (?, ?, NULL, ?, ?, 'todo', 'medium', 'Inbox', NULL, NULL, NULL, NULL, 0, 'none', 0, 'none', NULL, ?, ?);
        `,
        params: [createdId, cleanProjectId, existing.title, existing.body, now, now],
      });
    } else {
      ops.push({
        sql: `
          INSERT INTO notes (
            id, folder_id, title, content_markdown, content_json,
            is_pinned, is_favorite, template_id, created_at, updated_at
          ) VALUES (?, NULL, ?, ?, NULL, 0, 0, NULL, ?, ?);
        `,
        params: [createdId, existing.title, existing.body, now, now],
      });
      ops.push({
        sql: `
          INSERT INTO notes_fts (note_id, title, content_markdown)
          VALUES (?, ?, ?);
        `,
        params: [createdId, existing.title, existing.body],
      });
      if (cleanProjectId) {
        ops.push({
          sql: `
            INSERT OR IGNORE INTO entity_links (
              id, source_type, source_id, target_type, target_id, link_role, created_at
            ) VALUES (?, 'note', ?, 'project', ?, 'related', ?);
          `,
          params: [crypto.randomUUID(), createdId, cleanProjectId, now],
        });
      }
    }

    ops.push({
      sql: `
        UPDATE inbox_items
        SET status = 'converted',
            converted_entity_type = ?,
            converted_entity_id = ?,
            updated_at = ?
        WHERE id = ?;
      `,
      params: [target, createdId, now, id],
    });

    await this.db.runInTransaction(ops);
    const updated = await this.getInboxItem(id);
    if (!updated) throw new Error('Failed to load converted inbox item.');

    return { inboxItem: updated, createdId };
  }

  public async archiveInboxItem(id: string): Promise<InboxItemRecord> {
    const existing = await this.getInboxItem(id);
    if (!existing) {
      throw new Error(`Inbox item "${id}" not found.`);
    }

    const now = new Date().toISOString();
    await this.db.execute(
      `
        UPDATE inbox_items
        SET status = 'archived', updated_at = ?
        WHERE id = ?;
      `,
      [now, id]
    );

    const updated = await this.getInboxItem(id);
    if (!updated) throw new Error('Failed to load archived inbox item.');
    return updated;
  }

  // =========================================================================
  // Time Entries CRUD & Rollup to tasks.actual_minutes
  // =========================================================================

  public async listTimeEntries(
    filter?: TimeEntriesFilter
  ): Promise<TimeEntryRecord[]> {
    const conditions: string[] = [];
    const params: SqlValue[] = [];

    if (filter?.taskId) {
      conditions.push('te.task_id = ?');
      params.push(filter.taskId);
    }
    if (filter?.projectId) {
      conditions.push('te.project_id = ?');
      params.push(filter.projectId);
    }
    if (filter?.startAt) {
      conditions.push('te.started_at >= ?');
      params.push(filter.startAt);
    }
    if (filter?.endAt) {
      conditions.push('te.started_at <= ?');
      params.push(filter.endAt);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = await this.db.query<RawTimeEntryRow>(
      `
        SELECT
          te.*,
          t.title AS task_title,
          p.name AS project_name
        FROM time_entries te
        LEFT JOIN tasks t ON t.id = te.task_id
        LEFT JOIN projects p ON p.id = te.project_id
        ${whereClause}
        ORDER BY te.started_at DESC, te.created_at DESC;
      `,
      params
    );

    return rows.map(mapTimeEntryRow);
  }

  public async createTimeEntry(
    input: CreateTimeEntryInput
  ): Promise<TimeEntryRecord> {
    if (!Number.isFinite(input.durationMinutes) || input.durationMinutes <= 0) {
      throw new Error('Duration minutes must be greater than 0.');
    }

    const durationMinutes = Math.round(input.durationMinutes);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const startedAt =
      input.startedAt && input.startedAt.trim().length > 0
        ? input.startedAt
        : new Date(Date.now() - durationMinutes * 60_000).toISOString();
    const endedAt =
      input.endedAt !== undefined ? input.endedAt : now;
    const taskId = input.taskId?.trim() ? input.taskId.trim() : null;
    let projectId = input.projectId?.trim() ? input.projectId.trim() : null;

    if (taskId && input.projectId === undefined) {
      const taskRow = await this.db.queryOne<{ project_id: string | null }>(
        'SELECT project_id FROM tasks WHERE id = ?;',
        [taskId]
      );
      if (taskRow?.project_id) {
        projectId = taskRow.project_id;
      }
    }

    const label = (input.label ?? '').trim() || 'Focus Session';
    const isFocus = input.isFocusSession ?? true;

    const ops: SqlOperation[] = [
      {
        sql: `
          INSERT INTO time_entries (
            id, task_id, project_id, label, started_at, ended_at,
            duration_minutes, is_focus_session, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);
        `,
        params: [
          id,
          taskId,
          projectId,
          label,
          startedAt,
          endedAt,
          durationMinutes,
          isFocus ? 1 : 0,
          now,
        ],
      },
    ];

    if (taskId) {
      ops.push({
        sql: `
          UPDATE tasks
          SET actual_minutes = MAX(0, actual_minutes + ?),
              updated_at = ?
          WHERE id = ?;
        `,
        params: [durationMinutes, now, taskId],
      });
    }

    await this.db.runInTransaction(ops);

    const created = await this.db.queryOne<RawTimeEntryRow>(
      `
        SELECT
          te.*,
          t.title AS task_title,
          p.name AS project_name
        FROM time_entries te
        LEFT JOIN tasks t ON t.id = te.task_id
        LEFT JOIN projects p ON p.id = te.project_id
        WHERE te.id = ?;
      `,
      [id]
    );
    if (!created) throw new Error('Failed to load created time entry.');
    return mapTimeEntryRow(created);
  }

  public async deleteTimeEntry(id: string): Promise<boolean> {
    const existing = await this.db.queryOne<{
      id: string;
      task_id: string | null;
      duration_minutes: number;
    }>('SELECT id, task_id, duration_minutes FROM time_entries WHERE id = ?;', [
      id,
    ]);
    if (!existing) return false;

    const now = new Date().toISOString();
    const ops: SqlOperation[] = [
      {
        sql: 'DELETE FROM time_entries WHERE id = ?;',
        params: [id],
      },
    ];

    if (existing.task_id) {
      ops.push({
        sql: `
          UPDATE tasks
          SET actual_minutes = MAX(0, actual_minutes - ?),
              updated_at = ?
          WHERE id = ?;
        `,
        params: [Number(existing.duration_minutes ?? 0), now, existing.task_id],
      });
    }

    await this.db.runInTransaction(ops);
    return true;
  }

  // =========================================================================
  // Insights Summary SQLite Aggregation
  // =========================================================================

  public async getInsightsSummary(days = 30): Promise<InsightsSummary> {
    const safeDays = Math.min(365, Math.max(1, Math.round(Number(days) || 30)));
    const today = new Date();
    const todayIso = toIsoDate(today);
    const start = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
    );
    start.setUTCDate(start.getUTCDate() - (safeDays - 1));
    const startIso = toIsoDate(start);

    const [
      taskTotals,
      noteTotal,
      projectTotal,
      focusTotal,
      dailyCompletedRows,
      dailyFocusRows,
      focusProjectRows,
      statusRows,
      priorityRows,
      tagRows,
    ] = await Promise.all([
      this.db.queryOne<{
        total_tasks: number;
        completed_tasks: number;
        overdue_tasks: number;
      }>(
        `
          SELECT
            COUNT(*) AS total_tasks,
            SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_tasks,
            SUM(CASE WHEN status != 'completed' AND due_date IS NOT NULL AND due_date < ? THEN 1 ELSE 0 END) AS overdue_tasks
          FROM tasks;
        `,
        [todayIso]
      ),
      this.db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM notes;'),
      this.db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM projects;'),
      this.db.queryOne<{ total_minutes: number }>(
        `
          SELECT COALESCE(SUM(duration_minutes), 0) AS total_minutes
          FROM time_entries
          WHERE substr(started_at, 1, 10) >= ?;
        `,
        [startIso]
      ),
      this.db.query<{ day: string; cnt: number }>(
        `
          SELECT substr(completed_at, 1, 10) AS day, COUNT(*) AS cnt
          FROM tasks
          WHERE status = 'completed'
            AND completed_at IS NOT NULL
            AND substr(completed_at, 1, 10) >= ?
          GROUP BY day;
        `,
        [startIso]
      ),
      this.db.query<{ day: string; mins: number }>(
        `
          SELECT substr(started_at, 1, 10) AS day, COALESCE(SUM(duration_minutes), 0) AS mins
          FROM time_entries
          WHERE substr(started_at, 1, 10) >= ?
          GROUP BY day;
        `,
        [startIso]
      ),
      this.db.query<{
        project_id: string | null;
        project_name: string;
        minutes: number;
      }>(
        `
          SELECT
            te.project_id AS project_id,
            COALESCE(p.name, 'Unassigned') AS project_name,
            COALESCE(SUM(te.duration_minutes), 0) AS minutes
          FROM time_entries te
          LEFT JOIN projects p ON p.id = te.project_id
          WHERE substr(te.started_at, 1, 10) >= ?
          GROUP BY te.project_id, p.name
          ORDER BY minutes DESC;
        `,
        [startIso]
      ),
      this.db.query<{ status: string; cnt: number }>(
        'SELECT status, COUNT(*) AS cnt FROM tasks GROUP BY status;'
      ),
      this.db.query<{ priority: string; cnt: number }>(
        'SELECT priority, COUNT(*) AS cnt FROM tasks GROUP BY priority;'
      ),
      this.db.query<{ tag: string; cnt: number }>(
        `
          SELECT t.name AS tag, COUNT(*) AS cnt
          FROM entity_tags et
          INNER JOIN tags t ON t.id = et.tag_id
          GROUP BY t.id, t.name
          ORDER BY cnt DESC, t.name ASC
          LIMIT 12;
        `
      ),
    ]);

    const completedMap = new Map<string, number>();
    for (const row of dailyCompletedRows) {
      completedMap.set(row.day, Number(row.cnt ?? 0));
    }

    const focusMap = new Map<string, number>();
    for (const row of dailyFocusRows) {
      focusMap.set(row.day, Number(row.mins ?? 0));
    }

    const completionVelocity: InsightsDailyVelocity[] = [];
    for (let i = 0; i < safeDays; i++) {
      const d = new Date(start);
      d.setUTCDate(start.getUTCDate() + i);
      const dateStr = toIsoDate(d);
      completionVelocity.push({
        date: dateStr,
        completedTasks: completedMap.get(dateStr) ?? 0,
        focusMinutes: focusMap.get(dateStr) ?? 0,
      });
    }

    const focusByProject: InsightsProjectFocus[] = focusProjectRows.map((row) => ({
      projectId: row.project_id,
      projectName: row.project_name,
      minutes: Number(row.minutes ?? 0),
    }));

    const statusBreakdown: Record<string, number> = {
      todo: 0,
      in_progress: 0,
      in_review: 0,
      blocked: 0,
      completed: 0,
    };
    for (const row of statusRows) {
      statusBreakdown[row.status] = Number(row.cnt ?? 0);
    }

    const priorityBreakdown: Record<TaskPriority, number> = {
      urgent: 0,
      high: 0,
      medium: 0,
      low: 0,
      none: 0,
    };
    for (const row of priorityRows) {
      if (row.priority in priorityBreakdown) {
        priorityBreakdown[row.priority as TaskPriority] = Number(row.cnt ?? 0);
      }
    }

    const topTags: InsightsTagCount[] = tagRows.map((row) => ({
      tag: row.tag,
      count: Number(row.cnt ?? 0),
    }));

    return {
      days: safeDays,
      totalTasks: Number(taskTotals?.total_tasks ?? 0),
      completedTasks: Number(taskTotals?.completed_tasks ?? 0),
      overdueTasks: Number(taskTotals?.overdue_tasks ?? 0),
      totalFocusMinutes: Number(focusTotal?.total_minutes ?? 0),
      totalNotes: Number(noteTotal?.cnt ?? 0),
      totalProjects: Number(projectTotal?.cnt ?? 0),
      completionVelocity,
      focusByProject,
      statusBreakdown,
      priorityBreakdown,
      topTags,
    };
  }
}
