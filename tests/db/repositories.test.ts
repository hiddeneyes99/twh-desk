import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CalendarRepository,
  createDatabaseAdapter,
  EntityLinkRepository,
  FileRepository,
  MigrationRunner,
  NoteRepository,
  ProjectRepository,
  SettingsRepository,
  TaskRepository,
  WorkspaceToolsRepository,
  buildAssetUrl,
  type DatabaseAdapter,
} from '../../src/main/db';
import { DEFAULT_SETTINGS } from '../../src/shared/settings';

const WORKER_SCRIPT = path.resolve(
  __dirname,
  '../../dist-electron/main/db/sqlite/sqlite-worker.js'
);

describe('Workspace Repositories Integration', () => {
  let tempDir: string;
  let adapter: DatabaseAdapter | null = null;
  let projects: ProjectRepository;
  let tasks: TaskRepository;
  let links: EntityLinkRepository;
  let notes: NoteRepository;
  let files: FileRepository;
  let calendar: CalendarRepository;
  let settings: SettingsRepository;
  let workspaceTools: WorkspaceToolsRepository;

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'twh-desk-repos-test-'));
    const dbPath = path.join(tempDir, 'Database', 'twh-desk.db');
    adapter = createDatabaseAdapter(
      { dialect: 'sqlite', filePath: dbPath },
      { sqliteWorkerPath: WORKER_SCRIPT }
    );
    await adapter.initialize();
    await new MigrationRunner(adapter).run();

    projects = new ProjectRepository(adapter);
    tasks = new TaskRepository(adapter);
    links = new EntityLinkRepository(adapter);
    notes = new NoteRepository(adapter);
    files = new FileRepository(adapter);
    calendar = new CalendarRepository(adapter);
    settings = new SettingsRepository(adapter);
    workspaceTools = new WorkspaceToolsRepository(adapter);
  });

  afterEach(async () => {
    if (adapter) {
      await adapter.close();
      adapter = null;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('ProjectRepository (Projects & Milestones)', () => {
    it('supports project CRUD, validation, and tasks/milestones/manual progress modes', async () => {
      await expect(projects.create({ name: '   ' })).rejects.toThrow(/required/i);
      await expect(
        projects.create({ name: 'Bad Progress', manualProgress: 120 })
      ).rejects.toThrow(/between 0 and 100/i);

      const proj = await projects.create({
        name: 'TWH Desk v1',
        description: 'Desktop productivity suite',
        priority: 'high',
        progressMode: 'tasks',
      });
      expect(proj.status).toBe('active');
      expect(proj.progressPercent).toBe(0);

      const t1 = await tasks.create({ title: 'Task 1', projectId: proj.id });
      await tasks.create({ title: 'Task 2', projectId: proj.id });
      await tasks.completeTask(t1.id);

      const taskModeProj = await projects.getById(proj.id);
      expect(taskModeProj?.totalTasks).toBe(2);
      expect(taskModeProj?.completedTasks).toBe(1);
      expect(taskModeProj?.progressPercent).toBe(50);

      const m1 = await projects.createMilestone({
        projectId: proj.id,
        title: 'Alpha',
        targetDate: '2026-12-20',
      });
      const m2 = await projects.createMilestone({
        projectId: proj.id,
        title: 'Beta',
        targetDate: '2026-12-28',
      });
      await projects.updateMilestone(m1.id, { status: 'completed' });

      const milestoneModeProj = await projects.update(proj.id, {
        progressMode: 'milestones',
      });
      expect(milestoneModeProj.totalMilestones).toBe(2);
      expect(milestoneModeProj.completedMilestones).toBe(1);
      expect(milestoneModeProj.progressPercent).toBe(50);

      const manualModeProj = await projects.update(proj.id, {
        progressMode: 'manual',
        manualProgress: 85,
        status: 'archived',
      });
      expect(manualModeProj.progressPercent).toBe(85);
      expect(manualModeProj.archivedAt).toBeTruthy();

      expect(await projects.deleteMilestone(m2.id)).toBe(true);
      expect((await projects.getById(proj.id))?.milestones).toHaveLength(1);
    });

    it('unlinks tasks and calendar events cleanly when a project is deleted', async () => {
      const proj = await projects.create({ name: 'Disposable Project' });
      const task = await tasks.create({ title: 'Linked Task', projectId: proj.id });
      const ev = await calendar.createEvent({
        title: 'Project Kickoff',
        startAt: '2026-12-18T09:00:00',
        endAt: '2026-12-18T10:00:00',
        projectId: proj.id,
      });

      expect(await projects.delete(proj.id)).toBe(true);
      expect(await projects.getById(proj.id)).toBeNull();
      expect((await tasks.getById(task.id))?.projectId).toBeNull();
      expect((await calendar.getEventById(ev.id))?.projectId).toBeNull();
    });
  });

  describe('EntityLinkRepository', () => {
    it('creates, deduplicates, hydrates titles, and deletes entity links', async () => {
      const proj = await projects.create({ name: 'Core Platform' });
      const note = await notes.create({ title: 'Architecture Spec' });
      const file = await files.create({
        displayName: 'diagram.png',
        storagePath: 'Attachments/diagram.png',
      });

      await expect(
        links.create({
          sourceType: 'project',
          sourceId: proj.id,
          targetType: 'project',
          targetId: proj.id,
        })
      ).rejects.toThrow(/itself/i);

      await expect(
        links.create({
          sourceType: 'invalid' as never,
          sourceId: 'a',
          targetType: 'note',
          targetId: note.id,
        })
      ).rejects.toThrow(/unsupported entity type/i);

      const noteLink = await links.create({
        sourceType: 'project',
        sourceId: proj.id,
        targetType: 'note',
        targetId: note.id,
        linkRole: 'reference',
      });
      const dupLink = await links.create({
        sourceType: 'project',
        sourceId: proj.id,
        targetType: 'note',
        targetId: note.id,
        linkRole: 'reference',
      });
      expect(dupLink.id).toBe(noteLink.id);
      expect(noteLink.sourceTitle).toBe('Core Platform');
      expect(noteLink.targetTitle).toBe('Architecture Spec');

      await links.create({
        sourceType: 'project',
        sourceId: proj.id,
        targetType: 'file',
        targetId: file.id,
        linkRole: 'attachment',
      });

      const projLinks = await links.listFor('project', proj.id);
      expect(projLinks).toHaveLength(2);

      const refreshedProj = await projects.getById(proj.id);
      expect(refreshedProj?.linkedNotesCount).toBe(1);
      expect(refreshedProj?.linkedFilesCount).toBe(1);

      expect(await links.deleteForEntity('note', note.id)).toBe(1);
      expect(await links.listFor('project', proj.id)).toHaveLength(1);
      expect(await links.delete(projLinks[0].id)).toBe(true);
    });
  });

  describe('NoteRepository (Folders, Notes, FTS5 Search, Tags, Templates)', () => {
    it('manages folders, note CRUD, tags, pinned/favorite filtering, and templates', async () => {
      const notesFolder = await notes.createFolder({ name: 'Specs', kind: 'notes' });
      const wsFolder = await notes.createFolder({ name: 'Workspace Root', kind: 'workspace' });
      const renamed = await notes.renameFolder(notesFolder.id, 'Technical Specs');
      expect(renamed.name).toBe('Technical Specs');

      expect(await notes.listFolders('notes')).toHaveLength(1);
      expect(await notes.listFolders('workspace')).toHaveLength(1);
      expect(wsFolder.kind).toBe('workspace');

      const templates = await notes.listTemplates();
      expect(templates.length).toBeGreaterThanOrEqual(4);
      expect(templates.every((t) => t.isBuiltin)).toBe(true);

      const customTpl = await notes.createTemplate({
        name: 'Sprint Retro',
        description: 'Weekly retro template',
        contentMarkdown: '# Sprint Retro\n\n- Went well\n',
      });
      expect(customTpl.isBuiltin).toBe(false);

      const n1 = await notes.create({
        folderId: notesFolder.id,
        title: 'SQLite WAL Tuning',
        contentMarkdown: 'Configure pragma synchronous normal and FTS5 index.',
        isPinned: true,
        isFavorite: true,
        tags: ['SQLite', 'sqlite', 'Performance'],
      });
      const n2 = await notes.create({
        title: 'Unfiled Note',
        contentMarkdown: 'Plain scratch note',
        tags: ['draft'],
      });

      expect(n1.tags).toEqual(['Performance', 'SQLite']);
      expect(await notes.list({ isPinned: true })).toHaveLength(1);
      expect(await notes.list({ isFavorite: true })).toHaveLength(1);
      expect(await notes.list({ tag: 'performance' })).toHaveLength(1);
      expect(await notes.list({ folderId: null })).toEqual([
        expect.objectContaining({ id: n2.id }),
      ]);

      expect(await notes.deleteFolder(notesFolder.id)).toBe(true);
      const orphaned = await notes.getById(n1.id);
      expect(orphaned?.folderId).toBeNull();
    });

    it('indexes notes in FTS5, handles punctuation queries, updates index, and cleans up on delete', async () => {
      const note = await notes.create({
        title: 'IPC Bridge TWH-101',
        contentMarkdown: 'Details for C++ native addon avoidance and Electron preload.',
      });

      const ftsHits = await notes.search('Electron');
      expect(ftsHits.map((h) => h.noteId)).toEqual([note.id]);

      const punctHits = await notes.search('TWH-101');
      expect(punctHits.map((h) => h.noteId)).toEqual([note.id]);

      const cppHits = await notes.search('C++');
      expect(cppHits.map((h) => h.noteId)).toEqual([note.id]);

      await notes.update(note.id, {
        title: 'IPC Bridge TWH-202',
        contentMarkdown: 'Updated content mentioning TipTap editor.',
      });
      expect(await notes.search('Electron')).toHaveLength(0);
      expect((await notes.search('TipTap')).map((h) => h.noteId)).toEqual([note.id]);

      expect(await notes.delete(note.id)).toBe(true);
      expect(await notes.search('TipTap')).toHaveLength(0);
    });
  });

  describe('FileRepository (Files & Explorer Views)', () => {
    it('supports file CRUD, asset URL building, and virtual Explorer roots/folders', async () => {
      expect(buildAssetUrl('\\Notes Assets\\image one.png')).toBe(
        'twh-asset://local/Notes%20Assets/image%20one.png'
      );

      const proj = await projects.create({ name: 'Explorer Project' });
      const folder = await notes.createFolder({ name: 'Design Docs', kind: 'files' });
      const wsFolder = await notes.createFolder({ name: 'Scratch', kind: 'workspace' });
      const pinnedNote = await notes.create({
        title: 'Pinned Guide',
        isPinned: true,
        isFavorite: true,
      });

      const file = await files.create({
        folderId: folder.id,
        displayName: 'wireframe.png',
        storagePath: 'Attachments\\wireframe.png',
        mimeType: 'image/png',
        sizeBytes: 2048,
      });
      expect(file.assetUrl).toBe('twh-asset://local/Attachments/wireframe.png');
      expect(await files.countByStoragePath('Attachments/wireframe.png')).toBe(1);

      await links.create({
        sourceType: 'project',
        sourceId: proj.id,
        targetType: 'file',
        targetId: file.id,
      });

      const renamed = await files.rename(file.id, 'wireframe-v2.png');
      expect(renamed.displayName).toBe('wireframe-v2.png');

      const rootEntries = await files.listExplorerEntries('root');
      expect(rootEntries.filter((e) => e.kind === 'virtual_root')).toHaveLength(4);
      expect(rootEntries.some((e) => e.kind === 'folder' && e.id === wsFolder.id)).toBe(true);

      const attachmentsEntries = await files.listExplorerEntries('attachments');
      expect(attachmentsEntries.some((e) => e.kind === 'folder' && e.id === folder.id)).toBe(true);

      const folderEntries = await files.listExplorerEntries(`folder:${folder.id}`);
      expect(folderEntries.map((e) => e.id)).toEqual([file.id]);

      const notesEntries = await files.listExplorerEntries('notes');
      expect(notesEntries.find((e) => e.id === pinnedNote.id)?.subtitle).toContain('Favorite');

      const projectEntries = await files.listExplorerEntries(`project:${proj.id}`);
      expect(projectEntries.some((e) => e.kind === 'file' && e.id === file.id)).toBe(true);

      const moved = await files.move(file.id, null);
      expect(moved.folderId).toBeNull();
      expect(await files.delete(file.id)).toBe(true);
      expect(await files.getById(file.id)).toBeNull();
    });
  });

  describe('CalendarRepository (Events, Unified View & Daily Stats)', () => {
    it('validates events and merges events, recurrences, tasks, and milestones in listUnified', async () => {
      await expect(
        calendar.createEvent({
          title: 'Invalid',
          startAt: '2026-12-15T12:00:00',
          endAt: '2026-12-15T10:00:00',
        })
      ).rejects.toThrow(/earlier than start time/i);

      const proj = await projects.create({ name: 'Launch' });
      await projects.createMilestone({
        projectId: proj.id,
        title: 'Release Cut',
        targetDate: '2026-12-16',
      });

      const task = await tasks.create({
        title: 'Write Release Notes',
        projectId: proj.id,
        scheduledDate: '2026-12-15',
        dueDate: '2026-12-16',
      });
      await tasks.completeTask(task.id);
      await workspaceTools.createTimeEntry({
        taskId: task.id,
        label: 'Focus Block',
        startedAt: '2026-12-15T09:00:00Z',
        durationMinutes: 25,
        isFocusSession: true,
      });

      const standup = await calendar.createEvent({
        title: 'Daily Standup',
        startAt: '2026-12-15T09:30:00',
        endAt: '2026-12-15T09:45:00',
        recurrenceRule: 'daily',
      });

      const unified = await calendar.listUnified({
        startAt: '2026-12-15',
        endAt: '2026-12-16',
      });

      expect(unified.filter((i) => i.kind === 'event' && i.entityId === standup.id)).toHaveLength(2);
      expect(unified.some((i) => i.kind === 'scheduled_task' && i.entityId === task.id)).toBe(true);
      expect(unified.some((i) => i.kind === 'due_task' && i.entityId === task.id)).toBe(true);
      expect(unified.some((i) => i.kind === 'milestone')).toBe(true);

      const stats = await calendar.getDailyCompletionStats('2026-12-15');
      expect(stats.completedTasks).toBe(1);
      expect(stats.totalScheduledOrDue).toBe(1);
      expect(stats.focusMinutes).toBe(25);

      const updated = await calendar.updateEvent(standup.id, { title: 'Team Sync' });
      expect(updated.title).toBe('Team Sync');
      expect(await calendar.deleteEvent(standup.id)).toBe(true);
    });
  });

  describe('SettingsRepository', () => {
    it('returns defaults, persists/clamps section updates, enforces telemetry off, and resets cleanly', async () => {
      const initial = await settings.getAll();
      expect(initial).toEqual(DEFAULT_SETTINGS);

      await settings.updateSection('appearance', {
        theme: 'light',
        sidebarCollapsed: true,
      });
      await settings.updateSection('widgets', {
        defaultOpacity: 0.05,
        metricsPollingIntervalMs: 100,
      });
      await settings.updateSection('privacySecurity', {
        telemetryEnabled: true as never,
      });

      const persisted = await settings.getAll();
      expect(persisted.appearance.theme).toBe('light');
      expect(persisted.appearance.sidebarCollapsed).toBe(true);
      expect(persisted.widgets.defaultOpacity).toBe(0.2);
      expect(persisted.widgets.metricsPollingIntervalMs).toBe(500);
      expect(persisted.privacySecurity.telemetryEnabled).toBe(false);

      // Corrupt JSON falls back cleanly without throwing
      await adapter!.execute(
        "UPDATE settings SET value_json = '{bad json' WHERE key = 'appearance';"
      );
      expect((await settings.getSection('appearance')).theme).toBe('dark');

      const reset = await settings.resetAll();
      expect(reset).toEqual(DEFAULT_SETTINGS);
      expect(await settings.getAll()).toEqual(DEFAULT_SETTINGS);
    });
  });
});
