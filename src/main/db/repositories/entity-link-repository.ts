import crypto from 'node:crypto';
import type {
  CreateEntityLinkInput,
  EntityLinkRecord,
  EntityType,
  LinkRole,
} from '../../../shared/projects';
import { BaseRepository } from './base-repository';

interface RawEntityLinkRow extends Record<string, unknown> {
  id: string;
  source_type: string;
  source_id: string;
  target_type: string;
  target_id: string;
  link_role: string;
  created_at: string;
}

interface TitleRow extends Record<string, unknown> {
  id: string;
  title: string;
}

const VALID_ENTITY_TYPES = new Set<EntityType>([
  'project',
  'task',
  'subtask',
  'note',
  'file',
  'calendar_event',
]);

const VALID_LINK_ROLES = new Set<LinkRole>([
  'related',
  'reference',
  'attachment',
]);

function assertEntityType(value: string): EntityType {
  if (!VALID_ENTITY_TYPES.has(value as EntityType)) {
    throw new Error(`Unsupported entity type "${value}".`);
  }
  return value as EntityType;
}

function assertLinkRole(value: string): LinkRole {
  if (!VALID_LINK_ROLES.has(value as LinkRole)) {
    throw new Error(`Unsupported link role "${value}".`);
  }
  return value as LinkRole;
}

export class EntityLinkRepository extends BaseRepository {
  public async listFor(
    entityType: EntityType,
    entityId: string
  ): Promise<EntityLinkRecord[]> {
    assertEntityType(entityType);
    const trimmedId = entityId.trim();
    if (!trimmedId) {
      return [];
    }

    const rows = await this.db.query<RawEntityLinkRow>(
      `
        SELECT * FROM entity_links
        WHERE (source_type = ? AND source_id = ?)
           OR (target_type = ? AND target_id = ?)
        ORDER BY created_at DESC;
      `,
      [entityType, trimmedId, entityType, trimmedId]
    );

    return this.hydrateTitles(rows);
  }

  public async getById(id: string): Promise<EntityLinkRecord | null> {
    const row = await this.db.queryOne<RawEntityLinkRow>(
      'SELECT * FROM entity_links WHERE id = ?;',
      [id]
    );
    if (!row) return null;
    const hydrated = await this.hydrateTitles([row]);
    return hydrated[0] ?? null;
  }

  public async create(input: CreateEntityLinkInput): Promise<EntityLinkRecord> {
    const sourceType = assertEntityType(input.sourceType);
    const targetType = assertEntityType(input.targetType);
    const sourceId = input.sourceId.trim();
    const targetId = input.targetId.trim();
    const linkRole = assertLinkRole(input.linkRole ?? 'related');

    if (!sourceId || !targetId) {
      throw new Error('Both sourceId and targetId are required to create a link.');
    }
    if (sourceType === targetType && sourceId === targetId) {
      throw new Error('Cannot link an entity to itself.');
    }

    const existing = await this.db.queryOne<RawEntityLinkRow>(
      `
        SELECT * FROM entity_links
        WHERE source_type = ?
          AND source_id = ?
          AND target_type = ?
          AND target_id = ?
          AND link_role = ?;
      `,
      [sourceType, sourceId, targetType, targetId, linkRole]
    );

    if (existing) {
      const [hydrated] = await this.hydrateTitles([existing]);
      return hydrated;
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await this.db.execute(
      `
        INSERT OR IGNORE INTO entity_links (
          id, source_type, source_id, target_type, target_id, link_role, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?);
      `,
      [id, sourceType, sourceId, targetType, targetId, linkRole, now]
    );

    const row = await this.db.queryOne<RawEntityLinkRow>(
      `
        SELECT * FROM entity_links
        WHERE source_type = ?
          AND source_id = ?
          AND target_type = ?
          AND target_id = ?
          AND link_role = ?;
      `,
      [sourceType, sourceId, targetType, targetId, linkRole]
    );
    if (!row) {
      throw new Error('Failed to load created entity link.');
    }
    const [hydrated] = await this.hydrateTitles([row]);
    return hydrated;
  }

  public async delete(id: string): Promise<boolean> {
    const res = await this.db.execute(
      'DELETE FROM entity_links WHERE id = ?;',
      [id]
    );
    return res.changes > 0;
  }

  public async deleteForEntity(
    entityType: EntityType,
    entityId: string
  ): Promise<number> {
    assertEntityType(entityType);
    const res = await this.db.execute(
      `
        DELETE FROM entity_links
        WHERE (source_type = ? AND source_id = ?)
           OR (target_type = ? AND target_id = ?);
      `,
      [entityType, entityId, entityType, entityId]
    );
    return res.changes;
  }

  private async hydrateTitles(
    rows: readonly RawEntityLinkRow[]
  ): Promise<EntityLinkRecord[]> {
    if (rows.length === 0) return [];

    const idsByType = new Map<EntityType, Set<string>>();
    const collect = (typeStr: string, id: string) => {
      if (!VALID_ENTITY_TYPES.has(typeStr as EntityType)) return;
      const type = typeStr as EntityType;
      let set = idsByType.get(type);
      if (!set) {
        set = new Set<string>();
        idsByType.set(type, set);
      }
      set.add(id);
    };

    for (const row of rows) {
      collect(row.source_type, row.source_id);
      collect(row.target_type, row.target_id);
    }

    const titleMap = new Map<string, string>();
    const queries: Promise<void>[] = [];

    const fetchTitles = async (
      type: EntityType,
      table: string,
      column: string,
      ids: Set<string>
    ) => {
      const idList = Array.from(ids);
      if (idList.length === 0) return;
      const placeholders = idList.map(() => '?').join(', ');
      const titleRows = await this.db.query<TitleRow>(
        `SELECT id, ${column} AS title FROM ${table} WHERE id IN (${placeholders});`,
        idList
      );
      for (const tr of titleRows) {
        titleMap.set(`${type}:${tr.id}`, tr.title);
      }
    };

    for (const [type, ids] of idsByType.entries()) {
      switch (type) {
        case 'project':
          queries.push(fetchTitles(type, 'projects', 'name', ids));
          break;
        case 'task':
          queries.push(fetchTitles(type, 'tasks', 'title', ids));
          break;
        case 'subtask':
          queries.push(fetchTitles(type, 'subtasks', 'title', ids));
          break;
        case 'note':
          queries.push(fetchTitles(type, 'notes', 'title', ids));
          break;
        case 'file':
          queries.push(fetchTitles(type, 'files', 'display_name', ids));
          break;
        case 'calendar_event':
          queries.push(fetchTitles(type, 'calendar_events', 'title', ids));
          break;
      }
    }

    await Promise.all(queries);

    return rows.map((row) => ({
      id: row.id,
      sourceType: row.source_type as EntityType,
      sourceId: row.source_id,
      targetType: row.target_type as EntityType,
      targetId: row.target_id,
      linkRole: row.link_role as LinkRole,
      createdAt: row.created_at,
      sourceTitle: titleMap.get(`${row.source_type}:${row.source_id}`),
      targetTitle: titleMap.get(`${row.target_type}:${row.target_id}`),
    }));
  }
}
