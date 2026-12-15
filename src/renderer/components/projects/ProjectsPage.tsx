import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  CreateProjectInput,
  ProjectRecord,
  ProjectStatus,
  UpdateProjectInput,
} from '../../../shared/projects';
import type { TaskPriority } from '../../../shared/tasks';
import type { AppRouteTarget } from '../../../shared/workspace';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../common/AsyncState';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';
import { ToastStack, type ToastItem } from '../common/ToastStack';
import { ProjectBoardView } from './ProjectBoardView';
import { ProjectCard } from './ProjectCard';
import { ProjectCreateModal } from './ProjectCreateModal';
import { ProjectDetailsPage } from './ProjectDetailsPage';
import { ProjectListView } from './ProjectListView';

export interface ProjectsPageProps {
  searchQuery?: string;
  routeTarget?: AppRouteTarget | null;
  onConsumeTarget?: () => void;
  onNavigateTarget?: (target: AppRouteTarget) => void;
}

type ProjectViewMode = 'grid' | 'list' | 'board';
type ProjectSortBy = 'updatedAt' | 'name' | 'progress' | 'targetDate' | 'priority';

const STATUS_FILTER_OPTIONS: readonly DropdownOption<ProjectStatus | 'all'>[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'active', label: 'Active', dotColor: '#36C5F0' },
  { value: 'planned', label: 'Planned', dotColor: '#929BB0' },
  { value: 'on_hold', label: 'On Hold', dotColor: '#FBBF24' },
  { value: 'completed', label: 'Completed', dotColor: '#34D399' },
  { value: 'archived', label: 'Archived', dotColor: '#64748B' },
];

const PRIORITY_FILTER_OPTIONS: readonly DropdownOption<TaskPriority | 'all'>[] = [
  { value: 'all', label: 'All Priorities' },
  { value: 'urgent', label: 'Urgent', dotColor: '#F87171' },
  { value: 'high', label: 'High', dotColor: '#FB923C' },
  { value: 'medium', label: 'Medium', dotColor: '#FBBF24' },
  { value: 'low', label: 'Low', dotColor: '#34D399' },
  { value: 'none', label: 'None', dotColor: '#929BB0' },
];

const SORT_OPTIONS: readonly DropdownOption<ProjectSortBy>[] = [
  { value: 'updatedAt', label: 'Sort: Recently Updated' },
  { value: 'name', label: 'Sort: Name (A–Z)' },
  { value: 'progress', label: 'Sort: Progress %' },
  { value: 'targetDate', label: 'Sort: Target Date' },
  { value: 'priority', label: 'Sort: Priority' },
];

const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
  none: 4,
};

