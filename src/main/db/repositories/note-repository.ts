import crypto from 'node:crypto';
import type { SqlOperation } from '../adapter';
import { BaseRepository } from './base-repository';
import type {
  CreateFolderInput,
  CreateNoteInput,
  CreateNoteTemplateInput,
  FolderKind,
  FolderRecord,
  NoteRecord,
  NoteSearchHit,
  NotesListFilter,
  NoteTemplateRecord,
  UpdateNoteInput,
} from '../../../shared/notes';

interface RawFolderRow extends Record<string, unknown> {
  id: string;
  parent_id: string | null;
  name: string;
  kind: string;
  created_at: string;
  updated_at: string;
}

interface RawNoteRow extends Record<string, unknown> {
  id: string;
  folder_id: string | null;
  title: string;
  content_markdown: string;
  content_json: string | null;
  is_pinned: number;
  is_favorite: number;
  template_id: string | null;
  created_at: string;
  updated_at: string;
}

interface RawTemplateRow extends Record<string, unknown> {
  id: string;
  name: string;
  description: string;
  content_markdown: string;
  is_builtin: number;
  created_at: string;
}

interface RawTagLinkRow extends Record<string, unknown> {
  entity_id: string;
  name: string;
}

interface RawEntityLinkRow extends Record<string, unknown> {
  source_type: string;
  source_id: string;
  target_type: string;
  target_id: string;
}

interface RawFtsHitRow extends Record<string, unknown> {
  note_id: string;
  title: string;
  snippet: string;
  folder_id: string | null;
  updated_at: string;
  rank: number;
}

interface BuiltinTemplateSeed {
  id: string;
  name: string;
  description: string;
  contentMarkdown: string;
}

const BUILTIN_TEMPLATES: readonly BuiltinTemplateSeed[] = [
  {
    id: 'builtin-meeting-notes',
    name: 'Meeting Notes',
    description: 'Structured agenda, attendees, key decisions, and action items.',
    contentMarkdown: `# Meeting Notes

**Date:** YYYY-MM-DD  
**Attendees:** 

## Agenda
- 

## Discussion & Decisions
- 

## Action Items
- [ ] Follow up on next steps
- [ ] Share summary with stakeholders
`,
  },
  {
    id: 'builtin-project-brief',
    name: 'Project Brief',
    description: 'Goals, scope, milestones, and technical risks for a new initiative.',
    contentMarkdown: `# Project Brief

## Objective
Describe the core problem and desired outcome.

## Scope & Deliverables
- [ ] Define requirements
- [ ] Build initial prototype
- [ ] Verify acceptance criteria

## Risks & Open Questions
> Capture blockers or dependencies here.
`,
  },
  {
    id: 'builtin-daily-journal',
    name: 'Daily Focus Log',
    description: 'Morning priorities, deep work log, and end-of-day reflection.',
    contentMarkdown: `# Daily Focus Log

## Top 3 Priorities
- [ ] 
- [ ] 
- [ ] 

## Deep Work Notes

## End-of-Day Reflection
- What went well today?
- What should carry over to tomorrow?
`,
  },
  {
    id: 'builtin-technical-spec',
    name: 'Technical Design Note',
    description: 'Architecture overview, data contracts, code snippets, and test plan.',
    contentMarkdown: `# Technical Design Note

## Summary
High-level overview of the change.

## Data Contracts
| Field | Type | Notes |
| --- | --- | --- |
| id | string | Canonical UUID |
| updatedAt | string | ISO 8601 timestamp |

## Implementation Sketch
\`\`\`ts
export function example(): void {
  // Implementation
}
\`\`\`

## Verification Checklist
- [ ] Unit tests added
- [ ] Typecheck passes
`,
  },
];

