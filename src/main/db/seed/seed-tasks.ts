import { MetadataRepository, TaskRepository, type DatabaseAdapter } from '../index';

const SEED_KEY = 'seed.tasks.v1';

function offsetIsoDate(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function seedStarterTasksIfNeeded(
  adapter: DatabaseAdapter
): Promise<boolean> {
  const metaRepo = new MetadataRepository(adapter);
  const alreadySeeded = await metaRepo.get(SEED_KEY);
  if (alreadySeeded) {
    return false;
  }

  const countRow = await adapter.queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM tasks;'
  );
  if (Number(countRow?.cnt ?? 0) > 0) {
    await metaRepo.set(SEED_KEY, 'skipped-existing');
    return false;
  }

  const taskRepo = new TaskRepository(adapter);
  const today = offsetIsoDate(0);
  const tomorrow = offsetIsoDate(1);
  const in3Days = offsetIsoDate(3);
  const in5Days = offsetIsoDate(5);

  const planning = await taskRepo.create({
    title: 'Complete TWH 4.0 architecture & milestone plan',
    description:
      'Review Phase 4 Projects workspace schema and finalize milestone tracking rules.',
    status: 'in_progress',
    priority: 'high',
    category: 'Engineering',
    scheduledDate: today,
    dueDate: tomorrow,
    estimatedMinutes: 90,
    actualMinutes: 35,
    tags: ['twh-4.0', 'architecture'],
  });
  await taskRepo.addSubtask({
    taskId: planning.id,
    title: 'Verify SQLite single-source-of-truth links',
  });
  const sub2 = await taskRepo.addSubtask({
    taskId: planning.id,
    title: 'Review Stitch Task Management layout',
  });
  await taskRepo.toggleSubtask(sub2.id);

  const osint = await taskRepo.create({
    title: 'Improve domain lookup & rate-limit handling',
    description:
      'Add exponential backoff and local caching for OSINT domain queries.',
    status: 'todo',
    priority: 'high',
    category: 'TWH OSINT',
    scheduledDate: today,
    dueDate: in3Days,
    estimatedMinutes: 60,
    tags: ['osint', 'api'],
  });
  await taskRepo.addSubtask({
    taskId: osint.id,
    title: 'Benchmark lookup latency on moderate hardware',
  });

  await taskRepo.create({
    title: 'Daily focus review & inbox triage',
    description: 'Review today priorities and clear quick-capture notes.',
    status: 'todo',
    priority: 'medium',
    category: 'Routine',
    scheduledDate: today,
    dueDate: today,
    estimatedMinutes: 15,
    recurrenceRule: 'daily',
    tags: ['daily', 'focus'],
  });

  await taskRepo.create({
    title: 'Prepare open-source GitHub release checklist',
    description: 'Verify LICENSE, CONTRIBUTING.md, and clean secret scan.',
    status: 'blocked',
    priority: 'medium',
    category: 'Release',
    scheduledDate: tomorrow,
    dueDate: in5Days,
    estimatedMinutes: 45,
    tags: ['github', 'open-source'],
  });

  await taskRepo.create({
    title: 'Design File Explorer Project Folder icons',
    description: 'Align folder preview states with Stitch Dark/Light tokens.',
    status: 'todo',
    priority: 'low',
    category: 'Design',
    scheduledDate: in3Days,
    dueDate: in5Days,
    estimatedMinutes: 30,
    tags: ['ui', 'explorer'],
  });

  await taskRepo.create({
    title: 'Sync local SQLite WAL schema & foreign keys',
    description: 'Verified off-thread worker execution and migration 002_tasks.',
    status: 'completed',
    priority: 'high',
    category: 'Engineering',
    scheduledDate: today,
    dueDate: today,
    estimatedMinutes: 40,
    actualMinutes: 40,
    tags: ['sqlite', 'verified'],
  });

  await metaRepo.set(SEED_KEY, 'seeded');
  return true;
}
