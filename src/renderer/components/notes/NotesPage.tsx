import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import type {
  NoteFolderRecord,
  NoteRecord,
  UpdateNoteInput,
} from '../../../shared/notes';
import type { ProjectRecord } from '../../../shared/projects';
import type { TaskRecord } from '../../../shared/tasks';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useAppSettings } from '../../contexts/SettingsContext';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';
import { ToastStack, type ToastItem } from '../common/ToastStack';
import {
  ReminderFormFields,
  createDefaultReminderDraft,
  draftToCreateReminderInput,
  type ReminderDraft,
} from '../reminders/ReminderModal';
import {
  computeSmartEditorKeyEdit,
  computeSmartUrlPaste,
} from '../../utils/markdown-editor-keys';
import {
  DATA_CHANGED_EVENT,
  emitDataChanged,
  hasOpenModalDialog,
  isTextEditingElement,
} from '../../utils/data-sync';
import { getTaskCode } from '../tasks/task-utils';
import { NoteEditorPage } from './NoteEditorPage';
import { NOTE_TEMPLATES, type NoteTemplate } from './note-utils';

interface NotesPageProps {
  searchQuery: string;
  selectedNoteId?: string | null;
  onSelectNoteId?: (noteId: string | null) => void;
}

type SmartNav = 'all' | 'recent' | 'pinned' | 'favorites';
type NotesViewMode = 'grid' | 'list';
type NotesSortBy = 'updated' | 'created' | 'title';

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function NotesPage({
  searchQuery,
  selectedNoteId: controlledNoteId,
  onSelectNoteId,
}: NotesPageProps) {
  const { settings } = useAppSettings();
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [folders, setFolders] = useState<NoteFolderRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [smartNav, setSmartNav] = useState<SmartNav>('all');
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<NotesViewMode>(() =>
    settings.notes.notesView === 'List' ? 'list' : 'grid'
  );
  const [localSearch, setLocalSearch] = useState('');

  const [filterPopoverOpen, setFilterPopoverOpen] = useState(false);
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [taskFilter, setTaskFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<NotesSortBy>('updated');

  const [manageFolders, setManageFolders] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const [internalNoteId, setInternalNoteId] = useState<string | null>(null);
  const selectedNoteId =
    controlledNoteId !== undefined ? controlledNoteId : internalNoteId;
  const setSelectedNoteId = useCallback(
    (id: string | null) => {
      if (onSelectNoteId) onSelectNoteId(id);
      else setInternalNoteId(id);
    },
    [onSelectNoteId]
  );

  // Modals
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [qcTitle, setQcTitle] = useState('');
  const [qcContent, setQcContent] = useState('');
  const [qcFolderId, setQcFolderId] = useState('');
  const [qcProjectId, setQcProjectId] = useState('');
  const [qcTaskId, setQcTaskId] = useState('');
  const [qcReminderDraft, setQcReminderDraft] = useState<ReminderDraft>(() =>
    createDefaultReminderDraft(30)
  );

  const [templatesModalOpen, setTemplatesModalOpen] = useState(false);
  const [folderModalState, setFolderModalState] = useState<{
    open: boolean;
    editing: NoteFolderRecord | null;
    parentId: string | null;
  }>({ open: false, editing: null, parentId: null });
  const [folderNameDraft, setFolderNameDraft] = useState('');

  const [noteCtxMenu, setNoteCtxMenu] = useState<{
    note: NoteRecord;
    left: number;
    top: number;
  } | null>(null);
  const [folderCtxMenu, setFolderCtxMenu] = useState<{
    folder: NoteFolderRecord;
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
      setError('Notes IPC bridge is unavailable.');
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const [noteList, folderList, projList, taskList] = await Promise.all([
        api.listNotes(),
        api.listNoteFolders(),
        api.listProjects(),
        api.listTasks(),
      ]);
      setNotes(noteList);
      setFolders(folderList);
      setProjects(projList);
      setTasks(taskList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
    const onChanged = () => void loadAll();
    window.addEventListener(DATA_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onChanged);
  }, [loadAll]);

  useEffect(() => {
    const onDocClick = () => {
      setFilterPopoverOpen(false);
      setNoteCtxMenu(null);
      setFolderCtxMenu(null);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDocClick();
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const handleCreateNote = useCallback(
    async (
      opts?: {
        title?: string;
        content?: string;
        folderId?: string | null;
        projectId?: string | null;
        taskId?: string | null;
        tags?: string[];
        templateId?: string | null;
      },
      openEditor = true
    ) => {
      const tplMatch =
        opts?.title === undefined && opts?.content === undefined
          ? NOTE_TEMPLATES.find((t) => {
              if (settings.notes.defaultTemplate === 'Meeting Minutes') {
                return t.id === 'meeting';
              }
              if (settings.notes.defaultTemplate === 'Architecture Spec') {
                return t.id === 'architecture';
              }
              if (settings.notes.defaultTemplate === 'Daily Log') {
                return t.id === 'incident';
              }
              return t.id === 'blank';
            })
          : undefined;

      const created = await window.twhDesk?.createNote({
        title: opts?.title ?? tplMatch?.defaultTitle ?? 'Untitled Note',
        content: opts?.content ?? tplMatch?.content ?? '',
        folderId:
          opts?.folderId !== undefined ? opts.folderId : activeFolderId,
        projectId: opts?.projectId ?? null,
        taskId: opts?.taskId ?? null,
        tags: opts?.tags ?? tplMatch?.tags ?? [],
        templateId: opts?.templateId ?? tplMatch?.id ?? null,
      });
      if (!created) return null;
      setNotes((prev) => [created, ...prev]);
      if (openEditor) setSelectedNoteId(created.id);
      emitDataChanged();
      pushToast(`Created "${created.title}"`);
      return created;
    },
    [activeFolderId, pushToast, setSelectedNoteId, settings.notes.defaultTemplate]
  );

  const handleUpdateNote = useCallback(
    async (id: string, input: UpdateNoteInput) => {
      const updated = await window.twhDesk?.updateNote(id, input);
      if (!updated) return;
      setNotes((prev) => prev.map((n) => (n.id === id ? updated : n)));
      emitDataChanged();
    },
    []
  );

  const handleDuplicateNote = useCallback(
    async (source: NoteRecord) => {
      await handleCreateNote(
        {
          title: `${source.title} (Copy)`,
          content: source.content,
          folderId: source.folderId,
          projectId: source.projectId,
          taskId: source.taskId,
          tags: source.tags,
        },
        true
      );
    },
    [handleCreateNote]
  );

  const handleDeleteNote = useCallback(
    async (id: string) => {
      await window.twhDesk?.deleteNote(id);
      setNotes((prev) => prev.filter((n) => n.id !== id));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      if (selectedNoteId === id) setSelectedNoteId(null);
      emitDataChanged();
      pushToast('Note deleted', 'info');
    },
    [pushToast, selectedNoteId, setSelectedNoteId]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' || isTextEditingElement(e.target) || hasOpenModalDialog()) {
        return;
      }
      if (selectedIds.size > 0) {
        e.preventDefault();
        const ids = Array.from(selectedIds);
        const runDelete = async () => {
          for (const id of ids) {
            await handleDeleteNote(id);
          }
          setSelectedIds(new Set());
        };
        if (!settings.general.confirmDelete) {
          void runDelete();
          return;
        }
        setConfirmState({
          title: 'Delete Selected Notes',
          message: `Delete ${ids.length} selected notes?`,
          onConfirm: runDelete,
        });
      } else if (selectedNoteId) {
        e.preventDefault();
        if (!settings.general.confirmDelete) {
          void handleDeleteNote(selectedNoteId);
          return;
        }
        setConfirmState({
          title: 'Delete Note',
          message: 'Delete this note permanently?',
          onConfirm: () => handleDeleteNote(selectedNoteId),
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleDeleteNote,
    selectedIds,
    selectedNoteId,
    settings.general.confirmDelete,
  ]);

  const handleAttachFile = useCallback(
    async (noteId: string) => {
      const picked = await window.twhDesk?.pickNoteAttachment();
      if (!picked) return;
      const att = await window.twhDesk?.createNoteAttachment({
        noteId,
        ...picked,
      });
      if (att) {
        setNotes((prev) =>
          prev.map((n) =>
            n.id === noteId ? { ...n, attachments: [att, ...n.attachments] } : n
          )
        );
        pushToast(`Attached ${att.title}`);
      }
    },
    [pushToast]
  );

  const handleDeleteAttachment = useCallback(
    async (noteId: string, attachmentId: string) => {
      await window.twhDesk?.deleteNoteAttachment(attachmentId);
      setNotes((prev) =>
        prev.map((n) =>
          n.id === noteId
            ? {
                ...n,
                attachments: n.attachments.filter((a) => a.id !== attachmentId),
              }
            : n
        )
      );
    },
    []
  );

  const handleSaveFolderModal = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = folderNameDraft.trim();
    if (!trimmed) return;
    if (folderModalState.editing) {
      const updated = await window.twhDesk?.updateNoteFolder(
        folderModalState.editing.id,
        { name: trimmed }
      );
      if (updated) {
        setFolders((prev) =>
          prev
            .map((f) => (f.id === updated.id ? updated : f))
            .sort((a, b) => a.name.localeCompare(b.name))
        );
        pushToast(`Renamed folder to "${updated.name}"`);
      }
    } else {
      const created = await window.twhDesk?.createNoteFolder({
        name: trimmed,
        parentId: folderModalState.parentId,
      });
      if (created) {
        setFolders((prev) =>
          [...prev, created].sort((a, b) => a.name.localeCompare(b.name))
        );
        setActiveFolderId(created.id);
        pushToast(`Created folder "${created.name}"`);
      }
    }
    setFolderModalState({ open: false, editing: null, parentId: null });
    setFolderNameDraft('');
  };

  const handleDeleteFolder = async (folder: NoteFolderRecord) => {
    await window.twhDesk?.deleteNoteFolder(folder.id);
    setFolders((prev) =>
      prev.filter((f) => f.id !== folder.id && f.parentId !== folder.id)
    );
    setNotes((prev) =>
      prev.map((n) => (n.folderId === folder.id ? { ...n, folderId: null } : n))
    );
    if (activeFolderId === folder.id) setActiveFolderId(null);
    pushToast(`Deleted folder "${folder.name}"`, 'info');
  };

  const toggleSelectNote = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const combinedSearch = [searchQuery, localSearch]
    .filter(Boolean)
    .join(' ')
    .trim()
    .toLowerCase();

  const allTags = useMemo(() => {
    const s = new Set<string>();
    for (const n of notes) for (const t of n.tags) s.add(t);
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [notes]);

  const visibleNotes = useMemo(() => {
    const now = Date.now();
    const filtered = notes.filter((n) => {
      if (smartNav === 'pinned' && !n.isPinned) return false;
      if (smartNav === 'favorites' && !n.isFavorite) return false;
      if (smartNav === 'recent') {
        const diffDays = (now - new Date(n.updatedAt).getTime()) / 86400000;
        if (diffDays > 7) return false;
      }
      if (activeFolderId && n.folderId !== activeFolderId) return false;
      if (tagFilter !== 'all' && !n.tags.includes(tagFilter)) return false;
      if (projectFilter !== 'all' && n.projectId !== projectFilter) return false;
      if (taskFilter !== 'all' && n.taskId !== taskFilter) return false;

      if (combinedSearch) {
        const projName = projects.find((p) => p.id === n.projectId)?.name ?? '';
        const taskTitle = tasks.find((t) => t.id === n.taskId)?.title ?? '';
        const hay =
          `${n.title} ${n.content} ${n.tags.join(' ')} ${projName} ${taskTitle}`.toLowerCase();
        if (!hay.includes(combinedSearch)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'created') return b.createdAt.localeCompare(a.createdAt);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [
    notes,
    smartNav,
    activeFolderId,
    tagFilter,
    projectFilter,
    taskFilter,
    combinedSearch,
    sortBy,
    projects,
    tasks,
  ]);

  const connectedCount = useMemo(
    () => notes.filter((n) => Boolean(n.projectId || n.taskId)).length,
    [notes]
  );

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? null,
    [notes, selectedNoteId]
  );

  // Full-Page Stitch Note Editor
  if (selectedNote) {
    return (
      <>
        <NoteEditorPage
          note={selectedNote}
          allNotes={notes}
          folders={folders}
          projects={projects}
          tasks={tasks}
          onBack={() => setSelectedNoteId(null)}
          onUpdate={handleUpdateNote}
          onDuplicate={handleDuplicateNote}
          onDelete={handleDeleteNote}
          onAttachFile={handleAttachFile}
          onDeleteAttachment={handleDeleteAttachment}
          onOpenNote={(nid) => setSelectedNoteId(nid)}
          onNotify={pushToast}
        />
        <ToastStack
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  const activeFilterCount =
    (tagFilter !== 'all' ? 1 : 0) +
    (projectFilter !== 'all' ? 1 : 0) +
    (taskFilter !== 'all' ? 1 : 0);

  const contextTitle = activeFolderId
    ? folders.find((f) => f.id === activeFolderId)?.name ?? 'Folder'
    : smartNav === 'recent'
    ? 'Recent Notes'
    : smartNav === 'pinned'
    ? 'Pinned Notes'
    : smartNav === 'favorites'
    ? 'Favorite Notes'
    : 'All Notes';

  const folderDropdownOptions: DropdownOption<string>[] = [
    { value: '', label: 'Unfiled', icon: 'folder_off' },
    ...folders.map((f) => ({
      value: f.id,
      label: f.name,
      icon: f.icon || 'folder',
    })),
  ];
  const projectDropdownOptions: DropdownOption<string>[] = [
    { value: '', label: 'None', icon: 'folder_off' },
    ...projects.map((p) => ({
      value: p.id,
      label: p.name,
      icon: p.iconType === 'icon' ? p.iconValue : 'folder_special',
    })),
  ];
  const taskDropdownOptions: DropdownOption<string>[] = [
    { value: '', label: 'None', icon: 'link_off' },
    ...tasks.map((t) => ({
      value: t.id,
      label: `${getTaskCode(t)} — ${t.title}`,
      icon: 'checklist',
    })),
  ];

  return (
    <div
      id="page-notes-overview"
      className="col-span-12 flex-1 flex flex-col gap-gutter-lg animate-page-enter"
    >
      {/* Header */}
      <section
        aria-label="Notes Workspace Header"
        className="flex flex-wrap items-center justify-between gap-gutter-lg"
      >
        <div className="flex flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-gutter-md">
            <h1 className="font-headline text-headline-lg text-on-surface">
              Notes
            </h1>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container px-2.5 py-0.5 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                <span className="h-1.5 w-1.5 rounded-full bg-secondary" />
                <span>{notes.length} notes</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-tertiary/30 bg-tertiary/10 px-2.5 py-0.5 font-mono text-mono-sm text-tertiary tabular-nums">
                <span className="h-1.5 w-1.5 rounded-full bg-tertiary" />
                <span>{connectedCount} connected</span>
              </span>
            </div>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            Capture ideas, organize knowledge, and connect information.
          </p>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="relative flex items-center">
            <span
              className="material-symbols-outlined pointer-events-none absolute left-3.5 text-base text-on-surface-variant"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search notes, tags, projects, tasks..."
              className="h-10 w-64 sm:w-72 rounded-lg border border-outline-variant bg-surface-container pl-10 pr-3.5 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary/25 focus:outline-none"
            />
          </label>

          {/* Grid / List Switcher */}
          <div
            role="tablist"
            aria-label="Notes View Mode"
            className="inline-flex h-10 items-center rounded-lg border border-outline-variant bg-surface-container-low p-1 gap-1"
          >
            {(
              [
                { mode: 'grid', label: 'Grid', icon: 'grid_view' },
                { mode: 'list', label: 'List', icon: 'view_list' },
              ] as const
            ).map((v) => {
              const active = viewMode === v.mode;
              return (
                <button
                  key={v.mode}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setViewMode(v.mode)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 font-label text-label-lg transition-colors ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    {v.icon}
                  </span>
                  <span>{v.label}</span>
                </button>
              );
            })}
          </div>

          {/* Filter & Sort Popover */}
          <div
            className="relative"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setFilterPopoverOpen((v) => !v)}
              className="twh-btn twh-btn-secondary h-10 px-3.5"
            >
              <span className="material-symbols-outlined text-base text-tertiary" aria-hidden="true">
                tune
              </span>
              <span>Filter &amp; Sort</span>
              {activeFilterCount > 0 && (
                <span className="ml-0.5 rounded-full bg-primary px-1.5 py-0.5 font-mono text-[10px] text-on-primary">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {filterPopoverOpen && (
              <div className="animate-modal-enter absolute right-0 top-12 z-40 w-80 rounded-xl border border-outline bg-surface-container p-5 shadow-2xl shadow-primary/20 flex flex-col gap-3.5">
                <div className="flex items-center justify-between border-b border-outline-variant pb-2.5">
                  <span className="font-title text-title-md text-on-surface">
                    Filter &amp; Sort
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTagFilter('all');
                      setProjectFilter('all');
                      setTaskFilter('all');
                      setSortBy('updated');
                    }}
                    className="font-label text-label-sm text-secondary hover:underline"
                  >
                    Reset All
                  </button>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Tag
                  </span>
                  <CustomDropdown
                    value={tagFilter}
                    options={[
                      { value: 'all', label: 'All Tags' },
                      ...allTags.map((t) => ({ value: t, label: `#${t}` })),
                    ]}
                    fullWidth
                    onChange={setTagFilter}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Related Project
                  </span>
                  <CustomDropdown
                    value={projectFilter}
                    options={[
                      { value: 'all', label: 'All Projects' },
                      ...projects.map((p) => ({ value: p.id, label: p.name })),
                    ]}
                    fullWidth
                    onChange={setProjectFilter}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Related Task
                  </span>
                  <CustomDropdown
                    value={taskFilter}
                    options={[
                      { value: 'all', label: 'All Tasks' },
                      ...tasks.map((t) => ({
                        value: t.id,
                        label: `${getTaskCode(t)} — ${t.title}`,
                      })),
                    ]}
                    fullWidth
                    onChange={setTaskFilter}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Sort By
                  </span>
                  <CustomDropdown
                    value={sortBy}
                    options={[
                      { value: 'updated', label: 'Last Modified' },
                      { value: 'created', label: 'Date Created' },
                      { value: 'title', label: 'Title (A–Z)' },
                    ]}
                    fullWidth
                    onChange={(v) => setSortBy(v as NotesSortBy)}
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setFolderNameDraft('');
              setFolderModalState({ open: true, editing: null, parentId: null });
            }}
            className="twh-btn twh-btn-secondary h-10 px-3.5"
          >
            <span className="material-symbols-outlined text-base text-secondary" aria-hidden="true">
              create_new_folder
            </span>
            <span>New Folder</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setQcTitle('');
              setQcContent('');
              setQcFolderId(activeFolderId ?? '');
              setQcProjectId('');
              setQcTaskId('');
              setQuickCaptureOpen(true);
            }}
            className="twh-btn twh-btn-secondary h-10 px-3.5"
          >
            <span className="material-symbols-outlined text-base text-tertiary" aria-hidden="true">
              bolt
            </span>
            <span>Quick Capture</span>
          </button>

          <button
            type="button"
            onClick={() => setTemplatesModalOpen(true)}
            className="twh-btn twh-btn-secondary h-10 px-3.5"
          >
            <span className="material-symbols-outlined text-base text-secondary" aria-hidden="true">
              library_books
            </span>
            <span>Templates</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCreateNote()}
            className="twh-btn twh-btn-primary h-10 px-4"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              note_add
            </span>
            <span>New Note</span>
          </button>
        </div>
      </section>

      {error && (
        <div className="rounded-lg border border-error/40 bg-error/15 p-4 flex items-center justify-between text-error">
          <span className="font-body text-body-sm">{error}</span>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="twh-btn twh-btn-danger h-8 px-3"
          >
            Retry
          </button>
        </div>
      )}

      {/* Two-Column Stitch Layout */}
      <div className="flex-1 flex flex-col lg:flex-row gap-6 items-start">
        {/* Left Pane: Views & Folders */}
        <aside
          aria-label="Notes Navigation and Folders"
          className="w-full lg:w-72 xl:w-80 shrink-0 rounded-xl border border-outline-variant bg-surface-container-low p-4 flex flex-col gap-5"
        >
          <div className="flex flex-col gap-1.5">
            <span className="px-2.5 pb-1 font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
              Views
            </span>
            {(
              [
                { id: 'all', label: 'All Notes', icon: 'notes', count: notes.length },
                {
                  id: 'recent',
                  label: 'Recent',
                  icon: 'schedule',
                  count: notes.filter(
                    (n) => (Date.now() - new Date(n.updatedAt).getTime()) / 86400000 <= 7
                  ).length,
                },
                {
                  id: 'pinned',
                  label: 'Pinned',
                  icon: 'push_pin',
                  count: notes.filter((n) => n.isPinned).length,
                },
                {
                  id: 'favorites',
                  label: 'Favorites',
                  icon: 'star',
                  count: notes.filter((n) => n.isFavorite).length,
                },
              ] as const
            ).map((item) => {
              const active = smartNav === item.id && !activeFolderId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSmartNav(item.id);
                    setActiveFolderId(null);
                  }}
                  className={`flex items-center justify-between rounded-lg px-3.5 py-2.5 font-label text-body-sm font-semibold border transition-colors ${
                    active
                      ? 'bg-primary/20 text-secondary border-primary/40'
                      : 'text-on-surface-variant border-transparent hover:bg-surface-container hover:text-on-surface'
                  }`}
                >
                  <span className="inline-flex items-center gap-3">
                    <span className="material-symbols-outlined text-lg">{item.icon}</span>
                    <span>{item.label}</span>
                  </span>
                  <span className="rounded-full bg-surface-container px-2.5 py-0.5 font-mono text-mono-sm tabular-nums">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2.5 border-t border-outline-variant pt-4">
            <div className="flex items-center justify-between px-1">
              <span className="font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
                Folders
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setManageFolders((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-label text-label-sm transition-colors ${
                    manageFolders
                      ? 'bg-primary/20 text-secondary'
                      : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    tune
                  </span>
                  <span>Manage</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFolderNameDraft('');
                    setFolderModalState({ open: true, editing: null, parentId: null });
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-label text-label-sm text-secondary hover:bg-primary/15 transition-colors"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    create_new_folder
                  </span>
                  <span>New</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              {folders.map((f) => {
                const active = activeFolderId === f.id;
                const count = notes.filter((n) => n.folderId === f.id).length;
                return (
                  <div
                    key={f.id}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setFolderCtxMenu({
                        folder: f,
                        left: Math.min(e.clientX, window.innerWidth - 200),
                        top: Math.min(e.clientY, window.innerHeight - 180),
                      });
                    }}
                    className={`flex items-center justify-between rounded-lg px-3 py-2 transition-colors ${
                      active
                        ? 'bg-primary/20 text-secondary border border-primary/40'
                        : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface border border-transparent'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveFolderId(active ? null : f.id);
                        setSmartNav('all');
                      }}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left font-body text-body-sm"
                    >
                      <span className="material-symbols-outlined text-base text-secondary shrink-0">
                        {f.icon || 'folder'}
                      </span>
                      <span className="truncate">{f.name}</span>
                    </button>

                    {manageFolders ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setFolderNameDraft(f.name);
                            setFolderModalState({
                              open: true,
                              editing: f,
                              parentId: f.parentId,
                            });
                          }}
                          className="twh-btn-icon h-6 w-6"
                        >
                          <span className="material-symbols-outlined text-xs">edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              title: 'Delete Folder',
                              message: `Delete "${f.name}"? Notes inside remain in All Notes.`,
                              onConfirm: () => handleDeleteFolder(f),
                            })
                          }
                          className="twh-btn-icon h-6 w-6 hover:text-error"
                        >
                          <span className="material-symbols-outlined text-xs">delete</span>
                        </button>
                      </div>
                    ) : (
                      <span className="rounded-full bg-surface-container px-2 py-0.5 font-mono text-[11px] tabular-nums">
                        {count}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right Spacious Notes Collection Area */}
        <div className="flex-1 min-w-0 w-full flex flex-col gap-4">
          {/* Bulk Selection Bar */}
          {selectedIds.size > 0 && (
            <div className="rounded-xl border border-primary/40 bg-primary-container/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="font-title text-title-md text-on-surface">
                  {selectedIds.size} selected
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIds(new Set(visibleNotes.map((n) => n.id)))
                  }
                  className="font-label text-label-sm text-secondary hover:underline"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="font-label text-label-sm text-on-surface-variant hover:underline"
                >
                  Clear
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    for (const id of selectedIds) {
                      await handleUpdateNote(id, { isPinned: true });
                    }
                    setSelectedIds(new Set());
                  }}
                  className="twh-btn twh-btn-secondary h-9 px-3"
                >
                  Pin
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    for (const id of selectedIds) {
                      await handleUpdateNote(id, { isFavorite: true });
                    }
                    setSelectedIds(new Set());
                  }}
                  className="twh-btn twh-btn-secondary h-9 px-3"
                >
                  Favorite
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const runDelete = async () => {
                      for (const id of selectedIds) {
                        await handleDeleteNote(id);
                      }
                      setSelectedIds(new Set());
                    };
                    if (!settings.general.confirmDelete) {
                      void runDelete();
                      return;
                    }
                    setConfirmState({
                      title: 'Delete Selected Notes',
                      message: `Delete ${selectedIds.size} selected notes?`,
                      onConfirm: runDelete,
                    });
                  }}
                  className="twh-btn twh-btn-danger h-9 px-3"
                >
                  Delete
                </button>
              </div>
            </div>
          )}

          {/* Active Context Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container-low px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span className="material-symbols-outlined text-lg text-secondary" aria-hidden="true">
                notes
              </span>
              <span className="font-title text-title-md text-on-surface">
                {contextTitle}
              </span>
              <span className="font-mono text-mono-sm text-on-surface-variant">
                ({visibleNotes.length})
              </span>
            </div>
            <span className="font-body text-body-sm text-on-surface-variant">
              Click folder to filter · Click note to open editor · Right-click for options
            </span>
          </div>

          {/* Folder Cards Section */}
          {folders.length > 0 && !activeFolderId && smartNav === 'all' && (
            <section aria-label="Folders" className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
                    Folders
                  </span>
                  <span className="rounded-full bg-surface-container px-2 py-0.5 font-mono text-mono-sm text-secondary">
                    {folders.length}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
                {folders.map((f) => {
                  const count = notes.filter((n) => n.folderId === f.id).length;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setActiveFolderId(f.id)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setFolderCtxMenu({
                          folder: f,
                          left: Math.min(e.clientX, window.innerWidth - 200),
                          top: Math.min(e.clientY, window.innerHeight - 180),
                        });
                      }}
                      className="rounded-xl border border-outline-variant bg-surface-container p-4 text-left hover:border-primary/60 hover:bg-surface-container-high/40 transition-all flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-primary/35 bg-primary/15 text-secondary shrink-0">
                          <span className="material-symbols-outlined text-xl">
                            {f.icon || 'folder'}
                          </span>
                        </span>
                        <div className="min-w-0">
                          <div className="font-title text-title-md text-on-surface truncate">
                            {f.name}
                          </div>
                          <div className="font-mono text-mono-sm text-on-surface-variant">
                            {count} {count === 1 ? 'note' : 'notes'}
                          </div>
                        </div>
                      </div>
                      <span className="material-symbols-outlined text-base text-on-surface-variant">
                        chevron_right
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Notes Grid or List View */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {[1, 2, 3].map((k) => (
                <div
                  key={k}
                  className="h-44 rounded-xl border border-outline-variant bg-surface-container skeleton-bar"
                />
              ))}
            </div>
          ) : visibleNotes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-outline bg-surface-container/60 p-14 flex flex-col items-center justify-center text-center gap-3">
              <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary/15 text-secondary">
                <span className="material-symbols-outlined text-3xl" aria-hidden="true">
                  description
                </span>
              </span>
              <h3 className="font-headline text-headline-md text-on-surface">
                No notes in this view
              </h3>
              <p className="max-w-md font-body text-body-md text-on-surface-variant">
                Create a new note, start from a template, or clear your active search and filters.
              </p>
              <div className="mt-2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setLocalSearch('');
                    setTagFilter('all');
                    setProjectFilter('all');
                    setTaskFilter('all');
                    setActiveFolderId(null);
                    setSmartNav('all');
                  }}
                  className="twh-btn twh-btn-secondary h-10 px-4"
                >
                  Reset Filters
                </button>
                <button
                  type="button"
                  onClick={() => void handleCreateNote()}
                  className="twh-btn twh-btn-primary h-10 px-4"
                >
                  Create Note
                </button>
              </div>
            </div>
          ) : viewMode === 'grid' ? (
            <section
              aria-label="Notes Grid View"
              className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
            >
              {visibleNotes.map((n) => {
                const isSelected = selectedIds.has(n.id);
                const proj = projects.find((p) => p.id === n.projectId);
                const folder = folders.find((f) => f.id === n.folderId);
                return (
                  <article
                    key={n.id}
                    onClick={() => setSelectedNoteId(n.id)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setNoteCtxMenu({
                        note: n,
                        left: Math.min(e.clientX, window.innerWidth - 200),
                        top: Math.min(e.clientY, window.innerHeight - 240),
                      });
                    }}
                    className={`group rounded-xl border bg-surface-container p-5 cursor-pointer transition-all hover:border-primary/60 hover:shadow-lg hover:shadow-primary/10 flex flex-col gap-3 ${
                      isSelected
                        ? 'border-primary ring-2 ring-primary/35'
                        : 'border-outline-variant'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-secondary shrink-0">
                          <span className="material-symbols-outlined text-base">
                            description
                          </span>
                        </span>
                        <h3 className="font-headline text-title-md text-on-surface group-hover:text-secondary transition-colors truncate">
                          {n.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {n.isPinned && (
                          <span className="material-symbols-outlined text-sm text-secondary">
                            push_pin
                          </span>
                        )}
                        {n.isFavorite && (
                          <span className="material-symbols-outlined text-sm text-warning">
                            star
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="font-body text-body-sm text-on-surface-variant line-clamp-3 flex-1">
                      {n.content.replace(/[#>*`]/g, '').trim() || 'Empty note...'}
                    </p>

                    {(n.tags.length > 0 || proj) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {proj && (
                          <span className="rounded-md border border-primary/35 bg-primary/15 px-2 py-0.5 font-mono text-[11px] text-tertiary truncate max-w-[140px]">
                            {proj.name}
                          </span>
                        )}
                        {n.tags.slice(0, 3).map((t) => (
                          <span
                            key={t}
                            className="rounded-full border border-outline-variant bg-surface-container-low px-2 py-0.5 font-mono text-[11px] text-secondary"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between border-t border-outline-variant pt-2.5 font-mono text-[11px] text-on-surface-variant">
                      <span>{folder?.name ?? 'Unfiled'}</span>
                      <span>{formatShortDate(n.updatedAt)}</span>
                    </div>
                  </article>
                );
              })}
            </section>
          ) : (
            <section
              aria-label="Notes List View"
              className="rounded-xl border border-outline-variant bg-surface-container overflow-x-auto"
            >
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-container-low font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
                    <th className="px-4 py-3.5 min-w-[260px]">Title &amp; Preview</th>
                    <th className="px-4 py-3.5 min-w-[140px]">Folder</th>
                    <th className="px-4 py-3.5 min-w-[150px]">Tags</th>
                    <th className="px-4 py-3.5 min-w-[150px]">Connected To</th>
                    <th className="px-4 py-3.5 min-w-[120px]">Modified</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {visibleNotes.map((n) => {
                    const folder = folders.find((f) => f.id === n.folderId);
                    const proj = projects.find((p) => p.id === n.projectId);
                    return (
                      <tr
                        key={n.id}
                        onClick={() => setSelectedNoteId(n.id)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setNoteCtxMenu({
                            note: n,
                            left: Math.min(e.clientX, window.innerWidth - 200),
                            top: Math.min(e.clientY, window.innerHeight - 240),
                          });
                        }}
                        className="cursor-pointer hover:bg-surface-container-high/50 transition-colors"
                      >
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            {n.isPinned && (
                              <span className="material-symbols-outlined text-sm text-secondary">
                                push_pin
                              </span>
                            )}
                            <span className="font-title text-title-sm text-on-surface">
                              {n.title}
                            </span>
                          </div>
                          <p className="font-body text-xs text-on-surface-variant line-clamp-1">
                            {n.content.replace(/[#>*`]/g, '').trim() || 'Empty note'}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 font-body text-body-sm text-on-surface-variant">
                          {folder?.name ?? 'Unfiled'}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap gap-1">
                            {n.tags.slice(0, 2).map((t) => (
                              <span
                                key={t}
                                className="rounded-full border border-outline-variant bg-surface-container-low px-2 py-0.5 font-mono text-[11px] text-secondary"
                              >
                                #{t}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-mono-sm text-tertiary">
                          {proj?.name ?? '—'}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-mono-sm text-on-surface-variant">
                          {formatShortDate(n.updatedAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          )}
        </div>
      </div>

      {/* QUICK CAPTURE MODAL */}
      {quickCaptureOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="qc-modal-title"
            className="fixed inset-0 z-50 overflow-y-auto flex bg-black/65 backdrop-blur-sm p-3 sm:p-6"
            onClick={(e) => {
              if (e.target === e.currentTarget) setQuickCaptureOpen(false);
            }}
          >
            <div className="animate-modal-enter m-auto w-full max-w-2xl max-h-[calc(100vh-2rem)] rounded-xl border border-outline bg-surface-container shadow-2xl shadow-primary/25 flex flex-col overflow-hidden">
              <header className="shrink-0 flex items-center justify-between border-b border-outline-variant px-6 py-4">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-tertiary/35 bg-tertiary/15 text-tertiary">
                    <span className="material-symbols-outlined text-xl">bolt</span>
                  </span>
                  <div>
                    <h2 id="qc-modal-title" className="font-headline text-headline-md text-on-surface">
                      Quick Capture
                    </h2>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Save an idea instantly and optionally connect it to a project or task.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setQuickCaptureOpen(false)}
                  className="twh-btn-icon h-9 w-9"
                >
                  <span className="material-symbols-outlined text-lg">close</span>
                </button>
              </header>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!qcTitle.trim()) return;
                  const created = await handleCreateNote(
                    {
                      title: qcTitle.trim(),
                      content: qcContent,
                      folderId: qcFolderId || null,
                      projectId: qcProjectId || null,
                      taskId: qcTaskId || null,
                    },
                    false
                  );
                  if (qcReminderDraft.enabled && created?.id) {
                    await window.twhDesk?.createReminder(
                      draftToCreateReminderInput(qcReminderDraft, {
                        targetType: 'note',
                        targetId: created.id,
                        title: created.title,
                      })
                    );
                    emitDataChanged();
                  }
                  setQcReminderDraft(createDefaultReminderDraft(30));
                  setQuickCaptureOpen(false);
                }}
                className="flex-1 min-h-0 flex flex-col overflow-hidden"
              >
                <div className="flex-1 min-h-0 overflow-y-auto p-6 flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-on-surface-variant">
                  Title *
                </span>
                <input
                  type="text"
                  autoFocus
                  required
                  value={qcTitle}
                  onChange={(e) => setQcTitle(e.target.value)}
                  placeholder="e.g. Offline SQLite FTS5 indexing idea"
                  className="h-11 rounded-lg border border-outline-variant bg-surface-container-low px-3.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-on-surface-variant">
                  Quick Content
                </span>
                <textarea
                  rows={4}
                  value={qcContent}
                  onChange={(e) => setQcContent(e.target.value)}
                  onPaste={(e) => {
                    const el = e.currentTarget;
                    const pasted = e.clipboardData?.getData('text') ?? '';
                    const smart = computeSmartUrlPaste(
                      qcContent,
                      el.selectionStart,
                      el.selectionEnd,
                      pasted
                    );
                    if (!smart) return;
                    e.preventDefault();
                    setQcContent(smart.nextValue);
                    window.setTimeout(() => {
                      el.focus();
                      el.setSelectionRange(
                        smart.nextSelectionStart,
                        smart.nextSelectionEnd
                      );
                    }, 0);
                  }}
                  onKeyDown={(e) => {
                    const el = e.currentTarget;
                    const smart = computeSmartEditorKeyEdit(
                      qcContent,
                      el.selectionStart,
                      el.selectionEnd,
                      e.key,
                      {
                        ctrlKey: e.ctrlKey,
                        metaKey: e.metaKey,
                        altKey: e.altKey,
                      }
                    );
                    if (smart) {
                      e.preventDefault();
                      setQcContent(smart.nextValue);
                      window.setTimeout(() => {
                        el.focus();
                        el.setSelectionRange(
                          smart.nextSelectionStart,
                          smart.nextSelectionEnd
                        );
                      }, 0);
                    }
                  }}
                  placeholder="Jot down key thoughts, links, or snippets..."
                  className="rounded-lg border border-outline-variant bg-surface-container-low p-3.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Folder (Optional)
                  </span>
                  <CustomDropdown
                    value={qcFolderId}
                    options={folderDropdownOptions}
                    fullWidth
                    onChange={setQcFolderId}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Project (Optional)
                  </span>
                  <CustomDropdown
                    value={qcProjectId}
                    options={projectDropdownOptions}
                    fullWidth
                    onChange={setQcProjectId}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Task (Optional)
                  </span>
                  <CustomDropdown
                    value={qcTaskId}
                    options={taskDropdownOptions}
                    fullWidth
                    onChange={setQcTaskId}
                  />
                </div>
                  </div>

                  {/* Notification Timing for Note */}
                  <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-base text-secondary" aria-hidden="true">
                          notifications_active
                        </span>
                        <span className="font-label text-label-sm text-on-surface">
                          Notification Timing
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setQcReminderDraft((d) => ({ ...d, enabled: !d.enabled }))
                        }
                        className={`twh-btn h-7 px-2.5 text-xs ${
                          qcReminderDraft.enabled ? 'twh-btn-primary' : 'twh-btn-secondary'
                        }`}
                      >
                        {qcReminderDraft.enabled ? 'Enabled' : '+ Set Timing'}
                      </button>
                    </div>
                    {qcReminderDraft.enabled && (
                      <ReminderFormFields
                        frequency={qcReminderDraft.frequency}
                        onFrequencyChange={(v) =>
                          setQcReminderDraft((d) => ({ ...d, frequency: v }))
                        }
                        remindDate={qcReminderDraft.remindDate}
                        onRemindDateChange={(v) =>
                          setQcReminderDraft((d) => ({ ...d, remindDate: v }))
                        }
                        remindTime={qcReminderDraft.remindTime}
                        onRemindTimeChange={(v) =>
                          setQcReminderDraft((d) => ({ ...d, remindTime: v }))
                        }
                        stopRule={qcReminderDraft.stopRule}
                        onStopRuleChange={(v) =>
                          setQcReminderDraft((d) => ({ ...d, stopRule: v }))
                        }
                        maxCount={qcReminderDraft.maxCount}
                        onMaxCountChange={(v) =>
                          setQcReminderDraft((d) => ({ ...d, maxCount: v }))
                        }
                        repeatIntervalMinutes={qcReminderDraft.repeatIntervalMinutes}
                        onRepeatIntervalMinutesChange={(v) =>
                          setQcReminderDraft((d) => ({ ...d, repeatIntervalMinutes: v }))
                        }
                        note={qcReminderDraft.note}
                        onNoteChange={(v) =>
                          setQcReminderDraft((d) => ({ ...d, note: v }))
                        }
                        targetType="note"
                      />
                    )}
                  </div>
                </div>

                <footer className="shrink-0 flex flex-wrap items-center justify-end gap-2 px-6 py-4 border-t border-outline-variant bg-surface-container">
                  <button
                    type="button"
                    onClick={() => setQuickCaptureOpen(false)}
                    className="twh-btn twh-btn-secondary h-10 px-4"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const created = await handleCreateNote(
                        {
                          title: qcTitle.trim() || 'Untitled Note',
                          content: qcContent,
                          folderId: qcFolderId || null,
                          projectId: qcProjectId || null,
                          taskId: qcTaskId || null,
                        },
                        true
                      );
                      if (qcReminderDraft.enabled && created?.id) {
                        await window.twhDesk?.createReminder(
                          draftToCreateReminderInput(qcReminderDraft, {
                            targetType: 'note',
                            targetId: created.id,
                            title: created.title,
                          })
                        );
                        emitDataChanged();
                      }
                      setQcReminderDraft(createDefaultReminderDraft(30));
                      setQuickCaptureOpen(false);
                    }}
                    className="twh-btn twh-btn-secondary h-10 px-4"
                  >
                    <span className="material-symbols-outlined text-base text-secondary">
                      open_in_full
                    </span>
                    <span>Expand Editor</span>
                  </button>
                  <button type="submit" className="twh-btn twh-btn-primary h-10 px-5">
                    Save Note
                  </button>
                </footer>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* TEMPLATES MODAL */}
      {templatesModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Note Templates"
            className="fixed inset-0 z-50 overflow-y-auto flex bg-black/65 backdrop-blur-sm p-3 sm:p-6"
            onClick={(e) => {
              if (e.target === e.currentTarget) setTemplatesModalOpen(false);
            }}
          >
            <div className="animate-modal-enter m-auto w-full max-w-3xl max-h-[calc(100vh-2rem)] rounded-xl border border-outline bg-surface-container shadow-2xl flex flex-col overflow-hidden">
              <header className="shrink-0 flex items-center justify-between border-b border-outline-variant px-6 py-4">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-primary/35 bg-primary/15 text-secondary">
                  <span className="material-symbols-outlined text-xl">
                    library_books
                  </span>
                </span>
                <div>
                  <h2 className="font-headline text-headline-md text-on-surface">
                    Note Templates
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Start with a structured template for specs, meetings, or debugging.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTemplatesModalOpen(false)}
                className="twh-btn-icon h-9 w-9"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </header>

            <div className="flex-1 min-h-0 overflow-y-auto p-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {NOTE_TEMPLATES.map((tpl: NoteTemplate) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setTemplatesModalOpen(false);
                    void handleCreateNote({
                      title: tpl.defaultTitle,
                      content: tpl.content,
                      tags: tpl.tags,
                      templateId: tpl.id,
                    });
                  }}
                  className="rounded-xl border border-outline-variant bg-surface-container-low p-4 text-left hover:border-primary/60 hover:bg-surface-container-high/50 transition-all flex items-start gap-3"
                >
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-secondary shrink-0">
                    <span className="material-symbols-outlined text-xl">
                      {tpl.icon}
                    </span>
                  </span>
                  <div className="min-w-0">
                    <div className="font-title text-title-md text-on-surface">
                      {tpl.label}
                    </div>
                    <p className="mt-1 font-body text-xs text-on-surface-variant line-clamp-2">
                      {tpl.content
                        ? tpl.content.replace(/[#>*`]/g, '').trim()
                        : 'Clean empty canvas for freeform notes.'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* FOLDER CREATE / RENAME MODAL */}
      {folderModalState.open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Manage Folder"
            className="fixed inset-0 z-[60] overflow-y-auto flex bg-black/65 backdrop-blur-sm p-3 sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setFolderModalState({ open: false, editing: null, parentId: null });
              }
            }}
          >
            <div className="animate-modal-enter m-auto w-full max-w-md max-h-[calc(100vh-2rem)] rounded-xl border border-outline bg-surface-container shadow-2xl flex flex-col overflow-hidden">
              <header className="shrink-0 flex items-center justify-between border-b border-outline-variant px-6 py-4">
              <h2 className="font-headline text-title-lg text-on-surface">
                {folderModalState.editing ? 'Rename Folder' : 'Create Folder'}
              </h2>
              <button
                type="button"
                onClick={() =>
                  setFolderModalState({ open: false, editing: null, parentId: null })
                }
                className="twh-btn-icon h-8 w-8"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </header>
            <form
              onSubmit={(e) => void handleSaveFolderModal(e)}
              className="p-6 flex flex-col gap-4"
            >
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-on-surface-variant">
                  Folder Name *
                </span>
                <input
                  type="text"
                  autoFocus
                  required
                  value={folderNameDraft}
                  onChange={(e) => setFolderNameDraft(e.target.value)}
                  placeholder="e.g. Architecture & Specs"
                  className="h-10 rounded-lg border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </label>
              <footer className="flex justify-end gap-2 pt-2 border-t border-outline-variant">
                <button
                  type="button"
                  onClick={() =>
                    setFolderModalState({
                      open: false,
                      editing: null,
                      parentId: null,
                    })
                  }
                  className="twh-btn twh-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="twh-btn twh-btn-primary">
                  Save Folder
                </button>
              </footer>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Note Right-Click Context Menu */}
      {noteCtxMenu && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="animate-modal-enter fixed z-50 w-48 rounded-lg border border-outline bg-surface-container p-1 shadow-xl"
          style={{ left: `${noteCtxMenu.left}px`, top: `${noteCtxMenu.top}px` }}
        >
          <button
            type="button"
            onClick={() => {
              const id = noteCtxMenu.note.id;
              setNoteCtxMenu(null);
              setSelectedNoteId(id);
            }}
            className="twh-dd-option"
          >
            Open Note Editor
          </button>
          <button
            type="button"
            onClick={() => {
              const id = noteCtxMenu.note.id;
              setNoteCtxMenu(null);
              toggleSelectNote(id);
            }}
            className="twh-dd-option"
          >
            {selectedIds.has(noteCtxMenu.note.id) ? 'Deselect Note' : 'Select Note'}
          </button>
          <button
            type="button"
            onClick={() => {
              const n = noteCtxMenu.note;
              setNoteCtxMenu(null);
              void handleUpdateNote(n.id, { isPinned: !n.isPinned });
            }}
            className="twh-dd-option"
          >
            {noteCtxMenu.note.isPinned ? 'Unpin Note' : 'Pin Note'}
          </button>
          <button
            type="button"
            onClick={() => {
              const n = noteCtxMenu.note;
              setNoteCtxMenu(null);
              void handleUpdateNote(n.id, { isFavorite: !n.isFavorite });
            }}
            className="twh-dd-option"
          >
            {noteCtxMenu.note.isFavorite ? 'Unfavorite' : 'Favorite'}
          </button>
          <button
            type="button"
            onClick={() => {
              const n = noteCtxMenu.note;
              setNoteCtxMenu(null);
              void handleDuplicateNote(n);
            }}
            className="twh-dd-option"
          >
            Duplicate Note
          </button>
          <button
            type="button"
            onClick={() => {
              const n = noteCtxMenu.note;
              setNoteCtxMenu(null);
              setConfirmState({
                title: 'Delete Note',
                message: `Delete "${n.title}"?`,
                onConfirm: () => handleDeleteNote(n.id),
              });
            }}
            className="twh-dd-option text-error"
          >
            Delete Note
          </button>
        </div>
      )}

      {/* Folder Right-Click Context Menu */}
      {folderCtxMenu && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="animate-modal-enter fixed z-50 w-48 rounded-lg border border-outline bg-surface-container p-1 shadow-xl"
          style={{ left: `${folderCtxMenu.left}px`, top: `${folderCtxMenu.top}px` }}
        >
          <button
            type="button"
            onClick={() => {
              const fid = folderCtxMenu.folder.id;
              setFolderCtxMenu(null);
              void handleCreateNote({ folderId: fid }, true);
            }}
            className="twh-dd-option"
          >
            New Note in Folder
          </button>
          <button
            type="button"
            onClick={() => {
              const f = folderCtxMenu.folder;
              setFolderCtxMenu(null);
              setFolderNameDraft(f.name);
              setFolderModalState({
                open: true,
                editing: f,
                parentId: f.parentId,
              });
            }}
            className="twh-dd-option"
          >
            Rename Folder
          </button>
          <button
            type="button"
            onClick={() => {
              const f = folderCtxMenu.folder;
              setFolderCtxMenu(null);
              setConfirmState({
                title: 'Delete Folder',
                message: `Delete folder "${f.name}"? Notes inside remain in All Notes.`,
                onConfirm: () => handleDeleteFolder(f),
              });
            }}
            className="twh-dd-option text-error"
          >
            Delete Folder
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmState !== null}
        title={confirmState?.title ?? 'Confirm Deletion'}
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
