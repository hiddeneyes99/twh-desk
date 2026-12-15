import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ExplorerEntry, ExplorerLocation } from '../../../shared/explorer';
import type { FolderKind, FolderRecord } from '../../../shared/notes';
import type { ProjectRecord } from '../../../shared/projects';
import type { AppRouteTarget } from '../../../shared/workspace';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../common/AsyncState';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';
import { ToastStack, type ToastItem } from '../common/ToastStack';
import {
  type BreadcrumbSegment,
  ExplorerBreadcrumb,
} from './ExplorerBreadcrumb';
import {
  ExplorerContextMenu,
  type ExplorerContextMenuState,
} from './ExplorerContextMenu';
import { ExplorerTree } from './ExplorerTree';
import {
  type ExplorerSortDirection,
  type ExplorerSortField,
  type ExplorerViewMode,
  ExplorerViews,
  formatFileSize,
  getEntryKey,
  getEntryTypeLabel,
  sortExplorerEntries,
} from './ExplorerViews';
import { FilePreviewModal } from './FilePreviewModal';

export interface ExplorerPageProps {
  searchQuery?: string;
  routeTarget?: AppRouteTarget | null;
  onConsumeTarget?: () => void;
  onNavigateTarget?: (target: AppRouteTarget) => void;
}

const SORT_OPTIONS: readonly DropdownOption<ExplorerSortField>[] = [
  { value: 'name', label: 'Sort: Name' },
  { value: 'kind', label: 'Sort: Type' },
  { value: 'modifiedAt', label: 'Sort: Date Modified' },
  { value: 'sizeBytes', label: 'Sort: Size' },
];