function mapFolder(row: RawFolderRow): FolderRecord {
  return {
    id: row.id,
    parentId: row.parent_id,
    name: row.name,
    kind: (row.kind || 'workspace') as FolderKind,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTemplate(row: RawTemplateRow): NoteTemplateRecord {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    contentMarkdown: row.content_markdown,
    isBuiltin: Number(row.is_builtin) === 1,
    createdAt: row.created_at,
  };
}

function mapNote(
  row: RawNoteRow,
  tags: string[],
  linkedProjectIds: string[],
  linkedTaskIds: string[]
): NoteRecord {
  return {
    id: row.id,
    folderId: row.folder_id,
    title: row.title,
    contentMarkdown: row.content_markdown,
    contentJson: row.content_json,
    isPinned: Number(row.is_pinned) === 1,
    isFavorite: Number(row.is_favorite) === 1,
    templateId: row.template_id,
    tags,
    linkedProjectIds,
    linkedTaskIds,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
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

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function buildSafeFtsMatchQuery(rawQuery: string): string | null {
  const words = rawQuery.match(/[\p{L}\p{N}_]+/gu);
  if (!words || words.length === 0) return null;
  const quoted = words.map((word) => `"${word.replace(/"/g, '""')}"*`);
  return quoted.join(' ');
}

function hasSearchPunctuation(rawQuery: string): boolean {
  return /[^\p{L}\p{N}_\s]/u.test(rawQuery);
}

function buildPlainSnippet(text: string, query: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const idx = clean.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) {
    return clean.slice(0, 140);
  }
  const start = Math.max(0, idx - 45);
  const end = Math.min(clean.length, idx + query.length + 75);
  const prefix = start > 0 ? '...' : '';
  const suffix = end < clean.length ? '...' : '';
  return `${prefix}${clean.slice(start, end)}${suffix}`;
}

export class NoteRepository extends BaseRepository {
  public async listFolders(kind?: FolderKind): Promise<FolderRecord[]> {
    const rows = kind
      ? await this.db.query<RawFolderRow>(
          'SELECT * FROM folders WHERE kind = ? ORDER BY name ASC, created_at ASC;',
          [kind]
        )
      : await this.db.query<RawFolderRow>(
          'SELECT * FROM folders ORDER BY name ASC, created_at ASC;'
        );
    return rows.map(mapFolder);
  }

  public async createFolder(input: CreateFolderInput): Promise<FolderRecord> {
    const name = input.name.trim();
    if (!name) {
      throw new Error('Folder name is required.');
    }

    const parentId = input.parentId ?? null;
    if (parentId) {
      const parent = await this.db.queryOne<{ id: string }>(
        'SELECT id FROM folders WHERE id = ?;',
        [parentId]
      );
      if (!parent) {
        throw new Error(`Parent folder "${parentId}" not found.`);
      }
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const kind: FolderKind = input.kind ?? 'workspace';

    await this.db.execute(
      `
        INSERT INTO folders (id, parent_id, name, kind, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?);
      `,
      [id, parentId, name, kind, now, now]
    );

    const created = await this.db.queryOne<RawFolderRow>(
      'SELECT * FROM folders WHERE id = ?;',
      [id]
    );
    if (!created) throw new Error('Failed to load created folder.');
    return mapFolder(created);
  }

  public async renameFolder(id: string, name: string): Promise<FolderRecord> {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new Error('Folder name cannot be empty.');
    }

    const existing = await this.db.queryOne<RawFolderRow>(
      'SELECT * FROM folders WHERE id = ?;',
      [id]
    );
    if (!existing) {
      throw new Error(`Folder "${id}" not found.`);
    }

    const now = new Date().toISOString();
    await this.db.execute(
      'UPDATE folders SET name = ?, updated_at = ? WHERE id = ?;',
      [trimmed, now, id]
    );

    const updated = await this.db.queryOne<RawFolderRow>(
      'SELECT * FROM folders WHERE id = ?;',
      [id]
    );
    if (!updated) throw new Error('Failed to load renamed folder.');
    return mapFolder(updated);
  }

  public async deleteFolder(id: string): Promise<boolean> {
    const result = await this.db.execute('DELETE FROM folders WHERE id = ?;', [
      id,
    ]);
    return result.changes > 0;
  }

  public async list(filter?: NotesListFilter): Promise<NoteRecord[]> {
    const conditions: string[] = [];
    const params: (string | number | null)[] = [];

    if (filter?.folderId !== undefined) {
      if (filter.folderId === null) {
        conditions.push('n.folder_id IS NULL');
      } else {
        conditions.push('n.folder_id = ?');
        params.push(filter.folderId);
      }
    }

    if (filter?.isPinned !== undefined) {
      conditions.push('n.is_pinned = ?');
      params.push(filter.isPinned ? 1 : 0);
    }

    if (filter?.isFavorite !== undefined) {
      conditions.push('n.is_favorite = ?');
      params.push(filter.isFavorite ? 1 : 0);
    }

    if (filter?.tag && filter.tag.trim()) {
      conditions.push(`
        EXISTS (
          SELECT 1 FROM entity_tags et
          INNER JOIN tags t ON t.id = et.tag_id
          WHERE et.entity_type = 'note'
            AND et.entity_id = n.id
            AND LOWER(t.name) = LOWER(?)
        )
      `);
      params.push(filter.tag.trim());
    }

    if (filter?.search && filter.search.trim()) {
      const hits = await this.search(filter.search);
      if (hits.length === 0) {
        return [];
      }
      const placeholders = hits.map(() => '?').join(', ');
      conditions.push(`n.id IN (${placeholders})`);
      params.push(...hits.map((h) => h.noteId));
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const noteRows = await this.db.query<RawNoteRow>(
      `
        SELECT n.*
        FROM notes n
        ${whereClause}
        ORDER BY n.is_pinned DESC, n.updated_at DESC;
      `,
      params
    );

    if (noteRows.length === 0) return [];

    return this.hydrateNotes(noteRows);
  }

  public async getById(id: string): Promise<NoteRecord | null> {
    const row = await this.db.queryOne<RawNoteRow>(
      'SELECT * FROM notes WHERE id = ?;',
      [id]
    );
    if (!row) return null;

    const hydrated = await this.hydrateNotes([row]);
    return hydrated[0] ?? null;
  }

  public async create(input: CreateNoteInput): Promise<NoteRecord> {
    const title = input.title.trim();
    if (!title) {
      throw new Error('Note title is required.');
    }

    const folderId = input.folderId ?? null;
    if (folderId) {
      const folder = await this.db.queryOne<{ id: string }>(
        'SELECT id FROM folders WHERE id = ?;',
        [folderId]
      );
      if (!folder) {
        throw new Error(`Folder "${folderId}" not found.`);
      }
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const contentMarkdown = input.contentMarkdown ?? '';
    const contentJson = input.contentJson ?? null;
    const isPinned = input.isPinned ? 1 : 0;
    const isFavorite = input.isFavorite ? 1 : 0;
    const templateId = input.templateId ?? null;
    const tags = normalizeTags(input.tags);

    const ops: SqlOperation[] = [
      {
        sql: `
          INSERT INTO notes (
            id, folder_id, title, content_markdown, content_json,
            is_pinned, is_favorite, template_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
        `,
        params: [
          id,
          folderId,
          title,
          contentMarkdown,
          contentJson,
          isPinned,
          isFavorite,
          templateId,
          now,
          now,
        ],
      },
      {
        sql: `
          INSERT INTO notes_fts (note_id, title, content_markdown)
          VALUES (?, ?, ?);
        `,
        params: [id, title, contentMarkdown],
      },
      ...this.buildTagSyncOperations(id, tags, now),
    ];

    for (const projectId of Array.from(new Set(input.linkedProjectIds ?? []))) {
      if (!projectId) continue;
      ops.push({
        sql: `
          INSERT OR IGNORE INTO entity_links (
            id, source_type, source_id, target_type, target_id, link_role, created_at
          ) VALUES (?, 'note', ?, 'project', ?, 'related', ?);
        `,
        params: [crypto.randomUUID(), id, projectId, now],
      });
    }

    for (const taskId of Array.from(new Set(input.linkedTaskIds ?? []))) {
      if (!taskId) continue;
      ops.push({
        sql: `
          INSERT OR IGNORE INTO entity_links (
            id, source_type, source_id, target_type, target_id, link_role, created_at
          ) VALUES (?, 'note', ?, 'task', ?, 'related', ?);
        `,
        params: [crypto.randomUUID(), id, taskId, now],
      });
    }

    await this.db.runInTransaction(ops);
    const created = await this.getById(id);
    if (!created) throw new Error('Failed to load created note.');
    return created;
  }

  public async update(id: string, input: UpdateNoteInput): Promise<NoteRecord> {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error(`Note "${id}" not found.`);
    }

    const nextTitle =
      input.title !== undefined ? input.title.trim() : existing.title;
    if (!nextTitle) {
      throw new Error('Note title cannot be empty.');
    }

    const nextFolderId =
      input.folderId !== undefined ? input.folderId : existing.folderId;
    if (nextFolderId) {
      const folder = await this.db.queryOne<{ id: string }>(
        'SELECT id FROM folders WHERE id = ?;',
        [nextFolderId]
      );
      if (!folder) {
        throw new Error(`Folder "${nextFolderId}" not found.`);
      }
    }

    const nextMarkdown =
      input.contentMarkdown !== undefined
        ? input.contentMarkdown
        : existing.contentMarkdown;
    const nextJson =
      input.contentJson !== undefined ? input.contentJson : existing.contentJson;
    const nextPinned =
      input.isPinned !== undefined ? input.isPinned : existing.isPinned;
    const nextFavorite =
      input.isFavorite !== undefined ? input.isFavorite : existing.isFavorite;
    const now = new Date().toISOString();

    const ops: SqlOperation[] = [
      {
        sql: `
          UPDATE notes SET
            folder_id = ?,
            title = ?,
            content_markdown = ?,
            content_json = ?,
            is_pinned = ?,
            is_favorite = ?,
            updated_at = ?
          WHERE id = ?;
        `,
        params: [
          nextFolderId,
          nextTitle,
          nextMarkdown,
          nextJson,
          nextPinned ? 1 : 0,
          nextFavorite ? 1 : 0,
          now,
          id,
        ],
      },
      {
        sql: 'DELETE FROM notes_fts WHERE note_id = ?;',
        params: [id],
      },
      {
        sql: `
          INSERT INTO notes_fts (note_id, title, content_markdown)
          VALUES (?, ?, ?);
        `,
        params: [id, nextTitle, nextMarkdown],
      },
    ];

    if (input.tags !== undefined) {
      ops.push({
        sql: "DELETE FROM entity_tags WHERE entity_type = 'note' AND entity_id = ?;",
        params: [id],
      });
      ops.push(...this.buildTagSyncOperations(id, normalizeTags(input.tags), now));
    }

    await this.db.runInTransaction(ops);
    const updated = await this.getById(id);
    if (!updated) throw new Error('Failed to load updated note.');
    return updated;
  }

  public async delete(id: string): Promise<boolean> {
    const ops: SqlOperation[] = [
      {
        sql: 'DELETE FROM notes_fts WHERE note_id = ?;',
        params: [id],
      },
      {
        sql: "DELETE FROM entity_tags WHERE entity_type = 'note' AND entity_id = ?;",
        params: [id],
      },
      {
        sql: `
          DELETE FROM entity_links
          WHERE (source_type = 'note' AND source_id = ?)
             OR (target_type = 'note' AND target_id = ?);
        `,
        params: [id, id],
      },
      {
        sql: 'DELETE FROM notes WHERE id = ?;',
        params: [id],
      },
    ];

    const results = await this.db.runInTransaction(ops);
    return (results[results.length - 1]?.changes ?? 0) > 0;
  }

  public async search(query: string): Promise<NoteSearchHit[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];

    const punctuationQuery = hasSearchPunctuation(trimmed);
    const hitsById = new Map<string, NoteSearchHit>();

    // Run literal LIKE search when punctuation is present (e.g. C++, TWH-101)
    // or as fallback if FTS5 yields nothing or encounters syntax edge cases.
    const runLikeSearch = async (rankOffset: number): Promise<void> => {
      const escaped = escapeLikePattern(trimmed.toLowerCase());
      const pattern = `%${escaped}%`;
      const rows = await this.db.query<RawNoteRow>(
        `
          SELECT id, folder_id, title, content_markdown, updated_at
          FROM notes
          WHERE LOWER(title) LIKE ? ESCAPE '\\'
             OR LOWER(content_markdown) LIKE ? ESCAPE '\\'
          ORDER BY is_pinned DESC, updated_at DESC
          LIMIT 50;
        `,
        [pattern, pattern]
      );

      rows.forEach((row, index) => {
        if (hitsById.has(row.id)) return;
        const titleMatch = row.title
          .toLowerCase()
          .includes(trimmed.toLowerCase());
        hitsById.set(row.id, {
          noteId: row.id,
          title: row.title,
          snippet: buildPlainSnippet(
            row.content_markdown || row.title,
            trimmed
          ),
          folderId: row.folder_id,
          updatedAt: row.updated_at,
          rank: rankOffset + (titleMatch ? -10 : 0) + index * 0.01,
        });
      });
    };

    if (punctuationQuery) {
      await runLikeSearch(-100);
    }

    const ftsQuery = buildSafeFtsMatchQuery(trimmed);
    if (ftsQuery && (!punctuationQuery || hitsById.size === 0)) {
      try {
        const ftsRows = await this.db.query<RawFtsHitRow>(
          `
            SELECT
              f.note_id,
              n.title,
              COALESCE(
                NULLIF(snippet(notes_fts, 2, '<mark>', '</mark>', '...', 20), ''),
                NULLIF(snippet(notes_fts, 1, '<mark>', '</mark>', '...', 12), ''),
                SUBSTR(n.content_markdown, 1, 140)
              ) AS snippet,
              n.folder_id,
              n.updated_at,
              bm25(notes_fts) AS rank
            FROM notes_fts f
            INNER JOIN notes n ON n.id = f.note_id
            WHERE notes_fts MATCH ?
            ORDER BY rank ASC, n.updated_at DESC
            LIMIT 50;
          `,
          [ftsQuery]
        );

        for (const row of ftsRows) {
          if (!hitsById.has(row.note_id)) {
            hitsById.set(row.note_id, {
              noteId: row.note_id,
              title: row.title,
              snippet: row.snippet || '',
              folderId: row.folder_id,
              updatedAt: row.updated_at,
              rank: Number(row.rank ?? 0),
            });
          }
        }
      } catch {
        // Fallback cleanly to LIKE search if FTS5 rejects any unusual token sequence
        await runLikeSearch(0);
      }
    }

    if (hitsById.size === 0) {
      await runLikeSearch(0);
    }

    return Array.from(hitsById.values()).sort((a, b) => a.rank - b.rank);
  }

  public async ensureBuiltinTemplates(): Promise<void> {
    const countRow = await this.db.queryOne<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM note_templates WHERE is_builtin = 1;'
    );
    if (Number(countRow?.cnt ?? 0) >= BUILTIN_TEMPLATES.length) {
      return;
    }

    const now = new Date().toISOString();
    const ops: SqlOperation[] = BUILTIN_TEMPLATES.map((tpl) => ({
      sql: `
        INSERT OR IGNORE INTO note_templates (
          id, name, description, content_markdown, is_builtin, created_at
        ) VALUES (?, ?, ?, ?, 1, ?);
      `,
      params: [tpl.id, tpl.name, tpl.description, tpl.contentMarkdown, now],
    }));

    await this.db.runInTransaction(ops);
  }

  public async listTemplates(): Promise<NoteTemplateRecord[]> {
    await this.ensureBuiltinTemplates();
    const rows = await this.db.query<RawTemplateRow>(
      'SELECT * FROM note_templates ORDER BY is_builtin DESC, created_at ASC;'
    );
    return rows.map(mapTemplate);
  }

  public async createTemplate(
    input: CreateNoteTemplateInput
  ): Promise<NoteTemplateRecord> {
    const name = input.name.trim();
    if (!name) {
      throw new Error('Template name is required.');
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await this.db.execute(
      `
        INSERT INTO note_templates (
          id, name, description, content_markdown, is_builtin, created_at
        ) VALUES (?, ?, ?, ?, 0, ?);
      `,
      [id, name, input.description?.trim() ?? '', input.contentMarkdown, now]
    );

    const created = await this.db.queryOne<RawTemplateRow>(
      'SELECT * FROM note_templates WHERE id = ?;',
      [id]
    );
    if (!created) throw new Error('Failed to load created note template.');
    return mapTemplate(created);
  }

  private async hydrateNotes(noteRows: readonly RawNoteRow[]): Promise<NoteRecord[]> {
    const ids = noteRows.map((r) => r.id);
    const placeholders = ids.map(() => '?').join(', ');

    const [tagRows, linkRows] = await Promise.all([
      this.db.query<RawTagLinkRow>(
        `
          SELECT et.entity_id, t.name
          FROM entity_tags et
          INNER JOIN tags t ON t.id = et.tag_id
          WHERE et.entity_type = 'note' AND et.entity_id IN (${placeholders})
          ORDER BY t.name ASC;
        `,
        ids
      ),
      this.db.query<RawEntityLinkRow>(
        `
          SELECT source_type, source_id, target_type, target_id
          FROM entity_links
          WHERE (source_type = 'note' AND source_id IN (${placeholders}))
             OR (target_type = 'note' AND target_id IN (${placeholders}));
        `,
        [...ids, ...ids]
      ),
    ]);

    const tagsByNote = new Map<string, string[]>();
    for (const row of tagRows) {
      const list = tagsByNote.get(row.entity_id) ?? [];
      list.push(row.name);
      tagsByNote.set(row.entity_id, list);
    }

    const projectsByNote = new Map<string, Set<string>>();
    const tasksByNote = new Map<string, Set<string>>();

    for (const link of linkRows) {
      if (link.source_type === 'note') {
        if (link.target_type === 'project') {
          const set = projectsByNote.get(link.source_id) ?? new Set<string>();
          set.add(link.target_id);
          projectsByNote.set(link.source_id, set);
        } else if (link.target_type === 'task') {
          const set = tasksByNote.get(link.source_id) ?? new Set<string>();
          set.add(link.target_id);
          tasksByNote.set(link.source_id, set);
        }
      }
      if (link.target_type === 'note') {
        if (link.source_type === 'project') {
          const set = projectsByNote.get(link.target_id) ?? new Set<string>();
          set.add(link.source_id);
          projectsByNote.set(link.target_id, set);
        } else if (link.source_type === 'task') {
          const set = tasksByNote.get(link.target_id) ?? new Set<string>();
          set.add(link.source_id);
          tasksByNote.set(link.target_id, set);
        }
      }
    }

    return noteRows.map((row) =>
      mapNote(
        row,
        tagsByNote.get(row.id) ?? [],
        Array.from(projectsByNote.get(row.id) ?? []),
        Array.from(tasksByNote.get(row.id) ?? [])
      )
    );
  }

  private buildTagSyncOperations(
    noteId: string,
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
          SELECT id, 'note', ? FROM tags WHERE name = ?;
        `,
        params: [noteId, tagName],
      });
    }
    return ops;
  }
}
