import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  ExplorerSnapshot,
  WorkspaceFileRecord,
  WorkspaceFolderRecord,
} from '../../../shared/explorer';
import type { NoteRecord } from '../../../shared/notes';
import type { ProjectRecord } from '../../../shared/projects';
import type { SubtaskRecord, TaskRecord } from '../../../shared/tasks';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';
import { ToastStack, type ToastItem } from '../common/ToastStack';
import { formatBytes } from '../notes/note-utils';
import { formatCompactDate, getTaskCode } from '../tasks/task-utils';
import { ExplorerItemIcon } from './ExplorerItemIcon';
import {
  ExplorerPreviewPane,
  type SelectedExplorerEntry,
} from './ExplorerPreviewPane';

interface FileExplorerPageProps {
  searchQuery: string;
  onOpenProject: (projectId: string) => void;
  onOpenTask: (taskId: string) => void;
  onOpenNote: (noteId: string) => void;
}

type ExplorerLocation =
  | { kind: 'root' }
  | { kind: 'projects-root' }
  | { kind: 'project'; projectId: string }
  | { kind: 'task'; taskId: string; projectId: string | null }
  | { kind: 'folder'; folderId: string };

type ExplorerViewMode = 'grid' | 'list' | 'details';

interface UnifiedRow {
  key: string;
  kind:
    | 'projects-root'
    | 'project'
    | 'folder'
    | 'task'
    | 'subtask'
    | 'note'
    | 'file';
  name: string;
  subtitle: string;
  typeLabel: string;
  modifiedAt: string;
  sizeLabel: string;
  extension?: string;
  isCompleted?: boolean;
  project?: ProjectRecord;
  folder?: WorkspaceFolderRecord;
  task?: TaskRecord;
  subtask?: SubtaskRecord;
  note?: NoteRecord;
  file?: WorkspaceFileRecord;
}

function formatDateShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function FileExplorerPage({
  searchQuery,
  onOpenProject,
  onOpenTask,
  onOpenNote,
}: FileExplorerPageProps) {
  const [snapshot, setSnapshot] = useState<ExplorerSnapshot>({
    folders: [],
    files: [],
  });
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [history, setHistory] = useState<ExplorerLocation[]>([{ kind: 'root' }]);
  const [histIdx, setHistIdx] = useState(0);
  const location = history[histIdx] ?? { kind: 'root' };

  const [viewMode, setViewMode] = useState<ExplorerViewMode>('grid');
  const [localSearch, setLocalSearch] = useState('');
  const [previewOpen, setPreviewOpen] = useState(true);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedEntry, setSelectedEntry] =
    useState<SelectedExplorerEntry | null>(null);

  // Modals & Menus
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newTextOpen, setNewTextOpen] = useState(false);
  const [newTextName, setNewTextName] = useState('');
  const [newTextBody, setNewTextBody] = useState('');

  const [droppedPaths, setDroppedPaths] = useState<string[] | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const [renameState, setRenameState] = useState<{
    kind: 'folder' | 'file';
    id: string;
    name: string;
  } | null>(null);

  const [moveFileState, setMoveFileState] = useState<{
    file: WorkspaceFileRecord;
    targetFolderId: string;
    targetProjectId: string;
  } | null>(null);

  const [ctxMenu, setCtxMenu] = useState<{
    row: UnifiedRow;
    left: number;
    top: number;
  } | null>(null);

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback(
    (message: string, tone: ToastItem['tone'] = 'success') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  const loadAll = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) {
      setError('Explorer IPC bridge is unavailable.');
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const [snap, projList, taskList, noteList] = await Promise.all([
        api.listExplorer(),
        api.listProjects(),
        api.listTasks(),
        api.listNotes(),
      ]);
      setSnapshot(snap);
      setProjects(projList);
      setTasks(taskList);
      setNotes(noteList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load explorer.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const onDocClick = () => setCtxMenu(null);
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCtxMenu(null);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const navigateTo = useCallback((nextLoc: ExplorerLocation) => {
    setSelectedKey(null);
    setSelectedEntry(null);
    setHistory((prev) => {
      const sliced = prev.slice(0, histIdx + 1);
      return [...sliced, nextLoc];
    });
    setHistIdx((i) => i + 1);
  }, [histIdx]);

  const goBack = () => {
    if (histIdx > 0) {
      setHistIdx((i) => i - 1);
      setSelectedKey(null);
      setSelectedEntry(null);
    }
  };

  const goForward = () => {
    if (histIdx < history.length - 1) {
      setHistIdx((i) => i + 1);
      setSelectedKey(null);
      setSelectedEntry(null);
    }
  };

  const goUp = () => {
    if (location.kind === 'root') return;
    if (location.kind === 'projects-root') {
      navigateTo({ kind: 'root' });
      return;
    }
    if (location.kind === 'project') {
      navigateTo({ kind: 'projects-root' });
      return;
    }
    if (location.kind === 'task') {
      if (location.projectId) {
        navigateTo({ kind: 'project', projectId: location.projectId });
      } else {
        navigateTo({ kind: 'root' });
      }
      return;
    }
    if (location.kind === 'folder') {
      const folder = snapshot.folders.find((f) => f.id === location.folderId);
      if (folder?.parentId) {
        navigateTo({ kind: 'folder', folderId: folder.parentId });
      } else if (folder?.projectId) {
        navigateTo({ kind: 'project', projectId: folder.projectId });
      } else {
        navigateTo({ kind: 'root' });
      }
    }
  };

  // Current context folderId & projectId for creating/importing items
  const currentContextIds = useMemo(() => {
    if (location.kind === 'project') {
      return { folderId: null, projectId: location.projectId };
    }
    if (location.kind === 'folder') {
      const f = snapshot.folders.find((x) => x.id === location.folderId);
      return { folderId: location.folderId, projectId: f?.projectId ?? null };
    }
    return { folderId: null, projectId: null };
  }, [location, snapshot.folders]);

  const handleImportFiles = async (mode: 'copy' | 'link', paths?: string[]) => {
    const added = await window.twhDesk?.importWorkspaceFiles({
      mode,
      folderId: currentContextIds.folderId,
      projectId: currentContextIds.projectId,
      filePaths: paths,
    });
    if (added && added.length > 0) {
      setSnapshot((prev) => ({
        ...prev,
        files: [...added, ...prev.files],
      }));
      pushToast(
        `${mode === 'link' ? 'Linked' : 'Copied'} ${added.length} ${
          added.length === 1 ? 'file' : 'files'
        }`
      );
    }
  };

  const handleCreateFolder = async (e: FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const created = await window.twhDesk?.createWorkspaceFolder({
      name: newFolderName.trim(),
      parentId: currentContextIds.folderId,
      projectId: currentContextIds.projectId,
    });
    if (created) {
      setSnapshot((prev) => ({
        ...prev,
        folders: [...prev.folders, created].sort((a, b) =>
          a.name.localeCompare(b.name)
        ),
      }));
      pushToast(`Created folder "${created.name}"`);
    }
    setNewFolderName('');
    setNewFolderOpen(false);
  };

  const handleCreateTextFile = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTextName.trim()) return;
    const created = await window.twhDesk?.createWorkspaceTextFile({
      name: newTextName.trim(),
      content: newTextBody,
      folderId: currentContextIds.folderId,
      projectId: currentContextIds.projectId,
    });
    if (created) {
      setSnapshot((prev) => ({
        ...prev,
        files: [created, ...prev.files],
      }));
      pushToast(`Created "${created.name}"`);
    }
    setNewTextName('');
    setNewTextBody('');
    setNewTextOpen(false);
  };

  const handleToggleSubtask = async (subtaskId: string) => {
    const updated = await window.twhDesk?.toggleSubtask(subtaskId);
    if (!updated) return;
    setTasks((prev) =>
      prev.map((t) =>
        t.id === updated.taskId
          ? {
              ...t,
              subtasks: t.subtasks.map((s) =>
                s.id === subtaskId ? updated : s
              ),
            }
          : t
      )
    );
    setSelectedEntry((prev) =>
      prev?.kind === 'task' && prev.task.id === updated.taskId
        ? {
            kind: 'task',
            task: {
              ...prev.task,
              subtasks: prev.task.subtasks.map((s) =>
                s.id === subtaskId ? updated : s
              ),
            },
          }
        : prev
    );
  };

  // Build Breadcrumbs
  const breadcrumbs = useMemo(() => {
    const crumbs: { label: string; loc: ExplorerLocation }[] = [
      { label: 'My Workspace', loc: { kind: 'root' } },
    ];
    if (location.kind === 'projects-root') {
      crumbs.push({ label: 'Projects', loc: { kind: 'projects-root' } });
    } else if (location.kind === 'project') {
      const p = projects.find((x) => x.id === location.projectId);
      crumbs.push({ label: 'Projects', loc: { kind: 'projects-root' } });
      crumbs.push({ label: p?.name ?? 'Project', loc: location });
    } else if (location.kind === 'task') {
      const t = tasks.find((x) => x.id === location.taskId);
      if (location.projectId) {
        const p = projects.find((x) => x.id === location.projectId);
        crumbs.push({ label: 'Projects', loc: { kind: 'projects-root' } });
        crumbs.push({
          label: p?.name ?? 'Project',
          loc: { kind: 'project', projectId: location.projectId },
        });
      }
      crumbs.push({ label: t?.title ?? 'Task', loc: location });
    } else if (location.kind === 'folder') {
      const chain: WorkspaceFolderRecord[] = [];
      let curr = snapshot.folders.find((f) => f.id === location.folderId);
      while (curr) {
        chain.unshift(curr);
        curr = curr.parentId
          ? snapshot.folders.find((f) => f.id === curr?.parentId)
          : undefined;
      }
      const rootProjId = chain[0]?.projectId;
      if (rootProjId) {
        const p = projects.find((x) => x.id === rootProjId);
        crumbs.push({ label: 'Projects', loc: { kind: 'projects-root' } });
        crumbs.push({
          label: p?.name ?? 'Project',
          loc: { kind: 'project', projectId: rootProjId },
        });
      }
      for (const f of chain) {
        crumbs.push({ label: f.name, loc: { kind: 'folder', folderId: f.id } });
      }
    }
    return crumbs;
  }, [location, projects, tasks, snapshot.folders]);

  // Build Unified Items for Current Location (Single Source of Truth)
  const rawRows = useMemo<UnifiedRow[]>(() => {
    const rows: UnifiedRow[] = [];

    if (location.kind === 'root') {
      rows.push({
        key: 'projects-root',
        kind: 'projects-root',
        name: 'Projects',
        subtitle: `${projects.length} live project folders`,
        typeLabel: 'Project Directory',
        modifiedAt: '',
        sizeLabel: `${projects.length} items`,
      });

      for (const f of snapshot.folders.filter(
        (x) => !x.parentId && !x.projectId
      )) {
        rows.push({
          key: `folder-${f.id}`,
          kind: 'folder',
          name: f.name,
          subtitle: 'Workspace Folder',
          typeLabel: 'Folder',
          modifiedAt: f.updatedAt,
          sizeLabel: '—',
          folder: f,
        });
      }

      for (const file of snapshot.files.filter(
        (x) => !x.folderId && !x.projectId
      )) {
        rows.push({
          key: `file-${file.id}`,
          kind: 'file',
          name: file.name,
          subtitle: file.storageMode === 'linked' ? 'Linked from PC' : 'Workspace File',
          typeLabel: file.extension ? `${file.extension.slice(1).toUpperCase()} File` : 'File',
          modifiedAt: file.updatedAt,
          sizeLabel: formatBytes(file.sizeBytes),
          extension: file.extension,
          file,
        });
      }
    } else if (location.kind === 'projects-root') {
      for (const p of projects) {
        const linkedTaskCount = tasks.filter((t) => t.projectId === p.id).length;
        const linkedNoteCount = notes.filter((n) => n.projectId === p.id).length;
        rows.push({
          key: `proj-${p.id}`,
          kind: 'project',
          name: p.name,
          subtitle: `${linkedTaskCount} tasks · ${linkedNoteCount} notes`,
          typeLabel: 'Project Folder',
          modifiedAt: p.updatedAt,
          sizeLabel: `${linkedTaskCount + linkedNoteCount} items`,
          project: p,
        });
      }
    } else if (location.kind === 'project') {
      const pid = location.projectId;
      for (const f of snapshot.folders.filter(
        (x) => x.projectId === pid && !x.parentId
      )) {
        rows.push({
          key: `folder-${f.id}`,
          kind: 'folder',
          name: f.name,
          subtitle: 'Project Subfolder',
          typeLabel: 'Folder',
          modifiedAt: f.updatedAt,
          sizeLabel: '—',
          folder: f,
        });
      }
      for (const t of tasks.filter((x) => x.projectId === pid)) {
        rows.push({
          key: `task-${t.id}`,
          kind: 'task',
          name: t.title,
          subtitle: `${getTaskCode(t)} · ${t.subtasks.length} subtasks`,
          typeLabel: 'Task',
          modifiedAt: t.updatedAt,
          sizeLabel: `${t.subtasks.filter((s) => s.isCompleted).length}/${t.subtasks.length} subs`,
          isCompleted: t.status === 'completed',
          task: t,
        });
      }
      for (const n of notes.filter((x) => x.projectId === pid)) {
        rows.push({
          key: `note-${n.id}`,
          kind: 'note',
          name: n.title,
          subtitle: 'Linked Note',
          typeLabel: 'Note',
          modifiedAt: n.updatedAt,
          sizeLabel: 'Markdown',
          note: n,
        });
      }
      for (const file of snapshot.files.filter(
        (x) => x.projectId === pid && !x.folderId
      )) {
        rows.push({
          key: `file-${file.id}`,
          kind: 'file',
          name: file.name,
          subtitle: file.storageMode === 'linked' ? 'Linked from PC' : 'Project File',
          typeLabel: file.extension ? `${file.extension.slice(1).toUpperCase()} File` : 'File',
          modifiedAt: file.updatedAt,
          sizeLabel: formatBytes(file.sizeBytes),
          extension: file.extension,
          file,
        });
      }
    } else if (location.kind === 'task') {
      const t = tasks.find((x) => x.id === location.taskId);
      if (t) {
        for (const sub of t.subtasks) {
          rows.push({
            key: `sub-${sub.id}`,
            kind: 'subtask',
            name: sub.title,
            subtitle: sub.dueDate ? `Due ${formatCompactDate(sub.dueDate)}` : 'Subtask',
            typeLabel: 'Subtask',
            modifiedAt: sub.updatedAt,
            sizeLabel: sub.isCompleted ? 'Done' : 'Active',
            isCompleted: sub.isCompleted,
            subtask: sub,
            task: t,
          });
        }
      }
    } else if (location.kind === 'folder') {
      const fid = location.folderId;
      for (const f of snapshot.folders.filter((x) => x.parentId === fid)) {
        rows.push({
          key: `folder-${f.id}`,
          kind: 'folder',
          name: f.name,
          subtitle: 'Subfolder',
          typeLabel: 'Folder',
          modifiedAt: f.updatedAt,
          sizeLabel: '—',
          folder: f,
        });
      }
      for (const file of snapshot.files.filter((x) => x.folderId === fid)) {
        rows.push({
          key: `file-${file.id}`,
          kind: 'file',
          name: file.name,
          subtitle: file.storageMode === 'linked' ? 'Linked from PC' : 'Workspace File',
          typeLabel: file.extension ? `${file.extension.slice(1).toUpperCase()} File` : 'File',
          modifiedAt: file.updatedAt,
          sizeLabel: formatBytes(file.sizeBytes),
          extension: file.extension,
          file,
        });
      }
    }

    return rows;
  }, [location, projects, tasks, notes, snapshot]);

  const combinedSearch = [searchQuery, localSearch]
    .filter(Boolean)
    .join(' ')
    .trim()
    .toLowerCase();

  const visibleRows = useMemo(() => {
    if (!combinedSearch) return rawRows;
    return rawRows.filter((r) =>
      `${r.name} ${r.subtitle} ${r.typeLabel}`
        .toLowerCase()
        .includes(combinedSearch)
    );
  }, [rawRows, combinedSearch]);

  const handleSelectRow = (row: UnifiedRow) => {
    setSelectedKey(row.key);
    if (row.kind === 'projects-root') {
      setSelectedEntry({ kind: 'projects-root', projectCount: projects.length });
    } else if (row.kind === 'project' && row.project) {
      setSelectedEntry({ kind: 'project', project: row.project });
    } else if (row.kind === 'folder' && row.folder) {
      setSelectedEntry({ kind: 'folder', folder: row.folder });
    } else if (row.kind === 'task' && row.task) {
      setSelectedEntry({ kind: 'task', task: row.task });
    } else if (row.kind === 'note' && row.note) {
      setSelectedEntry({ kind: 'note', note: row.note });
    } else if (row.kind === 'file' && row.file) {
      setSelectedEntry({ kind: 'file', file: row.file });
    }
  };

  const handleOpenRow = (row: UnifiedRow) => {
    if (row.kind === 'projects-root') {
      navigateTo({ kind: 'projects-root' });
    } else if (row.kind === 'project' && row.project) {
      navigateTo({ kind: 'project', projectId: row.project.id });
    } else if (row.kind === 'folder' && row.folder) {
      navigateTo({ kind: 'folder', folderId: row.folder.id });
    } else if (row.kind === 'task' && row.task) {
      onOpenTask(row.task.id);
    } else if (row.kind === 'subtask' && row.subtask) {
      void handleToggleSubtask(row.subtask.id);
    } else if (row.kind === 'note' && row.note) {
      onOpenNote(row.note.id);
    } else if (row.kind === 'file' && row.file) {
      void window.twhDesk?.openResourcePath(row.file.filePath);
    }
  };

  const folderMoveOptions: DropdownOption<string>[] = [
    { value: '', label: 'Root (No Folder)', icon: 'home' },
    ...snapshot.folders.map((f) => ({
      value: f.id,
      label: f.name,
      icon: 'folder',
    })),
  ];

  const projectMoveOptions: DropdownOption<string>[] = [
    { value: '', label: 'No Project', icon: 'folder_off' },
    ...projects.map((p) => ({
      value: p.id,
      label: p.name,
      icon: 'folder_special',
    })),
  ];

  return (
    <div
      id="page-file-explorer"
      className="col-span-12 flex-1 flex flex-col gap-4 animate-page-enter"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const files = Array.from(e.dataTransfer.files) as (File & {
          path?: string;
        })[];
        const paths = files
          .map((f) => f.path)
          .filter((p): p is string => Boolean(p));
        if (paths.length > 0) {
          setDroppedPaths(paths);
        }
      }}
    >
      {/* Top Header & Navigation Bar */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-headline text-headline-lg text-on-surface">
            File Explorer
          </h1>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container px-3 py-0.5 font-mono text-mono-sm text-secondary">
            <span className="h-1.5 w-1.5 rounded-full bg-secondary" />
            {projects.length} projects · {snapshot.folders.length} folders ·{' '}
            {snapshot.files.length} files
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setNewFolderName('');
              setNewFolderOpen(true);
            }}
            className="twh-btn twh-btn-secondary h-9 px-3"
          >
            <span className="material-symbols-outlined text-base text-secondary">
              create_new_folder
            </span>
            <span>New Folder</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setNewTextName('');
              setNewTextBody('');
              setNewTextOpen(true);
            }}
            className="twh-btn twh-btn-secondary h-9 px-3"
          >
            <span className="material-symbols-outlined text-base text-tertiary">
              note_add
            </span>
            <span>New Text / MD</span>
          </button>

          <button
            type="button"
            onClick={() => void handleImportFiles('copy')}
            className="twh-btn twh-btn-secondary h-9 px-3"
          >
            <span className="material-symbols-outlined text-base text-secondary">
              upload_file
            </span>
            <span>Copy from PC</span>
          </button>

          <button
            type="button"
            onClick={() => void handleImportFiles('link')}
            className="twh-btn twh-btn-primary h-9 px-3"
          >
            <span className="material-symbols-outlined text-base">
              video_library
            </span>
            <span>Link Video / File</span>
          </button>
        </div>
      </section>

      {/* Windows Explorer Address / Command Bar */}
      <section className="rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <button
            type="button"
            disabled={histIdx <= 0}
            onClick={goBack}
            title="Back"
            className="twh-btn-icon h-8 w-8 disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-base">arrow_back</span>
          </button>
          <button
            type="button"
            disabled={histIdx >= history.length - 1}
            onClick={goForward}
            title="Forward"
            className="twh-btn-icon h-8 w-8 disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-base">
              arrow_forward
            </span>
          </button>
          <button
            type="button"
            disabled={location.kind === 'root'}
            onClick={goUp}
            title="Up one level"
            className="twh-btn-icon h-8 w-8 disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-base">
              arrow_upward
            </span>
          </button>

          {/* Breadcrumb Bar */}
          <nav
            aria-label="Explorer Breadcrumb"
            className="ml-1 flex flex-wrap items-center gap-1 rounded-lg border border-outline-variant bg-surface-container px-3 py-1.5 flex-1 min-w-[200px]"
          >
            {breadcrumbs.map((crumb, idx) => (
              <span key={idx} className="inline-flex items-center gap-1">
                {idx > 0 && (
                  <span className="material-symbols-outlined text-sm text-on-surface-variant">
                    chevron_right
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => navigateTo(crumb.loc)}
                  className={`font-body text-body-sm hover:underline ${
                    idx === breadcrumbs.length - 1
                      ? 'text-secondary font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {crumb.label}
                </button>
              </span>
            ))}
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <span className="material-symbols-outlined pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-base text-on-surface-variant">
              search
            </span>
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search in folder..."
              className="h-9 w-48 rounded-lg border border-outline-variant bg-surface-container pl-8 pr-3 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <div
            role="tablist"
            aria-label="Explorer View Mode"
            className="inline-flex h-9 items-center rounded-lg border border-outline-variant bg-surface-container p-0.5 gap-0.5"
          >
            {(
              [
                { mode: 'grid', label: 'Grid', icon: 'grid_view' },
                { mode: 'list', label: 'List', icon: 'view_list' },
                { mode: 'details', label: 'Details', icon: 'table_rows' },
              ] as const
            ).map((v) => (
              <button
                key={v.mode}
                type="button"
                role="tab"
                aria-selected={viewMode === v.mode}
                onClick={() => setViewMode(v.mode)}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 font-label text-label-sm transition-colors ${
                  viewMode === v.mode
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-sm">{v.icon}</span>
                <span>{v.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setPreviewOpen((v) => !v)}
            className={`twh-btn h-9 px-3 ${
              previewOpen ? 'twh-btn-primary' : 'twh-btn-secondary'
            }`}
          >
            <span className="material-symbols-outlined text-base">
              vertical_split
            </span>
            <span>Preview</span>
          </button>
        </div>
      </section>

      {error && (
        <div className="rounded-lg border border-error/40 bg-error/15 p-3 text-error flex justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="twh-btn twh-btn-danger h-7 px-3"
          >
            Retry
          </button>
        </div>
      )}

      {/* 3-Pane Explorer Body: Left Tree | Center Browser | Right Preview Pane */}
      <div className="flex-1 flex flex-col lg:flex-row gap-4 items-start">
        {/* Left Tree */}
        <aside className="w-full lg:w-60 shrink-0 rounded-xl border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <span className="px-2 font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
              Quick Access
            </span>
            <button
              type="button"
              onClick={() => navigateTo({ kind: 'root' })}
              className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 font-body text-body-sm transition-colors ${
                location.kind === 'root'
                  ? 'bg-primary/20 text-secondary font-semibold'
                  : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-base">home</span>
              <span>My Workspace</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo({ kind: 'projects-root' })}
              className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 font-body text-body-sm transition-colors ${
                location.kind === 'projects-root'
                  ? 'bg-primary/20 text-secondary font-semibold'
                  : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-base text-tertiary">
                folder_special
              </span>
              <span>Projects ({projects.length})</span>
            </button>
          </div>

          <div className="flex flex-col gap-1 border-t border-outline-variant pt-3">
            <span className="px-2 font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
              Project Folders
            </span>
            {projects.map((p) => {
              const active =
                location.kind === 'project' && location.projectId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    navigateTo({ kind: 'project', projectId: p.id })
                  }
                  className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-body text-body-sm transition-colors ${
                    active
                      ? 'bg-primary/20 text-secondary font-medium'
                      : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                  }`}
                >
                  <ExplorerItemIcon
                    kind="project"
                    projectIconType={p.iconType}
                    projectIconValue={p.iconValue}
                    size="sm"
                  />
                  <span className="truncate">{p.name}</span>
                </button>
              );
            })}
          </div>

          {snapshot.folders.filter((f) => !f.parentId && !f.projectId).length >
            0 && (
            <div className="flex flex-col gap-1 border-t border-outline-variant pt-3">
              <span className="px-2 font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
                Folders
              </span>
              {snapshot.folders
                .filter((f) => !f.parentId && !f.projectId)
                .map((f) => {
                  const active =
                    location.kind === 'folder' && location.folderId === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() =>
                        navigateTo({ kind: 'folder', folderId: f.id })
                      }
                      className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-body text-body-sm transition-colors ${
                        active
                          ? 'bg-primary/20 text-secondary font-medium'
                          : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                      }`}
                    >
                      <span className="material-symbols-outlined text-base text-secondary">
                        folder
                      </span>
                      <span className="truncate">{f.name}</span>
                    </button>
                  );
                })}
            </div>
          )}
        </aside>

        {/* Center Content Area */}
        <main
          className={`flex-1 min-w-0 w-full rounded-xl border bg-surface-container p-4 min-h-[460px] transition-colors ${
            dragOver
              ? 'border-secondary ring-2 ring-secondary/40 bg-secondary/5'
              : 'border-outline-variant'
          }`}
        >
          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[1, 2, 3, 4].map((k) => (
                <div
                  key={k}
                  className="h-28 rounded-xl bg-surface-container-high skeleton-bar"
                />
              ))}
            </div>
          ) : visibleRows.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-14 text-center gap-3">
              <span className="material-symbols-outlined text-4xl text-secondary">
                folder_open
              </span>
              <p className="font-headline text-title-lg text-on-surface">
                This folder is empty
              </p>
              <p className="font-body text-body-sm text-on-surface-variant max-w-md">
                Drag &amp; drop files from Windows here, create a folder, or link large YouTube videos without duplicating them.
              </p>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {visibleRows.map((row) => {
                const isSel = selectedKey === row.key;
                return (
                  <div
                    key={row.key}
                    onClick={() => handleSelectRow(row)}
                    onDoubleClick={() => handleOpenRow(row)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleSelectRow(row);
                      setCtxMenu({
                        row,
                        left: Math.min(e.clientX, window.innerWidth - 220),
                        top: Math.min(e.clientY, window.innerHeight - 240),
                      });
                    }}
                    className={`rounded-xl border p-3.5 cursor-pointer select-none transition-all flex flex-col gap-2.5 ${
                      isSel
                        ? 'border-primary bg-primary/15 ring-1 ring-primary/40'
                        : 'border-outline-variant bg-surface-container-low hover:border-primary/50 hover:bg-surface-container-high/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <ExplorerItemIcon
                        kind={row.kind}
                        extension={row.extension}
                        projectIconType={row.project?.iconType}
                        projectIconValue={row.project?.iconValue}
                        isCompleted={row.isCompleted}
                        size="md"
                      />
                      <span className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[10px] text-on-surface-variant">
                        {row.typeLabel}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="font-title text-title-sm text-on-surface truncate">
                        {row.name}
                      </div>
                      <div className="font-mono text-[11px] text-on-surface-variant truncate">
                        {row.subtitle}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : viewMode === 'list' ? (
            <ul className="divide-y divide-outline-variant">
              {visibleRows.map((row) => {
                const isSel = selectedKey === row.key;
                return (
                  <li
                    key={row.key}
                    onClick={() => handleSelectRow(row)}
                    onDoubleClick={() => handleOpenRow(row)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleSelectRow(row);
                      setCtxMenu({
                        row,
                        left: Math.min(e.clientX, window.innerWidth - 220),
                        top: Math.min(e.clientY, window.innerHeight - 240),
                      });
                    }}
                    className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg cursor-pointer select-none transition-colors ${
                      isSel
                        ? 'bg-primary/15'
                        : 'hover:bg-surface-container-high/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <ExplorerItemIcon
                        kind={row.kind}
                        extension={row.extension}
                        projectIconType={row.project?.iconType}
                        projectIconValue={row.project?.iconValue}
                        isCompleted={row.isCompleted}
                        size="sm"
                      />
                      <span className="font-title text-title-sm text-on-surface truncate">
                        {row.name}
                      </span>
                    </div>
                    <span className="font-mono text-mono-sm text-on-surface-variant shrink-0">
                      {row.typeLabel} · {row.sizeLabel}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
                    <th className="py-2.5 px-3">Name</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Modified</th>
                    <th className="py-2.5 px-3 text-right">Size / Info</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {visibleRows.map((row) => {
                    const isSel = selectedKey === row.key;
                    return (
                      <tr
                        key={row.key}
                        onClick={() => handleSelectRow(row)}
                        onDoubleClick={() => handleOpenRow(row)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleSelectRow(row);
                          setCtxMenu({
                            row,
                            left: Math.min(e.clientX, window.innerWidth - 220),
                            top: Math.min(e.clientY, window.innerHeight - 240),
                          });
                        }}
                        className={`cursor-pointer select-none transition-colors ${
                          isSel
                            ? 'bg-primary/15'
                            : 'hover:bg-surface-container-high/50'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2.5">
                            <ExplorerItemIcon
                              kind={row.kind}
                              extension={row.extension}
                              projectIconType={row.project?.iconType}
                              projectIconValue={row.project?.iconValue}
                              isCompleted={row.isCompleted}
                              size="sm"
                            />
                            <span className="font-title text-title-sm text-on-surface">
                              {row.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-body text-body-sm text-on-surface-variant">
                          {row.typeLabel}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-mono-sm text-on-surface-variant">
                          {row.modifiedAt ? formatDateShort(row.modifiedAt) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-mono-sm text-on-surface-variant">
                          {row.sizeLabel}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </main>

        {/* Right Quick Preview Pane */}
        {previewOpen && (
          <ExplorerPreviewPane
            selected={selectedEntry}
            allTasks={tasks}
            onOpenFolder={(fid) => navigateTo({ kind: 'folder', folderId: fid })}
            onOpenProjectFolder={(pid) =>
              navigateTo({ kind: 'project', projectId: pid })
            }
            onOpenProjectWorkspace={onOpenProject}
            onOpenTaskDetails={onOpenTask}
            onBrowseTaskSubtasks={(tid) =>
              navigateTo({
                kind: 'task',
                taskId: tid,
                projectId:
                  location.kind === 'project' ? location.projectId : null,
              })
            }
            onToggleSubtask={handleToggleSubtask}
            onOpenNoteEditor={onOpenNote}
            onNotify={pushToast}
          />
        )}
      </div>

      {/* Drag & Drop Choice Modal (Copy vs Link) */}
      {droppedPaths && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDroppedPaths(null);
          }}
        >
          <div className="animate-modal-enter w-full max-w-md rounded-xl border border-outline bg-surface-container p-6 shadow-2xl flex flex-col gap-4">
            <h2 className="font-headline text-title-lg text-on-surface">
              Add {droppedPaths.length} Dropped{' '}
              {droppedPaths.length === 1 ? 'File' : 'Files'}
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Choose <strong>Copy into Workspace</strong> for docs/images, or{' '}
              <strong>Link from PC</strong> for large YouTube videos so disk space isn&apos;t duplicated.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  const p = droppedPaths;
                  setDroppedPaths(null);
                  void handleImportFiles('copy', p);
                }}
                className="twh-btn twh-btn-secondary w-full"
              >
                Copy into Workspace
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = droppedPaths;
                  setDroppedPaths(null);
                  void handleImportFiles('link', p);
                }}
                className="twh-btn twh-btn-primary w-full"
              >
                Link from PC (No Duplicate)
              </button>
              <button
                type="button"
                onClick={() => setDroppedPaths(null)}
                className="twh-btn twh-btn-ghost w-full"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Folder Modal */}
      {newFolderOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNewFolderOpen(false);
          }}
        >
          <form
            onSubmit={(e) => void handleCreateFolder(e)}
            className="animate-modal-enter w-full max-w-md rounded-xl border border-outline bg-surface-container p-6 shadow-2xl flex flex-col gap-4"
          >
            <h2 className="font-headline text-title-lg text-on-surface">
              Create Workspace Folder
            </h2>
            <input
              type="text"
              autoFocus
              required
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="e.g. YouTube Raw Videos"
              className="h-10 rounded-lg border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewFolderOpen(false)}
                className="twh-btn twh-btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" className="twh-btn twh-btn-primary">
                Create Folder
              </button>
            </div>
          </form>
        </div>
      )}

      {/* New Text / Markdown File Modal */}
      {newTextOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNewTextOpen(false);
          }}
        >
          <form
            onSubmit={(e) => void handleCreateTextFile(e)}
            className="animate-modal-enter w-full max-w-lg rounded-xl border border-outline bg-surface-container p-6 shadow-2xl flex flex-col gap-4"
          >
            <h2 className="font-headline text-title-lg text-on-surface">
              Create Text / Markdown File
            </h2>
            <input
              type="text"
              autoFocus
              required
              value={newTextName}
              onChange={(e) => setNewTextName(e.target.value)}
              placeholder="e.g. video-script.md or notes.txt"
              className="h-10 rounded-lg border border-outline-variant bg-surface-container-low px-3 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
            />
            <textarea
              rows={6}
              value={newTextBody}
              onChange={(e) => setNewTextBody(e.target.value)}
              placeholder="Initial file content..."
              className="rounded-lg border border-outline-variant bg-surface-container-low p-3 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewTextOpen(false)}
                className="twh-btn twh-btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" className="twh-btn twh-btn-primary">
                Create File
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rename Modal */}
      {renameState && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRenameState(null);
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!renameState.name.trim()) return;
              if (renameState.kind === 'folder') {
                const updated = await window.twhDesk?.updateWorkspaceFolder(
                  renameState.id,
                  { name: renameState.name.trim() }
                );
                if (updated) {
                  setSnapshot((prev) => ({
                    ...prev,
                    folders: prev.folders.map((f) =>
                      f.id === updated.id ? updated : f
                    ),
                  }));
                }
              } else {
                const updated = await window.twhDesk?.updateWorkspaceFile(
                  renameState.id,
                  { name: renameState.name.trim() }
                );
                if (updated) {
                  setSnapshot((prev) => ({
                    ...prev,
                    files: prev.files.map((f) =>
                      f.id === updated.id ? updated : f
                    ),
                  }));
                }
              }
              setRenameState(null);
            }}
            className="animate-modal-enter w-full max-w-sm rounded-xl border border-outline bg-surface-container p-6 shadow-2xl flex flex-col gap-4"
          >
            <h2 className="font-headline text-title-lg text-on-surface">
              Rename {renameState.kind === 'folder' ? 'Folder' : 'File'}
            </h2>
            <input
              type="text"
              autoFocus
              required
              value={renameState.name}
              onChange={(e) =>
                setRenameState({ ...renameState, name: e.target.value })
              }
              className="h-10 rounded-lg border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameState(null)}
                className="twh-btn twh-btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" className="twh-btn twh-btn-primary">
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Move File Modal */}
      {moveFileState && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMoveFileState(null);
          }}
        >
          <div className="animate-modal-enter w-full max-w-md rounded-xl border border-outline bg-surface-container p-6 shadow-2xl flex flex-col gap-4">
            <h2 className="font-headline text-title-lg text-on-surface">
              Move &ldquo;{moveFileState.file.name}&rdquo;
            </h2>
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Destination Folder
              </span>
              <CustomDropdown
                value={moveFileState.targetFolderId}
                options={folderMoveOptions}
                fullWidth
                onChange={(fid) =>
                  setMoveFileState({ ...moveFileState, targetFolderId: fid })
                }
              />
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Project Folder (Optional)
              </span>
              <CustomDropdown
                value={moveFileState.targetProjectId}
                options={projectMoveOptions}
                fullWidth
                onChange={(pid) =>
                  setMoveFileState({ ...moveFileState, targetProjectId: pid })
                }
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMoveFileState(null)}
                className="twh-btn twh-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const updated = await window.twhDesk?.updateWorkspaceFile(
                    moveFileState.file.id,
                    {
                      folderId: moveFileState.targetFolderId || null,
                      projectId: moveFileState.targetProjectId || null,
                    }
                  );
                  if (updated) {
                    setSnapshot((prev) => ({
                      ...prev,
                      files: prev.files.map((f) =>
                        f.id === updated.id ? updated : f
                      ),
                    }));
                    pushToast(`Moved "${updated.name}"`);
                  }
                  setMoveFileState(null);
                }}
                className="twh-btn twh-btn-primary"
              >
                Move File
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Right-Click Context Menu */}
      {ctxMenu && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="animate-modal-enter fixed z-50 w-56 rounded-lg border border-outline bg-surface-container p-1 shadow-xl"
          style={{ left: `${ctxMenu.left}px`, top: `${ctxMenu.top}px` }}
        >
          <button
            type="button"
            onClick={() => {
              const r = ctxMenu.row;
              setCtxMenu(null);
              handleOpenRow(r);
            }}
            className="twh-dd-option"
          >
            Open
          </button>

          {ctxMenu.row.kind === 'project' && ctxMenu.row.project && (
            <button
              type="button"
              onClick={() => {
                const pid = ctxMenu.row.project!.id;
                setCtxMenu(null);
                onOpenProject(pid);
              }}
              className="twh-dd-option"
            >
              Open Project Workspace
            </button>
          )}

          {ctxMenu.row.kind === 'task' && ctxMenu.row.task && (
            <button
              type="button"
              onClick={() => {
                const t = ctxMenu.row.task!;
                setCtxMenu(null);
                navigateTo({
                  kind: 'task',
                  taskId: t.id,
                  projectId: t.projectId,
                });
              }}
              className="twh-dd-option"
            >
              Browse Subtasks ({ctxMenu.row.task.subtasks.length})
            </button>
          )}

          {ctxMenu.row.kind === 'file' && ctxMenu.row.file && (
            <>
              <button
                type="button"
                onClick={() => {
                  const fp = ctxMenu.row.file!.filePath;
                  setCtxMenu(null);
                  void window.twhDesk?.revealInWindowsExplorer(fp);
                }}
                className="twh-dd-option"
              >
                Reveal in Windows Explorer
              </button>
              <button
                type="button"
                onClick={() => {
                  const f = ctxMenu.row.file!;
                  setCtxMenu(null);
                  setMoveFileState({
                    file: f,
                    targetFolderId: f.folderId ?? '',
                    targetProjectId: f.projectId ?? '',
                  });
                }}
                className="twh-dd-option"
              >
                Move to Folder / Project
              </button>
            </>
          )}

          {(ctxMenu.row.kind === 'folder' || ctxMenu.row.kind === 'file') && (
            <>
              <button
                type="button"
                onClick={() => {
                  const r = ctxMenu.row;
                  setCtxMenu(null);
                  if (r.kind === 'folder' && r.folder) {
                    setRenameState({
                      kind: 'folder',
                      id: r.folder.id,
                      name: r.folder.name,
                    });
                  } else if (r.kind === 'file' && r.file) {
                    setRenameState({
                      kind: 'file',
                      id: r.file.id,
                      name: r.file.name,
                    });
                  }
                }}
                className="twh-dd-option"
              >
                Rename
              </button>
              <button
                type="button"
                onClick={() => {
                  const r = ctxMenu.row;
                  setCtxMenu(null);
                  setConfirmState({
                    title: `Delete ${r.kind === 'folder' ? 'Folder' : 'File'}`,
                    message: `Remove "${r.name}" from TWH File Explorer? (Linked PC files are never deleted from disk.)`,
                    onConfirm: async () => {
                      if (r.kind === 'folder' && r.folder) {
                        await window.twhDesk?.deleteWorkspaceFolder(r.folder.id);
                        setSnapshot((prev) => ({
                          ...prev,
                          folders: prev.folders.filter(
                            (f) => f.id !== r.folder!.id
                          ),
                        }));
                      } else if (r.kind === 'file' && r.file) {
                        await window.twhDesk?.deleteWorkspaceFile(r.file.id);
                        setSnapshot((prev) => ({
                          ...prev,
                          files: prev.files.filter((f) => f.id !== r.file!.id),
                        }));
                      }
                    },
                  });
                }}
                className="twh-dd-option text-error"
              >
                Delete
              </button>
            </>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmState !== null}
        title={confirmState?.title ?? 'Confirm'}
        message={confirmState?.message ?? ''}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          const action = confirmState?.onConfirm;
          setConfirmState(null);
          if (action) void action();
        }}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
