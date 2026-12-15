import crypto from 'node:crypto';
import type {
  CreateMilestoneInput,
  CreateProjectInput,
  MilestoneRecord,
  MilestoneStatus,
  ProjectIconType,
  ProjectProgressMode,
  ProjectRecord,
  ProjectStatus,
  UpdateMilestoneInput,
  UpdateProjectInput,
} from '../../../shared/projects';
import type { TaskPriority } from '../../../shared/tasks';
import type { SqlOperation } from '../adapter';
import { BaseRepository } from './base-repository';

interface RawProjectRow extends Record<string, unknown> {
  id: string;
  name: string;
  description: string;
  status: string;
  priority: string;
  icon_type: string;
  icon_value: string;
  cover_image_path: string | null;
  progress_mode: string;
  manual_progress: number;
  start_date: string | null;
  target_date: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

interface RawMilestoneRow extends Record<string, unknown> {
  id: string;
  project_id: string;
  title: string;
  description: string;
  target_date: string | null;
  status: string;
  completed_at: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface TaskStatRow extends Record<string, unknown> {
  project_id: string;
  total_tasks: number;
  completed_tasks: number;
}

interface LinkCountRow extends Record<string, unknown> {
  project_id: string;
  cnt: number;
}

function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function mapMilestone(row: RawMilestoneRow): MilestoneRecord {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    description: row.description,
    targetDate: row.target_date,
    status: row.status as MilestoneStatus,
    completedAt: row.completed_at,
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function computeProgressPercent(options: {
  progressMode: ProjectProgressMode;
  manualProgress: number;
  totalTasks: number;
  completedTasks: number;
  totalMilestones: number;
  completedMilestones: number;
}): number {
  switch (options.progressMode) {
    case 'manual':
      return clampProgress(options.manualProgress);
    case 'milestones':
      if (options.totalMilestones === 0) return 0;
      return clampProgress(
        (options.completedMilestones / options.totalMilestones) * 100
      );
    case 'tasks':
    default:
      if (options.totalTasks === 0) return 0;
      return clampProgress(
        (options.completedTasks / options.totalTasks) * 100
      );
  }
}

function mapProject(
  row: RawProjectRow,
  milestones: MilestoneRecord[],
  taskStats: { total: number; completed: number },
  linkedNotesCount: number,
  linkedFilesCount: number
): ProjectRecord {
  const progressMode = (row.progress_mode || 'tasks') as ProjectProgressMode;
  const manualProgress = clampProgress(Number(row.manual_progress ?? 0));
  const totalMilestones = milestones.length;
  const completedMilestones = milestones.filter(
    (m) => m.status === 'completed'
  ).length;

  return {
    id: row.id,
    name: row.name,
    description: row.description,
    status: row.status as ProjectStatus,
    priority: row.priority as TaskPriority,
    iconType: (row.icon_type || 'emoji') as ProjectIconType,
    iconValue: row.icon_value || '📁',
    coverImagePath: row.cover_image_path ?? null,
    progressMode,
    manualProgress,
    startDate: row.start_date ?? null,
    targetDate: row.target_date ?? null,
    archivedAt: row.archived_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    totalTasks: taskStats.total,
    completedTasks: taskStats.completed,
    totalMilestones,
    completedMilestones,
    progressPercent: computeProgressPercent({
      progressMode,
      manualProgress,
      totalTasks: taskStats.total,
      completedTasks: taskStats.completed,
      totalMilestones,
      completedMilestones,
    }),
    linkedNotesCount,
    linkedFilesCount,
    milestones,
  };
}

export class ProjectRepository extends BaseRepository {
  public async list(): Promise<ProjectRecord[]> {
    const [projectRows, milestoneRows, taskStatRows, noteCountRows, fileCountRows] =
      await Promise.all([
        this.db.query<RawProjectRow>(
          'SELECT * FROM projects ORDER BY updated_at DESC, created_at DESC;'
        ),
        this.db.query<RawMilestoneRow>(
          'SELECT * FROM milestones ORDER BY sort_order ASC, created_at ASC;'
        ),
        this.db.query<TaskStatRow>(
          `
            SELECT rel.project_id AS project_id,
                   COUNT(DISTINCT t.id) AS total_tasks,
                   COUNT(DISTINCT CASE WHEN t.status = 'completed' THEN t.id END) AS completed_tasks
            FROM (
              SELECT project_id AS project_id, id AS task_id
              FROM tasks
              WHERE project_id IS NOT NULL
              UNION
              SELECT source_id AS project_id, target_id AS task_id
              FROM entity_links
              WHERE source_type = 'project' AND target_type = 'task'
              UNION
              SELECT target_id AS project_id, source_id AS task_id
              FROM entity_links
              WHERE target_type = 'project' AND source_type = 'task'
            ) rel
            INNER JOIN tasks t ON t.id = rel.task_id
            GROUP BY rel.project_id;
          `
        ),
        this.db.query<LinkCountRow>(
          `
            SELECT rel.project_id AS project_id,
                   COUNT(DISTINCT n.id) AS cnt
            FROM (
              SELECT source_id AS project_id, target_id AS note_id
              FROM entity_links
              WHERE source_type = 'project' AND target_type = 'note'
              UNION
              SELECT target_id AS project_id, source_id AS note_id
              FROM entity_links
              WHERE target_type = 'project' AND source_type = 'note'
            ) rel
            INNER JOIN notes n ON n.id = rel.note_id
            GROUP BY rel.project_id;
          `
        ),
        this.db.query<LinkCountRow>(
          `
            SELECT rel.project_id AS project_id,
                   COUNT(DISTINCT f.id) AS cnt
            FROM (
              SELECT source_id AS project_id, target_id AS file_id
              FROM entity_links
              WHERE source_type = 'project' AND target_type = 'file'
              UNION
              SELECT target_id AS project_id, source_id AS file_id
              FROM entity_links
              WHERE target_type = 'project' AND source_type = 'file'
            ) rel
            INNER JOIN files f ON f.id = rel.file_id
            GROUP BY rel.project_id;
          `
        ),
      ]);

    const milestonesByProject = new Map<string, MilestoneRecord[]>();
    for (const m of milestoneRows) {
      const list = milestonesByProject.get(m.project_id) ?? [];
      list.push(mapMilestone(m));
      milestonesByProject.set(m.project_id, list);
    }

    const taskStatsByProject = new Map<
      string,
      { total: number; completed: number }
    >();
    for (const row of taskStatRows) {
      taskStatsByProject.set(row.project_id, {
        total: Number(row.total_tasks ?? 0),
        completed: Number(row.completed_tasks ?? 0),
      });
    }

    const notesCountByProject = new Map<string, number>();
    for (const row of noteCountRows) {
      notesCountByProject.set(row.project_id, Number(row.cnt ?? 0));
    }

    const filesCountByProject = new Map<string, number>();
    for (const row of fileCountRows) {
      filesCountByProject.set(row.project_id, Number(row.cnt ?? 0));
    }

    return projectRows.map((row) =>
      mapProject(
        row,
        milestonesByProject.get(row.id) ?? [],
        taskStatsByProject.get(row.id) ?? { total: 0, completed: 0 },
        notesCountByProject.get(row.id) ?? 0,
        filesCountByProject.get(row.id) ?? 0
      )
    );
  }

  public async getById(id: string): Promise<ProjectRecord | null> {
    const row = await this.db.queryOne<RawProjectRow>(
      'SELECT * FROM projects WHERE id = ?;',
      [id]
    );
    if (!row) return null;

    const [milestoneRows, taskStatRow, noteCountRow, fileCountRow] =
      await Promise.all([
        this.db.query<RawMilestoneRow>(
          'SELECT * FROM milestones WHERE project_id = ? ORDER BY sort_order ASC, created_at ASC;',
          [id]
        ),
        this.db.queryOne<TaskStatRow>(
          `
            SELECT ? AS project_id,
                   COUNT(DISTINCT t.id) AS total_tasks,
                   COUNT(DISTINCT CASE WHEN t.status = 'completed' THEN t.id END) AS completed_tasks
            FROM (
              SELECT id AS task_id FROM tasks WHERE project_id = ?
              UNION
              SELECT target_id AS task_id FROM entity_links
              WHERE source_type = 'project' AND source_id = ? AND target_type = 'task'
              UNION
              SELECT source_id AS task_id FROM entity_links
              WHERE target_type = 'project' AND target_id = ? AND source_type = 'task'
            ) rel
            INNER JOIN tasks t ON t.id = rel.task_id;
          `,
          [id, id, id, id]
        ),
        this.db.queryOne<LinkCountRow>(
          `
            SELECT ? AS project_id, COUNT(DISTINCT n.id) AS cnt
            FROM (
              SELECT target_id AS note_id FROM entity_links
              WHERE source_type = 'project' AND source_id = ? AND target_type = 'note'
              UNION
              SELECT source_id AS note_id FROM entity_links
              WHERE target_type = 'project' AND target_id = ? AND source_type = 'note'
            ) rel
            INNER JOIN notes n ON n.id = rel.note_id;
          `,
          [id, id, id]
        ),
        this.db.queryOne<LinkCountRow>(
          `
            SELECT ? AS project_id, COUNT(DISTINCT f.id) AS cnt
            FROM (
              SELECT target_id AS file_id FROM entity_links
              WHERE source_type = 'project' AND source_id = ? AND target_type = 'file'
              UNION
              SELECT source_id AS file_id FROM entity_links
              WHERE target_type = 'project' AND target_id = ? AND source_type = 'file'
            ) rel
            INNER JOIN files f ON f.id = rel.file_id;
          `,
          [id, id, id]
        ),
      ]);

    return mapProject(
      row,
      milestoneRows.map(mapMilestone),
      {
        total: Number(taskStatRow?.total_tasks ?? 0),
        completed: Number(taskStatRow?.completed_tasks ?? 0),
      },
      Number(noteCountRow?.cnt ?? 0),
      Number(fileCountRow?.cnt ?? 0)
    );
  }

  public async create(input: CreateProjectInput): Promise<ProjectRecord> {
    const name = input.name.trim();
    if (!name) {
      throw new Error('Project name is required.');
    }

    const manualProgress =
      input.manualProgress !== undefined
        ? this.validateManualProgress(input.manualProgress)
        : 0;

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const status: ProjectStatus = input.status ?? 'active';
    const archivedAt = status === 'archived' ? now : null;

    await this.db.execute(
      `
        INSERT INTO projects (
          id, name, description, status, priority,
          icon_type, icon_value, cover_image_path,
          progress_mode, manual_progress,
          start_date, target_date, archived_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
      `,
      [
        id,
        name,
        input.description ?? '',
        status,
        input.priority ?? 'medium',
        input.iconType ?? 'emoji',
        (input.iconValue ?? '📁').trim() || '📁',
        input.coverImagePath ?? null,
        input.progressMode ?? 'tasks',
        manualProgress,
        input.startDate ?? null,
        input.targetDate ?? null,
        archivedAt,
        now,
        now,
      ]
    );

    const created = await this.getById(id);
    if (!created) {
      throw new Error('Failed to load created project.');
    }
    return created;
  }

  public async update(
    id: string,
    input: UpdateProjectInput
  ): Promise<ProjectRecord> {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error(`Project "${id}" not found.`);
    }

    const nextName =
      input.name !== undefined ? input.name.trim() : existing.name;
    if (!nextName) {
      throw new Error('Project name cannot be empty.');
    }

    const nextManualProgress =
      input.manualProgress !== undefined
        ? this.validateManualProgress(input.manualProgress)
        : existing.manualProgress;

    const now = new Date().toISOString();
    const nextStatus = input.status ?? existing.status;
    let nextArchivedAt = existing.archivedAt;
    if (nextStatus === 'archived' && !existing.archivedAt) {
      nextArchivedAt = now;
    } else if (nextStatus !== 'archived') {
      nextArchivedAt = null;
    }

    await this.db.execute(
      `
        UPDATE projects SET
          name = ?,
          description = ?,
          status = ?,
          priority = ?,
          icon_type = ?,
          icon_value = ?,
          cover_image_path = ?,
          progress_mode = ?,
          manual_progress = ?,
          start_date = ?,
          target_date = ?,
          archived_at = ?,
          updated_at = ?
        WHERE id = ?;
      `,
      [
        nextName,
        input.description !== undefined ? input.description : existing.description,
        nextStatus,
        input.priority ?? existing.priority,
        input.iconType ?? existing.iconType,
        input.iconValue !== undefined
          ? input.iconValue.trim() || '📁'
          : existing.iconValue,
        input.coverImagePath !== undefined
          ? input.coverImagePath
          : existing.coverImagePath,
        input.progressMode ?? existing.progressMode,
        nextManualProgress,
        input.startDate !== undefined ? input.startDate : existing.startDate,
        input.targetDate !== undefined ? input.targetDate : existing.targetDate,
        nextArchivedAt,
        now,
        id,
      ]
    );

    const updated = await this.getById(id);
    if (!updated) {
      throw new Error('Failed to load updated project.');
    }
    return updated;
  }

  public async delete(id: string): Promise<boolean> {
    const milestoneRows = await this.db.query<{ id: string }>(
      'SELECT id FROM milestones WHERE project_id = ?;',
      [id]
    );

    const ops: SqlOperation[] = [
      {
        sql: "DELETE FROM entity_tags WHERE entity_type = 'project' AND entity_id = ?;",
        params: [id],
      },
      {
        sql: `
          DELETE FROM entity_links
          WHERE (source_type = 'project' AND source_id = ?)
             OR (target_type = 'project' AND target_id = ?);
        `,
        params: [id, id],
      },
      {
        sql: `
          UPDATE tasks
          SET milestone_id = NULL
          WHERE milestone_id IN (SELECT id FROM milestones WHERE project_id = ?);
        `,
        params: [id],
      },
      {
        sql: 'UPDATE tasks SET project_id = NULL, milestone_id = NULL WHERE project_id = ?;',
        params: [id],
      },
      {
        sql: 'UPDATE calendar_events SET project_id = NULL WHERE project_id = ?;',
        params: [id],
      },
    ];

    for (const m of milestoneRows) {
      ops.push({
        sql: "DELETE FROM entity_tags WHERE entity_type = 'milestone' AND entity_id = ?;",
        params: [m.id],
      });
      ops.push({
        sql: `
          DELETE FROM entity_links
          WHERE (source_type = 'milestone' AND source_id = ?)
             OR (target_type = 'milestone' AND target_id = ?);
        `,
        params: [m.id, m.id],
      });
    }

    ops.push({
      sql: 'DELETE FROM projects WHERE id = ?;',
      params: [id],
    });

    const results = await this.db.runInTransaction(ops);
    return (results[results.length - 1]?.changes ?? 0) > 0;
  }

  public async createMilestone(
    input: CreateMilestoneInput
  ): Promise<MilestoneRecord> {
    const title = input.title.trim();
    if (!title) {
      throw new Error('Milestone title is required.');
    }

    const projectRow = await this.db.queryOne<{ id: string }>(
      'SELECT id FROM projects WHERE id = ?;',
      [input.projectId]
    );
    if (!projectRow) {
      throw new Error(`Project "${input.projectId}" not found.`);
    }

    const orderRow = await this.db.queryOne<{ max_order: number | null }>(
      'SELECT MAX(sort_order) AS max_order FROM milestones WHERE project_id = ?;',
      [input.projectId]
    );
    const sortOrder = Number(orderRow?.max_order ?? -1) + 1;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await this.db.runInTransaction([
      {
        sql: `
          INSERT INTO milestones (
            id, project_id, title, description, target_date,
            status, completed_at, sort_order, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, 'open', NULL, ?, ?, ?);
        `,
        params: [
          id,
          input.projectId,
          title,
          input.description ?? '',
          input.targetDate ?? null,
          sortOrder,
          now,
          now,
        ],
      },
      {
        sql: 'UPDATE projects SET updated_at = ? WHERE id = ?;',
        params: [now, input.projectId],
      },
    ]);

    const created = await this.db.queryOne<RawMilestoneRow>(
      'SELECT * FROM milestones WHERE id = ?;',
      [id]
    );
    if (!created) {
      throw new Error('Failed to load created milestone.');
    }
    return mapMilestone(created);
  }

  public async updateMilestone(
    id: string,
    input: UpdateMilestoneInput
  ): Promise<MilestoneRecord> {
    const existing = await this.db.queryOne<RawMilestoneRow>(
      'SELECT * FROM milestones WHERE id = ?;',
      [id]
    );
    if (!existing) {
      throw new Error(`Milestone "${id}" not found.`);
    }

    const nextTitle =
      input.title !== undefined ? input.title.trim() : existing.title;
    if (!nextTitle) {
      throw new Error('Milestone title cannot be empty.');
    }

    const now = new Date().toISOString();
    const nextStatus = (input.status ?? existing.status) as MilestoneStatus;
    let nextCompletedAt = existing.completed_at;
    if (nextStatus === 'completed' && !existing.completed_at) {
      nextCompletedAt = now;
    } else if (nextStatus !== 'completed') {
      nextCompletedAt = null;
    }

    await this.db.runInTransaction([
      {
        sql: `
          UPDATE milestones SET
            title = ?,
            description = ?,
            target_date = ?,
            status = ?,
            completed_at = ?,
            sort_order = ?,
            updated_at = ?
          WHERE id = ?;
        `,
        params: [
          nextTitle,
          input.description !== undefined ? input.description : existing.description,
          input.targetDate !== undefined ? input.targetDate : existing.target_date,
          nextStatus,
          nextCompletedAt,
          input.sortOrder ?? existing.sort_order,
          now,
          id,
        ],
      },
      {
        sql: 'UPDATE projects SET updated_at = ? WHERE id = ?;',
        params: [now, existing.project_id],
      },
    ]);

    const updated = await this.db.queryOne<RawMilestoneRow>(
      'SELECT * FROM milestones WHERE id = ?;',
      [id]
    );
    if (!updated) {
      throw new Error('Failed to load updated milestone.');
    }
    return mapMilestone(updated);
  }

  public async getMilestoneById(id: string): Promise<MilestoneRecord | null> {
    const row = await this.db.queryOne<RawMilestoneRow>(
      'SELECT * FROM milestones WHERE id = ?;',
      [id]
    );
    return row ? mapMilestone(row) : null;
  }

  public async deleteMilestone(id: string): Promise<boolean> {
    const existing = await this.db.queryOne<{ project_id: string }>(
      'SELECT project_id FROM milestones WHERE id = ?;',
      [id]
    );
    const now = new Date().toISOString();

    const ops: SqlOperation[] = [
      {
        sql: 'UPDATE tasks SET milestone_id = NULL WHERE milestone_id = ?;',
        params: [id],
      },
      {
        sql: "DELETE FROM entity_tags WHERE entity_type = 'milestone' AND entity_id = ?;",
        params: [id],
      },
      {
        sql: `
          DELETE FROM entity_links
          WHERE (source_type = 'milestone' AND source_id = ?)
             OR (target_type = 'milestone' AND target_id = ?);
        `,
        params: [id, id],
      },
      {
        sql: 'DELETE FROM milestones WHERE id = ?;',
        params: [id],
      },
    ];

    if (existing) {
      ops.push({
        sql: 'UPDATE projects SET updated_at = ? WHERE id = ?;',
        params: [now, existing.project_id],
      });
    }

    const results = await this.db.runInTransaction(ops);
    const deleteOpIndex = 3;
    return (results[deleteOpIndex]?.changes ?? 0) > 0;
  }

  private validateManualProgress(value: number): number {
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      throw new Error('Manual progress must be between 0 and 100.');
    }
    return Math.round(value);
  }
}
