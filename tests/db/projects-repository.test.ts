import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createDatabaseAdapter,
  MigrationRunner,
  ProjectRepository,
  TaskRepository,
  type DatabaseAdapter,
} from '../../src/main/db';
import { seedStarterProjectsIfNeeded } from '../../src/main/db/seed/seed-projects';
import { ensureProjectsSchema } from '../../src/main/db/migrations/ensure-projects-schema';

const WORKER_SCRIPT = path.resolve(
  __dirname,
  '../../dist-electron/main/db/sqlite/sqlite-worker.js'
);

describe('ProjectRepository & 004_projects Migration', () => {
  let tempDir: string;
  let adapter: DatabaseAdapter | null = null;
  let projectRepo: ProjectRepository;
  let taskRepo: TaskRepository;

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'twh-desk-projects-test-'));
    const dbPath = path.join(tempDir, 'Database', 'twh-desk.db');
    adapter = createDatabaseAdapter(
      { dialect: 'sqlite', filePath: dbPath },
      { sqliteWorkerPath: WORKER_SCRIPT }
    );
    await adapter.initialize();
    await new MigrationRunner(adapter).run();
    await ensureProjectsSchema(adapter);
    projectRepo = new ProjectRepository(adapter);
    taskRepo = new TaskRepository(adapter);
  });

  afterEach(async () => {
    if (adapter) {
      await adapter.close();
      adapter = null;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('creates, updates, and lists projects with custom icon and cover', async () => {
    const created = await projectRepo.create({
      name: 'TWH OSINT V2',
      description: 'Intelligence pipeline',
      status: 'active',
      priority: 'high',
      startDate: '2026-12-01',
      targetDate: '2026-12-30',
      iconType: 'emoji',
      iconValue: '🛰️',
      coverImage: 'preset:ocean-pulse',
    });

    expect(created.name).toBe('TWH OSINT V2');
    expect(created.iconType).toBe('emoji');
    expect(created.iconValue).toBe('🛰️');

    const updated = await projectRepo.update(created.id, {
      status: 'completed',
      priority: 'urgent',
    });
    expect(updated.status).toBe('completed');
    expect(updated.priority).toBe('urgent');

    const all = await projectRepo.list();
    expect(all.some((p) => p.id === created.id)).toBe(true);
  });

  it('manages milestones and resources for a project', async () => {
    const project = await projectRepo.create({ name: 'Milestone Test' });
    const ms = await projectRepo.addMilestone({
      projectId: project.id,
      title: 'Beta Release',
      targetDate: '2026-12-28',
    });
    expect(ms.isCompleted).toBe(false);

    const toggled = await projectRepo.toggleMilestone(ms.id);
    expect(toggled.isCompleted).toBe(true);
    expect(toggled.completedAt).not.toBeNull();

    const res = await projectRepo.addResource({
      projectId: project.id,
      title: 'Architecture Doc',
      resourceType: 'url',
      pathOrUrl: 'https://example.com/arch',
    });
    expect(res.title).toBe('Architecture Doc');

    const reloaded = await projectRepo.getById(project.id);
    expect(reloaded?.milestones).toHaveLength(1);
    expect(reloaded?.resources).toHaveLength(1);

    await projectRepo.deleteResource(res.id);
    await projectRepo.deleteMilestone(ms.id);
    const afterDelete = await projectRepo.getById(project.id);
    expect(afterDelete?.milestones).toHaveLength(0);
    expect(afterDelete?.resources).toHaveLength(0);
  });

  it('nullifies linked task projectId when project is deleted (single source of truth)', async () => {
    const project = await projectRepo.create({ name: 'Delete Safety' });
    const task = await taskRepo.create({
      title: 'Linked task',
      projectId: project.id,
    });
    expect(task.projectId).toBe(project.id);

    const deleted = await projectRepo.delete(project.id);
    expect(deleted).toBe(true);

    const reloadedTask = await taskRepo.getById(task.id);
    expect(reloadedTask).not.toBeNull();
    expect(reloadedTask?.projectId).toBeNull();
  });

  it('seeds starter projects idempotently', async () => {
    const first = await seedStarterProjectsIfNeeded(adapter!);
    const second = await seedStarterProjectsIfNeeded(adapter!);
    expect(first).toBe(true);
    expect(second).toBe(false);

    const list = await projectRepo.list();
    expect(list.length).toBeGreaterThanOrEqual(3);
  });

  it('repairs legacy projects table missing cover_image and icon columns', async () => {
    await adapter!.exec('DROP TABLE project_resources;');
    await adapter!.exec('DROP TABLE project_milestones;');
    await adapter!.exec('DROP TABLE projects;');
    await adapter!.exec(`
      CREATE TABLE projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL
      );
    `);

    await ensureProjectsSchema(adapter!);
    const created = await projectRepo.create({
      name: 'Legacy Upgraded',
      coverImage: 'preset:ocean-pulse',
    });
    expect(created.coverImage).toBe('preset:ocean-pulse');
  });
});
