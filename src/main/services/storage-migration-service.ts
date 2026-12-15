import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseAdapter, SqlOperation, SqlValue } from '../db/adapter';
import { SqliteAdapter } from '../db/sqlite/sqlite-adapter';
import {
  writeStorageConfig,
  type StorageConfig,
} from '../storage/storage-config';
import {
  CANONICAL_STORAGE_SUBDIRS,
  ensureStorageDirectories,
  inspectStorageDirectories,
} from '../storage/storage-paths';
import type {
  BackupInfo,
  IntegrityCheckResult,
  MigrationResult,
  StorageStatus,
  StorageUsageReport,
  WorkspaceExportResult,
} from '../../shared/settings';

export interface StorageMigrationServiceDeps {
  userDataDir: string;
  getAdapter: () => DatabaseAdapter;
  getStorageConfig: () => StorageConfig;
  closeAdapter: () => Promise<void>;
  openAdapter: (config: StorageConfig) => Promise<DatabaseAdapter>;
  sqliteWorkerPath?: string;
  appVersion?: string;
  onStorageConfigUpdated?: (config: StorageConfig) => void;
  onWorkspaceChanged?: () => void;
}

interface CopiedFileVerifyEntry {
  destPath: string;
  sizeBytes: number;
}

interface TableExportSpec {
  table: string;
  conflictColumns: readonly string[];
  columns: readonly string[];
}

const EXPORT_TABLE_SPECS: readonly TableExportSpec[] = [
  {
    table: 'settings',
    conflictColumns: ['key'],
    columns: ['key', 'value_json', 'updated_at'],
  },
  {
    table: 'projects',
    conflictColumns: ['id'],
    columns: [
      'id',
      'name',
      'description',
      'status',
      'priority',
      'icon_type',
      'icon_value',
      'cover_image_path',
      'progress_mode',
      'manual_progress',
      'start_date',
      'target_date',
      'archived_at',
      'created_at',
      'updated_at',
    ],
  },
  {
    table: 'milestones',
    conflictColumns: ['id'],
    columns: [
      'id',
      'project_id',
      'title',
      'description',
      'target_date',
      'status',
      'completed_at',
      'sort_order',
      'created_at',
      'updated_at',
    ],
  },
  {
    table: 'folders',
    conflictColumns: ['id'],
    columns: ['id', 'parent_id', 'name', 'kind', 'created_at', 'updated_at'],
  },
  {
    table: 'tasks',
    conflictColumns: ['id'],
    columns: [
      'id',
      'project_id',
      'milestone_id',
      'title',
      'description',
      'status',
      'priority',
      'category',
      'due_date',
      'start_date',
      'scheduled_date',
      'estimated_minutes',
      'actual_minutes',
      'recurrence_rule',
      'sort_order',
      'reminder',
      'completed_at',
      'created_at',
      'updated_at',
    ],
  },
  {
    table: 'subtasks',
    conflictColumns: ['id'],
    columns: [
      'id',
      'task_id',
      'title',
      'description',
      'is_completed',
      'completed_at',
      'due_date',
      'sort_order',
      'created_at',
      'updated_at',
    ],
  },
  {
    table: 'tags',
    conflictColumns: ['id'],
    columns: ['id', 'name', 'color', 'created_at'],
  },
  {
    table: 'entity_tags',
    conflictColumns: ['tag_id', 'entity_type', 'entity_id'],
    columns: ['tag_id', 'entity_type', 'entity_id'],
  },
  {
    table: 'note_templates',
    conflictColumns: ['id'],
    columns: [
      'id',
      'name',
      'description',
      'content_markdown',
      'is_builtin',
      'created_at',
    ],
  },
  {
    table: 'notes',
    conflictColumns: ['id'],
    columns: [
      'id',
      'folder_id',
      'title',
      'content_markdown',
      'content_json',
      'is_pinned',
      'is_favorite',
      'template_id',
      'created_at',
      'updated_at',
    ],
  },
  {
    table: 'files',
    conflictColumns: ['id'],
    columns: [
      'id',
      'folder_id',
      'display_name',
      'storage_path',
      'original_path',
      'mime_type',
      'size_bytes',
      'sha256',
      'created_at',
      'updated_at',
    ],
  },
  {
    table: 'entity_links',
    conflictColumns: ['id'],
    columns: [
      'id',
      'source_type',
      'source_id',
      'target_type',
      'target_id',
      'link_role',
      'created_at',
    ],
  },
  {
    table: 'calendar_events',
    conflictColumns: ['id'],
    columns: [
      'id',
      'title',
      'description',
      'start_at',
      'end_at',
      'all_day',
      'project_id',
      'location',
      'color',
      'recurrence_rule',
      'created_at',
      'updated_at',
    ],
  },
  {
    table: 'widget_layout_presets',
    conflictColumns: ['id'],
    columns: [
      'id',
      'name',
      'is_active',
      'is_builtin',
      'created_at',
      'updated_at',
    ],
  },
  {
    table: 'widget_style_presets',
    conflictColumns: ['id'],
    columns: ['id', 'name', 'config_json', 'is_builtin', 'created_at'],
  },
  {
    table: 'widget_instances',
    conflictColumns: ['id'],
    columns: [
      'id',
      'preset_id',
      'widget_type',
      'title',
      'x',
      'y',
      'width',
      'height',
      'opacity',
      'z_mode',
      'is_locked',
      'is_visible',
      'style_preset_id',
      'settings_json',
      'created_at',
      'updated_at',
    ],
  },
  {
    table: 'inbox_items',
    conflictColumns: ['id'],
    columns: [
      'id',
      'title',
      'body',
      'source',
      'status',
      'converted_entity_type',
      'converted_entity_id',
      'created_at',
      'updated_at',
    ],
  },
  {
    table: 'time_entries',
    conflictColumns: ['id'],
    columns: [
      'id',
      'task_id',
      'project_id',
      'label',
      'started_at',
      'ended_at',
      'duration_minutes',
      'is_focus_session',
      'created_at',
    ],
  },
];

