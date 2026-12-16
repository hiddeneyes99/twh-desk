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
import { ensureCalendarSchema } from '../../src/main/db/migrations/ensure-calendar-schema';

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

  it('upgrades legacy 001 calendar_events table without event_date', async () => {
    await adapter!.execute(`DROP TABLE IF EXISTS calendar_events;`);
    await adapter!.execute(`
      CREATE TABLE calendar_events (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        start_at TEXT NOT NULL,
        end_at TEXT NOT NULL,
        all_day INTEGER NOT NULL DEFAULT 0,
        project_id TEXT,
        location TEXT NOT NULL DEFAULT '',
        color TEXT NOT NULL DEFAULT '#7545F5',
        recurrence_rule TEXT NOT NULL DEFAULT 'none',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    await ensureCalendarSchema(adapter!);
    const repo = new CalendarRepository(adapter!);
    const created = await repo.createEvent({
      title: 'Post-Upgrade Event',
      eventDate: '2026-12-17',
    });
    expect(created.eventDate).toBe('2026-12-17');
  });
});
