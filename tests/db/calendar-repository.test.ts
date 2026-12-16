import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CalendarRepository,
  createDatabaseAdapter,
  MigrationRunner,
  type DatabaseAdapter,
} from '../../src/main/db';

const WORKER_SCRIPT = path.resolve(
  __dirname,
  '../../dist-electron/main/db/sqlite/sqlite-worker.js'
);

describe('CalendarRepository & 008_calendar Migration', () => {
  let tempDir: string;
  let adapter: DatabaseAdapter | null = null;

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'twh-calendar-test-'));
    adapter = createDatabaseAdapter(
      { dialect: 'sqlite', filePath: path.join(tempDir, 'twh.db') },
      { sqliteWorkerPath: WORKER_SCRIPT }
    );
    await adapter.initialize();
    await new MigrationRunner(adapter).run();
  });

  afterEach(async () => {
    if (adapter) {
      await adapter.close();
      adapter = null;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('creates, lists, updates, and deletes calendar events', async () => {
    const repo = new CalendarRepository(adapter!);

    const created = await repo.createEvent({
      title: 'YouTube Recording Session',
      description: 'Record TWH Desk Phase 7 demo',
      eventDate: '2026-12-17',
      startTime: '14:00',
      endTime: '15:30',
      isAllDay: false,
      category: 'focus',
      color: '#36C5F0',
    });

    expect(created.title).toBe('YouTube Recording Session');
    expect(created.isAllDay).toBe(false);
    expect(created.startTime).toBe('14:00');

    const listed = await repo.listEvents();
    expect(listed.length).toBe(1);

    const updated = await repo.updateEvent(created.id, {
      title: 'YouTube Final Edit',
      isAllDay: true,
    });
    expect(updated.title).toBe('YouTube Final Edit');
    expect(updated.isAllDay).toBe(true);
    expect(updated.startTime).toBeNull();

    const deleted = await repo.deleteEvent(created.id);
    expect(deleted).toBe(true);
    expect((await repo.listEvents()).length).toBe(0);
  });
});
