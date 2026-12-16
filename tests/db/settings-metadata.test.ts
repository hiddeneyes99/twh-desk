import crypto from 'node:crypto';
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
  DEFAULT_APP_SETTINGS,
  DEFAULT_WIDGET_LAYOUTS,
  type AppSettings,
} from '../../src/shared/settings';

const WORKER_SCRIPT = path.resolve(
  __dirname,
  '../../dist-electron/main/db/sqlite/sqlite-worker.js'
);

describe('Phase 8 Settings, Storage & Privacy PIN Persistence', () => {
  let tempDir: string;
  let adapter: DatabaseAdapter | null = null;

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'twh-desk-settings-test-'));
    const dbFile = path.join(tempDir, 'twh-desk.db');
    adapter = createDatabaseAdapter(
      { dialect: 'sqlite', filePath: dbFile },
      { sqliteWorkerPath: WORKER_SCRIPT }
    );
    await adapter.initialize();
    const runner = new MigrationRunner(adapter);
    await runner.run();
  });

  afterEach(async () => {
    if (adapter) {
      await adapter.close();
      adapter = null;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('persists full Stitch-matched AppSettings into app_metadata and restores accurately', async () => {
    const meta = new MetadataRepository(adapter!);
    const customSettings: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      general: {
        ...DEFAULT_APP_SETTINGS.general,
        defaultPage: 'Calendar',
        timeFormat: '24-hour',
        interfaceScale: 110,
      },
      appearance: {
        ...DEFAULT_APP_SETTINGS.appearance,
        theme: 'light',
        accentKey: 'cyan',
        borderRadius: 16,
      },
      widgets: {
        ...DEFAULT_APP_SETTINGS.widgets,
        activeLayoutName: 'Deep Work',
      },
    };

    await meta.set('app.settings.v1', JSON.stringify(customSettings));
    const loaded = await meta.get('app.settings.v1');
    expect(loaded).not.toBeNull();
    const parsed = JSON.parse(loaded!.value) as AppSettings;

    expect(parsed.general.defaultPage).toBe('Calendar');
    expect(parsed.general.timeFormat).toBe('24-hour');
    expect(parsed.general.interfaceScale).toBe(110);
    expect(parsed.appearance.theme).toBe('light');
    expect(parsed.appearance.accentKey).toBe('cyan');
    expect(parsed.widgets.activeLayoutName).toBe('Deep Work');
    expect(Object.keys(DEFAULT_WIDGET_LAYOUTS)).toHaveLength(6);
  });

  it('stores and verifies scrypt-hashed Application PIN in app_metadata', async () => {
    const meta = new MetadataRepository(adapter!);
    const pin = '2580';
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(pin, salt, 32).toString('hex');
    await meta.set('app.security.pin.v1', JSON.stringify({ salt, hash }));

    const rec = await meta.get('app.security.pin.v1');
    expect(rec).not.toBeNull();
    const stored = JSON.parse(rec!.value) as { salt: string; hash: string };

    const validDerived = crypto.scryptSync('2580', stored.salt, 32);
    const wrongDerived = crypto.scryptSync('9999', stored.salt, 32);
    const expected = Buffer.from(stored.hash, 'hex');

    expect(crypto.timingSafeEqual(validDerived, expected)).toBe(true);
    expect(crypto.timingSafeEqual(wrongDerived, expected)).toBe(false);
  });

  it('checkpoints WAL before backup and restores cleanly without stale WAL replay', async () => {
    const meta = new MetadataRepository(adapter!);
    await meta.set('app.settings.v1', JSON.stringify({ ...DEFAULT_APP_SETTINGS, dashboard: { ...DEFAULT_APP_SETTINGS.dashboard, greeting: 'Before Backup' } }));

    // Checkpoint WAL before copying, matching main/index.ts STORAGE_CREATE_BACKUP
    await adapter!.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    const dbFile = path.join(tempDir, 'twh-desk.db');
    const backupFile = path.join(tempDir, 'backup.db');
    fs.copyFileSync(dbFile, backupFile);

    // Mutate live DB after backup
    await meta.set('app.settings.v1', JSON.stringify({ ...DEFAULT_APP_SETTINGS, dashboard: { ...DEFAULT_APP_SETTINGS.dashboard, greeting: 'After Mutation' } }));

    // Close, clean -wal/-shm, restore backup, re-open
    await adapter!.close();
    adapter = null;
    fs.rmSync(`${dbFile}-wal`, { force: true });
    fs.rmSync(`${dbFile}-shm`, { force: true });
    fs.copyFileSync(backupFile, dbFile);

    const restored = createDatabaseAdapter(
      { dialect: 'sqlite', filePath: dbFile },
      { sqliteWorkerPath: WORKER_SCRIPT }
    );
    await restored.initialize();
    adapter = restored;
    const restoredMeta = new MetadataRepository(restored);
    const rec = await restoredMeta.get('app.settings.v1');
    expect(rec).not.toBeNull();
    const parsed = JSON.parse(rec!.value) as AppSettings;
    expect(parsed.dashboard.greeting).toBe('Before Backup');
  });
});
