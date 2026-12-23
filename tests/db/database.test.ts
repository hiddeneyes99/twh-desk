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
} from '../../src/main/storage/storage-config';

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

  it('runs foundation migrations idempotently', async () => {
    const dbPath = path.join(tempDir, 'Database', 'twh-desk.db');
    adapter = createDatabaseAdapter(
      { dialect: 'sqlite', filePath: dbPath },
      { sqliteWorkerPath: WORKER_SCRIPT }
    );
    await adapter.initialize();

    const runner = new MigrationRunner(adapter);
    const firstRun = await runner.run();
    const secondRun = await runner.run();

    expect(firstRun).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(secondRun).toEqual([]);

    const health = await adapter.healthCheck();
    expect(health.schemaVersion).toBe(9);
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
