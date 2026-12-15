import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createDatabaseAdapter,
  MetadataRepository,
  MigrationRunner,
  type DatabaseAdapter,
} from '../../src/main/db';
import {
  resolveStorageConfig,
  StorageDriveUnavailableError,
  writeStorageConfig,
} from '../../src/main/storage/storage-config';
import {
  CANONICAL_STORAGE_SUBDIRS,
  ensureStorageDirectories,
  inspectStorageDirectories,
} from '../../src/main/storage/storage-paths';

const WORKER_SCRIPT = path.resolve(
  __dirname,
  '../../dist-electron/main/db/sqlite/sqlite-worker.js'
);

describe('Database Foundation (SQLite Off-Thread Adapter & Migrations)', () => {
  let tempDir: string;
  let adapter: DatabaseAdapter | null = null;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'twh-desk-db-test-'));
  });

  afterEach(async () => {
    if (adapter) {
      await adapter.close();
      adapter = null;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('resolves user-configurable storage directory without hardcoding C:', () => {
    const customRoot = path.join(tempDir, 'CustomWorkspace');
    const storage = resolveStorageConfig({
      userDataDir: tempDir,
      overrideDataRoot: customRoot,
    });

    expect(storage.isCustomLocation).toBe(true);
    expect(storage.dataRoot).toBe(customRoot);
    expect(storage.databaseFile).toBe(
      path.join(customRoot, 'Database', 'twh-desk.db')
    );
  });

  it('atomically writes storage-config.json and ensures all 8 canonical storage directories', () => {
    const userDataDir = path.join(tempDir, 'userData');
    const customRoot = path.join(tempDir, 'TWHWorkspace');
    const written = writeStorageConfig(userDataDir, customRoot);

    expect(written.dataRoot).toBe(path.resolve(customRoot));
    expect(fs.existsSync(path.join(userDataDir, 'storage-config.json'))).toBe(true);
    expect(fs.existsSync(path.join(userDataDir, 'storage-config.json.tmp'))).toBe(false);

    const resolved = resolveStorageConfig({ userDataDir });
    expect(resolved.dataRoot).toBe(path.resolve(customRoot));

    const dirs = ensureStorageDirectories(customRoot);
    for (const name of CANONICAL_STORAGE_SUBDIRS) {
      expect(fs.existsSync(dirs[name])).toBe(true);
    }

    fs.writeFileSync(path.join(dirs['Attachments'], 'sample.txt'), 'hello', 'utf8');
    const usage = inspectStorageDirectories(customRoot, true);
    expect(usage.directories).toHaveLength(8);
    expect(usage.totalFiles).toBe(1);
    expect(usage.totalSizeBytes).toBe(5);
  });

  it('throws StorageDriveUnavailableError instead of creating an empty DB when configured drive is missing', () => {
    const userDataDir = path.join(tempDir, 'userData');
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(
      path.join(userDataDir, 'storage-config.json'),
      JSON.stringify({ dataRoot: 'Z:\\UnavailableDrive\\TWHDeskData' }),
      'utf8'
    );

    expect(() => resolveStorageConfig({ userDataDir })).toThrow(
      StorageDriveUnavailableError
    );
  });

  it('initializes SQLite with WAL mode and foreign keys enabled off the UI thread', async () => {
    const storage = resolveStorageConfig({
      userDataDir: tempDir,
      overrideDataRoot: path.join(tempDir, 'Data'),
    });

    adapter = createDatabaseAdapter(
      { dialect: 'sqlite', filePath: storage.databaseFile },
      { sqliteWorkerPath: WORKER_SCRIPT }
    );
    await adapter.initialize();

    const health = await adapter.healthCheck();
    expect(health.ok).toBe(true);
    expect(health.dialect).toBe('sqlite');
    expect(health.journalMode).toBe('wal');
    expect(health.foreignKeys).toBe(true);
    expect(health.integrityOk).toBe(true);
    expect(fs.existsSync(storage.databaseFile)).toBe(true);
  });

  it('runs migrations 1..8 idempotently and verifies notes_fts FTS5 table', async () => {
    const dbPath = path.join(tempDir, 'Database', 'twh-desk.db');
    adapter = createDatabaseAdapter(
      { dialect: 'sqlite', filePath: dbPath },
      { sqliteWorkerPath: WORKER_SCRIPT }
    );
    await adapter.initialize();

    const runner = new MigrationRunner(adapter);
    const firstRun = await runner.run();
    const secondRun = await runner.run();

    expect(firstRun).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(secondRun).toEqual([]);

    const health = await adapter.healthCheck();
    expect(health.schemaVersion).toBe(8);

    const ftsRow = await adapter.queryOne<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='notes_fts';"
    );
    expect(ftsRow?.name).toBe('notes_fts');

    await adapter.execute(
      'INSERT INTO notes_fts (note_id, title, content_markdown) VALUES (?, ?, ?);',
      ['note-1', 'SQLite Architecture', 'Off-thread worker with WAL and FTS5 search']
    );
    const matches = await adapter.query<{ note_id: string }>(
      'SELECT note_id FROM notes_fts WHERE notes_fts MATCH ?;',
      ['architecture']
    );
    expect(matches.map((m) => m.note_id)).toEqual(['note-1']);
  });

  it('supports integrityCheck() and checkpointAndBackup() safely even when overwriting existing backup', async () => {
    const dbPath = path.join(tempDir, 'Database', 'twh-desk.db');
    adapter = createDatabaseAdapter(
      { dialect: 'sqlite', filePath: dbPath },
      { sqliteWorkerPath: WORKER_SCRIPT }
    );
    await adapter.initialize();
    await new MigrationRunner(adapter).run();

    const repo = new MetadataRepository(adapter);
    await repo.set('backup.verify', 'v1');

    const integrity = await adapter.integrityCheck();
    expect(integrity.ok).toBe(true);
    expect(integrity.messages).toEqual(['ok']);

    const backupDir = path.join(tempDir, "Backups'Special");
    const backupFile = path.join(backupDir, "twh'backup.db");
    await adapter.checkpointAndBackup(backupFile);
    expect(fs.existsSync(backupFile)).toBe(true);

    await repo.set('backup.verify', 'v2');
    await adapter.checkpointAndBackup(backupFile);
    expect(fs.existsSync(backupFile)).toBe(true);

    const backupAdapter = createDatabaseAdapter(
      { dialect: 'sqlite', filePath: backupFile },
      { sqliteWorkerPath: WORKER_SCRIPT }
    );
    try {
      await backupAdapter.initialize();
      const backupIntegrity = await backupAdapter.integrityCheck();
      expect(backupIntegrity.ok).toBe(true);
      const row = await new MetadataRepository(backupAdapter).get('backup.verify');
      expect(row?.value).toBe('v2');
    } finally {
      await backupAdapter.close();
    }
  });

  it('supports basic CRUD via MetadataRepository', async () => {
    const dbPath = path.join(tempDir, 'Database', 'twh-desk.db');
    adapter = createDatabaseAdapter(
      { dialect: 'sqlite', filePath: dbPath },
      { sqliteWorkerPath: WORKER_SCRIPT }
    );
    await adapter.initialize();
    await new MigrationRunner(adapter).run();

    const repo = new MetadataRepository(adapter);

    await repo.set('workspace.name', 'TWH Desk Local');
    const created = await repo.get('workspace.name');
    expect(created?.value).toBe('TWH Desk Local');

    await repo.set('workspace.name', 'TWH Desk Updated');
    const updated = await repo.get('workspace.name');
    expect(updated?.value).toBe('TWH Desk Updated');

    const all = await repo.list();
    expect(all).toHaveLength(1);

    const deleted = await repo.delete('workspace.name');
    expect(deleted).toBe(true);
    expect(await repo.get('workspace.name')).toBeNull();
  });

  it('enforces foreign key constraints and transaction rollbacks', async () => {
    const dbPath = path.join(tempDir, 'Database', 'twh-desk.db');
    adapter = createDatabaseAdapter(
      { dialect: 'sqlite', filePath: dbPath },
      { sqliteWorkerPath: WORKER_SCRIPT }
    );
    await adapter.initialize();

    await adapter.exec(`
      CREATE TABLE parent_test (id INTEGER PRIMARY KEY);
      CREATE TABLE child_test (
        id INTEGER PRIMARY KEY,
        parent_id INTEGER NOT NULL REFERENCES parent_test(id)
      );
    `);

    await expect(
      adapter.execute('INSERT INTO child_test (id, parent_id) VALUES (1, 999);')
    ).rejects.toThrow(/FOREIGN KEY constraint failed/i);

    await expect(
      adapter.runInTransaction([
        { sql: 'INSERT INTO parent_test (id) VALUES (10);' },
        { sql: 'INSERT INTO child_test (id, parent_id) VALUES (1, 999);' },
      ])
    ).rejects.toThrow(/FOREIGN KEY constraint failed/i);

    const parentRow = await adapter.queryOne<{ id: number }>(
      'SELECT id FROM parent_test WHERE id = 10;'
    );
    expect(parentRow).toBeNull();
  });

  it('keeps adapter factory extensible while rejecting unimplemented external SQL dialects', () => {
    expect(() =>
      createDatabaseAdapter({
        dialect: 'postgres',
        host: 'localhost',
        port: 5432,
        database: 'twh_desk',
        username: 'postgres',
      })
    ).toThrow(/not implemented in Phase 1/i);
  });
});