export function ExplorerPage({
  searchQuery = '',
  routeTarget = null,
  onConsumeTarget,
  onNavigateTarget,
}: ExplorerPageProps) {
  const [history, setHistory] = useState<ExplorerLocation[]>(['root']);
  const [historyIndex, setHistoryIndex] = useState(0);
  const currentLocation = history[historyIndex] ?? 'root';

  const [entries, setEntries] = useState<ExplorerEntry[]>([]);
  const [folders, setFolders] = useState<FolderRecord[]>([]);
  const [projectEntries, setProjectEntries] = useState<ExplorerEntry[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [treeCollapsed, setTreeCollapsed] = useState(false);
  const [viewMode, setViewMode] = useState<ExplorerViewMode>('details');
  const [sortField, setSortField] = useState<ExplorerSortField>('name');
  const [sortDirection, setSortDirection] = useState<ExplorerSortDirection>('asc');
  const [localSearch, setLocalSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const [contextMenu, setContextMenu] =
    useState<ExplorerContextMenuState | null>(null);
  const [previewFile, setPreviewFile] = useState<ExplorerEntry | null>(null);

  // Modals
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renameTarget, setRenameTarget] = useState<ExplorerEntry | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [linkTarget, setLinkTarget] = useState<ExplorerEntry | null>(null);
  const [linkProjectId, setLinkProjectId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ExplorerEntry | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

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

  const navigateToLocation = useCallback(
    (loc: ExplorerLocation) => {
      setSelectedKey(null);
      setContextMenu(null);
      setHistory((prev) => {
        const cur = prev[historyIndex];
        if (cur === loc) return prev;
        const next = [...prev.slice(0, historyIndex + 1), loc];
        setHistoryIndex(next.length - 1);
        return next;
      });
    },
    [historyIndex]
  );

  // Consume deep-link location
  useEffect(() => {
    if (!routeTarget?.explorerLocation) return;
    navigateToLocation(routeTarget.explorerLocation);
    onConsumeTarget?.();
  }, [navigateToLocation, onConsumeTarget, routeTarget]);

  const loadExplorerData = useCallback(
    async (silent = false) => {
      const api = window.twhDesk;
      if (!api) {
        setError('File Explorer IPC bridge is unavailable.');
        setLoading(false);
        return;
      }

      if (!silent) setLoading(true);
      setError(null);
      try {
        const [entriesRes, foldersRes, projEntriesRes, projListRes] =
          await Promise.allSettled([
            api.listExplorerEntries(currentLocation),
            api.listFolders(),
            api.listExplorerEntries('projects'),
            api.listProjects(),
          ]);

        if (entriesRes.status === 'fulfilled') {
          setEntries(entriesRes.value);
        } else {
          setError('Failed to list workspace entries.');
        }

        if (foldersRes.status === 'fulfilled') setFolders(foldersRes.value);
        if (projEntriesRes.status === 'fulfilled') {
          setProjectEntries(projEntriesRes.value);
        }
        if (projListRes.status === 'fulfilled') setProjects(projListRes.value);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to load Explorer.'
        );
      } finally {
        setLoading(false);
      }
    },
    [currentLocation]
  );

  useEffect(() => {
    void loadExplorerData(false);
  }, [loadExplorerData]);

  useEffect(() => {
    const api = window.twhDesk;
    if (!api?.onEntityChanged) return;
    return api.onEntityChanged((event) => {
      if (
        event.domain === 'files' ||
        event.domain === 'folders' ||
        event.domain === 'projects' ||
        event.domain === 'tasks' ||
        event.domain === 'notes' ||
        event.domain === 'milestones' ||
        event.domain === 'links'
      ) {
        void loadExplorerData(true);
      }
    });
  }, [loadExplorerData]);

  // History navigation
  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;

  const upLocation = useMemo<ExplorerLocation | null>(() => {
    if (currentLocation === 'root') return null;
    if (
      currentLocation === 'projects' ||
      currentLocation === 'notes' ||
      currentLocation === 'tasks' ||
      currentLocation === 'attachments'
    ) {
      return 'root';
    }
    if (currentLocation.startsWith('project:')) {
      return 'projects';
    }
    if (currentLocation.startsWith('folder:')) {
      const id = currentLocation.slice('folder:'.length);
      const folder = folders.find((f) => f.id === id);
      if (!folder) return 'root';
      if (folder.parentId) return `folder:${folder.parentId}`;
      if (folder.kind === 'notes') return 'notes';
      if (folder.kind === 'files') return 'attachments';
      return 'root';
    }
    return 'root';
  }, [currentLocation, folders]);

  const handleBack = useCallback(() => {
    if (historyIndex > 0) {
      setHistoryIndex((i) => i - 1);
      setSelectedKey(null);
    }
  }, [historyIndex]);

  const handleForward = useCallback(() => {
    if (historyIndex < history.length - 1) {
      setHistoryIndex((i) => i + 1);
      setSelectedKey(null);
    }
  }, [history.length, historyIndex]);

  const handleUp = useCallback(() => {
    if (upLocation) {
      navigateToLocation(upLocation);
    }
  }, [navigateToLocation, upLocation]);

  // Keyboard shortcuts (Alt+Left/Right/Up, F5)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        handleBack();
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        handleForward();
      } else if (e.altKey && e.key === 'ArrowUp') {
        e.preventDefault();
        handleUp();
      } else if (e.key === 'F5') {
        e.preventDefault();
        void loadExplorerData(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleBack, handleForward, handleUp, loadExplorerData]);

  // Breadcrumb segments
  const breadcrumbs = useMemo<BreadcrumbSegment[]>(() => {
    const segs: BreadcrumbSegment[] = [
      { label: 'Workspace', location: 'root', icon: 'home' },
    ];

    if (currentLocation === 'root') return segs;
    if (currentLocation === 'projects') {
      segs.push({ label: 'Projects', location: 'projects', icon: 'folder_special' });
      return segs;
    }
    if (currentLocation === 'notes') {
      segs.push({ label: 'Notes', location: 'notes', icon: 'description' });
      return segs;
    }
    if (currentLocation === 'tasks') {
      segs.push({ label: 'Tasks', location: 'tasks', icon: 'check_circle' });
      return segs;
    }
    if (currentLocation === 'attachments') {
      segs.push({ label: 'Attachments', location: 'attachments', icon: 'attach_file' });
      return segs;
    }

    if (currentLocation.startsWith('project:')) {
      const projectId = currentLocation.slice('project:'.length);
      const proj =
        projects.find((p) => p.id === projectId) ??
        projectEntries.find((p) => p.id === projectId);
      segs.push({ label: 'Projects', location: 'projects', icon: 'folder_special' });
      segs.push({
        label: proj?.name ?? 'Project Folder',
        location: currentLocation,
        icon: 'folder',
      });
      return segs;
    }

    if (currentLocation.startsWith('folder:')) {
      const folderId = currentLocation.slice('folder:'.length);
      const byId = new Map(folders.map((f) => [f.id, f]));
      const chain: FolderRecord[] = [];
      let cursor = byId.get(folderId);
      let guard = 0;
      while (cursor && guard < 20) {
        chain.unshift(cursor);
        cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
        guard += 1;
      }

      const rootKind = chain[0]?.kind;
      if (rootKind === 'notes') {
        segs.push({ label: 'Notes', location: 'notes', icon: 'description' });
      } else if (rootKind === 'files') {
        segs.push({
          label: 'Attachments',
          location: 'attachments',
          icon: 'attach_file',
        });
      }

      for (const f of chain) {
        segs.push({
          label: f.name,
          location: `folder:${f.id}`,
          icon: 'folder',
        });
      }
      return segs;
    }

    return segs;
  }, [currentLocation, folders, projectEntries, projects]);

  const effectiveQuery = (localSearch || searchQuery).trim().toLowerCase();

  const visibleEntries = useMemo(() => {
    const filtered = effectiveQuery
      ? entries.filter(
          (e) =>
            e.name.toLowerCase().includes(effectiveQuery) ||
            e.subtitle.toLowerCase().includes(effectiveQuery) ||
            (e.projectName ?? '').toLowerCase().includes(effectiveQuery)
        )
      : entries;

    return sortExplorerEntries(filtered, sortField, sortDirection);
  }, [effectiveQuery, entries, sortDirection, sortField]);

  const selectedEntry = useMemo(
    () => visibleEntries.find((e) => getEntryKey(e) === selectedKey) ?? null,
    [selectedKey, visibleEntries]
  );

  // Open / Double-Click Semantics
  const handleOpenEntry = useCallback(
    (entry: ExplorerEntry) => {
      if (
        entry.kind === 'virtual_root' ||
        entry.kind === 'folder' ||
        entry.kind === 'project_folder'
      ) {
        const dest: ExplorerLocation =
          entry.targetLocation ??
          (entry.kind === 'project_folder'
            ? `project:${entry.id}`
            : `folder:${entry.id}`);
        navigateToLocation(dest);
        return;
      }

      if (entry.kind === 'note') {
        onNavigateTarget?.({ route: 'notes', noteId: entry.id });
        return;
      }

      if (entry.kind === 'task') {
        onNavigateTarget?.({ route: 'tasks', taskId: entry.id });
        return;
      }

      if (entry.kind === 'subtask') {
        onNavigateTarget?.({ route: 'tasks', subtaskId: entry.id });
        return;
      }

      if (entry.kind === 'milestone') {
        if (entry.projectId) {
          onNavigateTarget?.({ route: 'projects', projectId: entry.projectId });
        }
        return;
      }

      if (entry.kind === 'file') {
        setPreviewFile(entry);
      }
    },
    [navigateToLocation, onNavigateTarget]
  );

  const handleSortChange = (field: ExplorerSortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const handleUploadFiles = async () => {
    const api = window.twhDesk;
    if (!api) return;
    const folderId = currentLocation.startsWith('folder:')
      ? currentLocation.slice('folder:'.length)
      : null;
    const targetLink = currentLocation.startsWith('project:')
      ? {
          entityType: 'project' as const,
          entityId: currentLocation.slice('project:'.length),
          linkRole: 'attachment' as const,
        }
      : undefined;

    try {
      const res = await api.uploadWorkspaceFiles(folderId, targetLink);
      if (!res.cancelled && res.files.length > 0) {
        await loadExplorerData(true);
        pushToast(
          `Uploaded ${res.files.length} file${res.files.length > 1 ? 's' : ''}.`,
          'success'
        );
      }
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to upload files.',
        'error'
      );
    }
  };

  const canCreateFolderHere =
    currentLocation === 'root' ||
    currentLocation === 'notes' ||
    currentLocation === 'attachments' ||
    currentLocation.startsWith('folder:');

  const handleCreateFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const api = window.twhDesk;
    const name = newFolderName.trim();
    if (!api || !name) return;

    let parentId: string | null = null;
    let kind: FolderKind = 'workspace';
    if (currentLocation === 'notes') {
      kind = 'notes';
    } else if (currentLocation === 'attachments') {
      kind = 'files';
    } else if (currentLocation.startsWith('folder:')) {
      parentId = currentLocation.slice('folder:'.length);
      const parent = folders.find((f) => f.id === parentId);
      kind = parent?.kind ?? 'workspace';
    }

    setBusyAction(true);
    try {
      const created = await api.createFolder({ parentId, name, kind });
      setNewFolderOpen(false);
      setNewFolderName('');
      await loadExplorerData(true);
      pushToast(`Created folder "${created.name}".`, 'success');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to create folder.',
        'error'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const api = window.twhDesk;
    const trimmed = renameValue.trim();
    if (!api || !renameTarget || !trimmed) return;

    setBusyAction(true);
    try {
      if (renameTarget.kind === 'file') {
        await api.renameFile(renameTarget.id, trimmed);
      } else if (renameTarget.kind === 'folder') {
        await api.renameFolder(renameTarget.id, trimmed);
      }
      setRenameTarget(null);
      await loadExplorerData(true);
      pushToast('Renamed item.', 'success');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to rename item.',
        'error'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleLinkProjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const api = window.twhDesk;
    if (!api || !linkTarget || !linkProjectId) return;
    if (linkTarget.kind !== 'file' && linkTarget.kind !== 'note') return;

    setBusyAction(true);
    try {
      await api.createLink({
        sourceType: 'project',
        sourceId: linkProjectId,
        targetType: linkTarget.kind,
        targetId: linkTarget.id,
        linkRole: linkTarget.kind === 'file' ? 'attachment' : 'related',
      });
      setLinkTarget(null);
      setLinkProjectId('');
      await loadExplorerData(true);
      pushToast('Linked to project.', 'success');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to link to project.',
        'error'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmDelete = async () => {
    const api = window.twhDesk;
    if (!api || !deleteTarget) return;
    setBusyAction(true);
    try {
      if (deleteTarget.kind === 'file') {
        await api.deleteFile(deleteTarget.id);
      } else if (deleteTarget.kind === 'folder') {
        await api.deleteFolder(deleteTarget.id);
      }
      setDeleteTarget(null);
      setSelectedKey(null);
      await loadExplorerData(true);
      pushToast('Item deleted.', 'info');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to delete item.',
        'error'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const projectLinkOptions = useMemo<DropdownOption<string>[]>(
    () => [
      { value: '', label: 'Select a project...' },
      ...projects.map((p) => ({
        value: p.id,
        label: p.name,
        icon: 'folder_special',
      })),
    ],
    [projects]
  );

  return (
    <div className="col-span-12 flex flex-col gap-gutter-md animate-page-enter">
      {/* Top Explorer Command Bar */}
      <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-lg shadow-sm flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="material-symbols-outlined text-2xl text-secondary"
              aria-hidden="true"
            >
              folder_managed
            </span>
            <div>
              <h1 className="font-headline text-headline-md text-on-surface">
                File Explorer
              </h1>
              <p className="font-body text-body-sm text-on-surface-variant">
                Unified single-source-of-truth browser across Projects, Tasks,
                Notes, and Workspace Attachments.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canCreateFolderHere && (
              <button
                type="button"
                onClick={() => {
                  setNewFolderName('');
                  setNewFolderOpen(true);
                }}
                className="twh-btn twh-btn-secondary h-9"
              >
                <span className="material-symbols-outlined text-[18px]">
                  create_new_folder
                </span>
                <span>New Folder</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleUploadFiles()}
              className="twh-btn twh-btn-primary h-9"
            >
              <span className="material-symbols-outlined text-[18px]">
                upload_file
              </span>
              <span>Import Files</span>
            </button>
          </div>
        </div>

        {/* Breadcrumb + Search + View Switcher */}
        <div className="flex flex-wrap items-center gap-3">
          <ExplorerBreadcrumb
            segments={breadcrumbs}
            canGoBack={canGoBack}
            canGoForward={canGoForward}
            canGoUp={Boolean(upLocation)}
            loading={loading}
            onBack={handleBack}
            onForward={handleForward}
            onUp={handleUp}
            onRefresh={() => void loadExplorerData(false)}
            onNavigateLocation={navigateToLocation}
          />

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="relative">
              <span
                className="material-symbols-outlined text-[17px] text-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Filter current view..."
                aria-label="Filter explorer entries"
                className="h-8 w-44 rounded-md border border-outline-variant bg-surface-container-low pl-8 pr-2.5 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
              />
            </div>

            <CustomDropdown
              value={sortField}
              options={SORT_OPTIONS}
              onChange={handleSortChange}
              ariaLabel="Sort entries"
              className="h-8 text-[12px]"
            />

            <div
              role="tablist"
              aria-label="Explorer view mode"
              className="inline-flex h-8 rounded-md border border-outline-variant bg-surface-container-low p-0.5 gap-0.5"
            >
              {(
                [
                  { id: 'details', icon: 'table_rows', label: 'Details' },
                  { id: 'list', icon: 'view_list', label: 'List' },
                  { id: 'grid', icon: 'grid_view', label: 'Grid' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={viewMode === m.id}
                  title={m.label}
                  aria-label={`${m.label} view`}
                  onClick={() => setViewMode(m.id)}
                  className={`inline-flex items-center justify-center rounded px-2 transition-colors ${
                    viewMode === m.id
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[17px]">
                    {m.icon}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => void loadExplorerData(false)}
        />
      )}

      {/* Split Layout: Sidebar Tree + Main Content */}
      <div className="flex items-stretch gap-gutter-md min-h-[560px]">
        <ExplorerTree
          currentLocation={currentLocation}
          collapsed={treeCollapsed}
          folders={folders}
          projectEntries={projectEntries}
          onToggleCollapse={() => setTreeCollapsed((prev) => !prev)}
          onSelectLocation={navigateToLocation}
        />

        <div className="flex-1 min-w-0 flex flex-col gap-3">
          <div className="flex-1 min-w-0">
            {loading ? (
              <LoadingSkeleton rows={6} label="Loading Explorer entries..." />
            ) : visibleEntries.length === 0 ? (
              <EmptyState
                icon="folder_open"
                title={
                  effectiveQuery
                    ? 'No matching items in this folder'
                    : 'This folder is empty'
                }
                description={
                  effectiveQuery
                    ? 'Try clearing your filter or navigating to another workspace root.'
                    : 'Import files into this workspace location or create a subfolder.'
                }
                actionLabel={!effectiveQuery ? 'Import Files' : undefined}
                onAction={
                  !effectiveQuery ? () => void handleUploadFiles() : undefined
                }
              />
            ) : (
              <ExplorerViews
                entries={visibleEntries}
                viewMode={viewMode}
                sortField={sortField}
                sortDirection={sortDirection}
                selectedKey={selectedKey}
                onSortChange={handleSortChange}
                onSelectEntry={(entry) => setSelectedKey(getEntryKey(entry))}
                onOpenEntry={handleOpenEntry}
                onContextMenu={(e, entry) => {
                  e.preventDefault();
                  setSelectedKey(getEntryKey(entry));
                  setContextMenu({ x: e.clientX, y: e.clientY, entry });
                }}
              />
            )}
          </div>

          {/* Windows Explorer-style Status & Inspector Footer */}
          <footer className="rounded-md border border-outline-variant bg-surface-container px-4 py-2 flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] text-on-surface-variant tabular-nums">
            <div className="flex items-center gap-3">
              <span>
                {visibleEntries.length} item
                {visibleEntries.length === 1 ? '' : 's'}
              </span>
              {selectedEntry && (
                <>
                  <span>•</span>
                  <span className="text-on-surface font-semibold truncate max-w-[260px]">
                    {selectedEntry.name}
                  </span>
                  <span>({getEntryTypeLabel(selectedEntry)})</span>
                  {selectedEntry.sizeBytes !== null && (
                    <span>{formatFileSize(selectedEntry.sizeBytes)}</span>
                  )}
                </>
              )}
            </div>

            {selectedEntry && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenEntry(selectedEntry)}
                  className="text-secondary hover:underline font-label"
                >
                  {selectedEntry.kind === 'file' ? 'Preview' : 'Open'}
                </button>
                {selectedEntry.kind === 'file' && (
                  <button
                    type="button"
                    onClick={() =>
                      void window.twhDesk?.revealFileInExplorer(selectedEntry.id)
                    }
                    className="text-tertiary hover:underline font-label"
                  >
                    Reveal in Windows
                  </button>
                )}
              </div>
            )}
          </footer>
        </div>
      </div>

      {/* Context Menu */}
      <ExplorerContextMenu
        state={contextMenu}
        onClose={() => setContextMenu(null)}
        onOpen={handleOpenEntry}
        onOpenProjectDetails={(projectId) =>
          onNavigateTarget?.({ route: 'projects', projectId })
        }
        onOpenInOs={(fileId) => void window.twhDesk?.openFileInOs(fileId)}
        onRevealInExplorer={(fileId) =>
          void window.twhDesk?.revealFileInExplorer(fileId)
        }
        onRename={(entry) => {
          setRenameTarget(entry);
          setRenameValue(entry.name);
        }}
        onLinkToProject={(entry) => {
          setLinkTarget(entry);
          setLinkProjectId(entry.projectId ?? '');
        }}
        onCopyReference={(entry) => {
          void navigator.clipboard?.writeText(`${entry.kind}:${entry.id}`);
          pushToast(`Copied ${entry.kind}:${entry.id}`, 'info');
        }}
        onDelete={setDeleteTarget}
      />

      {/* File Preview Modal */}
      <FilePreviewModal
        file={previewFile}
        onClose={() => setPreviewFile(null)}
        onOpenInOs={async (fileId) => {
          await window.twhDesk?.openFileInOs(fileId);
        }}
        onRevealInExplorer={async (fileId) => {
          await window.twhDesk?.revealFileInExplorer(fileId);
        }}
      />

      {/* New Folder Modal */}
      {newFolderOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="New folder"
          className="fixed inset-0 z-[75] flex items-center justify-center bg-surface/80 backdrop-blur-sm p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busyAction) {
              setNewFolderOpen(false);
            }
          }}
        >
          <form
            onSubmit={(e) => void handleCreateFolderSubmit(e)}
            className="animate-modal-enter w-full max-w-sm rounded-lg border border-outline bg-surface-container p-gutter-xl shadow-2xl flex flex-col gap-3"
          >
            <h2 className="font-headline text-title-lg text-on-surface">
              Create New Folder
            </h2>
            <input
              type="text"
              autoFocus
              required
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Folder name..."
              className="h-9 rounded-md border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewFolderOpen(false)}
                className="twh-btn twh-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="twh-btn twh-btn-primary"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Rename item"
          className="fixed inset-0 z-[75] flex items-center justify-center bg-surface/80 backdrop-blur-sm p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busyAction) {
              setRenameTarget(null);
            }
          }}
        >
          <form
            onSubmit={(e) => void handleRenameSubmit(e)}
            className="animate-modal-enter w-full max-w-sm rounded-lg border border-outline bg-surface-container p-gutter-xl shadow-2xl flex flex-col gap-3"
          >
            <h2 className="font-headline text-title-lg text-on-surface">
              Rename {renameTarget.kind === 'folder' ? 'Folder' : 'File'}
            </h2>
            <input
              type="text"
              autoFocus
              required
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="h-9 rounded-md border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="twh-btn twh-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="twh-btn twh-btn-primary"
              >
                Rename
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Link to Project Modal */}
      {linkTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Link to project"
          className="fixed inset-0 z-[75] flex items-center justify-center bg-surface/80 backdrop-blur-sm p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busyAction) {
              setLinkTarget(null);
            }
          }}
        >
          <form
            onSubmit={(e) => void handleLinkProjectSubmit(e)}
            className="animate-modal-enter w-full max-w-sm rounded-lg border border-outline bg-surface-container p-gutter-xl shadow-2xl flex flex-col gap-3"
          >
            <h2 className="font-headline text-title-lg text-on-surface">
              Link &ldquo;{linkTarget.name}&rdquo; to Project
            </h2>
            <CustomDropdown
              value={linkProjectId}
              options={projectLinkOptions}
              onChange={setLinkProjectId}
              fullWidth
              ariaLabel="Target project"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLinkTarget(null)}
                className="twh-btn twh-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction || !linkProjectId}
                className="twh-btn twh-btn-primary"
              >
                Link
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget?.kind === 'folder' ? 'Delete Folder' : 'Delete File'}
        message={`Permanently delete "${deleteTarget?.name ?? ''}"?`}
        confirmLabel="Delete"
        busy={busyAction}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