export function ProjectsPage({
  searchQuery = '',
  routeTarget = null,
  onConsumeTarget,
  onNavigateTarget,
}: ProjectsPageProps) {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<ProjectViewMode>('grid');
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState<ProjectSortBy>('updatedAt');
  const [localSearch, setLocalSearch] = useState('');

  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectRecord | null>(null);
  const [projectToDelete, setProjectToDelete] = useState<ProjectRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    setToasts((prev) => [
      ...prev,
      { ...toast, id: `${Date.now()}-${Math.random()}` },
    ]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadProjects = useCallback(async (silent = false) => {
    const api = window.twhDesk;
    if (!api) {
      setError('Projects IPC bridge is unavailable.');
      setLoading(false);
      return;
    }

    if (!silent) setLoading(true);
    setError(null);
    try {
      const [projList, settingsRes] = await Promise.allSettled([
        api.listProjects(),
        silent ? Promise.resolve(null) : api.getAllSettings(),
      ]);

      if (projList.status === 'fulfilled') {
        setProjects(projList.value);
      } else {
        setError('Failed to load projects from SQLite.');
      }

      if (
        settingsRes.status === 'fulfilled' &&
        settingsRes.value &&
        !silent
      ) {
        setViewMode(settingsRes.value.projects.defaultView);
        setShowArchived(settingsRes.value.projects.showArchivedProjects);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load projects.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects(false);
  }, [loadProjects]);

  useEffect(() => {
    const api = window.twhDesk;
    if (!api?.onEntityChanged) return;
    return api.onEntityChanged((event) => {
      if (
        event.domain === 'projects' ||
        event.domain === 'milestones' ||
        event.domain === 'tasks' ||
        event.domain === 'notes' ||
        event.domain === 'files' ||
        event.domain === 'links'
      ) {
        void loadProjects(true);
      }
    });
  }, [loadProjects]);

  // Consume deep-link target
  useEffect(() => {
    if (!routeTarget?.projectId) return;
    setSelectedProjectId(routeTarget.projectId);
    onConsumeTarget?.();
  }, [routeTarget, onConsumeTarget]);

  const refreshSingleProject = useCallback(async (projectId: string) => {
    const api = window.twhDesk;
    if (!api) return;
    const fresh = await api.getProject(projectId);
    if (fresh) {
      setProjects((prev) => {
        const exists = prev.some((p) => p.id === fresh.id);
        return exists
          ? prev.map((p) => (p.id === fresh.id ? fresh : p))
          : [fresh, ...prev];
      });
    }
  }, []);

  const handleCreateProject = useCallback(
    async (input: CreateProjectInput) => {
      const api = window.twhDesk;
      if (!api) return;
      const created = await api.createProject(input);
      setProjects((prev) => [created, ...prev]);
      pushToast({
        message: `Created project "${created.name}".`,
        variant: 'success',
      });
      return created;
    },
    [pushToast]
  );

  const handleUpdateProject = useCallback(
    async (id: string, input: UpdateProjectInput) => {
      const api = window.twhDesk;
      if (!api) return;
      const updated = await api.updateProject(id, input);
      setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
      pushToast({
        message: `Updated "${updated.name}".`,
        variant: 'success',
      });
      return updated;
    },
    [pushToast]
  );

  const handleDeleteProject = useCallback(
    async (id: string): Promise<boolean> => {
      const api = window.twhDesk;
      if (!api) return false;
      const ok = await api.deleteProject(id);
      if (ok) {
        setProjects((prev) => prev.filter((p) => p.id !== id));
        if (selectedProjectId === id) {
          setSelectedProjectId(null);
        }
        pushToast({ message: 'Project deleted.', variant: 'info' });
      }
      return ok;
    },
    [pushToast, selectedProjectId]
  );

  const handleUploadAsset = useCallback(
    async (projectId: string, kind: 'icon' | 'cover') => {
      const api = window.twhDesk;
      if (!api) return null;
      const updated = await api.uploadProjectAsset(projectId, kind);
      if (updated) {
        setProjects((prev) =>
          prev.map((p) => (p.id === updated.id ? updated : p))
        );
        pushToast({
          message: `Updated project ${kind}.`,
          variant: 'success',
        });
      }
      return updated;
    },
    [pushToast]
  );

  const handleConfirmDeleteFromList = async () => {
    if (!projectToDelete) return;
    setDeleting(true);
    try {
      await handleDeleteProject(projectToDelete.id);
      setProjectToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );

  const effectiveQuery = (localSearch || searchQuery).trim().toLowerCase();

  const filteredProjects = useMemo(() => {
    let list = projects.filter((p) => {
      if (!showArchived && statusFilter !== 'archived' && p.status === 'archived') {
        return false;
      }
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && p.priority !== priorityFilter) return false;
      if (effectiveQuery) {
        const hay = `${p.name} ${p.description}`.toLowerCase();
        if (!hay.includes(effectiveQuery)) return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return a.name.localeCompare(b.name);
        case 'progress':
          return b.progressPercent - a.progressPercent;
        case 'targetDate': {
          if (!a.targetDate && !b.targetDate) return 0;
          if (!a.targetDate) return 1;
          if (!b.targetDate) return -1;
          return a.targetDate.localeCompare(b.targetDate);
        }
        case 'priority':
          return (
            PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority] ||
            b.updatedAt.localeCompare(a.updatedAt)
          );
        case 'updatedAt':
        default:
          return b.updatedAt.localeCompare(a.updatedAt);
      }
    });

    return list;
  }, [
    effectiveQuery,
    priorityFilter,
    projects,
    showArchived,
    sortBy,
    statusFilter,
  ]);

  const stats = useMemo(() => {
    const nonArchived = projects.filter((p) => p.status !== 'archived');
    const active = projects.filter((p) => p.status === 'active').length;
    const completed = projects.filter((p) => p.status === 'completed').length;
    const avgProgress =
      nonArchived.length > 0
        ? Math.round(
            nonArchived.reduce((sum, p) => sum + p.progressPercent, 0) /
              nonArchived.length
          )
        : 0;
    return {
      total: projects.length,
      active,
      completed,
      avgProgress,
    };
  }, [projects]);

  if (selectedProject) {
    return (
      <>
        <ProjectDetailsPage
          project={selectedProject}
          onBack={() => setSelectedProjectId(null)}
          onRefreshProject={refreshSingleProject}
          onEditProject={(proj) => {
            setEditingProject(proj);
            setModalOpen(true);
          }}
          onUpdateProject={handleUpdateProject}
          onDeleteProject={handleDeleteProject}
          onUploadAsset={handleUploadAsset}
          onNavigate={onNavigateTarget}
          onNotify={pushToast}
        />

        <ProjectCreateModal
          open={modalOpen}
          initialProject={editingProject}
          onClose={() => {
            setModalOpen(false);
            setEditingProject(null);
          }}
          onCreate={handleCreateProject}
          onUpdate={handleUpdateProject}
          onUploadAsset={handleUploadAsset}
        />

        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="col-span-12 flex flex-col gap-gutter-lg animate-page-enter">
      {/* Header & KPI Metrics */}
      <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl shadow-sm flex flex-wrap items-center justify-between gap-gutter-lg">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Projects Command
          </h1>
          <p className="mt-1 font-body text-body-md text-on-surface-variant">
            Manage initiatives, milestones, linked tasks, notes, and project
            folders from a single source of truth.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-md">
          <div className="flex items-center gap-4 rounded-md border border-outline-variant bg-surface-container-low px-4 py-2 font-mono text-mono-sm tabular-nums">
            <div className="flex flex-col">
              <span className="text-[10px] uppercase text-on-surface-variant">
                Active
              </span>
              <span className="text-body-md font-bold text-tertiary">
                {stats.active}
              </span>
            </div>
            <span className="h-6 w-px bg-outline-variant" />
            <div className="flex flex-col">
              <span className="text-[10px] uppercase text-on-surface-variant">
                Completed
              </span>
              <span className="text-body-md font-bold text-success">
                {stats.completed}
              </span>
            </div>
            <span className="h-6 w-px bg-outline-variant" />
            <div className="flex flex-col">
              <span className="text-[10px] uppercase text-on-surface-variant">
                Avg Progress
              </span>
              <span className="text-body-md font-bold text-secondary">
                {stats.avgProgress}%
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingProject(null);
              setModalOpen(true);
            }}
            className="twh-btn twh-btn-primary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              create_new_folder
            </span>
            <span>New Project</span>
          </button>
        </div>
      </section>

      {/* View Switcher & Filters */}
      <section className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div
          role="tablist"
          aria-label="Project view mode"
          className="inline-flex rounded-md border border-outline-variant bg-surface-container p-1 gap-1"
        >
          {(
            [
              { id: 'grid', label: 'Grid', icon: 'grid_view' },
              { id: 'list', label: 'List', icon: 'view_list' },
              { id: 'board', label: 'Board', icon: 'view_kanban' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              role="tab"
              aria-selected={viewMode === mode.id}
              onClick={() => setViewMode(mode.id)}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-label text-label-sm transition-colors ${
                viewMode === mode.id
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {mode.icon}
              </span>
              <span>{mode.label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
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
              placeholder="Filter projects..."
              aria-label="Filter projects"
              className="h-9 w-48 rounded-md border border-outline-variant bg-surface-container pl-8 pr-3 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
            />
          </div>

          <CustomDropdown
            value={statusFilter}
            options={STATUS_FILTER_OPTIONS}
            onChange={setStatusFilter}
            ariaLabel="Filter by status"
          />

          <CustomDropdown
            value={priorityFilter}
            options={PRIORITY_FILTER_OPTIONS}
            onChange={setPriorityFilter}
            ariaLabel="Filter by priority"
          />

          <CustomDropdown
            value={sortBy}
            options={SORT_OPTIONS}
            onChange={setSortBy}
            ariaLabel="Sort projects"
          />

          <button
            type="button"
            onClick={() => setShowArchived((prev) => !prev)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 font-label text-label-sm transition-colors ${
              showArchived
                ? 'border-primary bg-primary-container text-on-primary-container'
                : 'border-outline-variant bg-surface-container text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              inventory_2
            </span>
            <span>Archived</span>
          </button>
        </div>
      </section>

      {error && <ErrorBanner message={error} onRetry={() => void loadProjects(false)} />}

      {loading ? (
        <LoadingSkeleton rows={4} label="Loading projects..." />
      ) : filteredProjects.length === 0 ? (
        <EmptyState
          icon="folder_special"
          title={
            projects.length === 0
              ? 'No projects created yet'
              : 'No projects match these filters'
          }
          description={
            projects.length === 0
              ? 'Create your first project workspace to organize tasks, milestones, notes, and files together.'
              : 'Adjust your search query or status filters to see more projects.'
          }
          actionLabel={projects.length === 0 ? 'Create Project' : undefined}
          onAction={
            projects.length === 0
              ? () => {
                  setEditingProject(null);
                  setModalOpen(true);
                }
              : undefined
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-lg">
          {filteredProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onOpen={setSelectedProjectId}
              onEdit={(proj) => {
                setEditingProject(proj);
                setModalOpen(true);
              }}
              onDelete={setProjectToDelete}
            />
          ))}
        </div>
      ) : viewMode === 'list' ? (
        <ProjectListView
          projects={filteredProjects}
          onOpen={setSelectedProjectId}
          onEdit={(proj) => {
            setEditingProject(proj);
            setModalOpen(true);
          }}
          onDelete={setProjectToDelete}
        />
      ) : (
        <ProjectBoardView
          projects={filteredProjects}
          showArchived={showArchived || statusFilter === 'archived'}
          onOpen={setSelectedProjectId}
          onChangeStatus={(projectId, nextStatus) =>
            void handleUpdateProject(projectId, { status: nextStatus })
          }
          onEdit={(proj) => {
            setEditingProject(proj);
            setModalOpen(true);
          }}
          onDelete={setProjectToDelete}
        />
      )}

      <ProjectCreateModal
        open={modalOpen}
        initialProject={editingProject}
        onClose={() => {
          setModalOpen(false);
          setEditingProject(null);
        }}
        onCreate={handleCreateProject}
        onUpdate={handleUpdateProject}
        onUploadAsset={handleUploadAsset}
      />

      <ConfirmDialog
        open={Boolean(projectToDelete)}
        title="Delete Project"
        message={`Delete "${projectToDelete?.name ?? ''}"? Linked tasks will remain in My Tasks without a project assignment.`}
        confirmLabel="Delete Project"
        busy={deleting}
        onConfirm={() => void handleConfirmDeleteFromList()}
        onCancel={() => setProjectToDelete(null)}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
