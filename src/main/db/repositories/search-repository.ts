import { BaseRepository } from './base-repository';
import type {
  GlobalSearchHit,
  GlobalSearchResult,
  NotificationAlert,
} from '../../../shared/workspace';

interface RawTaskSearchRow extends Record<string, unknown> {
  id: string;
  title: string;
  status: string;
  priority: string;
  due_date: string | null;
  project_name: string | null;
}

interface RawSubtaskSearchRow extends Record<string, unknown> {
  id: string;
  task_id: string;
  title: string;
  is_completed: number;
  parent_title: string;
}

interface RawProjectSearchRow extends Record<string, unknown> {
  id: string;
  name: string;
  status: string;
  priority: string;
  icon_value: string;
}

interface RawNoteSearchRow extends Record<string, unknown> {
  id: string;
  title: string;
  content_markdown: string;
  updated_at: string;
}

interface RawFileSearchRow extends Record<string, unknown> {
  id: string;
  folder_id: string | null;
  display_name: string;
  mime_type: string;
  size_bytes: number;
}

interface RawEventSearchRow extends Record<string, unknown> {
  id: string;
  title: string;
  start_at: string;
  location: string;
}

interface RawNotificationTaskRow extends Record<string, unknown> {
  id: string;
  title: string;
  due_date: string;
  priority: string;
}

interface RawNotificationEventRow extends Record<string, unknown> {
  id: string;
  title: string;
  start_at: string;
  location: string;
}