function copyDirectoryRecursive(
  srcDir: string,
  destDir: string,
  copied: CopiedFileVerifyEntry[]
): void {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirectoryRecursive(srcPath, destPath, copied);
    } else if (entry.isFile()) {
      const stats = fs.statSync(srcPath);
      fs.copyFileSync(srcPath, destPath);
      copied.push({ destPath, sizeBytes: stats.size });
    }
  }
}

function sortFoldersTopologically(
  rows: readonly Record<string, unknown>[]
): Record<string, unknown>[] {
  const byId = new Map<string, Record<string, unknown>>();
  for (const row of rows) {
    if (typeof row.id === 'string') {
      byId.set(row.id, row);
    }
  }

  const visited = new Set<string>();
  const ordered: Record<string, unknown>[] = [];

  const visit = (row: Record<string, unknown>) => {
    const id = typeof row.id === 'string' ? row.id : '';
    if (!id || visited.has(id)) return;
    const parentId = typeof row.parent_id === 'string' ? row.parent_id : null;
    if (parentId && byId.has(parentId) && !visited.has(parentId)) {
      visit(byId.get(parentId)!);
    }
    visited.add(id);
    ordered.push(row);
  };

  for (const row of rows) {
    visit(row);
  }
  return ordered;
}

function toSqlValue(value: unknown): SqlValue {
  if (
    value === null ||
    value === undefined ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'bigint'
  ) {
    return value ?? null;
  }
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }
  return JSON.stringify(value);
}

export class StorageMigrationService {
  private readonly deps: StorageMigrationServiceDeps;

  constructor(deps: StorageMigrationServiceDeps) {
    this.deps = deps;
  }

  public getStorageUsage(): StorageUsageReport {
    const config = this.deps.getStorageConfig();
    return inspectStorageDirectories(config.dataRoot, config.isCustomLocation);
  }

  public async runIntegrityCheck(): Promise<IntegrityCheckResult> {
    return this.deps.getAdapter().integrityCheck();
  }

