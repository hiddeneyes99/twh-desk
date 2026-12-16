import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createDatabaseAdapter,
  MigrationRunner,
  NoteRepository,
  ProjectRepository,
  TaskRepository,
  type DatabaseAdapter,
} from '../../src/main/db';
import { seedStarterNotesIfNeeded } from '../../src/main/db/seed/seed-notes';

const WORKER_SCRIPT = path.resolve(
  __dirname,
  '../../dist-electron/main/db/sqlite/sqlite-worker.js'
);

describe('NoteRepository & 006_notes Migration', () => {
  let tempDir: string;
  let adapter: DatabaseAdapter | null = null;
  let noteRepo: NoteRepository;
  let projectRepo: ProjectRepository;
  let taskRepo: TaskRepository;

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'twh-desk-notes-test-'));
    const dbPath = path.join(tempDir, 'Database', 'twh-desk.db');
    adapter = createDatabaseAdapter(
      { dialect: 'sqlite', filePath: dbPath },
      { sqliteWorkerPath: WORKER_SCRIPT }
    );
    await adapter.initialize();
    await new MigrationRunner(adapter).run();
    noteRepo = new NoteRepository(adapter);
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

  it('creates nested folders and notes with pin/favorite and tags', async () => {
    const parent = await noteRepo.createFolder({ name: 'Engineering' });
    const child = await noteRepo.createFolder({
      name: 'Specs',
      parentId: parent.id,
    });

    const note = await noteRepo.create({
      title: 'Architecture Notes',
      content: '# Heading\n\n```ts\nconsole.log("ok");\n```',
      folderId: child.id,
      tags: ['arch', 'sqlite'],
      isPinned: true,
      isFavorite: true,
    });

    expect(note.folderId).toBe(child.id);
    expect(note.isPinned).toBe(true);
    expect(note.isFavorite).toBe(true);
    expect(note.tags).toEqual(['arch', 'sqlite']);

    const updated = await noteRepo.update(note.id, {
      title: 'Updated Spec',
      isPinned: false,
    });
    expect(updated.title).toBe('Updated Spec');
    expect(updated.isPinned).toBe(false);
  });

  it('links notes to projects and tasks without duplicating records', async () => {
    const project = await projectRepo.create({ name: 'TWH OSINT V2' });
    const task = await taskRepo.create({
      title: 'Fix rate limiting',
      projectId: project.id,
    });

    const note = await noteRepo.create({
      title: 'Rate Limit Notes',
      projectId: project.id,
      taskId: task.id,
    });

    expect(note.projectId).toBe(project.id);
    expect(note.taskId).toBe(task.id);

    // Deleting project nullifies projectId instead of deleting the note
    await projectRepo.delete(project.id);
    const reloaded = await noteRepo.getById(note.id);
    expect(reloaded).not.toBeNull();
    expect(reloaded?.projectId).toBeNull();
  });

  it('manages note attachments and cascades delete with note', async () => {
    const note = await noteRepo.create({ title: 'Attachments Test' });
    const att = await noteRepo.addAttachment({
      noteId: note.id,
      title: 'diagram.png',
      filePath: 'D:\\TWH\\Notes Assets\\diagram.png',
      mimeType: '.png',
      sizeBytes: 2048,
    });
    expect(att.title).toBe('diagram.png');

    const loaded = await noteRepo.getById(note.id);
    expect(loaded?.attachments).toHaveLength(1);

    await noteRepo.delete(note.id);
    expect(await noteRepo.getById(note.id)).toBeNull();
  });

  it('seeds starter folders and notes idempotently', async () => {
    const first = await seedStarterNotesIfNeeded(adapter!);
    const second = await seedStarterNotesIfNeeded(adapter!);
    expect(first).toBe(true);
    expect(second).toBe(false);

    const list = await noteRepo.list();
    expect(list.length).toBeGreaterThanOrEqual(3);
  });
});
