import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createDatabaseAdapter,
  ExplorerRepository,
  MigrationRunner,
  ProjectRepository,
  type DatabaseAdapter,
} from '../../src/main/db';

const WORKER_SCRIPT = path.resolve(
  __dirname,
  '../../dist-electron/main/db/sqlite/sqlite-worker.js'
);

describe('ExplorerRepository & 007_explorer Migration', () => {
  let tempDir: string;
  let adapter: DatabaseAdapter | null = null;
  let repo: ExplorerRepository;
  let projectRepo: ProjectRepository;

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'twh-desk-explorer-test-')
    );
    const dbPath = path.join(tempDir, 'Database', 'twh-desk.db');
    adapter = createDatabaseAdapter(
      { dialect: 'sqlite', filePath: dbPath },
      { sqliteWorkerPath: WORKER_SCRIPT }
    );
    await adapter.initialize();
    await new MigrationRunner(adapter).run();
    repo = new ExplorerRepository(adapter);
    projectRepo = new ProjectRepository(adapter);
  });

  afterEach(async () => {
    if (adapter) {
      await adapter.close();
      adapter = null;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('creates nested folders and manages copied vs linked files', async () => {
    const proj = await projectRepo.create({ name: 'YouTube Video 01' });
    const folder = await repo.createFolder({
      name: 'Raw Footage',
      projectId: proj.id,
    });
    expect(folder.projectId).toBe(proj.id);

    const linkedVideo = await repo.addFile({
      folderId: folder.id,
      projectId: proj.id,
      name: 'intro_4k.mp4',
      filePath: 'D:\\Videos\\intro_4k.mp4',
      storageMode: 'linked',
      extension: '.mp4',
      sizeBytes: 104857600,
    });
    expect(linkedVideo.storageMode).toBe('linked');

    const copiedScript = await repo.addFile({
      folderId: folder.id,
      projectId: proj.id,
      name: 'script.md',
      filePath: path.join(tempDir, 'script.md'),
      storageMode: 'copied',
      extension: '.md',
      sizeBytes: 1024,
    });
    expect(copiedScript.storageMode).toBe('copied');

    const snap = await repo.list();
    expect(snap.folders).toHaveLength(1);
    expect(snap.files).toHaveLength(2);

    const moved = await repo.updateFile(copiedScript.id, {
      folderId: null,
      name: 'final_script.md',
    });
    expect(moved.folderId).toBeNull();
    expect(moved.name).toBe('final_script.md');

    await repo.deleteFile(linkedVideo.id);
    const afterDel = await repo.list();
    expect(afterDel.files).toHaveLength(1);
  });
});
