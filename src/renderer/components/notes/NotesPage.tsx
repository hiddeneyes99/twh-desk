import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type {
  NoteExportFormat,
  NoteFolderRecord,
  NoteRecord,
} from '../../../shared/notes';
import type { ProjectRecord } from '../../../shared/projects';
import type { TaskRecord } from '../../../shared/tasks';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';
import { ToastStack, type ToastItem } from '../common/ToastStack';
import { getTaskCode } from '../tasks/task-utils';
import { NoteMarkdownPreview } from './NoteMarkdownPreview';
import {
  NOTE_TEMPLATES,
  formatBytes,
  renderMarkdownToHtml,
  type NoteTemplate,
} from './note-utils';

interface NotesPageProps {
  searchQuery: string;
  selectedNoteId?: string | null;
  onSelectNoteId?: (noteId: string | null) => void;
}

type SmartFilter = 'all' | 'pinned' | 'favorites' | 'linked';
type EditorViewMode = 'write' | 'split' | 'preview';

const CODE_LANG_OPTIONS: readonly DropdownOption<string>[] = [
  { value: 'ts', label: 'TypeScript (ts)' },
  { value: 'js', label: 'JavaScript (js)' },
  { value: 'py', label: 'Python (py)' },
  { value: 'bash', label: 'Shell / Bash' },
  { value: 'sql', label: 'SQL' },
  { value: 'json', label: 'JSON' },
];

function formatRelativeDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function NotesPage({
  searchQuery,
  selectedNoteId: controlledNoteId,
  onSelectNoteId,
}: NotesPageProps) {
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [folders, setFolders] = useState<NoteFolderRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [smartFilter, setSmartFilter] = useState<SmartFilter>('all');
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [localSearch, setLocalSearch] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'title'>('updated');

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

  // Editor state
  const [editorMode, setEditorMode] = useState<EditorViewMode>('split');
  const [titleDraft, setTitleDraft] = useState('');
  const [contentDraft, setContentDraft] = useState('');
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [codeLang, setCodeLang] = useState('ts');
  const [newTag, setNewTag] = useState('');

  // Folder creation & rename
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderParentId, setNewFolderParentId] = useState<string | null>(null);
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderDraft, setRenameFolderDraft] = useState('');

  // Menus & dialogs
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [folderCtxMenu, setFolderCtxMenu] = useState<{
    folder: NoteFolderRecord;
    left: number;
    top: number;
  } | null>(null);
  const [noteCtxMenu, setNoteCtxMenu] = useState<{
    note: NoteRecord;
    left: number;
    top: number;
  } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const activeIdRef = useRef<string | null>(null);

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
      if (!selectedNoteId && noteList.length > 0) {
        setSelectedNoteId(noteList[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notes.');
    } finally {
      setLoading(false);
    }
  }, [selectedNoteId, setSelectedNoteId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const onDocClick = () => {
      setTemplateMenuOpen(false);
      setExportMenuOpen(false);
      setFolderCtxMenu(null);
      setNoteCtxMenu(null);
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

  const activeNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? null,
    [notes, selectedNoteId]
  );

  useEffect(() => {
    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    if (activeNote) {
      activeIdRef.current = activeNote.id;
      setTitleDraft(activeNote.title);
      setContentDraft(activeNote.content);
      setSaveState('saved');
    } else {
      activeIdRef.current = null;
      setTitleDraft('');
      setContentDraft('');
    }
  }, [activeNote?.id]);

  const persistNoteUpdate = useCallback(
    async (
      id: string,
      patch: Parameters<NonNullable<typeof window.twhDesk>['updateNote']>[1]
    ) => {
      const api = window.twhDesk;
      if (!api) return;
      setSaveState('saving');
      try {
        const updated = await api.updateNote(id, patch);
        setNotes((prev) => prev.map((n) => (n.id === id ? updated : n)));
        setSaveState('saved');
      } catch {
        setSaveState('error');
      }
    },
    []
  );

  const scheduleAutosave = useCallback(
    (noteId: string, nextTitle: string, nextContent: string) => {
      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
      }
      setSaveState('saving');
      autosaveTimerRef.current = window.setTimeout(() => {
        if (activeIdRef.current !== noteId) return;
        void persistNoteUpdate(noteId, {
          title: nextTitle,
          content: nextContent,
        });
      }, 500);
    },
    [persistNoteUpdate]
  );

  const handleCreateNote = useCallback(
    async (template?: NoteTemplate, overrideFolderId?: string | null) => {
      const api = window.twhDesk;
      if (!api) return;
      const created = await api.createNote({
        title: template?.defaultTitle ?? 'Untitled Note',
        content: template?.content ?? '',
        tags: template?.tags ?? [],
        folderId:
          overrideFolderId !== undefined ? overrideFolderId : activeFolderId,
        templateId: template?.id ?? null,
      });
      setNotes((prev) => [created, ...prev]);
      setSelectedNoteId(created.id);
      setTemplateMenuOpen(false);
      pushToast(`Created "${created.title}"`);
    },
    [activeFolderId, pushToast, setSelectedNoteId]
  );

  const handleDeleteNote = useCallback(
    async (id: string) => {
      await window.twhDesk?.deleteNote(id);
      setNotes((prev) => {
        const remaining = prev.filter((n) => n.id !== id);
        if (selectedNoteId === id) {
          setSelectedNoteId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
      pushToast('Note deleted', 'info');
    },
    [pushToast, selectedNoteId, setSelectedNoteId]
  );

  const handleCreateFolder = async (e: FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const created = await window.twhDesk?.createNoteFolder({
      name: newFolderName.trim(),
      parentId: newFolderParentId,
    });
    if (created) {
      setFolders((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name))
      );
      setActiveFolderId(created.id);
      setSmartFilter('all');
    }
    setNewFolderName('');
    setNewFolderParentId(null);
    setCreatingFolder(false);
  };

  const handleRenameFolder = async (id: string) => {
    const trimmed = renameFolderDraft.trim();
    setRenamingFolderId(null);
    if (!trimmed) return;
    const updated = await window.twhDesk?.updateNoteFolder(id, { name: trimmed });
    if (updated) {
      setFolders((prev) =>
        prev
          .map((f) => (f.id === id ? updated : f))
          .sort((a, b) => a.name.localeCompare(b.name))
      );
    }
  };

  const handleDeleteFolder = async (id: string) => {
    await window.twhDesk?.deleteNoteFolder(id);
    setFolders((prev) => prev.filter((f) => f.id !== id && f.parentId !== id));
    setNotes((prev) =>
      prev.map((n) => (n.folderId === id ? { ...n, folderId: null } : n))
    );
    if (activeFolderId === id) setActiveFolderId(null);
    pushToast('Folder deleted (notes kept in All Notes)', 'info');
  };

  const insertAtCursor = (before: string, after = '', placeholder = '') => {
    const el = textareaRef.current;
    if (!el || !activeNote) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = contentDraft.slice(start, end) || placeholder;
    const next =
      contentDraft.slice(0, start) +
      before +
      selected +
      after +
      contentDraft.slice(end);
    setContentDraft(next);
    scheduleAutosave(activeNote.id, titleDraft, next);
    window.setTimeout(() => {
      el.focus();
      const cursorPos = start + before.length + selected.length;
      el.setSelectionRange(cursorPos, cursorPos);
    }, 0);
  };

  const handleToggleCheckboxInPreview = (lineIndex: number) => {
    if (!activeNote) return;
    const lines = contentDraft.split(/\r?\n/);
    const target = lines[lineIndex];
    if (target === undefined) return;
    if (target.trimStart().startsWith('- [ ] ')) {
      lines[lineIndex] = target.replace('- [ ] ', '- [x] ');
    } else if (/^- \[[xX]\] /.test(target.trimStart())) {
      lines[lineIndex] = target.replace(/- \[[xX]\] /, '- [ ] ');
    }
    const next = lines.join('\n');
    setContentDraft(next);
    void persistNoteUpdate(activeNote.id, { content: next });
  };

  const handleAttachFile = async () => {
    if (!activeNote) return;
    const picked = await window.twhDesk?.pickNoteAttachment();
    if (!picked) return;
    const att = await window.twhDesk?.createNoteAttachment({
      noteId: activeNote.id,
      ...picked,
    });
    if (att) {
      setNotes((prev) =>
        prev.map((n) =>
          n.id === activeNote.id
            ? { ...n, attachments: [att, ...n.attachments] }
            : n
        )
      );
      pushToast(`Attached ${att.title}`);
    }
  };

  const handleExport = async (format: NoteExportFormat) => {
    if (!activeNote) return;
    setExportMenuOpen(false);
    const savedPath = await window.twhDesk?.exportNote({
      title: titleDraft || activeNote.title,
      content: contentDraft,
      htmlBody: renderMarkdownToHtml(contentDraft),
      format,
    });
    if (savedPath) {
      pushToast(`Exported as .${format}`);
    }
  };

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const n of notes) {
      for (const t of n.tags) set.add(t);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [notes]);

  const combinedSearch = [searchQuery, localSearch]
    .filter(Boolean)
    .join(' ')
    .trim()
    .toLowerCase();

  const visibleNotes = useMemo(() => {
    const filtered = notes.filter((n) => {
      if (smartFilter === 'pinned' && !n.isPinned) return false;
      if (smartFilter === 'favorites' && !n.isFavorite) return false;
      if (smartFilter === 'linked' && !n.projectId && !n.taskId) return false;
      if (activeFolderId && n.folderId !== activeFolderId) return false;
      if (activeTag && !n.tags.includes(activeTag)) return false;
      if (combinedSearch) {
        const hay = `${n.title} ${n.content} ${n.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(combinedSearch)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [notes, smartFilter, activeFolderId, activeTag, combinedSearch, sortBy]);

  const folderOptions = useMemo<DropdownOption<string>[]>(
    () => [
      { value: '', label: 'No Folder', icon: 'folder_off' },
      ...folders.map((f) => ({
        value: f.id,
        label: f.name,
        icon: f.icon || 'folder',
      })),
    ],
    [folders]
  );

  const projectOptions = useMemo<DropdownOption<string>[]>(
    () => [
      { value: '', label: 'No Project', icon: 'folder_off' },
      ...projects.map((p) => ({
        value: p.id,
        label: p.name,
        icon: p.iconType === 'icon' ? p.iconValue : 'folder_special',
      })),
    ],
    [projects]
  );

  const taskOptions = useMemo<DropdownOption<string>[]>(
    () => [
      { value: '', label: 'No Task', icon: 'link_off' },
      ...tasks.map((t) => ({
        value: t.id,
        label: `${getTaskCode(t)} — ${t.title}`,
        icon: 'checklist',
      })),
    ],
    [tasks]
  );

  return (
    <div
      id="page-notes"
      className="col-span-12 flex-1 flex flex-col gap-gutter-md animate-page-enter min-h-[calc(100vh-9.5rem)]"
    >
      {error && (
        <div className="rounded-lg border border-error/40 bg-error/15 p-3 flex items-center justify-between text-error">
          <span className="font-body text-body-sm">{error}</span>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="twh-btn twh-btn-danger h-7 px-2.5"
          >
            Retry
          </button>
        </div>
      )}

      <div className="flex-1 grid grid-cols-12 gap-gutter-md items-stretch">
        {/* LEFT PANE: Smart Filters, Folders & Tags */}
        <aside className="col-span-12 md:col-span-3 xl:col-span-2 rounded-xl border border-outline-variant bg-surface-container p-3 flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <span className="px-2 font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
              Library
            </span>
            {(
              [
                { id: 'all', label: 'All Notes', icon: 'notes', count: notes.length },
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
                {
                  id: 'linked',
                  label: 'Linked',
                  icon: 'hub',
                  count: notes.filter((n) => n.projectId || n.taskId).length,
                },
              ] as const
            ).map((item) => {
              const active = smartFilter === item.id && !activeFolderId && !activeTag;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSmartFilter(item.id);
                    setActiveFolderId(null);
                    setActiveTag(null);
                  }}
                  className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 font-body text-body-sm transition-colors ${
                    active
                      ? 'bg-primary-container text-on-primary-container font-medium'
                      : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="font-mono text-[11px] tabular-nums opacity-80">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Folders */}
          <div className="flex flex-col gap-1 border-t border-outline-variant pt-3">
            <div className="flex items-center justify-between px-2">
              <span className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
                Folders
              </span>
              <button
                type="button"
                onClick={() => {
                  setNewFolderParentId(null);
                  setCreatingFolder((v) => !v);
                }}
                title="New folder"
                className="twh-btn-icon h-6 w-6"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  create_new_folder
                </span>
              </button>
            </div>

            {creatingFolder && (
              <form onSubmit={(e) => void handleCreateFolder(e)} className="px-1 py-1 flex gap-1">
                <input
                  type="text"
                  autoFocus
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Folder name..."
                  className="h-7 min-w-0 flex-1 rounded border border-outline bg-surface-container-low px-2 font-body text-xs text-on-surface focus:border-primary focus:outline-none"
                />
                <button type="submit" className="twh-btn twh-btn-primary h-7 px-2 text-xs">
                  Add
                </button>
              </form>
            )}

            {folders.map((f) => {
              const active = activeFolderId === f.id;
              const isChild = f.parentId !== null;
              return (
                <div
                  key={f.id}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setFolderCtxMenu({
                      folder: f,
                      left: Math.min(e.clientX, window.innerWidth - 190),
                      top: Math.min(e.clientY, window.innerHeight - 180),
                    });
                  }}
                >
                  {renamingFolderId === f.id ? (
                    <input
                      type="text"
                      autoFocus
                      value={renameFolderDraft}
                      onChange={(e) => setRenameFolderDraft(e.target.value)}
                      onBlur={() => void handleRenameFolder(f.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleRenameFolder(f.id);
                        if (e.key === 'Escape') setRenamingFolderId(null);
                      }}
                      className="h-7 w-full rounded border border-primary bg-surface-container-low px-2 text-xs text-on-surface focus:outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveFolderId(f.id);
                        setSmartFilter('all');
                        setActiveTag(null);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg py-1.5 pr-2 font-body text-body-sm transition-colors ${
                        isChild ? 'pl-6' : 'pl-2.5'
                      } ${
                        active
                          ? 'bg-primary-container text-on-primary-container font-medium'
                          : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span className="material-symbols-outlined text-base text-secondary" aria-hidden="true">
                          {f.icon || 'folder'}
                        </span>
                        <span className="truncate">{f.name}</span>
                      </span>
                      <span className="font-mono text-[11px] tabular-nums opacity-75">
                        {notes.filter((n) => n.folderId === f.id).length}
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Tags */}
          {allTags.length > 0 && (
            <div className="flex flex-col gap-1.5 border-t border-outline-variant pt-3">
              <span className="px-2 font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
                Tags
              </span>
              <div className="flex flex-wrap gap-1 px-1">
                {allTags.map((tag) => {
                  const active = activeTag === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setActiveTag(active ? null : tag)}
                      className={`rounded-full border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                        active
                          ? 'border-secondary bg-secondary/20 text-secondary'
                          : 'border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </aside>

        {/* MIDDLE PANE: Notes List */}
        <section className="col-span-12 md:col-span-4 xl:col-span-3 rounded-xl border border-outline-variant bg-surface-container flex flex-col overflow-hidden">
          <div className="border-b border-outline-variant bg-surface-container-low p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-title-md text-on-surface">
                Notes ({visibleNotes.length})
              </h2>
              <div className="flex items-center gap-1 relative">
                <button
                  type="button"
                  onClick={() => void handleCreateNote()}
                  className="twh-btn twh-btn-primary h-8 px-2.5 text-xs"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    add
                  </span>
                  <span>New</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setTemplateMenuOpen((v) => !v);
                  }}
                  title="New from template"
                  className="twh-btn twh-btn-secondary h-8 px-2"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    auto_awesome_mosaic
                  </span>
                </button>

                {templateMenuOpen && (
                  <div
                    onMouseDown={(e) => e.stopPropagation()}
                    className="twh-dd-menu right-0 top-9 w-52"
                  >
                    {NOTE_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => void handleCreateNote(tpl)}
                        className="twh-dd-option"
                      >
                        <span className="flex items-center gap-2">
                          <span className="material-symbols-outlined text-sm text-secondary">
                            {tpl.icon}
                          </span>
                          <span>{tpl.label}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <span className="material-symbols-outlined pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-sm text-on-surface-variant">
                  search
                </span>
                <input
                  type="search"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  placeholder="Search notes..."
                  className="h-8 w-full rounded-lg border border-outline-variant bg-surface-container pl-7 pr-2 font-body text-xs text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  setSortBy((s) => (s === 'updated' ? 'title' : 'updated'))
                }
                title={`Sorted by ${sortBy}`}
                className="twh-btn twh-btn-secondary h-8 px-2 text-xs"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  sort
                </span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-outline-variant">
            {loading ? (
              <div className="p-4 flex flex-col gap-2.5">
                <div className="h-16 rounded bg-surface-container-high skeleton-bar" />
                <div className="h-16 rounded bg-surface-container-high skeleton-bar" />
                <div className="h-16 rounded bg-surface-container-high skeleton-bar" />
              </div>
            ) : visibleNotes.length === 0 ? (
              <div className="p-8 text-center flex flex-col items-center gap-2">
                <span className="material-symbols-outlined text-3xl text-on-surface-variant">
                  note_alt
                </span>
                <p className="font-title text-title-sm text-on-surface">
                  No notes here
                </p>
                <button
                  type="button"
                  onClick={() => void handleCreateNote()}
                  className="twh-btn twh-btn-primary h-8 px-3 text-xs"
                >
                  + Create Note
                </button>
              </div>
            ) : (
              visibleNotes.map((n) => {
                const isSelected = n.id === selectedNoteId;
                const linkedProj = n.projectId
                  ? projects.find((p) => p.id === n.projectId)
                  : null;
                return (
                  <div
                    key={n.id}
                    onClick={() => setSelectedNoteId(n.id)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setNoteCtxMenu({
                        note: n,
                        left: Math.min(e.clientX, window.innerWidth - 200),
                        top: Math.min(e.clientY, window.innerHeight - 200),
                      });
                    }}
                    className={`p-3 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-primary-container/50 border-l-2 border-l-primary'
                        : 'hover:bg-surface-container-high/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-title text-title-sm text-on-surface truncate">
                        {n.title}
                      </h3>
                      <div className="flex items-center gap-1 shrink-0">
                        {n.isPinned && (
                          <span className="material-symbols-outlined text-xs text-secondary">
                            push_pin
                          </span>
                        )}
                        {n.isFavorite && (
                          <span className="material-symbols-outlined text-xs text-warning">
                            star
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="mt-0.5 font-body text-xs text-on-surface-variant line-clamp-2">
                      {n.content.replace(/[#>*`]/g, '').trim() || 'Empty note'}
                    </p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 truncate">
                        {linkedProj && (
                          <span className="rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] text-tertiary truncate max-w-[110px]">
                            {linkedProj.name}
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[10px] text-on-surface-variant shrink-0">
                        {formatRelativeDate(n.updatedAt)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* RIGHT PANE: Note Editor */}
        <main className="col-span-12 md:col-span-5 xl:col-span-7 rounded-xl border border-outline-variant bg-surface-container flex flex-col overflow-hidden">
          {!activeNote ? (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center gap-3">
              <span className="material-symbols-outlined text-5xl text-secondary">
                edit_note
              </span>
              <h2 className="font-headline text-title-lg text-on-surface">
                Select or create a note
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant max-w-md">
                Write Markdown docs, copyable code blocks, checklists, and link notes directly to Projects or Tasks.
              </p>
              <button
                type="button"
                onClick={() => void handleCreateNote()}
                className="twh-btn twh-btn-primary"
              >
                + New Note
              </button>
            </div>
          ) : (
            <>
              {/* Editor Header */}
              <header className="border-b border-outline-variant bg-surface-container-low px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => {
                    const next = e.target.value;
                    setTitleDraft(next);
                    scheduleAutosave(activeNote.id, next, contentDraft);
                  }}
                  placeholder="Note title..."
                  className="min-w-[180px] flex-1 bg-transparent font-headline text-title-lg text-on-surface focus:outline-none"
                />

                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[11px] ${
                      saveState === 'saving'
                        ? 'bg-warning/15 text-warning'
                        : saveState === 'error'
                        ? 'bg-error/15 text-error'
                        : 'bg-success/15 text-success'
                    }`}
                  >
                    {saveState === 'saving'
                      ? 'Saving...'
                      : saveState === 'error'
                      ? 'Error'
                      : 'Saved'}
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      void persistNoteUpdate(activeNote.id, {
                        isPinned: !activeNote.isPinned,
                      })
                    }
                    title={activeNote.isPinned ? 'Unpin' : 'Pin'}
                    className={`twh-btn-icon h-8 w-8 ${
                      activeNote.isPinned ? 'text-secondary' : ''
                    }`}
                  >
                    <span className="material-symbols-outlined text-base">
                      push_pin
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void persistNoteUpdate(activeNote.id, {
                        isFavorite: !activeNote.isFavorite,
                      })
                    }
                    title={activeNote.isFavorite ? 'Remove favorite' : 'Favorite'}
                    className={`twh-btn-icon h-8 w-8 ${
                      activeNote.isFavorite ? 'text-warning' : ''
                    }`}
                  >
                    <span className="material-symbols-outlined text-base">
                      star
                    </span>
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setExportMenuOpen((v) => !v);
                      }}
                      className="twh-btn twh-btn-secondary h-8 px-2.5 text-xs"
                    >
                      <span className="material-symbols-outlined text-sm">
                        download
                      </span>
                      <span>Export</span>
                    </button>
                    {exportMenuOpen && (
                      <div
                        onMouseDown={(e) => e.stopPropagation()}
                        className="twh-dd-menu right-0 top-9 w-44"
                      >
                        {(
                          [
                            { fmt: 'md', label: 'Markdown (.md)' },
                            { fmt: 'txt', label: 'Plain Text (.txt)' },
                            { fmt: 'html', label: 'HTML (.html)' },
                            { fmt: 'pdf', label: 'PDF (.pdf)' },
                          ] as const
                        ).map((item) => (
                          <button
                            key={item.fmt}
                            type="button"
                            onClick={() => void handleExport(item.fmt)}
                            className="twh-dd-option"
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        title: 'Delete Note',
                        message: `Delete "${activeNote.title}"? This action cannot be undone.`,
                        onConfirm: () => handleDeleteNote(activeNote.id),
                      })
                    }
                    title="Delete note"
                    className="twh-btn-icon h-8 w-8 hover:text-error"
                  >
                    <span className="material-symbols-outlined text-base">
                      delete
                    </span>
                  </button>
                </div>
              </header>

              {/* Linking & Tags Strip (Single Source of Truth) */}
              <div className="border-b border-outline-variant px-4 py-2 flex flex-wrap items-center gap-2 bg-surface-container-low/40">
                <div className="w-40">
                  <CustomDropdown
                    value={activeNote.folderId ?? ''}
                    options={folderOptions}
                    fullWidth
                    ariaLabel="Note folder"
                    onChange={(fid) =>
                      void persistNoteUpdate(activeNote.id, {
                        folderId: fid || null,
                      })
                    }
                  />
                </div>
                <div className="w-44">
                  <CustomDropdown
                    value={activeNote.projectId ?? ''}
                    options={projectOptions}
                    fullWidth
                    ariaLabel="Linked project"
                    onChange={(pid) =>
                      void persistNoteUpdate(activeNote.id, {
                        projectId: pid || null,
                      })
                    }
                  />
                </div>
                <div className="w-48">
                  <CustomDropdown
                    value={activeNote.taskId ?? ''}
                    options={taskOptions}
                    fullWidth
                    ariaLabel="Linked task"
                    onChange={(tid) =>
                      void persistNoteUpdate(activeNote.id, {
                        taskId: tid || null,
                      })
                    }
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1 ml-auto">
                  {activeNote.tags.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container px-2 py-0.5 font-mono text-[11px] text-secondary"
                    >
                      #{t}
                      <button
                        type="button"
                        onClick={() =>
                          void persistNoteUpdate(activeNote.id, {
                            tags: activeNote.tags.filter((x) => x !== t),
                          })
                        }
                        className="hover:text-error"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = newTag.trim().replace(/^#/, '');
                      if (!clean) return;
                      if (!activeNote.tags.includes(clean)) {
                        void persistNoteUpdate(activeNote.id, {
                          tags: [...activeNote.tags, clean],
                        });
                      }
                      setNewTag('');
                    }}
                  >
                    <input
                      type="text"
                      value={newTag}
                      onChange={(e) => setNewTag(e.target.value)}
                      placeholder="+ tag"
                      className="h-7 w-20 rounded-full border border-outline-variant bg-surface-container px-2.5 font-mono text-[11px] text-on-surface placeholder:text-on-surface-variant focus:w-28 focus:border-primary focus:outline-none transition-all"
                    />
                  </form>
                </div>
              </div>

              {/* Formatting Toolbar + Mode Switcher */}
              <div className="border-b border-outline-variant px-4 py-1.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => insertAtCursor('# ', '', 'Heading')}
                    className="twh-btn twh-btn-ghost h-7 px-2 font-mono text-xs"
                  >
                    H1
                  </button>
                  <button
                    type="button"
                    onClick={() => insertAtCursor('## ', '', 'Section')}
                    className="twh-btn twh-btn-ghost h-7 px-2 font-mono text-xs"
                  >
                    H2
                  </button>
                  <button
                    type="button"
                    onClick={() => insertAtCursor('**', '**', 'bold')}
                    className="twh-btn twh-btn-ghost h-7 px-2 font-bold text-xs"
                  >
                    B
                  </button>
                  <button
                    type="button"
                    onClick={() => insertAtCursor('*', '*', 'italic')}
                    className="twh-btn twh-btn-ghost h-7 px-2 italic text-xs"
                  >
                    I
                  </button>
                  <button
                    type="button"
                    onClick={() => insertAtCursor('- [ ] ', '', 'Task item')}
                    title="Checklist"
                    className="twh-btn twh-btn-ghost h-7 px-2 text-xs"
                  >
                    <span className="material-symbols-outlined text-sm">
                      check_box
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => insertAtCursor('> ', '', 'Quote')}
                    title="Quote"
                    className="twh-btn twh-btn-ghost h-7 px-2 text-xs"
                  >
                    <span className="material-symbols-outlined text-sm">
                      format_quote
                    </span>
                  </button>
                  <div className="flex items-center gap-1">
                    <div className="w-32">
                      <CustomDropdown
                        value={codeLang}
                        options={CODE_LANG_OPTIONS}
                        fullWidth
                        ariaLabel="Code language"
                        onChange={setCodeLang}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        insertAtCursor(
                          `\n\`\`\`${codeLang}\n`,
                          '\n```\n',
                          '// code here'
                        )
                      }
                      title="Insert code block"
                      className="twh-btn twh-btn-secondary h-7 px-2 text-xs"
                    >
                      <span className="material-symbols-outlined text-sm">
                        code
                      </span>
                      <span>Code</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleAttachFile()}
                    title="Attach file"
                    className="twh-btn twh-btn-secondary h-7 px-2 text-xs"
                  >
                    <span className="material-symbols-outlined text-sm">
                      attach_file
                    </span>
                    <span>Attach</span>
                  </button>
                </div>

                <div className="inline-flex h-7 items-center rounded-lg border border-outline-variant bg-surface-container-low p-0.5">
                  {(
                    [
                      { id: 'write', label: 'Write' },
                      { id: 'split', label: 'Split' },
                      { id: 'preview', label: 'Preview' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setEditorMode(m.id)}
                      className={`h-5 rounded px-2 font-label text-[11px] transition-colors ${
                        editorMode === m.id
                          ? 'bg-primary text-on-primary'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Editor & Live Preview */}
              <div
                className={`flex-1 grid min-h-[380px] ${
                  editorMode === 'split'
                    ? 'grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-outline-variant'
                    : 'grid-cols-1'
                }`}
              >
                {editorMode !== 'preview' && (
                  <textarea
                    ref={textareaRef}
                    value={contentDraft}
                    onChange={(e) => {
                      const next = e.target.value;
                      setContentDraft(next);
                      scheduleAutosave(activeNote.id, titleDraft, next);
                    }}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                        e.preventDefault();
                        void persistNoteUpdate(activeNote.id, {
                          title: titleDraft,
                          content: contentDraft,
                        });
                      }
                    }}
                    placeholder="Write Markdown notes here..."
                    className="h-full w-full resize-none bg-transparent p-4 font-mono text-mono-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none leading-relaxed"
                  />
                )}

                {editorMode !== 'write' && (
                  <div className="h-full overflow-y-auto p-4 bg-surface-container-low/30">
                    <NoteMarkdownPreview
                      content={contentDraft}
                      onToggleCheckbox={handleToggleCheckboxInPreview}
                    />
                  </div>
                )}
              </div>

              {/* Attachments Strip */}
              {activeNote.attachments.length > 0 && (
                <footer className="border-t border-outline-variant bg-surface-container-low px-4 py-2 flex flex-wrap items-center gap-2">
                  <span className="font-label text-[11px] text-on-surface-variant">
                    Attachments:
                  </span>
                  {activeNote.attachments.map((att) => (
                    <div
                      key={att.id}
                      className="inline-flex items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container px-2 py-1 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          void window.twhDesk?.openResourcePath(att.filePath)
                        }
                        className="flex items-center gap-1 text-on-surface hover:text-secondary"
                      >
                        <span className="material-symbols-outlined text-sm text-secondary">
                          description
                        </span>
                        <span className="max-w-[140px] truncate">{att.title}</span>
                        <span className="font-mono text-[10px] text-on-surface-variant">
                          ({formatBytes(att.sizeBytes)})
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void window.twhDesk
                            ?.deleteNoteAttachment(att.id)
                            .then(() =>
                              setNotes((prev) =>
                                prev.map((n) =>
                                  n.id === activeNote.id
                                    ? {
                                        ...n,
                                        attachments: n.attachments.filter(
                                          (a) => a.id !== att.id
                                        ),
                                      }
                                    : n
                                )
                              )
                            )
                        }
                        className="text-on-surface-variant hover:text-error"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </footer>
              )}
            </>
          )}
        </main>
      </div>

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
              void handleCreateNote(undefined, fid);
            }}
            className="twh-dd-option"
          >
            New Note Here
          </button>
          <button
            type="button"
            onClick={() => {
              const fid = folderCtxMenu.folder.id;
              setFolderCtxMenu(null);
              setNewFolderParentId(fid);
              setCreatingFolder(true);
            }}
            className="twh-dd-option"
          >
            New Subfolder
          </button>
          <button
            type="button"
            onClick={() => {
              const f = folderCtxMenu.folder;
              setFolderCtxMenu(null);
              setRenamingFolderId(f.id);
              setRenameFolderDraft(f.name);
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
                message: `Delete folder "${f.name}"? Notes inside will move to All Notes.`,
                onConfirm: () => handleDeleteFolder(f.id),
              });
            }}
            className="twh-dd-option text-error"
          >
            Delete Folder
          </button>
        </div>
      )}

      {/* Note Right-Click Context Menu */}
      {noteCtxMenu && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="animate-modal-enter fixed z-50 w-44 rounded-lg border border-outline bg-surface-container p-1 shadow-xl"
          style={{ left: `${noteCtxMenu.left}px`, top: `${noteCtxMenu.top}px` }}
        >
          <button
            type="button"
            onClick={() => {
              const n = noteCtxMenu.note;
              setNoteCtxMenu(null);
              void persistNoteUpdate(n.id, { isPinned: !n.isPinned });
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
              void persistNoteUpdate(n.id, { isFavorite: !n.isFavorite });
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
