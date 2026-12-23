import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createDatabaseAdapter,
  MigrationRunner,
  ReminderRepository,
  type DatabaseAdapter,
} from '../../src/main/db';
import { ensureRemindersSchema } from '../../src/main/db/migrations/ensure-reminders-schema';

const WORKER_SCRIPT = path.resolve(
  __dirname,
  '../../dist-electron/main/db/sqlite/sqlite-worker.js'
);

describe('ReminderRepository & 009_reminders Migration', () => {
  let tempDir: string;
  let adapter: DatabaseAdapter | null = null;

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'twh-reminders-test-'));
    adapter = createDatabaseAdapter(
      { dialect: 'sqlite', filePath: path.join(tempDir, 'twh.db') },
      { sqliteWorkerPath: WORKER_SCRIPT }
    );
    await adapter.initialize();
    await new MigrationRunner(adapter).run();
    await ensureRemindersSchema(adapter);
  });

  afterEach(async () => {
    if (adapter) {
      await adapter.close();
      adapter = null;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('creates, updates, lists by target, and deletes reminders for tasks, subtasks, projects, and notes', async () => {
    const repo = new ReminderRepository(adapter!);

    const taskRem = await repo.create({
      targetType: 'task',
      targetId: 'task-1',
      title: 'Deploy v1.1.0',
      frequency: 'once',
      remindDate: '2026-12-25',
      remindTime: '10:30',
      stopRule: 'once',
    });

    const subRem = await repo.create({
      targetType: 'subtask',
      targetId: 'sub-1',
      parentId: 'task-1',
      title: 'Verify Windows EXE',
      frequency: 'daily',
      remindDate: '2026-12-25',
      remindTime: '09:00',
      stopRule: 'until_completed',
    });

    const noteRem = await repo.create({
      targetType: 'note',
      targetId: 'note-1',
      title: 'Release Checklist',
      frequency: 'interval',
      remindDate: '2026-12-25',
      remindTime: '08:00',
      repeatIntervalMinutes: 30,
      stopRule: 'count',
      maxCount: 3,
    });

    expect((await repo.list()).length).toBe(3);
    expect((await repo.listByTarget('subtask', 'sub-1'))[0]?.parentId).toBe('task-1');
    expect(noteRem.maxCount).toBe(3);

    const updated = await repo.update(taskRem.id, {
      remindTime: '11:15',
      note: 'Check installer signature',
    });
    expect(updated.remindTime).toBe('11:15');
    expect(updated.note).toBe('Check installer signature');

    await repo.deleteByTarget('task', 'task-1');
    const remaining = await repo.list();
    // Deleting task-1 also removes child subtask reminders automatically
    expect(remaining.length).toBe(1);
    expect(remaining[0]?.id).toBe(noteRem.id);
    expect(subRem.targetType).toBe('subtask');
  });

  it('tracks count limits, daily advancement, and until_completed lifecycle', async () => {
    const repo = new ReminderRepository(adapter!);

    // 1. Repeat count (2 times with 15 min gap)
    const limited = await repo.create({
      targetType: 'project',
      targetId: 'proj-1',
      title: 'Security Audit',
      frequency: 'once',
      remindDate: '2026-12-25',
      remindTime: '14:00',
      repeatIntervalMinutes: 15,
      stopRule: 'count',
      maxCount: 2,
    });

    const firstFire = await repo.recordFired(
      limited.id,
      new Date('2026-12-25T14:00:00')
    );
    expect(firstFire.fireCount).toBe(1);
    expect(firstFire.isCompleted).toBe(false);
    expect(firstFire.isEnabled).toBe(true);
    expect(firstFire.nextFireAt).not.toBeNull();

    const secondFire = await repo.recordFired(
      limited.id,
      new Date('2026-12-25T14:15:00')
    );
    expect(secondFire.fireCount).toBe(2);
    expect(secondFire.isCompleted).toBe(true);
    expect(secondFire.isEnabled).toBe(false);
    expect(secondFire.nextFireAt).toBeNull();

    // 2. Daily until_completed stops when target completes and re-arms if reopened
    const daily = await repo.create({
      targetType: 'task',
      targetId: 'task-daily',
      title: 'Daily Standup',
      frequency: 'daily',
      remindDate: '2026-12-25',
      remindTime: '09:30',
      stopRule: 'until_completed',
    });

    const dailyFired = await repo.recordFired(
      daily.id,
      new Date(2026, 11, 25, 9, 30, 0)
    );
    expect(dailyFired.fireCount).toBe(1);
    expect(dailyFired.isEnabled).toBe(true);
    const nextDate = new Date(dailyFired.nextFireAt!);
    expect(nextDate.getDate()).toBe(26);
    expect(nextDate.getHours()).toBe(9);
    expect(nextDate.getMinutes()).toBe(30);

    await repo.syncTargetCompleted('task', 'task-daily', true);
    const afterComplete = (await repo.listByTarget('task', 'task-daily'))[0]!;
    expect(afterComplete.isCompleted).toBe(true);
    expect(afterComplete.isEnabled).toBe(false);
    expect(afterComplete.nextFireAt).toBeNull();

    await repo.syncTargetCompleted('task', 'task-daily', false);
    const afterReopen = (await repo.listByTarget('task', 'task-daily'))[0]!;
    expect(afterReopen.isCompleted).toBe(false);
    expect(afterReopen.isEnabled).toBe(true);
    expect(afterReopen.nextFireAt).not.toBeNull();
  });
});