  public async migrateDataLocation(destPath: string): Promise<MigrationResult> {
    const trimmed = destPath.trim();
    if (!trimmed) {
      throw new Error('Destination path is required.');
    }

    const currentConfig = this.deps.getStorageConfig();
    const previousRoot = path.resolve(currentConfig.dataRoot);
    const newRoot = path.resolve(trimmed);

    if (previousRoot.toLowerCase() === newRoot.toLowerCase()) {
      throw new Error('Destination path is already the active storage location.');
    }

    const relToCurrent = path.relative(previousRoot, newRoot);
    if (
      relToCurrent &&
      !relToCurrent.startsWith('..') &&
      !path.isAbsolute(relToCurrent)
    ) {
      throw new Error(
        'Destination path cannot be inside the current storage directory.'
      );
    }

    // Step 1: Verify destination drive & write permissions
    const rootDrive = path.parse(newRoot).root;
    if (rootDrive && !fs.existsSync(rootDrive)) {
      throw new Error(`Destination drive "${rootDrive}" is unavailable.`);
    }

    fs.mkdirSync(newRoot, { recursive: true });
    const writeProbe = path.join(
      newRoot,
      `.twh-write-probe-${process.pid}-${Date.now()}.tmp`
    );
    try {
      fs.writeFileSync(writeProbe, 'ok', 'utf8');
      fs.unlinkSync(writeProbe);
    } catch (err) {
      throw new Error(
        `Destination "${newRoot}" is not writable: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }

    const destDirs = ensureStorageDirectories(newRoot);
    const destDbFile = path.join(destDirs.Database, 'twh-desk.db');

    // Step 2: Safe SQLite checkpoint + VACUUM INTO snapshot, then copy the 7 asset dirs
    const adapter = this.deps.getAdapter();
    await adapter.checkpointAndBackup(destDbFile);

    const copiedAssets: CopiedFileVerifyEntry[] = [];
    for (const dirName of CANONICAL_STORAGE_SUBDIRS) {
      if (dirName === 'Database') continue;
      const srcSubdir = path.join(previousRoot, dirName);
      const destSubdir = destDirs[dirName];
      copyDirectoryRecursive(srcSubdir, destSubdir, copiedAssets);
    }

    // Step 3: Verify destination SQLite integrity_check and copied asset file sizes
    if (!fs.existsSync(destDbFile)) {
      throw new Error('Destination database file was not created during migration.');
    }

    const verifyIntegrity = await this.verifySqliteFileIntegrity(destDbFile);
    if (!verifyIntegrity.ok) {
      throw new Error(
        `Destination database failed PRAGMA integrity_check: ${verifyIntegrity.messages.join('; ')}`
      );
    }

    for (const asset of copiedAssets) {
      if (!fs.existsSync(asset.destPath)) {
        throw new Error(`Migrated file verification failed (missing): ${asset.destPath}`);
      }
      const stat = fs.statSync(asset.destPath);
      if (stat.size !== asset.sizeBytes) {
        throw new Error(
          `Migrated file size mismatch for ${asset.destPath}: expected ${asset.sizeBytes}, got ${stat.size}`
        );
      }
    }

    // Step 4: Close current adapter (release Windows file locks), write atomic pointer, re-init
    await this.deps.closeAdapter();
    const nextConfig = writeStorageConfig(this.deps.userDataDir, newRoot);
    try {
      await this.deps.openAdapter(nextConfig);
    } catch (err) {
      // Attempt rollback pointer if opening new adapter fails
      writeStorageConfig(this.deps.userDataDir, previousRoot);
      await this.deps.openAdapter(currentConfig);
      throw err;
    }

    this.deps.onStorageConfigUpdated?.(nextConfig);
    this.deps.onWorkspaceChanged?.();

    // Step 5: Old data at previousRoot is intentionally preserved intact
    return {
      ok: true,
      previousRoot,
      newRoot,
      copiedFiles: copiedAssets.length + 1,
      integrityOk: true,
      message: `Migrated database and ${copiedAssets.length} asset files to "${newRoot}". Original data preserved at "${previousRoot}".`,
    };
  }

  public async createBackup(): Promise<BackupInfo> {
    const config = this.deps.getStorageConfig();
    const dirs = ensureStorageDirectories(config.dataRoot);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `twh-backup-${stamp}.db`;
    const filePath = path.join(dirs.Backups, fileName);

    await this.deps.getAdapter().checkpointAndBackup(filePath);
    const stats = fs.statSync(filePath);

    return {
      fileName,
      filePath,
      sizeBytes: stats.size,
      createdAt: stats.mtime.toISOString(),
    };
  }

  public listBackups(): BackupInfo[] {
    const config = this.deps.getStorageConfig();
    const backupsDir = path.join(config.dataRoot, 'Backups');
    if (!fs.existsSync(backupsDir)) {
      return [];
    }

    const entries = fs.readdirSync(backupsDir, { withFileTypes: true });
    const backups: BackupInfo[] = [];
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.db')) {
        continue;
      }
      const filePath = path.join(backupsDir, entry.name);
      try {
        const stats = fs.statSync(filePath);
        backups.push({
          fileName: entry.name,
          filePath,
          sizeBytes: stats.size,
          createdAt: stats.mtime.toISOString(),
        });
      } catch {
        // Ignore transient file read errors
      }
    }

    backups.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return backups;
  }

  public async restoreBackup(backupPath: string): Promise<StorageStatus> {
    const resolvedBackup = path.resolve(backupPath);
    if (!fs.existsSync(resolvedBackup) || !fs.statSync(resolvedBackup).isFile()) {
      throw new Error(`Backup file not found: "${resolvedBackup}"`);
    }

    // Verify backup DB before touching active DB
    const integrity = await this.verifySqliteFileIntegrity(resolvedBackup);
    if (!integrity.ok) {
      throw new Error(
        `Backup failed PRAGMA integrity_check: ${integrity.messages.join('; ')}`
      );
    }

    const config = this.deps.getStorageConfig();
    ensureStorageDirectories(config.dataRoot);

    await this.deps.closeAdapter();
    try {
      for (const suffix of ['', '-wal', '-shm']) {
        const candidate = `${config.databaseFile}${suffix}`;
        if (fs.existsSync(candidate)) {
          fs.unlinkSync(candidate);
        }
      }
      fs.copyFileSync(resolvedBackup, config.databaseFile);
      await this.deps.openAdapter(config);
    } catch (err) {
      throw new Error(
        `Failed to restore backup: ${err instanceof Error ? err.message : String(err)}`
      );
    }

    this.deps.onWorkspaceChanged?.();

    return {
      ok: true,
      dataRoot: config.dataRoot,
      isCustomLocation: config.isCustomLocation,
    };
  }

  public async exportAllData(targetFilePath?: string): Promise<WorkspaceExportResult> {
    if (!targetFilePath) {
      return { cancelled: true };
    }

    const resolvedTarget = path.resolve(targetFilePath);
    fs.mkdirSync(path.dirname(resolvedTarget), { recursive: true });

    const adapter = this.deps.getAdapter();
    const health = await adapter.healthCheck();
    const tables: Record<string, Record<string, unknown>[]> = {};
    const exportedCounts: Record<string, number> = {};

    for (const spec of EXPORT_TABLE_SPECS) {
      const rows = await adapter.query<Record<string, unknown>>(
        `SELECT ${spec.columns.join(', ')} FROM ${spec.table};`
      );
      tables[spec.table] = rows;
      exportedCounts[spec.table] = rows.length;
    }

    const payload = {
      format: 'twh-desk-workspace-export',
      formatVersion: 1,
      schemaVersion: health.schemaVersion,
      appVersion: this.deps.appVersion ?? '0.1.0',
      exportedAt: new Date().toISOString(),
      tables,
    };

    const tempPath = `${resolvedTarget}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(payload, null, 2), 'utf8');
    if (fs.existsSync(resolvedTarget)) {
      fs.unlinkSync(resolvedTarget);
    }
    fs.renameSync(tempPath, resolvedTarget);

    return {
      cancelled: false,
      filePath: resolvedTarget,
      exportedCounts,
    };
  }

  public async importAllData(
    sourceFilePath?: string,
    conflictStrategy: 'skip' | 'overwrite' = 'skip'
  ): Promise<{ cancelled?: boolean; importedCounts?: Record<string, number> }> {
    if (!sourceFilePath) {
      return { cancelled: true };
    }

    const resolvedSource = path.resolve(sourceFilePath);
    if (!fs.existsSync(resolvedSource)) {
      throw new Error(`Import file not found: "${resolvedSource}"`);
    }

    const raw = fs.readFileSync(resolvedSource, 'utf8');
    let parsed: { tables?: Record<string, unknown> };
    try {
      parsed = JSON.parse(raw) as { tables?: Record<string, unknown> };
    } catch {
      throw new Error('Selected JSON file is not valid JSON.');
    }

    if (!parsed.tables || typeof parsed.tables !== 'object') {
      throw new Error('Invalid workspace export format: missing "tables" object.');
    }

    const ops: SqlOperation[] = [];
    const importedCounts: Record<string, number> = {};

    for (const spec of EXPORT_TABLE_SPECS) {
      const rawRows = parsed.tables[spec.table];
      if (!Array.isArray(rawRows) || rawRows.length === 0) {
        importedCounts[spec.table] = 0;
        continue;
      }

      const validRows = rawRows.filter(
        (r): r is Record<string, unknown> =>
          Boolean(r) && typeof r === 'object' && !Array.isArray(r)
      );
      const rows =
        spec.table === 'folders' ? sortFoldersTopologically(validRows) : validRows;

      const placeholders = spec.columns.map(() => '?').join(', ');
      const colList = spec.columns.join(', ');
      const updateCols = spec.columns.filter(
        (c) => !spec.conflictColumns.includes(c)
      );

      let sql: string;
      if (conflictStrategy === 'overwrite' && updateCols.length > 0) {
        const assignments = updateCols
          .map((col) => `${col} = excluded.${col}`)
          .join(', ');
        sql = `
          INSERT INTO ${spec.table} (${colList})
          VALUES (${placeholders})
          ON CONFLICT(${spec.conflictColumns.join(', ')}) DO UPDATE SET ${assignments};
        `;
      } else {
        sql = `
          INSERT OR IGNORE INTO ${spec.table} (${colList})
          VALUES (${placeholders});
        `;
      }

      for (const row of rows) {
        const params = spec.columns.map((col) => toSqlValue(row[col]));
        ops.push({ sql, params });
      }

      if (spec.table === 'notes') {
        for (const row of rows) {
          const noteId = toSqlValue(row.id);
          const title = toSqlValue(row.title ?? '');
          const markdown = toSqlValue(row.content_markdown ?? '');
          if (typeof noteId === 'string') {
            if (conflictStrategy === 'overwrite') {
              ops.push({
                sql: 'DELETE FROM notes_fts WHERE note_id = ?;',
                params: [noteId],
              });
              ops.push({
                sql: 'INSERT INTO notes_fts (note_id, title, content_markdown) VALUES (?, ?, ?);',
                params: [noteId, title, markdown],
              });
            } else {
              ops.push({
                sql: `
                  INSERT INTO notes_fts (note_id, title, content_markdown)
                  SELECT ?, ?, ?
                  WHERE NOT EXISTS (SELECT 1 FROM notes_fts WHERE note_id = ?);
                `,
                params: [noteId, title, markdown, noteId],
              });
            }
          }
        }
      }

      importedCounts[spec.table] = rows.length;
    }

    if (ops.length > 0) {
      await this.deps.getAdapter().runInTransaction(ops);
      this.deps.onWorkspaceChanged?.();
    }

    return {
      cancelled: false,
      importedCounts,
    };
  }

  public async resetWorkspace(confirmPhrase: string): Promise<boolean> {
    if (confirmPhrase.trim() !== 'RESET WORKSPACE') {
      return false;
    }

    const deleteOrder = [
      'entity_links',
      'entity_tags',
      'tags',
      'subtasks',
      'time_entries',
      'inbox_items',
      'calendar_events',
      'files',
      'notes_fts',
      'notes',
      'note_templates',
      'folders',
      'milestones',
      'tasks',
      'projects',
      'widget_instances',
      'widget_style_presets',
      'widget_layout_presets',
      'settings',
    ];

    const ops: SqlOperation[] = deleteOrder.map((table) => ({
      sql: `DELETE FROM ${table};`,
    }));

    await this.deps.getAdapter().runInTransaction(ops);
    this.deps.onWorkspaceChanged?.();
    return true;
  }

  private async verifySqliteFileIntegrity(
    dbFilePath: string
  ): Promise<IntegrityCheckResult> {
    const tempAdapter = new SqliteAdapter(dbFilePath, this.deps.sqliteWorkerPath);
    try {
      await tempAdapter.initialize();
      return await tempAdapter.integrityCheck();
    } finally {
      await tempAdapter.close();
    }
  }
}
