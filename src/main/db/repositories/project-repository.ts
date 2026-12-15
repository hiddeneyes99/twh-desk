import crypto from 'node:crypto';
import type { SqlOperation } from '../adapter';
import { BaseRepository } from './base-repository';
import {
  DEFAULT_COVER_SETTINGS,
  type CreateMilestoneInput,
  type CreateProjectInput,
  type CreateProjectNoteInput,
  type CreateResourceInput,
  type ProjectCoverSettings,
  type ProjectIconType,
  type ProjectMilestoneRecord,
  type ProjectNoteRecord,
  type ProjectPriority,
  type ProjectRecord,
  type ProjectResourceRecord,
  type ProjectResourceType,
  type ProjectStatus,
  type UpdateMilestoneInput,
  type UpdateProjectInput,
  type UpdateProjectNoteInput,
} from '../../../shared/projects';

interface RawProjectRow extends Record<string, unknown> {
  id: string;
  name: string;
  description: string;
  brief: string;
  tags: string;
  status: string;
  priority: string;
  start_date: string | null;
  target_date: string | null;
  icon_type: string;
  icon_value: string;
  cover_image: string;
  cover_settings: string;
  is_pinned: number;
  accent_color: string;
  created_at: string;
  updated_at: string;
}

interface RawMilestoneRow extends Record<string, unknown> {
  id: string;
  project_id: string;
  title: string;
  description: string;
  target_date: string | null;
  is_completed: number;
  completed_at: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface RawResourceRow extends Record<string, unknown> {
  id: string;
  project_id: string;
  title: string;
  resource_type: string;
  path_or_url: string;
  created_at: string;
}

interface RawProjectNoteRow extends Record<string, unknown> {
  id: string;
  project_id: string;
  title: string;
  content: string;
  is_pinned: number;
  created_at: string;
  updated_at: string;
}

function parseTags(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

function parseCoverSettings(raw: string | undefined): ProjectCoverSettings {
  if (!raw) return { ...DEFAULT_COVER_SETTINGS };
  try {
    const p = JSON.parse(raw) as Partial<ProjectCoverSettings>;
    return {
      posY: typeof p.posY === 'number' ? p.posY : DEFAULT_COVER_SETTINGS.posY,
      zoom: typeof p.zoom === 'number' ? p.zoom : DEFAULT_COVER_SETTINGS.zoom,
      overlay:
        typeof p.overlay === 'number'
          ? p.overlay
          : DEFAULT_COVER_SETTINGS.overlay,
    };
  } catch {
    return { ...DEFAULT_COVER_SETTINGS };
  }
}

function mapMilestone(row: RawMilestoneRow): ProjectMilestoneRecord {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    description: row.description,
    targetDate: row.target_date,
    isCompleted: Number(row.is_completed) === 1,
    completedAt: row.completed_at,
    sortOrder: Number(row.sort_order),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapResource(row: RawResourceRow): ProjectResourceRecord {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    resourceType: row.resource_type as ProjectResourceType,
    pathOrUrl: row.path_or_url,
    createdAt: row.created_at,
  };
}

function mapNote(row: RawProjectNoteRow): ProjectNoteRecord {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    content: row.content,
    isPinned: Number(row.is_pinned) === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapProject(
  row: RawProjectRow,
  milestones: ProjectMilestoneRecord[],
  resources: ProjectResourceRecord[],
  notes: ProjectNoteRecord[]
): ProjectRecord {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    brief: row.brief ?? '',
    tags: parseTags(row.tags),
    status: row.status as ProjectStatus,
    priority: row.priority as ProjectPriority,
    startDate: row.start_date,
    targetDate: row.target_date,
    iconType: row.icon_type as ProjectIconType,
    iconValue: row.icon_value,
    coverImage: row.cover_image,
    coverSettings: parseCoverSettings(row.cover_settings),
    isPinned: Number(row.is_pinned) === 1,
    accentColor: row.accent_color,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    milestones,
    resources,
    notes,
  };
}

const PROJECT_SELECT = `
  SELECT id, name, description, brief, tags, status, priority, start_date, target_date,
         icon_type, icon_value, cover_image, cover_settings, is_pinned, accent_color,
         created_at, updated_at
  FROM projects
`;

export class ProjectRepository extends BaseRepository {
  public async list(): Promise<ProjectRecord[]> {
    const rows = await this.db.query<RawProjectRow>(
      `${PROJECT_SELECT} ORDER BY is_pinned DESC, created_at DESC;`
    );
    if (rows.length === 0) return [];

    const [milestoneRows, resourceRows, noteRows] = await Promise.all([
      this.db.query<RawMilestoneRow>(
        `SELECT id, project_id, title, description, target_date, is_completed,
                completed_at, sort_order, created_at, updated_at
         FROM project_milestones
         ORDER BY sort_order ASC, created_at ASC;`
      ),
      this.db.query<RawResourceRow>(
        `SELECT id, project_id, title, resource_type, path_or_url, created_at
         FROM project_resources
         ORDER BY created_at DESC;`
      ),
      this.db.query<RawProjectNoteRow>(
        `SELECT id, project_id, title, content, is_pinned, created_at, updated_at
         FROM project_notes
         ORDER BY is_pinned DESC, updated_at DESC;`
      ),
    ]);

    const milestonesByProject = new Map<string, ProjectMilestoneRecord[]>();
    for (const r of milestoneRows) {
      const list = milestonesByProject.get(r.project_id) ?? [];
      list.push(mapMilestone(r));
      milestonesByProject.set(r.project_id, list);
    }

    const resourcesByProject = new Map<string, ProjectResourceRecord[]>();
    for (const r of resourceRows) {
      const list = resourcesByProject.get(r.project_id) ?? [];
      list.push(mapResource(r));
      resourcesByProject.set(r.project_id, list);
    }

    const notesByProject = new Map<string, ProjectNoteRecord[]>();
    for (const r of noteRows) {
      const list = notesByProject.get(r.project_id) ?? [];
      list.push(mapNote(r));
      notesByProject.set(r.project_id, list);
    }

    return rows.map((row) =>
      mapProject(
        row,
        milestonesByProject.get(row.id) ?? [],
        resourcesByProject.get(row.id) ?? [],
        notesByProject.get(row.id) ?? []
      )
    );
  }

  public async getById(id: string): Promise<ProjectRecord | null> {
    const row = await this.db.queryOne<RawProjectRow>(
      `${PROJECT_SELECT} WHERE id = ?;`,
      [id]
    );
    if (!row) return null;

    const [milestoneRows, resourceRows, noteRows] = await Promise.all([
      this.db.query<RawMilestoneRow>(
        `SELECT id, project_id, title, description, target_date, is_completed,
                completed_at, sort_order, created_at, updated_at
         FROM project_milestones
         WHERE project_id = ?
         ORDER BY sort_order ASC, created_at ASC;`,
        [id]
      ),
      this.db.query<RawResourceRow>(
        `SELECT id, project_id, title, resource_type, path_or_url, created_at
         FROM project_resources
         WHERE project_id = ?
         ORDER BY created_at DESC;`,
        [id]
      ),
      this.db.query<RawProjectNoteRow>(
        `SELECT id, project_id, title, content, is_pinned, created_at, updated_at
         FROM project_notes
         WHERE project_id = ?
         ORDER BY is_pinned DESC, updated_at DESC;`,
        [id]
      ),
    ]);

    return mapProject(
      row,
      milestoneRows.map(mapMilestone),
      resourceRows.map(mapResource),
      noteRows.map(mapNote)
    );
  }

  public async create(input: CreateProjectInput): Promise<ProjectRecord> {
    const name = input.name.trim();
    if (!name) {
      throw new Error('Project name is required.');
    }

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const tags = Array.from(
      new Set((input.tags ?? []).map((t) => t.trim()).filter(Boolean))
    );
    const coverSettings = input.coverSettings ?? DEFAULT_COVER_SETTINGS;

    await this.db.execute(
      `INSERT INTO projects (
        id, name, description, brief, tags, status, priority, start_date, target_date,
        icon_type, icon_value, cover_image, cover_settings, is_pinned, accent_color,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        name,
        (input.description ?? '').trim(),
        (input.brief ?? '').trim(),
        JSON.stringify(tags),
        input.status ?? 'active',
        input.priority ?? 'medium',
        input.startDate ?? null,
        input.targetDate ?? null,
        input.iconType ?? 'icon',
        input.iconValue ?? 'folder_special',
        input.coverImage ?? 'preset:cyber-indigo',
        JSON.stringify(coverSettings),
        input.isPinned ? 1 : 0,
        input.accentColor ?? '#7545F5',
        now,
        now,
      ]
    );

    const created = await this.getById(id);
    if (!created) throw new Error('Failed to retrieve created project.');
    return created;
  }

  public async update(id: string, input: UpdateProjectInput): Promise<ProjectRecord> {
    const existing = await this.getById(id);
    if (!existing) throw new Error(`Project not found: ${id}`);

    const nextName = input.name !== undefined ? input.name.trim() : existing.name;
    if (!nextName) throw new Error('Project name cannot be empty.');

    const nextTags =
      input.tags !== undefined
        ? Array.from(new Set(input.tags.map((t) => t.trim()).filter(Boolean)))
        : existing.tags;

    const now = new Date().toISOString();
    await this.db.execute(
      `UPDATE projects
       SET name = ?, description = ?, brief = ?, tags = ?, status = ?, priority = ?,
           start_date = ?, target_date = ?, icon_type = ?, icon_value = ?,
           cover_image = ?, cover_settings = ?, is_pinned = ?, accent_color = ?, updated_at = ?
       WHERE id = ?;`,
      [
        nextName,
        input.description !== undefined ? input.description.trim() : existing.description,
        input.brief !== undefined ? input.brief.trim() : existing.brief,
        JSON.stringify(nextTags),
        input.status ?? existing.status,
        input.priority ?? existing.priority,
        input.startDate !== undefined ? input.startDate : existing.startDate,
        input.targetDate !== undefined ? input.targetDate : existing.targetDate,
        input.iconType ?? existing.iconType,
        input.iconValue ?? existing.iconValue,
        input.coverImage ?? existing.coverImage,
        JSON.stringify(input.coverSettings ?? existing.coverSettings),
        input.isPinned !== undefined ? (input.isPinned ? 1 : 0) : existing.isPinned ? 1 : 0,
        input.accentColor ?? existing.accentColor,
        now,
        id,
      ]
    );

    const updated = await this.getById(id);
    if (!updated) throw new Error(`Failed to reload updated project: ${id}`);
    return updated;
  }

  public async delete(id: string): Promise<boolean> {
    const ops: SqlOperation[] = [
      {
        sql: 'UPDATE tasks SET project_id = NULL, milestone_id = NULL WHERE project_id = ?;',
        params: [id],
      },
      {
        sql: 'DELETE FROM projects WHERE id = ?;',
        params: [id],
      },
    ];
    const results = await this.db.runInTransaction(ops);
    return (results[1]?.changes ?? 0) > 0;
  }

  public async addMilestone(
    input: CreateMilestoneInput
  ): Promise<ProjectMilestoneRecord> {
    const title = input.title.trim();
    if (!title) throw new Error('Milestone title is required.');

    const maxRow = await this.db.queryOne<{ max_order: number | null }>(
      'SELECT MAX(sort_order) AS max_order FROM project_milestones WHERE project_id = ?;',
      [input.projectId]
    );
    const sortOrder = Number(maxRow?.max_order ?? -1) + 1;
    const now = new Date().toISOString();
    const id = crypto.randomUUID();

    await this.db.runInTransaction([
      {
        sql: `INSERT INTO project_milestones (
          id, project_id, title, description, target_date, is_completed,
          completed_at, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 0, NULL, ?, ?, ?);`,
        params: [
          id,
          input.projectId,
          title,
          (input.description ?? '').trim(),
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

    const row = await this.db.queryOne<RawMilestoneRow>(
      `SELECT id, project_id, title, description, target_date, is_completed,
              completed_at, sort_order, created_at, updated_at
       FROM project_milestones WHERE id = ?;`,
      [id]
    );
    if (!row) throw new Error('Failed to create milestone.');
    return mapMilestone(row);
  }

  public async toggleMilestone(id: string): Promise<ProjectMilestoneRecord> {
    const existing = await this.db.queryOne<RawMilestoneRow>(
      `SELECT id, project_id, title, description, target_date, is_completed,
              completed_at, sort_order, created_at, updated_at
       FROM project_milestones WHERE id = ?;`,
      [id]
    );
    if (!existing) throw new Error(`Milestone not found: ${id}`);

    const nextDone = Number(existing.is_completed) === 1 ? 0 : 1;
    const now = new Date().toISOString();

    await this.db.runInTransaction([
      {
        sql: `UPDATE project_milestones
              SET is_completed = ?, completed_at = ?, updated_at = ?
              WHERE id = ?;`,
        params: [nextDone, nextDone === 1 ? now : null, now, id],
      },
      {
        sql: 'UPDATE projects SET updated_at = ? WHERE id = ?;',
        params: [now, existing.project_id],
      },
    ]);

    const updated = await this.db.queryOne<RawMilestoneRow>(
      `SELECT id, project_id, title, description, target_date, is_completed,
              completed_at, sort_order, created_at, updated_at
       FROM project_milestones WHERE id = ?;`,
      [id]
    );
    if (!updated) throw new Error(`Failed to reload milestone: ${id}`);
    return mapMilestone(updated);
  }

  public async updateMilestone(
    id: string,
    input: UpdateMilestoneInput
  ): Promise<ProjectMilestoneRecord> {
    const existing = await this.db.queryOne<RawMilestoneRow>(
      `SELECT id, project_id, title, description, target_date, is_completed,
              completed_at, sort_order, created_at, updated_at
       FROM project_milestones WHERE id = ?;`,
      [id]
    );
    if (!existing) throw new Error(`Milestone not found: ${id}`);

    const nextTitle =
      input.title !== undefined ? input.title.trim() : existing.title;
    if (!nextTitle) throw new Error('Milestone title cannot be empty.');

    const nextDone =
      input.isCompleted !== undefined
        ? input.isCompleted
          ? 1
          : 0
        : Number(existing.is_completed);
    const now = new Date().toISOString();
    const completedAt =
      nextDone === 1 ? existing.completed_at ?? now : null;

    await this.db.runInTransaction([
      {
        sql: `UPDATE project_milestones
              SET title = ?, description = ?, target_date = ?,
                  is_completed = ?, completed_at = ?, updated_at = ?
              WHERE id = ?;`,
        params: [
          nextTitle,
          input.description !== undefined
            ? input.description.trim()
            : existing.description,
          input.targetDate !== undefined
            ? input.targetDate
            : existing.target_date,
          nextDone,
          completedAt,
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
      `SELECT id, project_id, title, description, target_date, is_completed,
              completed_at, sort_order, created_at, updated_at
       FROM project_milestones WHERE id = ?;`,
      [id]
    );
    if (!updated) throw new Error(`Failed to reload milestone: ${id}`);
    return mapMilestone(updated);
  }

  public async deleteMilestone(id: string): Promise<boolean> {
    const existing = await this.db.queryOne<{ project_id: string }>(
      'SELECT project_id FROM project_milestones WHERE id = ?;',
      [id]
    );
    if (!existing) return false;

    const now = new Date().toISOString();
    const results = await this.db.runInTransaction([
      {
        sql: 'UPDATE tasks SET milestone_id = NULL WHERE milestone_id = ?;',
        params: [id],
      },
      {
        sql: 'DELETE FROM project_milestones WHERE id = ?;',
        params: [id],
      },
      {
        sql: 'UPDATE projects SET updated_at = ? WHERE id = ?;',
        params: [now, existing.project_id],
      },
    ]);
    return (results[1]?.changes ?? 0) > 0;
  }

  public async addResource(
    input: CreateResourceInput
  ): Promise<ProjectResourceRecord> {
    const title = input.title.trim();
    const pathOrUrl = input.pathOrUrl.trim();
    if (!title || !pathOrUrl) {
      throw new Error('Resource title and path/URL are required.');
    }

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    await this.db.runInTransaction([
      {
        sql: `INSERT INTO project_resources (
          id, project_id, title, resource_type, path_or_url, created_at
        ) VALUES (?, ?, ?, ?, ?, ?);`,
        params: [id, input.projectId, title, input.resourceType, pathOrUrl, now],
      },
      {
        sql: 'UPDATE projects SET updated_at = ? WHERE id = ?;',
        params: [now, input.projectId],
      },
    ]);

    const row = await this.db.queryOne<RawResourceRow>(
      `SELECT id, project_id, title, resource_type, path_or_url, created_at
       FROM project_resources WHERE id = ?;`,
      [id]
    );
    if (!row) throw new Error('Failed to create project resource.');
    return mapResource(row);
  }

  public async deleteResource(id: string): Promise<boolean> {
    const existing = await this.db.queryOne<{ project_id: string }>(
      'SELECT project_id FROM project_resources WHERE id = ?;',
      [id]
    );
    if (!existing) return false;
    const now = new Date().toISOString();
    const results = await this.db.runInTransaction([
      {
        sql: 'DELETE FROM project_resources WHERE id = ?;',
        params: [id],
      },
      {
        sql: 'UPDATE projects SET updated_at = ? WHERE id = ?;',
        params: [now, existing.project_id],
      },
    ]);
    return (results[0]?.changes ?? 0) > 0;
  }

  public async addNote(
    input: CreateProjectNoteInput
  ): Promise<ProjectNoteRecord> {
    const title = input.title.trim();
    if (!title) throw new Error('Note title is required.');

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    await this.db.runInTransaction([
      {
        sql: `INSERT INTO project_notes (
          id, project_id, title, content, is_pinned, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?);`,
        params: [
          id,
          input.projectId,
          title,
          (input.content ?? '').trim(),
          input.isPinned ? 1 : 0,
          now,
          now,
        ],
      },
      {
        sql: 'UPDATE projects SET updated_at = ? WHERE id = ?;',
        params: [now, input.projectId],
      },
    ]);

    const row = await this.db.queryOne<RawProjectNoteRow>(
      `SELECT id, project_id, title, content, is_pinned, created_at, updated_at
       FROM project_notes WHERE id = ?;`,
      [id]
    );
    if (!row) throw new Error('Failed to create project note.');
    return mapNote(row);
  }

  public async updateNote(
    id: string,
    input: UpdateProjectNoteInput
  ): Promise<ProjectNoteRecord> {
    const existing = await this.db.queryOne<RawProjectNoteRow>(
      `SELECT id, project_id, title, content, is_pinned, created_at, updated_at
       FROM project_notes WHERE id = ?;`,
      [id]
    );
    if (!existing) throw new Error(`Project note not found: ${id}`);

    const nextTitle =
      input.title !== undefined ? input.title.trim() : existing.title;
    if (!nextTitle) throw new Error('Note title cannot be empty.');

    const now = new Date().toISOString();
    await this.db.runInTransaction([
      {
        sql: `UPDATE project_notes
              SET title = ?, content = ?, is_pinned = ?, updated_at = ?
              WHERE id = ?;`,
        params: [
          nextTitle,
          input.content !== undefined ? input.content.trim() : existing.content,
          input.isPinned !== undefined
            ? input.isPinned
              ? 1
              : 0
            : Number(existing.is_pinned),
          now,
          id,
        ],
      },
      {
        sql: 'UPDATE projects SET updated_at = ? WHERE id = ?;',
        params: [now, existing.project_id],
      },
    ]);

    const updated = await this.db.queryOne<RawProjectNoteRow>(
      `SELECT id, project_id, title, content, is_pinned, created_at, updated_at
       FROM project_notes WHERE id = ?;`,
      [id]
    );
    if (!updated) throw new Error(`Failed to reload project note: ${id}`);
    return mapNote(updated);
  }

  public async deleteNote(id: string): Promise<boolean> {
    const existing = await this.db.queryOne<{ project_id: string }>(
      'SELECT project_id FROM project_notes WHERE id = ?;',
      [id]
    );
    if (!existing) return false;
    const now = new Date().toISOString();
    const results = await this.db.runInTransaction([
      {
        sql: 'DELETE FROM project_notes WHERE id = ?;',
        params: [id],
      },
      {
        sql: 'UPDATE projects SET updated_at = ? WHERE id = ?;',
        params: [now, existing.project_id],
      },
    ]);
    return (results[0]?.changes ?? 0) > 0;
  }
}
