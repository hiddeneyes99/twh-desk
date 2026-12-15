import crypto from 'node:crypto';
import type { SqlOperation } from '../adapter';
import { BaseRepository } from './base-repository';
import type {
  CompleteTaskResult,
  CreateSubtaskInput,
  CreateTaskInput,
  RecurrenceRule,
  SubtaskRecord,
  TaskPriority,
  TaskRecord,
  TaskStatus,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from '../../../shared/tasks';

interface RawTaskRow extends Record<string, unknown> {
  id: string;
  project_id: string | null;
  milestone_id: string | null;
  title: string;
  description: string;
  status: string;
  priority: string;
  category: string;
  due_date: string | null;
  start_date: string | null;
  scheduled_date: string | null;
  estimated_minutes: number | null;
  actual_minutes: number;
  recurrence_rule: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface RawSubtaskRow extends Record<string, unknown> {
  id: string;
  task_id: string;
  title: string;
  description: string;
  is_completed: number;
  completed_at: string | null;
  due_date: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface RawTagLinkRow extends Record<string, unknown> {
  entity_id: string;
  name: string;
}

function advanceDate(isoDate: string | null, rule: RecurrenceRule): string | null {
  if (!isoDate || rule === 'none') return isoDate;
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;

  switch (rule) {
    case 'daily':
      parsed.setUTCDate(parsed.getUTCDate() + 1);
      break;
    case 'weekdays': {
      do {
        parsed.setUTCDate(parsed.getUTCDate() + 1);
      } while (parsed.getUTCDay() === 0 || parsed.getUTCDay() === 6);
      break;
    }
    case 'weekly':
      parsed.setUTCDate(parsed.getUTCDate() + 7);
      break;
    case 'monthly':
      parsed.setUTCMonth(parsed.getUTCMonth() + 1);
      break;
  }

  return parsed.toISOString().slice(0, 10);
}

function mapSubtask(row: RawSubtaskRow): SubtaskRecord {
  return {
    id: row.id,
    taskId: row.task_id,
    title: row.title,
    description: row.description,
    isCompleted: Number(row.is_completed) === 1,
    completedAt: row.completed_at,
    dueDate: row.due_date,
    sortOrder: Number(row.sort_order),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTask(
  row: RawTaskRow,
  subtasks: SubtaskRecord[],
  tags: string[]
): TaskRecord {
  return {
    id: row.id,
    projectId: row.project_id,
    milestoneId: row.milestone_id,
    title: row.title,
    description: row.description,
    status: row.status as TaskStatus,
    priority: row.priority as TaskPriority,
    category: row.category,
    dueDate: row.due_date,
    startDate: row.start_date ?? null,
    scheduledDate: row.scheduled_date,
    estimatedMinutes:
      row.estimated_minutes === null ? null : Number(row.estimated_minutes),
    actualMinutes: Number(row.actual_minutes ?? 0),
    recurrenceRule: (row.recurrence_rule || 'none') as RecurrenceRule,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    tags,
    subtasks,
  };
}

function normalizeTags(tags?: readonly string[]): string[] {
  if (!tags) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of tags) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(trimmed);
    }
  }
  return cleaned;
}

export class TaskRepository extends BaseRepository {
  public async list(): Promise<TaskRecord[]> {
    const [taskRows, subtaskRows, tagRows] = await Promise.all([
      this.db.query<RawTaskRow>(
        'SELECT * FROM tasks ORDER BY created_at DESC;'
      ),
      this.db.query<RawSubtaskRow>(
        'SELECT * FROM subtasks ORDER BY sort_order ASC, created_at ASC;'
      ),
      this.db.query<RawTagLinkRow>(
        `SELECT et.entity_id, t.name
         FROM entity_tags et
         INNER JOIN tags t ON t.id = et.tag_id
         WHERE et.entity_type = 'task'
         ORDER BY t.name ASC;`
      ),
    ]);

    const subtasksByTask = new Map<string, SubtaskRecord[]>();
    for (const s of subtaskRows) {
      const list = subtasksByTask.get(s.task_id) ?? [];
      list.push(mapSubtask(s));
      subtasksByTask.set(s.task_id, list);
    }

    const tagsByTask = new Map<string, string[]>();
    for (const t of tagRows) {
      const list = tagsByTask.get(t.entity_id) ?? [];
      list.push(t.name);
      tagsByTask.set(t.entity_id, list);
    }

    return taskRows.map((row) =>
      mapTask(
        row,
        subtasksByTask.get(row.id) ?? [],
        tagsByTask.get(row.id) ?? []
      )
    );
  }

  public async getById(id: string): Promise<TaskRecord | null> {
    const row = await this.db.queryOne<RawTaskRow>(
      'SELECT * FROM tasks WHERE id = ?;',
      [id]
    );
    if (!row) return null;

    const [subtaskRows, tagRows] = await Promise.all([
      this.db.query<RawSubtaskRow>(
        'SELECT * FROM subtasks WHERE task_id = ? ORDER BY sort_order ASC, created_at ASC;',
        [id]
      ),
      this.db.query<RawTagLinkRow>(
        `SELECT et.entity_id, t.name
         FROM entity_tags et
         INNER JOIN tags t ON t.id = et.tag_id
         WHERE et.entity_type = 'task' AND et.entity_id = ?
         ORDER BY t.name ASC;`,
        [id]
      ),
    ]);

    return mapTask(
      row,
      subtaskRows.map(mapSubtask),
      tagRows.map((t) => t.name)
    );
  }

  public async create(input: CreateTaskInput): Promise<TaskRecord> {
    const title = input.title.trim();
    if (!title) {
      throw new Error('Task title is required.');
    }
    if (
      input.estimatedMinutes !== undefined &&
      input.estimatedMinutes !== null &&
      input.estimatedMinutes < 0
    ) {
      throw new Error('Estimated minutes cannot be negative.');
    }
    if (input.actualMinutes !== undefined && input.actualMinutes < 0) {
      throw new Error('Actual minutes cannot be negative.');
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const status: TaskStatus = input.status ?? 'todo';
    const completedAt = status === 'completed' ? now : null;
    const tags = normalizeTags(input.tags);

    const ops: SqlOperation[] = [
      {
        sql: `
          INSERT INTO tasks (
            id, project_id, milestone_id, title, description, status, priority,
            category, due_date, start_date, scheduled_date, estimated_minutes, actual_minutes,
            recurrence_rule, completed_at, created_at, updated_at
          ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
        `,
        params: [
          id,
          input.projectId ?? null,
          title,
          input.description ?? '',
          status,
          input.priority ?? 'medium',
          (input.category ?? '').trim(),
          input.dueDate ?? null,
          input.startDate ?? null,
          input.scheduledDate ?? null,
          input.estimatedMinutes ?? null,
          input.actualMinutes ?? 0,
          input.recurrenceRule ?? 'none',
          completedAt,
          now,
          now,
        ],
      },
      ...this.buildTagSyncOperations(id, tags, now),
    ];

    await this.db.runInTransaction(ops);
    const created = await this.getById(id);
    if (!created) throw new Error('Failed to load created task.');
    return created;
  }

  public async update(id: string, input: UpdateTaskInput): Promise<TaskRecord> {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error(`Task "${id}" not found.`);
    }

    const nextTitle =
      input.title !== undefined ? input.title.trim() : existing.title;
    if (!nextTitle) {
      throw new Error('Task title cannot be empty.');
    }
    if (
      input.estimatedMinutes !== undefined &&
      input.estimatedMinutes !== null &&
      input.estimatedMinutes < 0
    ) {
      throw new Error('Estimated minutes cannot be negative.');
    }
    if (input.actualMinutes !== undefined && input.actualMinutes < 0) {
      throw new Error('Actual minutes cannot be negative.');
    }

    const now = new Date().toISOString();
    const nextStatus = input.status ?? existing.status;
    let nextCompletedAt = existing.completedAt;
    if (nextStatus === 'completed' && !existing.completedAt) {
      nextCompletedAt = now;
    } else if (nextStatus !== 'completed') {
      nextCompletedAt = null;
    }

    const ops: SqlOperation[] = [
      {
        sql: `
          UPDATE tasks SET
            project_id = ?,
            title = ?,
            description = ?,
            status = ?,
            priority = ?,
            category = ?,
            due_date = ?,
            start_date = ?,
            scheduled_date = ?,
            estimated_minutes = ?,
            actual_minutes = ?,
            recurrence_rule = ?,
            completed_at = ?,
            updated_at = ?
          WHERE id = ?;
        `,
        params: [
          input.projectId !== undefined ? input.projectId : existing.projectId,
          nextTitle,
          input.description !== undefined ? input.description : existing.description,
          nextStatus,
          input.priority ?? existing.priority,
          input.category !== undefined
            ? input.category.trim()
            : existing.category,
          input.dueDate !== undefined ? input.dueDate : existing.dueDate,
          input.startDate !== undefined ? input.startDate : existing.startDate,
          input.scheduledDate !== undefined
            ? input.scheduledDate
            : existing.scheduledDate,
          input.estimatedMinutes !== undefined
            ? input.estimatedMinutes
            : existing.estimatedMinutes,
          input.actualMinutes ?? existing.actualMinutes,
          input.recurrenceRule ?? existing.recurrenceRule,
          nextCompletedAt,
          now,
          id,
        ],
      },
    ];

    if (input.tags !== undefined) {
      ops.push({
        sql: "DELETE FROM entity_tags WHERE entity_type = 'task' AND entity_id = ?;",
        params: [id],
      });
      ops.push(...this.buildTagSyncOperations(id, normalizeTags(input.tags), now));
    }

    await this.db.runInTransaction(ops);
    const updated = await this.getById(id);
    if (!updated) throw new Error('Failed to load updated task.');
    return updated;
  }

  public async completeTask(id: string): Promise<CompleteTaskResult> {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error(`Task "${id}" not found.`);
    }

    const now = new Date().toISOString();
    const ops: SqlOperation[] = [
      {
        sql: `
          UPDATE tasks
          SET status = 'completed', completed_at = ?, updated_at = ?
          WHERE id = ?;
        `,
        params: [now, now, id],
      },
    ];

    let nextId: string | null = null;
    if (existing.recurrenceRule !== 'none' && existing.status !== 'completed') {
      nextId = crypto.randomUUID();
      const todayIso = now.slice(0, 10);
      const nextScheduled = advanceDate(
        existing.scheduledDate ?? todayIso,
        existing.recurrenceRule
      );
      const nextDue = advanceDate(existing.dueDate, existing.recurrenceRule);
      const nextStart = advanceDate(existing.startDate, existing.recurrenceRule);

      ops.push({
        sql: `
          INSERT INTO tasks (
            id, project_id, milestone_id, title, description, status, priority,
            category, due_date, start_date, scheduled_date, estimated_minutes, actual_minutes,
            recurrence_rule, completed_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, 'todo', ?, ?, ?, ?, ?, ?, 0, ?, NULL, ?, ?);
        `,
        params: [
          nextId,
          existing.projectId,
          existing.milestoneId,
          existing.title,
          existing.description,
          existing.priority,
          existing.category,
          nextDue,
          nextStart,
          nextScheduled,
          existing.estimatedMinutes,
          existing.recurrenceRule,
          now,
          now,
        ],
      });
      ops.push(...this.buildTagSyncOperations(nextId, existing.tags, now));
    }

    await this.db.runInTransaction(ops);
    const completedTask = await this.getById(id);
    if (!completedTask) throw new Error('Failed to load completed task.');
    const nextOccurrence = nextId ? await this.getById(nextId) : null;

    return { completedTask, nextOccurrence };
  }

  public async reopenTask(id: string): Promise<TaskRecord> {
    return this.update(id, { status: 'todo' });
  }

  public async delete(id: string): Promise<boolean> {
    const res = await this.db.execute('DELETE FROM tasks WHERE id = ?;', [id]);
    await this.db.execute(
      "DELETE FROM entity_tags WHERE entity_type = 'task' AND entity_id = ?;",
      [id]
    );
    return res.changes > 0;
  }

  public async addSubtask(input: CreateSubtaskInput): Promise<SubtaskRecord> {
    const title = input.title.trim();
    if (!title) {
      throw new Error('Subtask title is required.');
    }

    const orderRow = await this.db.queryOne<{ max_order: number | null }>(
      'SELECT MAX(sort_order) AS max_order FROM subtasks WHERE task_id = ?;',
      [input.taskId]
    );
    const sortOrder = Number(orderRow?.max_order ?? -1) + 1;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await this.db.execute(
      `
        INSERT INTO subtasks (
          id, task_id, title, description, is_completed, completed_at,
          due_date, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 0, NULL, ?, ?, ?, ?);
      `,
      [
        id,
        input.taskId,
        title,
        input.description ?? '',
        input.dueDate ?? null,
        sortOrder,
        now,
        now,
      ]
    );

    const created = await this.db.queryOne<RawSubtaskRow>(
      'SELECT * FROM subtasks WHERE id = ?;',
      [id]
    );
    if (!created) throw new Error('Failed to load created subtask.');
    return mapSubtask(created);
  }

  public async toggleSubtask(id: string): Promise<SubtaskRecord> {
    const existing = await this.db.queryOne<RawSubtaskRow>(
      'SELECT * FROM subtasks WHERE id = ?;',
      [id]
    );
    if (!existing) {
      throw new Error(`Subtask "${id}" not found.`);
    }
    const nextCompleted = Number(existing.is_completed) === 1 ? 0 : 1;
    const now = new Date().toISOString();
    const completedAt = nextCompleted === 1 ? now : null;

    await this.db.execute(
      `
        UPDATE subtasks
        SET is_completed = ?, completed_at = ?, updated_at = ?
        WHERE id = ?;
      `,
      [nextCompleted, completedAt, now, id]
    );

    const updated = await this.db.queryOne<RawSubtaskRow>(
      'SELECT * FROM subtasks WHERE id = ?;',
      [id]
    );
    if (!updated) throw new Error('Failed to load updated subtask.');
    return mapSubtask(updated);
  }

  public async updateSubtask(
    id: string,
    input: UpdateSubtaskInput
  ): Promise<SubtaskRecord> {
    const existing = await this.db.queryOne<RawSubtaskRow>(
      'SELECT * FROM subtasks WHERE id = ?;',
      [id]
    );
    if (!existing) {
      throw new Error(`Subtask "${id}" not found.`);
    }

    const nextTitle =
      input.title !== undefined ? input.title.trim() : existing.title;
    if (!nextTitle) {
      throw new Error('Subtask title cannot be empty.');
    }

    const now = new Date().toISOString();
    const nextCompleted =
      input.isCompleted !== undefined
        ? input.isCompleted
          ? 1
          : 0
        : Number(existing.is_completed);
    const nextCompletedAt =
      nextCompleted === 1 ? existing.completed_at ?? now : null;

    await this.db.execute(
      `
        UPDATE subtasks
        SET title = ?, description = ?, is_completed = ?, completed_at = ?,
            due_date = ?, updated_at = ?
        WHERE id = ?;
      `,
      [
        nextTitle,
        input.description !== undefined ? input.description : existing.description,
        nextCompleted,
        nextCompletedAt,
        input.dueDate !== undefined ? input.dueDate : existing.due_date,
        now,
        id,
      ]
    );

    const updated = await this.db.queryOne<RawSubtaskRow>(
      'SELECT * FROM subtasks WHERE id = ?;',
      [id]
    );
    if (!updated) throw new Error('Failed to load updated subtask.');
    return mapSubtask(updated);
  }

  public async deleteSubtask(id: string): Promise<boolean> {
    const res = await this.db.execute('DELETE FROM subtasks WHERE id = ?;', [id]);
    return res.changes > 0;
  }

  private buildTagSyncOperations(
    taskId: string,
    tags: readonly string[],
    now: string
  ): SqlOperation[] {
    const ops: SqlOperation[] = [];
    for (const tagName of tags) {
      const tagId = crypto
        .createHash('sha256')
        .update(tagName.toLowerCase())
        .digest('hex')
        .slice(0, 16);
      ops.push({
        sql: `
          INSERT INTO tags (id, name, color, created_at)
          VALUES (?, ?, '#7545F5', ?)
          ON CONFLICT(name) DO NOTHING;
        `,
        params: [tagId, tagName, now],
      });
      ops.push({
        sql: `
          INSERT OR IGNORE INTO entity_tags (tag_id, entity_type, entity_id)
          SELECT id, 'task', ? FROM tags WHERE name = ?;
        `,
        params: [taskId, tagName],
      });
    }
    return ops;
  }
}