function escapeLike(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

export function buildSafeFts5Query(rawQuery: string): string | null {
  const tokens = rawQuery.match(/[\p{L}\p{N}_]+/gu);
  if (!tokens || tokens.length === 0) return null;
  return tokens
    .slice(0, 8)
    .map((tok) => `"${tok.replace(/"/g, '""')}"*`)
    .join(' AND ');
}

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatSizeCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function makeSnippet(text: string, maxLen = 72): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'Empty note';
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

export class SearchRepository extends BaseRepository {
  public async globalSearch(rawQuery: string): Promise<GlobalSearchResult> {
    const trimmed = rawQuery.trim();
    if (!trimmed) {
      return {
        query: '',
        tasks: [],
        subtasks: [],
        projects: [],
        notes: [],
        files: [],
        events: [],
      };
    }

    const likePattern = `%${escapeLike(trimmed)}%`;
    const ftsQuery = buildSafeFts5Query(trimmed);

    const [taskRows, subtaskRows, projectRows, noteRows, fileRows, eventRows] =
      await Promise.all([
        this.searchTasks(likePattern),
        this.searchSubtasks(likePattern),
        this.searchProjects(likePattern),
        this.searchNotes(likePattern, ftsQuery),
        this.searchFiles(likePattern),
        this.searchEvents(likePattern),
      ]);

    const tasks: GlobalSearchHit[] = taskRows.map((row) => ({
      kind: 'task',
      id: row.id,
      title: row.title,
      subtitle: [
        row.project_name || 'Inbox',
        row.due_date ? `Due ${row.due_date}` : null,
        row.status.replace('_', ' '),
      ]
        .filter(Boolean)
        .join(' · '),
      target: { route: 'tasks', taskId: row.id },
      badge: row.priority,
    }));

    const subtasks: GlobalSearchHit[] = subtaskRows.map((row) => ({
      kind: 'subtask',
      id: row.id,
      title: row.title,
      subtitle: `Subtask in "${row.parent_title}"`,
      target: { route: 'tasks', taskId: row.task_id, subtaskId: row.id },
      badge: Number(row.is_completed) === 1 ? 'Done' : 'Open',
    }));

    const projects: GlobalSearchHit[] = projectRows.map((row) => ({
      kind: 'project',
      id: row.id,
      title: `${row.icon_value ? `${row.icon_value} ` : ''}${row.name}`,
      subtitle: `Project · ${row.status.replace('_', ' ')}`,
      target: { route: 'projects', projectId: row.id },
      badge: row.priority,
    }));

    const notes: GlobalSearchHit[] = noteRows.map((row) => ({
      kind: 'note',
      id: row.id,
      title: row.title,
      subtitle: makeSnippet(row.content_markdown),
      target: { route: 'notes', noteId: row.id },
      badge: 'Note',
    }));

    const files: GlobalSearchHit[] = fileRows.map((row) => ({
      kind: 'file',
      id: row.id,
      title: row.display_name,
      subtitle: `${row.mime_type} · ${formatSizeCompact(Number(row.size_bytes ?? 0))}`,
      target: {
        route: 'explorer',
        explorerLocation: row.folder_id ? `folder:${row.folder_id}` : 'attachments',
      },
      badge: 'File',
    }));

    const events: GlobalSearchHit[] = eventRows.map((row) => ({
      kind: 'calendar_event',
      id: row.id,
      title: row.title,
      subtitle: [row.start_at.slice(0, 16).replace('T', ' '), row.location]
        .filter(Boolean)
        .join(' · '),
      target: { route: 'calendar' },
      badge: 'Event',
    }));

    return {
      query: trimmed,
      tasks,
      subtasks,
      projects,
      notes,
      files,
      events,
    };
  }

  public async getNotifications(referenceDate?: Date): Promise<NotificationAlert[]> {
    const now = referenceDate ?? new Date();
    const todayIso = toLocalIsoDate(now);
    const soonDate = new Date(now);
    soonDate.setDate(soonDate.getDate() + 2);
    const soonIso = toLocalIsoDate(soonDate);

    const [overdueRows, dueTodayRows, upcomingEventRows] = await Promise.all([
      this.db.query<RawNotificationTaskRow>(
        `SELECT id, title, due_date, priority
         FROM tasks
         WHERE status != 'completed'
           AND due_date IS NOT NULL
           AND due_date != ''
           AND substr(due_date, 1, 10) < ?
         ORDER BY due_date ASC
         LIMIT 20;`,
        [todayIso]
      ),
      this.db.query<RawNotificationTaskRow>(
        `SELECT id, title, due_date, priority
         FROM tasks
         WHERE status != 'completed'
           AND due_date IS NOT NULL
           AND substr(due_date, 1, 10) = ?
         ORDER BY priority ASC, created_at DESC
         LIMIT 20;`,
        [todayIso]
      ),
      this.db.query<RawNotificationEventRow>(
        `SELECT id, title, start_at, location
         FROM calendar_events
         WHERE substr(start_at, 1, 10) >= ?
           AND substr(start_at, 1, 10) <= ?
         ORDER BY start_at ASC
         LIMIT 15;`,
        [todayIso, soonIso]
      ),
    ]);

    const alerts: NotificationAlert[] = [];

    for (const row of overdueRows) {
      alerts.push({
        id: `overdue:${row.id}`,
        kind: 'overdue_task',
        title: row.title,
        subtitle: `Overdue · Due ${row.due_date.slice(0, 10)}`,
        timestamp: row.due_date,
        target: { route: 'tasks', taskId: row.id },
      });
    }

    for (const row of dueTodayRows) {
      alerts.push({
        id: `due-today:${row.id}`,
        kind: 'due_today_task',
        title: row.title,
        subtitle: `Due today (${row.priority} priority)`,
        timestamp: row.due_date,
        target: { route: 'tasks', taskId: row.id },
      });
    }

    for (const row of upcomingEventRows) {
      const timeLabel = row.start_at.includes('T')
        ? row.start_at.slice(0, 16).replace('T', ' ')
        : row.start_at;
      alerts.push({
        id: `event:${row.id}`,
        kind: 'upcoming_event',
        title: row.title,
        subtitle: [timeLabel, row.location].filter(Boolean).join(' · '),
        timestamp: row.start_at,
        target: { route: 'calendar' },
      });
    }

    return alerts;
  }

  private async searchTasks(likePattern: string): Promise<RawTaskSearchRow[]> {
    return this.db.query<RawTaskSearchRow>(
      `SELECT DISTINCT t.id, t.title, t.status, t.priority, t.due_date, p.name AS project_name
       FROM tasks t
       LEFT JOIN projects p ON p.id = t.project_id
       LEFT JOIN entity_tags et ON et.entity_type = 'task' AND et.entity_id = t.id
       LEFT JOIN tags tg ON tg.id = et.tag_id
       WHERE t.title LIKE ? ESCAPE '\\'
          OR t.description LIKE ? ESCAPE '\\'
          OR t.category LIKE ? ESCAPE '\\'
          OR tg.name LIKE ? ESCAPE '\\'
       ORDER BY CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END ASC, t.updated_at DESC
       LIMIT 8;`,
      [likePattern, likePattern, likePattern, likePattern]
    );
  }

  private async searchSubtasks(likePattern: string): Promise<RawSubtaskSearchRow[]> {
    return this.db.query<RawSubtaskSearchRow>(
      `SELECT s.id, s.task_id, s.title, s.is_completed, t.title AS parent_title
       FROM subtasks s
       INNER JOIN tasks t ON t.id = s.task_id
       WHERE s.title LIKE ? ESCAPE '\\'
          OR s.description LIKE ? ESCAPE '\\'
       ORDER BY s.is_completed ASC, s.updated_at DESC
       LIMIT 6;`,
      [likePattern, likePattern]
    );
  }

  private async searchProjects(likePattern: string): Promise<RawProjectSearchRow[]> {
    return this.db.query<RawProjectSearchRow>(
      `SELECT id, name, status, priority, icon_value
       FROM projects
       WHERE name LIKE ? ESCAPE '\\'
          OR description LIKE ? ESCAPE '\\'
       ORDER BY updated_at DESC
       LIMIT 6;`,
      [likePattern, likePattern]
    );
  }

  private async searchNotes(
    likePattern: string,
    ftsQuery: string | null
  ): Promise<RawNoteSearchRow[]> {
    if (ftsQuery) {
      try {
        const ftsRows = await this.db.query<RawNoteSearchRow>(
          `SELECT n.id, n.title, n.content_markdown, n.updated_at
           FROM notes_fts f
           INNER JOIN notes n ON n.id = f.note_id
           WHERE notes_fts MATCH ?
           ORDER BY bm25(notes_fts), n.updated_at DESC
           LIMIT 8;`,
          [ftsQuery]
        );
        if (ftsRows.length > 0) {
          return ftsRows;
        }
      } catch {
        // Fall back to parameterized LIKE query on any FTS5 edge case
      }
    }

    return this.db.query<RawNoteSearchRow>(
      `SELECT id, title, content_markdown, updated_at
       FROM notes
       WHERE title LIKE ? ESCAPE '\\'
          OR content_markdown LIKE ? ESCAPE '\\'
       ORDER BY is_pinned DESC, updated_at DESC
       LIMIT 8;`,
      [likePattern, likePattern]
    );
  }

  private async searchFiles(likePattern: string): Promise<RawFileSearchRow[]> {
    return this.db.query<RawFileSearchRow>(
      `SELECT id, folder_id, display_name, mime_type, size_bytes
       FROM files
       WHERE display_name LIKE ? ESCAPE '\\'
          OR storage_path LIKE ? ESCAPE '\\'
          OR mime_type LIKE ? ESCAPE '\\'
       ORDER BY updated_at DESC
       LIMIT 6;`,
      [likePattern, likePattern, likePattern]
    );
  }

  private async searchEvents(likePattern: string): Promise<RawEventSearchRow[]> {
    return this.db.query<RawEventSearchRow>(
      `SELECT id, title, start_at, location
       FROM calendar_events
       WHERE title LIKE ? ESCAPE '\\'
          OR description LIKE ? ESCAPE '\\'
          OR location LIKE ? ESCAPE '\\'
       ORDER BY start_at ASC
       LIMIT 6;`,
      [likePattern, likePattern, likePattern]
    );
  }
}
