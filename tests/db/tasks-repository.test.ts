import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createDatabaseAdapter,
  MigrationRunner,
  TaskRepository,
  type DatabaseAdapter,
} from '../../src/main/db';
import { seedStarterTasksIfNeeded } from '../../src/main/db/seed/seed-tasks';

const WORKER_SCRIPT = path.resolve(
  __dirname,
  '../../dist-electron/main/db/sqlite/sqlite-worker.js'
);

describe('TaskRepository & 002_tasks Migration', () => {
  let tempDir: string;
  let adapter: DatabaseAdapter | null = null;
  let repo: TaskRepository;

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'twh-desk-tasks-test-'));
    const dbPath = path.join(tempDir, 'Database', 'twh-desk.db');
    adapter = createDatabaseAdapter(
      { dialect: 'sqlite', filePath: dbPath },
      { sqliteWorkerPath: WORKER_SCRIPT }
    );
    await adapter.initialize();
    await new MigrationRunner(adapter).run();
    repo = new TaskRepository(adapter);
  });

  afterEach(async () => {
    if (adapter) {
      await adapter.close();
      adapter = null;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('creates tasks with separate dueDate, startDate, scheduledDate, projectId, and tags', async () => {
    const created = await repo.create({
      title: 'Implement Task Repository',
      description: 'Phase 3 SQLite backend',
      priority: 'high',
      projectId: 'proj-twh-4',
      dueDate: '2026-12-20',
      startDate: '2026-12-15',
      scheduledDate: '2026-12-16',
      estimatedMinutes: 60,
      tags: ['phase-3', 'SQLite', 'sqlite'],
    });

    expect(created.title).toBe('Implement Task Repository');
    expect(created.projectId).toBe('proj-twh-4');
    expect(created.dueDate).toBe('2026-12-20');
    expect(created.startDate).toBe('2026-12-15');
    expect(created.scheduledDate).toBe('2026-12-16');
    expect(created.createdAt).toBeTruthy();
    expect(created.updatedAt).toBeTruthy();
    expect(created.tags).toEqual(['SQLite', 'phase-3']);

    const updated = await repo.update(created.id, {
      scheduledDate: '2026-12-17',
    });
    expect(updated.scheduledDate).toBe('2026-12-17');
    expect(updated.startDate).toBe('2026-12-15');
    expect(updated.dueDate).toBe('2026-12-20');
  });

  it('validates task titles and durations', async () => {
    await expect(repo.create({ title: '   ' })).rejects.toThrow(/required/i);
    await expect(
      repo.create({ title: 'Valid', estimatedMinutes: -5 })
    ).rejects.toThrow(/negative/i);
  });

  it('completes and reopens tasks cleanly', async () => {
    const task = await repo.create({ title: 'Review PR' });

    const { completedTask, nextOccurrence } = await repo.completeTask(task.id);
    expect(completedTask.status).toBe('completed');
    expect(completedTask.completedAt).toBeTruthy();
    expect(nextOccurrence).toBeNull();

    const reopened = await repo.reopenTask(task.id);
    expect(reopened.status).toBe('todo');
    expect(reopened.completedAt).toBeNull();
  });

  it('spawns next occurrence when completing a recurring task', async () => {
    const recurring = await repo.create({
      title: 'Daily Standup Notes',
      recurrenceRule: 'daily',
      scheduledDate: '2026-12-15',
      dueDate: '2026-12-15',
    });

    const { completedTask, nextOccurrence } = await repo.completeTask(
      recurring.id
    );
    expect(completedTask.status).toBe('completed');
    expect(nextOccurrence).not.toBeNull();
    expect(nextOccurrence?.status).toBe('todo');
    expect(nextOccurrence?.scheduledDate).toBe('2026-12-16');
    expect(nextOccurrence?.dueDate).toBe('2026-12-16');
  });

  it('manages subtasks and cascades delete with parent task', async () => {
    const task = await repo.create({ title: 'Parent Task' });
    const sub1 = await repo.addSubtask({ taskId: task.id, title: 'Step 1' });
    const sub2 = await repo.addSubtask({ taskId: task.id, title: 'Step 2' });

    const toggled = await repo.toggleSubtask(sub1.id);
    expect(toggled.isCompleted).toBe(true);
    expect(toggled.completedAt).toBeTruthy();

    const loaded = await repo.getById(task.id);
    expect(loaded?.subtasks).toHaveLength(2);
    expect(loaded?.subtasks[0].isCompleted).toBe(true);

    await repo.deleteSubtask(sub2.id);
    const afterSubDelete = await repo.getById(task.id);
    expect(afterSubDelete?.subtasks).toHaveLength(1);

    await repo.delete(task.id);
    expect(await repo.getById(task.id)).toBeNull();
  });

  it('seeds starter tasks once on empty DB and does not re-seed after deletion', async () => {
    const first = await seedStarterTasksIfNeeded(adapter!);
    expect(first).toBe(true);

    const seeded = await repo.list();
    expect(seeded).toHaveLength(6);
    expect(seeded.some((t) => t.status === 'completed')).toBe(true);

    // Delete all tasks and verify seed does not recreate them
    for (const t of seeded) {
      await repo.delete(t.id);
    }
    const second = await seedStarterTasksIfNeeded(adapter!);
    expect(second).toBe(false);
    expect(await repo.list()).toHaveLength(0);
  });
});
