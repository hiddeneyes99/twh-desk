import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  FolderRecord,
  NoteExportFormat,
  NoteRecord,
  NoteSearchHit,
  NoteTemplateRecord,
} from '../../../shared/notes';
import type { EntityLinkRecord, ProjectRecord } from '../../../shared/projects';
import type { TaskRecord } from '../../../shared/tasks';
import type { AppRouteTarget } from '../../../shared/workspace';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../common/AsyncState';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';
import { ToastStack, type ToastItem } from '../common/ToastStack';
import { TipTapMarkdownEditor } from './TipTapMarkdownEditor';

export interface NotesPageProps {
  searchQuery?: string;
  routeTarget?: AppRouteTarget | null;
  onConsumeTarget?: () => void;
  onNavigateTarget?: (target: AppRouteTarget) => void;
}

type NoteCollectionFilter = 'all' | 'pinned' | 'favorites';
type SaveStatus = 'saved' | 'dirty' | 'saving' | 'error';

interface NoteDraftPatch {
  title: string;
  contentMarkdown: string;
  contentJson: string | null;
  tags: string[];
  folderId: string | null;
}

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return iso;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
}

function stripMarkdownPreview(md: string): string {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*`~_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function NotesPage({
  searchQuery = '',
  routeTarget = null,
  onConsumeTarget,
  onNavigateTarget,
}: NotesPageProps) {
  const [folders, setFolders] = useState<FolderRecord[]>([]);
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [templates, setTemplates] = useState<NoteTemplateRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [autosaveMs, setAutosaveMs] = useState(500);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Navigation
  const [collectionFilter, setCollectionFilter] =
    useState<NoteCollectionFilter>('all');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null | 'any'>(
    'any'
  );
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [localSearch, setLocalSearch] = useState('');
  const [ftsHits, setFtsHits] = useState<NoteSearchHit[] | null>(null);
  const [expandedFolderIds, setExpandedFolderIds] = useState<Set<string>>(
    () => new Set()
  );

  // Active Note & Editor State
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [noteLinks, setNoteLinks] = useState<EntityLinkRecord[]>([]);
  const [titleDraft, setTitleDraft] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);

  // Folder CRUD UI
  const [creatingFolderParentId, setCreatingFolderParentId] = useState<
    string | null | undefined
  >(undefined);
  const [newFolderName, setNewFolderName] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderName, setRenameFolderName] = useState('');
  const [folderToDelete, setFolderToDelete] = useState<FolderRecord | null>(null);

  // Modals & Popovers
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateDesc, setTemplateDesc] = useState('');
  const [linkProjectId, setLinkProjectId] = useState('');
  const [linkTaskId, setLinkTaskId] = useState('');
  const [noteToDelete, setNoteToDelete] = useState<NoteRecord | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pendingDraftRef = useRef<{ noteId: string; patch: NoteDraftPatch } | null>(
    null
  );
  const autosaveTimerRef = useRef<number | null>(null);
  const activeNoteIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeNoteIdRef.current = activeNoteId;
  }, [activeNoteId]);

  const pushToast = useCallback(
    (message: string, variant: ToastItem['variant'] = 'info') => {
      setToasts((prev) => [
        ...prev,
        { id: `${Date.now()}-${Math.random()}`, message, variant },
      ]);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadWorkspaceData = useCallback(async (silent = false) => {
    const api = window.twhDesk;
    if (!api) {
      setError('Notes IPC bridge is unavailable.');
      setLoading(false);
      return;
    }

    if (!silent) setLoading(true);
    setError(null);
    try {
      const [
        foldersRes,
        notesRes,
        templatesRes,
        projectsRes,
        tasksRes,
        settingsRes,
      ] = await Promise.allSettled([
        api.listFolders('notes'),
        api.listNotes(),
        api.listNoteTemplates(),
        api.listProjects(),
        api.listTasks(),
        api.getAllSettings(),
      ]);

      if (foldersRes.status === 'fulfilled') setFolders(foldersRes.value);
      if (notesRes.status === 'fulfilled') {
        setNotes(notesRes.value);
        setActiveNoteId((prev) => {
          if (prev && notesRes.value.some((n) => n.id === prev)) return prev;
          return notesRes.value[0]?.id ?? null;
        });
      }
      if (templatesRes.status === 'fulfilled') setTemplates(templatesRes.value);
      if (projectsRes.status === 'fulfilled') setProjects(projectsRes.value);
      if (tasksRes.status === 'fulfilled') setTasks(tasksRes.value);
      if (settingsRes.status === 'fulfilled') {
        const ms = settingsRes.value.notesFiles?.autosaveDebounceMs;
        if (typeof ms === 'number' && ms >= 150) {
          setAutosaveMs(ms);
        }
      }

      if (notesRes.status === 'rejected') {
        setError('Failed to load notes from SQLite.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspaceData(false);
  }, [loadWorkspaceData]);

  // Listen for entity changes across modules
  useEffect(() => {
    const api = window.twhDesk;
    if (!api?.onEntityChanged) return;
    return api.onEntityChanged((event) => {
      if (
        event.domain === 'notes' ||
        event.domain === 'folders' ||
        event.domain === 'links' ||
        event.domain === 'files' ||
        event.domain === 'projects' ||
        event.domain === 'tasks'
      ) {
        void loadWorkspaceData(true);
      }
    });
  }, [loadWorkspaceData]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) ?? null,
    [notes, activeNoteId]
  );

  // Sync title draft & load entity links when switching active note
  useEffect(() => {
    if (!activeNote) {
      setTitleDraft('');
      setNoteLinks([]);
      return;
    }
    setTitleDraft(activeNote.title);
    setSaveStatus(
      pendingDraftRef.current?.noteId === activeNote.id ? 'dirty' : 'saved'
    );
    setSaveError(null);

    const api = window.twhDesk;
    if (!api) return;
    let mounted = true;
    void api
      .listLinksFor('note', activeNote.id)
      .then((res) => {
        if (mounted) setNoteLinks(res);
      })
      .catch(() => {
        if (mounted) setNoteLinks([]);
      });
    return () => {
      mounted = false;
    };
  }, [activeNote?.id]);

  // Refresh links when notes/links change
  const refreshActiveLinks = useCallback(async (noteId: string) => {
    const api = window.twhDesk;
    if (!api) return;
    try {
      const res = await api.listLinksFor('note', noteId);
      if (activeNoteIdRef.current === noteId) {
        setNoteLinks(res);
      }
    } catch {
      // ignore
    }
  }, []);

  // Consume deep-link route target
  useEffect(() => {
    if (!routeTarget) return;
    if (routeTarget.noteId) {
      setCollectionFilter('all');
      setSelectedFolderId('any');
      setSelectedTag(null);
      setActiveNoteId(routeTarget.noteId);
      onConsumeTarget?.();
    } else if (routeTarget.folderId) {
      setCollectionFilter('all');
      setSelectedFolderId(routeTarget.folderId);
      setSelectedTag(null);
      onConsumeTarget?.();
    }
  }, [routeTarget, onConsumeTarget]);

  // FTS5 search
  const effectiveSearch = (localSearch || searchQuery).trim();
  useEffect(() => {
    const api = window.twhDesk;
    if (!api || !effectiveSearch) {
      setFtsHits(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void api
        .searchNotes(effectiveSearch)
        .then((hits) => {
          if (!cancelled) setFtsHits(hits);
        })
        .catch(() => {
          if (!cancelled) setFtsHits(null);
        });
    }, 140);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [effectiveSearch]);

  // Flush autosave helper
  const flushSave = useCallback(async () => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    const pending = pendingDraftRef.current;
    if (!pending) return;

    const api = window.twhDesk;
    if (!api) return;

    pendingDraftRef.current = null;
    setSaveStatus('saving');
    setSaveError(null);
    try {
      const updated = await api.updateNote(pending.noteId, {
        title: pending.patch.title.trim() || 'Untitled Note',
        contentMarkdown: pending.patch.contentMarkdown,
        contentJson: pending.patch.contentJson,
        tags: pending.patch.tags,
        folderId: pending.patch.folderId,
      });
      setNotes((prev) =>
        prev.map((n) => (n.id === updated.id ? updated : n))
      );
      if (activeNoteIdRef.current === updated.id) {
        setSaveStatus(pendingDraftRef.current ? 'dirty' : 'saved');
      }
    } catch (err) {
      pendingDraftRef.current = pending;
      setSaveStatus('error');
      setSaveError(err instanceof Error ? err.message : 'Autosave failed.');
    }
  }, []);

  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
      }
      if (pendingDraftRef.current) {
        const pending = pendingDraftRef.current;
        pendingDraftRef.current = null;
        void window.twhDesk?.updateNote(pending.noteId, {
          title: pending.patch.title.trim() || 'Untitled Note',
          contentMarkdown: pending.patch.contentMarkdown,
          contentJson: pending.patch.contentJson,
          tags: pending.patch.tags,
          folderId: pending.patch.folderId,
        });
      }
    };
  }, []);

  const scheduleAutosave = useCallback(
    (noteId: string, partial: Partial<NoteDraftPatch>) => {
      const currentNote = notes.find((n) => n.id === noteId);
      const base: NoteDraftPatch =
        pendingDraftRef.current?.noteId === noteId
          ? pendingDraftRef.current.patch
          : {
              title: currentNote?.title ?? titleDraft,
              contentMarkdown: currentNote?.contentMarkdown ?? '',
              contentJson: currentNote?.contentJson ?? null,
              tags: currentNote?.tags ?? [],
              folderId: currentNote?.folderId ?? null,
            };

      pendingDraftRef.current = {
        noteId,
        patch: { ...base, ...partial },
      };
      setSaveStatus('dirty');
      setSaveError(null);

      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
      }
      autosaveTimerRef.current = window.setTimeout(() => {
        void flushSave();
      }, autosaveMs);
    },
    [autosaveMs, flushSave, notes, titleDraft]
  );

  // Ctrl+S manual save
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        if (activeNoteIdRef.current) {
          e.preventDefault();
          void flushSave();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flushSave]);

  const handleSelectNote = async (noteId: string) => {
    if (noteId === activeNoteId) return;
    await flushSave();
    setActiveNoteId(noteId);
    setExportMenuOpen(false);
    setTemplateMenuOpen(false);
  };

  // Folder Tree Calculations
  const folderChildrenByParent = useMemo(() => {
    const map = new Map<string | null, FolderRecord[]>();
    for (const f of folders) {
      const arr = map.get(f.parentId) ?? [];
      arr.push(f);
      map.set(f.parentId, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => a.name.localeCompare(b.name));
    }
    return map;
  }, [folders]);

  const folderNoteCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of notes) {
      if (n.folderId) {
        counts.set(n.folderId, (counts.get(n.folderId) ?? 0) + 1);
      }
    }
    return counts;
  }, [notes]);

  const allTags = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of notes) {
      for (const t of n.tags) {
        map.set(t, (map.get(t) ?? 0) + 1);
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [notes]);

  const ftsHitMap = useMemo(() => {
    if (!ftsHits) return null;
    return new Map(ftsHits.map((h) => [h.noteId, h]));
  }, [ftsHits]);

  const filteredNotes = useMemo(() => {
    let list = notes;
    if (collectionFilter === 'pinned') {
      list = list.filter((n) => n.isPinned);
    } else if (collectionFilter === 'favorites') {
      list = list.filter((n) => n.isFavorite);
    }

    if (selectedFolderId !== 'any') {
      list = list.filter((n) => n.folderId === selectedFolderId);
    }

    if (selectedTag) {
      const lower = selectedTag.toLowerCase();
      list = list.filter((n) => n.tags.some((t) => t.toLowerCase() === lower));
    }

    if (effectiveSearch) {
      if (ftsHitMap) {
        list = list
          .filter((n) => ftsHitMap.has(n.id))
          .sort(
            (a, b) =>
              (ftsHitMap.get(a.id)?.rank ?? 0) - (ftsHitMap.get(b.id)?.rank ?? 0)
          );
      } else {
        const q = effectiveSearch.toLowerCase();
        list = list.filter(
          (n) =>
            n.title.toLowerCase().includes(q) ||
            n.contentMarkdown.toLowerCase().includes(q) ||
            n.tags.some((t) => t.toLowerCase().includes(q))
        );
      }
    }

    return list;
  }, [
    collectionFilter,
    effectiveSearch,
    ftsHitMap,
    notes,
    selectedFolderId,
    selectedTag,
  ]);

  // Actions: Notes CRUD
  const handleCreateNote = async (template?: NoteTemplateRecord) => {
    const api = window.twhDesk;
    if (!api) return;
    await flushSave();
    setTemplateMenuOpen(false);
    try {
      const created = await api.createNote({
        folderId: selectedFolderId === 'any' ? null : selectedFolderId,
        title: template ? template.name : 'Untitled Note',
        contentMarkdown: template ? template.contentMarkdown : '',
        templateId: template?.id ?? null,
        tags: selectedTag ? [selectedTag] : [],
      });
      setNotes((prev) => [created, ...prev]);
      setActiveNoteId(created.id);
      pushToast(
        template ? `Created note from "${template.name}".` : 'Created new note.',
        'success'
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to create note.',
        'error'
      );
    }
  };

  const handleTogglePin = async (note: NoteRecord) => {
    const api = window.twhDesk;
    if (!api) return;
    try {
      const updated = await api.updateNote(note.id, { isPinned: !note.isPinned });
      setNotes((prev) => prev.map((n) => (n.id === note.id ? updated : n)));
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to update pin.',
        'error'
      );
    }
  };

  const handleToggleFavorite = async (note: NoteRecord) => {
    const api = window.twhDesk;
    if (!api) return;
    try {
      const updated = await api.updateNote(note.id, {
        isFavorite: !note.isFavorite,
      });
      setNotes((prev) => prev.map((n) => (n.id === note.id ? updated : n)));
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to update favorite.',
        'error'
      );
    }
  };

  const handleConfirmDeleteNote = async () => {
    const api = window.twhDesk;
    if (!api || !noteToDelete) return;
    setBusyAction(true);
    try {
      if (pendingDraftRef.current?.noteId === noteToDelete.id) {
        pendingDraftRef.current = null;
      }
      await api.deleteNote(noteToDelete.id);
      setNotes((prev) => {
        const next = prev.filter((n) => n.id !== noteToDelete.id);
        if (activeNoteId === noteToDelete.id) {
          setActiveNoteId(next[0]?.id ?? null);
        }
        return next;
      });
      setNoteToDelete(null);
      pushToast('Note deleted.', 'info');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to delete note.',
        'error'
      );
    } finally {
      setBusyAction(false);
    }
  };

  // Folder CRUD
  const handleCreateFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const api = window.twhDesk;
    const trimmed = newFolderName.trim();
    if (!api || !trimmed || creatingFolderParentId === undefined) return;
    try {
      const created = await api.createFolder({
        parentId: creatingFolderParentId,
        name: trimmed,
        kind: 'notes',
      });
      setFolders((prev) => [...prev, created]);
      if (creatingFolderParentId) {
        setExpandedFolderIds((prev) => new Set(prev).add(creatingFolderParentId));
      }
      setSelectedFolderId(created.id);
      setCreatingFolderParentId(undefined);
      setNewFolderName('');
      pushToast(`Folder "${created.name}" created.`, 'success');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to create folder.',
        'error'
      );
    }
  };

  const handleRenameFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const api = window.twhDesk;
    const trimmed = renameFolderName.trim();
    if (!api || !renamingFolderId || !trimmed) return;
    try {
      const updated = await api.renameFolder(renamingFolderId, trimmed);
      setFolders((prev) =>
        prev.map((f) => (f.id === updated.id ? updated : f))
      );
      setRenamingFolderId(null);
      setRenameFolderName('');
      pushToast('Folder renamed.', 'success');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to rename folder.',
        'error'
      );
    }
  };

  const handleConfirmDeleteFolder = async () => {
    const api = window.twhDesk;
    if (!api || !folderToDelete) return;
    setBusyAction(true);
    try {
      await api.deleteFolder(folderToDelete.id);
      if (selectedFolderId === folderToDelete.id) {
        setSelectedFolderId('any');
      }
      setFolderToDelete(null);
      await loadWorkspaceData(true);
      pushToast('Folder deleted (notes moved to root).', 'info');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to delete folder.',
        'error'
      );
    } finally {
      setBusyAction(false);
    }
  };

  // Tags
  const handleAddTag = async () => {
    if (!activeNote) return;
    const cleaned = tagInput.trim().replace(/^#/, '');
    if (!cleaned) return;
    if (activeNote.tags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setTagInput('');
      return;
    }
    const nextTags = [...activeNote.tags, cleaned];
    setTagInput('');
    setNotes((prev) =>
      prev.map((n) => (n.id === activeNote.id ? { ...n, tags: nextTags } : n))
    );
    const api = window.twhDesk;
    if (api) {
      try {
        const updated = await api.updateNote(activeNote.id, { tags: nextTags });
        setNotes((prev) =>
          prev.map((n) => (n.id === updated.id ? updated : n))
        );
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : 'Failed to save tag.',
          'error'
        );
      }
    }
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    if (!activeNote) return;
    const nextTags = activeNote.tags.filter((t) => t !== tagToRemove);
    setNotes((prev) =>
      prev.map((n) => (n.id === activeNote.id ? { ...n, tags: nextTags } : n))
    );
    const api = window.twhDesk;
    if (api) {
      try {
        const updated = await api.updateNote(activeNote.id, { tags: nextTags });
        setNotes((prev) =>
          prev.map((n) => (n.id === updated.id ? updated : n))
        );
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : 'Failed to remove tag.',
          'error'
        );
      }
    }
  };

  // Linking Projects / Tasks / Files
  const handleCreateEntityLink = async (
    targetType: 'project' | 'task',
    targetId: string
  ) => {
    const api = window.twhDesk;
    if (!api || !activeNote || !targetId) return;
    try {
      await api.createLink({
        sourceType: 'note',
        sourceId: activeNote.id,
        targetType,
        targetId,
        linkRole: 'related',
      });
      await Promise.all([
        refreshActiveLinks(activeNote.id),
        loadWorkspaceData(true),
      ]);
      if (targetType === 'project') setLinkProjectId('');
      else setLinkTaskId('');
      pushToast(
        `Linked ${targetType === 'project' ? 'project' : 'task'} to note.`,
        'success'
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to create link.',
        'error'
      );
    }
  };

  const handleDeleteEntityLink = async (linkId: string) => {
    const api = window.twhDesk;
    if (!api || !activeNote) return;
    try {
      await api.deleteLink(linkId);
      await Promise.all([
        refreshActiveLinks(activeNote.id),
        loadWorkspaceData(true),
      ]);
      pushToast('Link removed.', 'info');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to remove link.',
        'error'
      );
    }
  };

  const handleAttachFile = async () => {
    const api = window.twhDesk;
    if (!api || !activeNote) return;
    try {
      const file = await api.attachNoteFile(activeNote.id);
      if (file) {
        await refreshActiveLinks(activeNote.id);
        pushToast(`Attached "${file.displayName}".`, 'success');
      }
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to attach file.',
        'error'
      );
    }
  };

  const handleExportNote = async (format: NoteExportFormat) => {
    const api = window.twhDesk;
    if (!api || !activeNote) return;
    setExportMenuOpen(false);
    await flushSave();
    try {
      const res = await api.exportNote(activeNote.id, format);
      if (res.cancelled) {
        pushToast('Export cancelled.', 'info');
      } else {
        pushToast(
          `Exported as .${res.format.toUpperCase()}${
            res.filePath ? `: ${res.filePath}` : ''
          }`,
          'success'
        );
      }
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to export note.',
        'error'
      );
    }
  };

  const handleSaveAsTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const api = window.twhDesk;
    if (!api || !activeNote) return;
    const name = templateName.trim();
    if (!name) return;
    setBusyAction(true);
    try {
      const created = await api.createNoteTemplate({
        name,
        description: templateDesc.trim() || `Template from "${activeNote.title}"`,
        contentMarkdown:
          pendingDraftRef.current?.noteId === activeNote.id
            ? pendingDraftRef.current.patch.contentMarkdown
            : activeNote.contentMarkdown,
      });
      setTemplates((prev) => [...prev, created]);
      setSaveTemplateOpen(false);
      setTemplateName('');
      setTemplateDesc('');
      pushToast(`Saved template "${created.name}".`, 'success');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to save template.',
        'error'
      );
    } finally {
      setBusyAction(false);
    }
  };

  // Derived link lists for active note
  const linkedProjects = useMemo(() => {
    const byId = new Map(projects.map((p) => [p.id, p]));
    return noteLinks
      .filter(
        (l) =>
          (l.sourceType === 'note' && l.targetType === 'project') ||
          (l.targetType === 'note' && l.sourceType === 'project')
      )
      .map((l) => {
        const pid = l.targetType === 'project' ? l.targetId : l.sourceId;
        const proj = byId.get(pid);
        return {
          linkId: l.id,
          projectId: pid,
          name: proj?.name ?? l.targetTitle ?? l.sourceTitle ?? 'Project',
          iconValue: proj?.iconType === 'emoji' ? proj.iconValue : '📁',
        };
      });
  }, [noteLinks, projects]);

  const linkedTasks = useMemo(() => {
    const byId = new Map(tasks.map((t) => [t.id, t]));
    return noteLinks
      .filter(
        (l) =>
          (l.sourceType === 'note' && l.targetType === 'task') ||
          (l.targetType === 'note' && l.sourceType === 'task')
      )
      .map((l) => {
        const tid = l.targetType === 'task' ? l.targetId : l.sourceId;
        const task = byId.get(tid);
        return {
          linkId: l.id,
          taskId: tid,
          title: task?.title ?? l.targetTitle ?? l.sourceTitle ?? 'Task',
          status: task?.status,
        };
      });
  }, [noteLinks, tasks]);

  const attachedFiles = useMemo(() => {
    return noteLinks
      .filter(
        (l) =>
          (l.sourceType === 'note' && l.targetType === 'file') ||
          (l.targetType === 'note' && l.sourceType === 'file')
      )
      .map((l) => ({
        linkId: l.id,
        fileId: l.targetType === 'file' ? l.targetId : l.sourceId,
        name: l.targetTitle ?? l.sourceTitle ?? 'Attached File',
      }));
  }, [noteLinks]);

  const folderDropdownOptions = useMemo<DropdownOption<string>[]>(
    () => [
      { value: '__root__', label: 'No Folder (Root)', icon: 'home' },
      ...folders.map((f) => ({
        value: f.id,
        label: f.name,
        icon: 'folder',
      })),
    ],
    [folders]
  );

  const projectLinkOptions = useMemo<DropdownOption<string>[]>(() => {
    const linkedSet = new Set(linkedProjects.map((p) => p.projectId));
    return [
      { value: '', label: 'Link Project...', icon: 'folder_special' },
      ...projects
        .filter((p) => !linkedSet.has(p.id))
        .map((p) => ({
          value: p.id,
          label: p.name,
          icon: 'folder_special',
        })),
    ];
  }, [linkedProjects, projects]);

  const taskLinkOptions = useMemo<DropdownOption<string>[]>(() => {
    const linkedSet = new Set(linkedTasks.map((t) => t.taskId));
    return [
      { value: '', label: 'Link Task...', icon: 'check_circle' },
      ...tasks
        .filter((t) => !linkedSet.has(t.id))
        .slice(0, 60)
        .map((t) => ({
          value: t.id,
          label: t.title,
          icon: t.status === 'completed' ? 'task_alt' : 'radio_button_unchecked',
        })),
    ];
  }, [linkedTasks, tasks]);

  const renderFolderBranch = (folder: FolderRecord, depth: number) => {
    const children = folderChildrenByParent.get(folder.id) ?? [];
    const isExpanded = expandedFolderIds.has(folder.id);
    const isSelected = selectedFolderId === folder.id;
    const isRenaming = renamingFolderId === folder.id;
    const count = folderNoteCounts.get(folder.id) ?? 0;

    return (
      <div key={folder.id}>
        {isRenaming ? (
          <form
            onSubmit={(e) => void handleRenameFolderSubmit(e)}
            className="flex items-center gap-1 py-1"
            style={{ paddingLeft: `${depth * 12 + 6}px` }}
          >
            <input
              type="text"
              autoFocus
              value={renameFolderName}
              onChange={(e) => setRenameFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setRenamingFolderId(null);
              }}
              className="h-7 flex-1 min-w-0 rounded border border-primary bg-surface-container-low px-2 font-body text-body-sm text-on-surface focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Save folder name"
              className="inline-flex h-6 w-6 items-center justify-center rounded bg-primary text-on-primary"
            >
              <span className="material-symbols-outlined text-sm">check</span>
            </button>
          </form>
        ) : (
          <div
            className={`group flex items-center gap-1 rounded-md pr-1.5 py-1.5 cursor-pointer transition-colors ${
              isSelected
                ? 'bg-primary-container text-on-primary-container font-semibold'
                : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
            }`}
            style={{ paddingLeft: `${depth * 12 + 6}px` }}
            onClick={() => {
              setCollectionFilter('all');
              setSelectedFolderId(folder.id);
            }}
          >
            <button
              type="button"
              aria-label={isExpanded ? 'Collapse folder' : 'Expand folder'}
              onClick={(e) => {
                e.stopPropagation();
                setExpandedFolderIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(folder.id)) next.delete(folder.id);
                  else next.add(folder.id);
                  return next;
                });
              }}
              className={`inline-flex h-5 w-5 items-center justify-center rounded shrink-0 ${
                children.length > 0 ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              <span className="material-symbols-outlined text-sm">
                {isExpanded ? 'expand_more' : 'chevron_right'}
              </span>
            </button>

            <span
              className={`material-symbols-outlined text-[17px] shrink-0 ${
                isSelected ? 'text-secondary' : 'text-warning'
              }`}
              aria-hidden="true"
            >
              {isExpanded ? 'folder_open' : 'folder'}
            </span>
            <span className="truncate font-body text-body-sm flex-1">
              {folder.name}
            </span>
            {count > 0 && (
              <span className="font-mono text-[11px] opacity-75 tabular-nums mr-0.5">
                {count}
              </span>
            )}

            <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                title="New Subfolder"
                onClick={(e) => {
                  e.stopPropagation();
                  setCreatingFolderParentId(folder.id);
                  setNewFolderName('');
                }}
                className="inline-flex h-5 w-5 items-center justify-center rounded hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[13px]">
                  create_new_folder
                </span>
              </button>
              <button
                type="button"
                title="Rename Folder"
                onClick={(e) => {
                  e.stopPropagation();
                  setRenamingFolderId(folder.id);
                  setRenameFolderName(folder.name);
                }}
                className="inline-flex h-5 w-5 items-center justify-center rounded hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[13px]">edit</span>
              </button>
              <button
                type="button"
                title="Delete Folder"
                onClick={(e) => {
                  e.stopPropagation();
                  setFolderToDelete(folder);
                }}
                className="inline-flex h-5 w-5 items-center justify-center rounded hover:bg-error/20 hover:text-error"
              >
                <span className="material-symbols-outlined text-[13px]">delete</span>
              </button>
            </div>
          </div>
        )}

        {isExpanded && children.length > 0 && (
          <div className="flex flex-col gap-0.5 mt-0.5">
            {children.map((child) => renderFolderBranch(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const rootNoteFolders = folderChildrenByParent.get(null) ?? [];

  return (
    <div className="col-span-12 flex flex-col gap-gutter-lg animate-page-enter">
      {/* Header */}
      <section className="flex flex-wrap items-center justify-between gap-gutter-md rounded-lg border border-outline-variant bg-surface-container p-gutter-xl shadow-sm">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Notes Workspace
          </h1>
          <p className="mt-1 font-body text-body-md text-on-surface-variant">
            TipTap rich-text &amp; Markdown knowledge base with FTS5 search,
            templates, attachments, and entity links.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <div className="relative">
            <button
              type="button"
              onClick={() => setTemplateMenuOpen((prev) => !prev)}
              className="twh-btn twh-btn-secondary"
            >
              <span className="material-symbols-outlined text-[18px] text-secondary" aria-hidden="true">
                auto_awesome
              </span>
              <span>From Template</span>
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                expand_more
              </span>
            </button>

            {templateMenuOpen && (
              <div className="absolute right-0 top-[calc(100%+6px)] z-50 w-72 rounded-lg border border-outline bg-surface-container p-1.5 shadow-2xl">
                <div className="px-2.5 py-1.5 font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
                  Note Templates
                </div>
                <div className="max-h-72 overflow-y-auto flex flex-col gap-1">
                  {templates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => void handleCreateNote(tpl)}
                      className="flex flex-col gap-0.5 rounded-md px-2.5 py-2 text-left hover:bg-surface-container-high transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-lg text-on-surface">
                          {tpl.name}
                        </span>
                        {tpl.isBuiltin && (
                          <span className="rounded bg-primary-container px-1.5 py-0.5 font-mono text-[10px] text-on-primary-container">
                            Built-in
                          </span>
                        )}
                      </div>
                      {tpl.description && (
                        <span className="font-body text-[11px] text-on-surface-variant line-clamp-2">
                          {tpl.description}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleCreateNote()}
            className="twh-btn twh-btn-primary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span>New Note</span>
          </button>
        </div>
      </section>

      {error && (
        <ErrorBanner message={error} onRetry={() => void loadWorkspaceData(false)} />
      )}

      {loading ? (
        <LoadingSkeleton rows={6} label="Loading notes workspace..." />
      ) : (
        <div className="grid grid-cols-12 gap-gutter-lg items-stretch min-h-[680px]">
          {/* Left Column: Folders, Smart Views & Tags */}
          <aside className="col-span-12 md:col-span-3 xl:col-span-2 rounded-lg border border-outline-variant bg-surface-container p-3 flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <div className="px-2 py-1 font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
                Library
              </div>
              {(
                [
                  {
                    id: 'all',
                    label: 'All Notes',
                    icon: 'description',
                    count: notes.length,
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
                const active =
                  collectionFilter === item.id &&
                  selectedFolderId === 'any' &&
                  !selectedTag;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setCollectionFilter(item.id);
                      setSelectedFolderId('any');
                      setSelectedTag(null);
                    }}
                    className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 font-body text-body-sm transition-colors ${
                      active
                        ? 'bg-primary-container text-on-primary-container font-semibold'
                        : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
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
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between px-2 py-1">
                <span className="font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
                  Folders
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingFolderParentId(null);
                    setNewFolderName('');
                  }}
                  title="New Folder"
                  aria-label="New Folder"
                  className="inline-flex h-6 w-6 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    create_new_folder
                  </span>
                </button>
              </div>

              {creatingFolderParentId !== undefined && (
                <form
                  onSubmit={(e) => void handleCreateFolderSubmit(e)}
                  className="flex items-center gap-1 px-1 py-1"
                >
                  <input
                    type="text"
                    autoFocus
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setCreatingFolderParentId(undefined);
                    }}
                    placeholder="Folder name..."
                    className="h-7 flex-1 min-w-0 rounded border border-primary bg-surface-container-low px-2 font-body text-body-sm text-on-surface focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Create folder"
                    className="inline-flex h-7 w-7 items-center justify-center rounded bg-primary text-on-primary"
                  >
                    <span className="material-symbols-outlined text-sm">check</span>
                  </button>
                </form>
              )}

              <button
                type="button"
                onClick={() => {
                  setCollectionFilter('all');
                  setSelectedFolderId(null);
                }}
                className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 font-body text-body-sm transition-colors ${
                  selectedFolderId === null
                    ? 'bg-primary-container text-on-primary-container font-semibold'
                    : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    inbox
                  </span>
                  <span>Unfiled</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums opacity-80">
                  {notes.filter((n) => n.folderId === null).length}
                </span>
              </button>

              {rootNoteFolders.map((folder) => renderFolderBranch(folder, 0))}
            </div>

            {/* Tags */}
            {allTags.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between px-2">
                  <span className="font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
                    Tags
                  </span>
                  {selectedTag && (
                    <button
                      type="button"
                      onClick={() => setSelectedTag(null)}
                      className="font-label text-[11px] text-secondary hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1 px-1">
                  {allTags.map(([tag, count]) => {
                    const active =
                      selectedTag?.toLowerCase() === tag.toLowerCase();
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setSelectedTag(active ? null : tag)
                        }
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-label text-[11px] transition-colors ${
                          active
                            ? 'border-primary bg-primary-container text-on-primary-container'
                            : 'border-outline-variant bg-surface-container-low text-on-surface-variant hover:border-outline hover:text-on-surface'
                        }`}
                      >
                        <span>#{tag}</span>
                        <span className="font-mono text-[10px] opacity-75">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>

          {/* Middle Column: Search & Note List */}
          <section className="col-span-12 md:col-span-4 xl:col-span-3 rounded-lg border border-outline-variant bg-surface-container flex flex-col overflow-hidden">
            <div className="p-3 border-b border-outline-variant flex flex-col gap-2">
              <div className="relative">
                <span
                  className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  type="search"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  placeholder="Search notes (FTS5)..."
                  aria-label="Search notes"
                  className="h-9 w-full rounded-md border border-outline-variant bg-surface-container-low pl-9 pr-3 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between px-1 font-mono text-[11px] text-on-surface-variant tabular-nums">
                <span>
                  {filteredNotes.length} note{filteredNotes.length === 1 ? '' : 's'}
                </span>
                {selectedTag && (
                  <span className="text-secondary truncate">#{selectedTag}</span>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1.5 max-h-[640px]">
              {filteredNotes.length === 0 ? (
                <div className="p-6 text-center flex flex-col items-center gap-2">
                  <span
                    className="material-symbols-outlined text-3xl text-on-surface-variant"
                    aria-hidden="true"
                  >
                    note_stack
                  </span>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    No matching notes.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCreateNote()}
                    className="twh-btn twh-btn-secondary h-8 text-label-sm"
                  >
                    + New Note
                  </button>
                </div>
              ) : (
                filteredNotes.map((note) => {
                  const isActive = note.id === activeNoteId;
                  const hit = ftsHitMap?.get(note.id);
                  const preview =
                    hit?.snippet ||
                    stripMarkdownPreview(note.contentMarkdown).slice(0, 110) ||
                    'Empty note';

                  return (
                    <div
                      key={note.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => void handleSelectNote(note.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          void handleSelectNote(note.id);
                        }
                      }}
                      className={`group rounded-md border p-3 text-left cursor-pointer transition-colors ${
                        isActive
                          ? 'border-primary bg-primary-container/35 shadow-sm'
                          : 'border-outline-variant/70 bg-surface-container-low hover:border-outline hover:bg-surface-container-high'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-title text-title-md text-on-surface truncate flex-1">
                          {note.title || 'Untitled Note'}
                        </h3>
                        <div className="flex items-center gap-1 shrink-0">
                          {note.isPinned && (
                            <span
                              className="material-symbols-outlined text-[15px] text-secondary"
                              title="Pinned"
                            >
                              push_pin
                            </span>
                          )}
                          {note.isFavorite && (
                            <span
                              className="material-symbols-outlined text-[15px] text-warning"
                              style={{ fontVariationSettings: "'FILL' 1" }}
                              title="Favorite"
                            >
                              star
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="mt-1 font-body text-[12px] text-on-surface-variant line-clamp-2">
                        {preview}
                      </p>

                      <div className="mt-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 overflow-hidden">
                          {note.tags.slice(0, 2).map((tag) => (
                            <span
                              key={tag}
                              className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[10px] text-secondary truncate"
                            >
                              #{tag}
                            </span>
                          ))}
                          {note.tags.length > 2 && (
                            <span className="font-mono text-[10px] text-on-surface-variant">
                              +{note.tags.length - 2}
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[10px] text-on-surface-variant tabular-nums shrink-0">
                          {formatRelativeTime(note.updatedAt)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Right Column: Active Note TipTap Editor & Metadata */}
          <section className="col-span-12 md:col-span-5 xl:col-span-7 rounded-lg border border-outline-variant bg-surface-container flex flex-col overflow-hidden min-h-[640px]">
            {!activeNote ? (
              <div className="flex-1 flex items-center justify-center p-8">
                <EmptyState
                  icon="edit_note"
                  title="Select or create a note"
                  description="Write rich technical notes with Markdown shortcuts, slash commands, code blocks, checklists, and project/task links."
                  actionLabel="Create First Note"
                  onAction={() => void handleCreateNote()}
                />
              </div>
            ) : (
              <>
                {/* Editor Top Header */}
                <div className="border-b border-outline-variant p-4 flex flex-col gap-3 bg-surface-container-low/50">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      aria-label="Note title"
                      value={titleDraft}
                      onChange={(e) => {
                        const nextTitle = e.target.value;
                        setTitleDraft(nextTitle);
                        setNotes((prev) =>
                          prev.map((n) =>
                            n.id === activeNote.id ? { ...n, title: nextTitle } : n
                          )
                        );
                        scheduleAutosave(activeNote.id, { title: nextTitle });
                      }}
                      placeholder="Note title..."
                      className="flex-1 min-w-[200px] bg-transparent font-headline text-headline-md text-on-surface placeholder:text-on-surface-variant focus:outline-none"
                    />

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {/* Autosave Status Pill */}
                      <span
                        role="status"
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${
                          saveStatus === 'saving'
                            ? 'border-tertiary/40 bg-tertiary/15 text-tertiary'
                            : saveStatus === 'error'
                            ? 'border-error/40 bg-error/15 text-error'
                            : saveStatus === 'dirty'
                            ? 'border-warning/40 bg-warning/15 text-warning'
                            : 'border-success/35 bg-success/10 text-success'
                        }`}
                        title={saveError ?? undefined}
                      >
                        <span
                          className={`material-symbols-outlined text-[13px] ${
                            saveStatus === 'saving' ? 'animate-spin' : ''
                          }`}
                          aria-hidden="true"
                        >
                          {saveStatus === 'saving'
                            ? 'sync'
                            : saveStatus === 'error'
                            ? 'error'
                            : saveStatus === 'dirty'
                            ? 'edit'
                            : 'check_circle'}
                        </span>
                        <span>
                          {saveStatus === 'saving'
                            ? 'Saving...'
                            : saveStatus === 'error'
                            ? 'Save failed'
                            : saveStatus === 'dirty'
                            ? 'Unsaved'
                            : 'Saved'}
                        </span>
                      </span>

                      {saveStatus !== 'saved' && (
                        <button
                          type="button"
                          onClick={() => void flushSave()}
                          className="twh-btn twh-btn-secondary h-8 px-2.5 text-label-sm"
                        >
                          Save
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void handleTogglePin(activeNote)}
                        aria-label={activeNote.isPinned ? 'Unpin note' : 'Pin note'}
                        data-tooltip={activeNote.isPinned ? 'Unpin' : 'Pin to top'}
                        className={`twh-btn-icon h-8 w-8 ${
                          activeNote.isPinned ? 'border-primary text-secondary' : ''
                        }`}
                      >
                        <span className="material-symbols-outlined text-[17px]">
                          push_pin
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleFavorite(activeNote)}
                        aria-label={
                          activeNote.isFavorite ? 'Remove favorite' : 'Add favorite'
                        }
                        data-tooltip={
                          activeNote.isFavorite ? 'Unfavorite' : 'Favorite'
                        }
                        className={`twh-btn-icon h-8 w-8 ${
                          activeNote.isFavorite ? 'border-warning text-warning' : ''
                        }`}
                      >
                        <span
                          className="material-symbols-outlined text-[17px]"
                          style={
                            activeNote.isFavorite
                              ? { fontVariationSettings: "'FILL' 1" }
                              : undefined
                          }
                        >
                          star
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setTemplateName(`${activeNote.title || 'Note'} Template`);
                          setTemplateDesc('');
                          setSaveTemplateOpen(true);
                        }}
                        aria-label="Save as template"
                        data-tooltip="Save as Template"
                        className="twh-btn-icon h-8 w-8"
                      >
                        <span className="material-symbols-outlined text-[17px]">
                          bookmark_add
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleAttachFile()}
                        aria-label="Attach file"
                        data-tooltip="Attach File"
                        className="twh-btn-icon h-8 w-8"
                      >
                        <span className="material-symbols-outlined text-[17px]">
                          attach_file
                        </span>
                      </button>

                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setExportMenuOpen((prev) => !prev)}
                          aria-label="Export note"
                          data-tooltip="Export (.md / .txt / .html / .pdf)"
                          className="twh-btn twh-btn-secondary h-8 px-2.5 text-label-sm"
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            download
                          </span>
                          <span>Export</span>
                        </button>

                        {exportMenuOpen && (
                          <div className="absolute right-0 top-[calc(100%+6px)] z-50 w-44 rounded-lg border border-outline bg-surface-container p-1 shadow-xl">
                            {(
                              [
                                { format: 'md', label: 'Markdown (.md)', icon: 'markdown' },
                                { format: 'txt', label: 'Plain Text (.txt)', icon: 'text_snippet' },
                                { format: 'html', label: 'HTML Document', icon: 'code' },
                                { format: 'pdf', label: 'PDF Document', icon: 'picture_as_pdf' },
                              ] as const
                            ).map((item) => (
                              <button
                                key={item.format}
                                type="button"
                                onClick={() => void handleExportNote(item.format)}
                                className="twh-dd-option"
                              >
                                <span className="flex items-center gap-2">
                                  <span className="material-symbols-outlined text-base text-secondary">
                                    {item.icon}
                                  </span>
                                  <span>{item.label}</span>
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setNoteToDelete(activeNote)}
                        aria-label="Delete note"
                        data-tooltip="Delete Note"
                        className="twh-btn-icon h-8 w-8 hover:text-error"
                      >
                        <span className="material-symbols-outlined text-[17px]">
                          delete
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Folder, Tags & Entity Links Bar */}
                  <div className="flex flex-wrap items-center gap-2">
                    <CustomDropdown
                      value={activeNote.folderId ?? '__root__'}
                      options={folderDropdownOptions}
                      onChange={(val) => {
                        const nextFolderId = val === '__root__' ? null : val;
                        setNotes((prev) =>
                          prev.map((n) =>
                            n.id === activeNote.id
                              ? { ...n, folderId: nextFolderId }
                              : n
                          )
                        );
                        void window.twhDesk
                          ?.updateNote(activeNote.id, { folderId: nextFolderId })
                          .then((updated) =>
                            setNotes((prev) =>
                              prev.map((n) => (n.id === updated.id ? updated : n))
                            )
                          );
                      }}
                      ariaLabel="Note folder"
                      className="h-8 text-[12px]"
                    />

                    <CustomDropdown
                      value={linkProjectId}
                      options={projectLinkOptions}
                      onChange={(pid) => {
                        setLinkProjectId(pid);
                        if (pid) void handleCreateEntityLink('project', pid);
                      }}
                      ariaLabel="Link project"
                      className="h-8 text-[12px]"
                    />

                    <CustomDropdown
                      value={linkTaskId}
                      options={taskLinkOptions}
                      onChange={(tid) => {
                        setLinkTaskId(tid);
                        if (tid) void handleCreateEntityLink('task', tid);
                      }}
                      ariaLabel="Link task"
                      className="h-8 text-[12px]"
                    />

                    {/* Tags */}
                    <div className="flex flex-wrap items-center gap-1 ml-auto">
                      {activeNote.tags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container px-2 py-0.5 font-mono text-[11px] text-secondary"
                        >
                          <span>#{tag}</span>
                          <button
                            type="button"
                            aria-label={`Remove tag ${tag}`}
                            onClick={() => void handleRemoveTag(tag)}
                            className="hover:text-error"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                      <input
                        type="text"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ',') {
                            e.preventDefault();
                            void handleAddTag();
                          }
                        }}
                        placeholder="+ tag"
                        aria-label="Add tag"
                        className="h-7 w-24 rounded-full border border-outline-variant bg-surface-container-low px-2.5 font-mono text-[11px] text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Linked Projects / Tasks / Attachments Strip */}
                  {(linkedProjects.length > 0 ||
                    linkedTasks.length > 0 ||
                    attachedFiles.length > 0) && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-outline-variant/60">
                      {linkedProjects.map((lp) => (
                        <span
                          key={lp.linkId}
                          className="inline-flex items-center gap-1 rounded-md border border-primary/35 bg-primary-container/50 px-2 py-0.5 font-label text-[11px] text-on-primary-container"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              onNavigateTarget?.({
                                route: 'projects',
                                projectId: lp.projectId,
                              })
                            }
                            className="inline-flex items-center gap-1 hover:underline"
                          >
                            <span>{lp.iconValue}</span>
                            <span>{lp.name}</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Unlink project ${lp.name}`}
                            onClick={() => void handleDeleteEntityLink(lp.linkId)}
                            className="opacity-70 hover:text-error hover:opacity-100"
                          >
                            ×
                          </button>
                        </span>
                      ))}

                      {linkedTasks.map((lt) => (
                        <span
                          key={lt.linkId}
                          className="inline-flex items-center gap-1 rounded-md border border-tertiary/35 bg-tertiary/10 px-2 py-0.5 font-label text-[11px] text-tertiary"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              onNavigateTarget?.({
                                route: 'tasks',
                                taskId: lt.taskId,
                              })
                            }
                            className="inline-flex items-center gap-1 hover:underline"
                          >
                            <span className="material-symbols-outlined text-[13px]">
                              {lt.status === 'completed'
                                ? 'task_alt'
                                : 'check_circle'}
                            </span>
                            <span className="truncate max-w-[180px]">
                              {lt.title}
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Unlink task ${lt.title}`}
                            onClick={() => void handleDeleteEntityLink(lt.linkId)}
                            className="opacity-70 hover:text-error hover:opacity-100"
                          >
                            ×
                          </button>
                        </span>
                      ))}

                      {attachedFiles.map((af) => (
                        <span
                          key={af.linkId}
                          className="inline-flex items-center gap-1 rounded-md border border-outline-variant bg-surface-container px-2 py-0.5 font-body text-[11px] text-on-surface"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              void window.twhDesk?.openFileInOs(af.fileId)
                            }
                            title="Open attachment in default app"
                            className="inline-flex items-center gap-1 hover:text-secondary"
                          >
                            <span className="material-symbols-outlined text-[13px] text-warning">
                              attach_file
                            </span>
                            <span className="truncate max-w-[160px]">
                              {af.name}
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Reveal ${af.name} in Windows Explorer`}
                            onClick={() =>
                              void window.twhDesk?.revealFileInExplorer(af.fileId)
                            }
                            className="text-on-surface-variant hover:text-on-surface"
                          >
                            <span className="material-symbols-outlined text-[13px]">
                              folder_open
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Unlink ${af.name}`}
                            onClick={() => void handleDeleteEntityLink(af.linkId)}
                            className="text-on-surface-variant hover:text-error"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* TipTap WYSIWYG + Markdown Editor */}
                <TipTapMarkdownEditor
                  noteId={activeNote.id}
                  initialMarkdown={activeNote.contentMarkdown}
                  initialJson={activeNote.contentJson}
                  onChange={({ contentMarkdown, contentJson }) => {
                    setNotes((prev) =>
                      prev.map((n) =>
                        n.id === activeNote.id
                          ? { ...n, contentMarkdown, contentJson }
                          : n
                      )
                    );
                    scheduleAutosave(activeNote.id, {
                      contentMarkdown,
                      contentJson,
                    });
                  }}
                  onUploadImage={async (payload) => {
                    const api = window.twhDesk;
                    if (!api) return null;
                    const file = await api.attachNoteFile(activeNote.id, payload);
                    if (!file) return null;
                    void refreshActiveLinks(activeNote.id);
                    pushToast(`Embedded "${file.displayName}".`, 'success');
                    return {
                      assetUrl: file.assetUrl,
                      displayName: file.displayName,
                    };
                  }}
                  onPickAndInsertImage={async () => {
                    const api = window.twhDesk;
                    if (!api) return null;
                    const file = await api.attachNoteFile(activeNote.id);
                    if (!file) return null;
                    void refreshActiveLinks(activeNote.id);
                    pushToast(`Inserted "${file.displayName}".`, 'success');
                    return {
                      assetUrl: file.assetUrl,
                      displayName: file.displayName,
                    };
                  }}
                />
              </>
            )}
          </section>
        </div>
      )}

      {/* Save as Template Modal */}
      {saveTemplateOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Save note as template"
          className="fixed inset-0 z-[75] flex items-center justify-center bg-surface/80 backdrop-blur-sm p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSaveTemplateOpen(false);
          }}
        >
          <form
            onSubmit={(e) => void handleSaveAsTemplate(e)}
            className="animate-modal-enter w-full max-w-md rounded-lg border border-outline bg-surface-container p-gutter-xl shadow-2xl flex flex-col gap-3"
          >
            <h2 className="font-headline text-title-lg text-on-surface">
              Save Note as Template
            </h2>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Template Name *
              </span>
              <input
                type="text"
                autoFocus
                required
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                className="h-9 rounded-md border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Description
              </span>
              <input
                type="text"
                value={templateDesc}
                onChange={(e) => setTemplateDesc(e.target.value)}
                placeholder="When to use this template..."
                className="h-9 rounded-md border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSaveTemplateOpen(false)}
                className="twh-btn twh-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="twh-btn twh-btn-primary"
              >
                Save Template
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(noteToDelete)}
        title="Delete Note"
        message={`Permanently delete "${noteToDelete?.title || 'Untitled Note'}"? Linked projects/tasks will remain intact.`}
        confirmLabel="Delete"
        busy={busyAction}
        onConfirm={() => void handleConfirmDeleteNote()}
        onCancel={() => setNoteToDelete(null)}
      />

      <ConfirmDialog
        open={Boolean(folderToDelete)}
        title="Delete Notes Folder"
        message={`Delete folder "${folderToDelete?.name ?? ''}"? Notes inside will become unfiled rather than deleted.`}
        confirmLabel="Delete Folder"
        busy={busyAction}
        onConfirm={() => void handleConfirmDeleteFolder()}
        onCancel={() => setFolderToDelete(null)}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
