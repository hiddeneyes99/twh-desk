import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CreateMilestoneInput,
  CreateProjectInput,
  CreateProjectNoteInput,
  CreateResourceInput,
  ProjectRecord,
  ProjectStatus,
  UpdateProjectInput,
  UpdateProjectNoteInput,
} from '../../../shared/projects';
import type { CreateTaskInput, TaskRecord } from '../../../shared/tasks';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useAppSettings } from '../../contexts/SettingsContext';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';
import { ToastStack, type ToastItem } from '../common/ToastStack';
import {
  DATA_CHANGED_EVENT,
  emitDataChanged,
  hasOpenModalDialog,
  isTextEditingElement,
} from '../../utils/data-sync';
import {
  formatCompactDate,
  getPriorityBadgeClasses,
  getPriorityLabel,
} from '../tasks/task-utils';
import { ProjectCoverBanner } from './ProjectCoverBanner';
import { ProjectDetailsPage } from './ProjectDetailsPage';
import { ProjectIconBadge } from './ProjectIconBadge';
import { ProjectModal } from './ProjectModal';
import {
  PROJECT_STATUS_OPTIONS,
  computeProjectProgress,
  getProjectCode,
  getProjectStatusBadgeClasses,
  getProjectStatusLabel,
} from './project-utils';

type ProjectViewMode = 'grid' | 'list' | 'board';

interface ProjectsPageProps {
  searchQuery: string;
  selectedProjectId?: string | null;
  onSelectProjectId?: (projectId: string | null) => void;
  onOpenTask?: (taskId: string) => void;
}

const STATUS_FILTER_OPTIONS: readonly DropdownOption<ProjectStatus | 'all'>[] = [
  { value: 'all', label: 'All Statuses', icon: 'apps' },
  ...PROJECT_STATUS_OPTIONS,
];

const BOARD_COLUMNS: readonly { status: ProjectStatus; title: string; dot: string }[] = [
  { status: 'planned', title: 'Planned', dot: '#38BDF8' },
  { status: 'active', title: 'Active', dot: '#34D399' },
  { status: 'on_hold', title: 'On Hold', dot: '#FBBF24' },
  { status: 'completed', title: 'Completed', dot: '#A78BFA' },
];

export function ProjectsPage({
  searchQuery,
  selectedProjectId: controlledProjectId,
  onSelectProjectId,
  onOpenTask,
}: ProjectsPageProps) {
  const { settings } = useAppSettings();
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<ProjectViewMode>(() =>
    settings.projects.defaultView === 'List'
      ? 'list'
      : settings.projects.defaultView === 'Board'
      ? 'board'
      : 'grid'
  );
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | 'all'>('all');
  const [localSearch, setLocalSearch] = useState('');
  const [draggedProjectId, setDraggedProjectId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const [internalProjectId, setInternalProjectId] = useState<string | null>(null);
  const selectedProjectId =
    controlledProjectId !== undefined ? controlledProjectId : internalProjectId;
  const setSelectedProjectId = useCallback(
    (id: string | null) => {
      if (onSelectProjectId) onSelectProjectId(id);
      else setInternalProjectId(id);
    },
    [onSelectProjectId]
  );

  const [modalState, setModalState] = useState<{
    open: boolean;
    editing: ProjectRecord | null;
    defaultStatus: ProjectStatus;
    focusSection?: 'general' | 'banner';
  }>({ open: false, editing: null, defaultStatus: 'active', focusSection: 'general' });

  const [contextMenu, setContextMenu] = useState<{
    project: ProjectRecord;
    left: number;
    top: number;
  } | null>(null);

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const ctxMenuRef = useRef<HTMLDivElement>(null);

  const pushToast = useCallback(
    (message: string, tone: ToastItem['tone'] = 'success') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3400);
    },
    []
  );

  const loadData = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) {
      setError('Projects IPC bridge is unavailable.');
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const [projList, taskList] = await Promise.all([
        api.listProjects(),
        api.listTasks(),
      ]);
      if (settings.projects.archiveBehaviour === 'Auto-archive after 30 days') {
        const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
        const toArchive = projList.filter((p) => {
          if (p.status !== 'completed') return false;
          const ms = new Date(p.updatedAt).getTime();
          return !Number.isNaN(ms) && ms < cutoff;
        });
        if (toArchive.length > 0) {
          const archivedMap = new Map<string, ProjectRecord>();
          await Promise.all(
            toArchive.map(async (p) => {
              const updated = await api.updateProject(p.id, { status: 'archived' });
              if (updated) archivedMap.set(p.id, updated);
            })
          );
          setProjects(projList.map((p) => archivedMap.get(p.id) ?? p));
        } else {
          setProjects(projList);
        }
      } else {
        setProjects(projList);
      }
      setTasks(taskList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load projects.');
    } finally {
      setLoading(false);
    }
  }, [settings.projects.archiveBehaviour]);

  useEffect(() => {
    void loadData();
    const onChanged = () => void loadData();
    window.addEventListener(DATA_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onChanged);
  }, [loadData]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (ctxMenuRef.current && !ctxMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const handleCreateProject = useCallback(
    async (input: CreateProjectInput) => {
      const created = await window.twhDesk?.createProject(input);
      if (!created) return;
      setProjects((prev) => [created, ...prev]);
      emitDataChanged();
      pushToast(`Created ${getProjectCode(created)} — ${created.name}`);
      return created;
    },
    [pushToast]
  );

  const handleUpdateProject = useCallback(
    async (id: string, input: UpdateProjectInput) => {
      const updated = await window.twhDesk?.updateProject(id, input);
      if (!updated) return;
      setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
      emitDataChanged();
    },
    []
  );

  const handleDeleteProject = useCallback(
    async (id: string) => {
      await window.twhDesk?.deleteProject(id);
      setProjects((prev) => prev.filter((p) => p.id !== id));
      setTasks((prev) =>
        prev.map((t) =>
          t.projectId === id ? { ...t, projectId: null, milestoneId: null } : t
        )
      );
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      if (selectedProjectId === id) setSelectedProjectId(null);
      emitDataChanged();
      pushToast('Project deleted', 'info');
    },
    [pushToast, selectedProjectId, setSelectedProjectId]
  );

  const toggleSelectProject = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleBulkDeleteProjects = useCallback(
    (idsToDelete: string[]) => {
      if (idsToDelete.length === 0) return;
      const runDelete = async () => {
        for (const id of idsToDelete) {
          await window.twhDesk?.deleteProject(id);
        }
        const delSet = new Set(idsToDelete);
        setProjects((prev) => prev.filter((p) => !delSet.has(p.id)));
        setTasks((prev) =>
          prev.map((t) =>
            t.projectId && delSet.has(t.projectId)
              ? { ...t, projectId: null, milestoneId: null }
              : t
          )
        );
        setSelectedIds(new Set());
        if (selectedProjectId && delSet.has(selectedProjectId)) {
          setSelectedProjectId(null);
        }
        emitDataChanged();
        pushToast(`Deleted ${idsToDelete.length} project(s)`, 'info');
      };
      if (!settings.general.confirmDelete) {
        void runDelete();
        return;
      }
      setConfirmState({
        title:
          idsToDelete.length === 1
            ? 'Delete Project'
            : `Delete ${idsToDelete.length} Projects`,
        message:
          idsToDelete.length === 1
            ? 'Delete this project? Linked tasks will remain in My Tasks without a project link.'
            : `Delete ${idsToDelete.length} selected projects? Linked tasks will remain in My Tasks without a project link.`,
        onConfirm: runDelete,
      });
    },
    [
      pushToast,
      selectedProjectId,
      setSelectedProjectId,
      settings.general.confirmDelete,
    ]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' || isTextEditingElement(e.target) || hasOpenModalDialog()) {
        return;
      }
      if (selectedIds.size > 0) {
        e.preventDefault();
        handleBulkDeleteProjects(Array.from(selectedIds));
      } else if (selectedProjectId) {
        e.preventDefault();
        handleBulkDeleteProjects([selectedProjectId]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleBulkDeleteProjects, selectedIds, selectedProjectId]);

  const handleAddMilestone = useCallback(async (input: CreateMilestoneInput) => {
    const created = await window.twhDesk?.createMilestone(input);
    if (!created) return;
    setProjects((prev) =>
      prev.map((p) =>
        p.id === input.projectId
          ? { ...p, milestones: [...p.milestones, created] }
          : p
      )
    );
  }, []);

  const handleToggleMilestone = useCallback(async (id: string) => {
    const updated = await window.twhDesk?.toggleMilestone(id);
    if (!updated) return;
    if (updated.isCompleted) {
      window.dispatchEvent(
        new CustomEvent('twh:milestone-completed', {
          detail: { id: updated.id, title: updated.title },
        })
      );
    }
    setProjects((prev) =>
      prev.map((p) =>
        p.id === updated.projectId
          ? {
              ...p,
              milestones: p.milestones.map((m) => (m.id === id ? updated : m)),
            }
          : p
      )
    );
  }, []);

  const handleDeleteMilestone = useCallback(async (id: string) => {
    await window.twhDesk?.deleteMilestone(id);
    setProjects((prev) =>
      prev.map((p) => ({
        ...p,
        milestones: p.milestones.filter((m) => m.id !== id),
      }))
    );
  }, []);

  const handleAddResource = useCallback(async (input: CreateResourceInput) => {
    const created = await window.twhDesk?.createResource(input);
    if (!created) return;
    setProjects((prev) =>
      prev.map((p) =>
        p.id === input.projectId
          ? { ...p, resources: [created, ...p.resources] }
          : p
      )
    );
  }, []);

  const handleDeleteResource = useCallback(async (id: string) => {
    await window.twhDesk?.deleteResource(id);
    setProjects((prev) =>
      prev.map((p) => ({
        ...p,
        resources: p.resources.filter((r) => r.id !== id),
      }))
    );
  }, []);

  const handleCreateTask = useCallback(
    async (input: CreateTaskInput) => {
      const created = await window.twhDesk?.createTask(input);
      if (!created) return;
      setTasks((prev) => [created, ...prev]);
      emitDataChanged();
      pushToast(`Created task ${created.title}`);
      return created;
    },
    [pushToast]
  );

  const handleLinkTask = useCallback(
    async (taskId: string, projectId: string | null) => {
      const updated = await window.twhDesk?.updateTask(taskId, { projectId });
      if (!updated) return;
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
      pushToast(projectId ? 'Task linked to project' : 'Task unlinked', 'info');
    },
    [pushToast]
  );

  const handleCompleteTask = useCallback(async (taskId: string) => {
    const res = await window.twhDesk?.completeTask(taskId);
    if (!res) return;
    setTasks((prev) => {
      const next = prev.map((t) => (t.id === taskId ? res.completedTask : t));
      return res.nextOccurrence ? [res.nextOccurrence, ...next] : next;
    });
  }, []);

  const handleReopenTask = useCallback(async (taskId: string) => {
    const reopened = await window.twhDesk?.reopenTask(taskId);
    if (!reopened) return;
    setTasks((prev) => prev.map((t) => (t.id === taskId ? reopened : t)));
  }, []);

  const handleToggleSubtask = useCallback(async (subtaskId: string) => {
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
  }, []);

  const handleAddNote = useCallback(async (input: CreateProjectNoteInput) => {
    const created = await window.twhDesk?.createProjectNote(input);
    if (!created) return;
    setProjects((prev) =>
      prev.map((p) =>
        p.id === input.projectId ? { ...p, notes: [created, ...p.notes] } : p
      )
    );
  }, []);

  const handleUpdateNote = useCallback(
    async (id: string, input: UpdateProjectNoteInput) => {
      const updated = await window.twhDesk?.updateProjectNote(id, input);
      if (!updated) return;
      setProjects((prev) =>
        prev.map((p) =>
          p.id === updated.projectId
            ? {
                ...p,
                notes: p.notes.map((n) => (n.id === id ? updated : n)),
              }
            : p
        )
      );
    },
    []
  );

  const handleDeleteNote = useCallback(async (id: string) => {
    await window.twhDesk?.deleteProjectNote(id);
    setProjects((prev) =>
      prev.map((p) => ({
        ...p,
        notes: p.notes.filter((n) => n.id !== id),
      }))
    );
  }, []);

  const openContextMenuAt = (project: ProjectRecord, x: number, y: number) => {
    setContextMenu({
      project,
      left: Math.max(8, Math.min(x, window.innerWidth - 216)),
      top: Math.max(8, Math.min(y, window.innerHeight - 240)),
    });
  };

  const combinedSearch = [searchQuery, localSearch]
    .filter(Boolean)
    .join(' ')
    .trim()
    .toLowerCase();

  const visibleProjects = useMemo(() => {
    const filtered = projects.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (combinedSearch) {
        const hay = `${getProjectCode(p)} ${p.name} ${p.description}`.toLowerCase();
        if (!hay.includes(combinedSearch)) return false;
      }
      return true;
    });
    const prioOrder: Record<string, number> = {
      urgent: 0,
      high: 1,
      medium: 2,
      low: 3,
      none: 4,
    };
    return [...filtered].sort((a, b) => {
      const sort = settings.projects.defaultSort;
      if (sort === 'Name (A–Z)') return a.name.localeCompare(b.name);
      if (sort === 'Deadline') {
        const da = a.targetDate || '9999-12-31';
        const db = b.targetDate || '9999-12-31';
        return da.localeCompare(db);
      }
      if (sort === 'Priority') {
        return (prioOrder[a.priority] ?? 4) - (prioOrder[b.priority] ?? 4);
      }
      return (
        computeProjectProgress(b, tasks, settings.projects.progressCalc).percent -
        computeProjectProgress(a, tasks, settings.projects.progressCalc).percent
      );
    });
  }, [
    projects,
    statusFilter,
    combinedSearch,
    settings.projects.defaultSort,
    settings.projects.progressCalc,
    tasks,
  ]);

  const activeCount = useMemo(
    () => projects.filter((p) => p.status === 'active').length,
    [projects]
  );

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );

  if (selectedProject) {
    return (
      <>
        <ProjectDetailsPage
          project={selectedProject}
          allTasks={tasks}
          onBack={() => setSelectedProjectId(null)}
          onEditModal={() =>
            setModalState({
              open: true,
              editing: selectedProject,
              defaultStatus: selectedProject.status,
              focusSection: 'general',
            })
          }
          onEditBanner={() =>
            setModalState({
              open: true,
              editing: selectedProject,
              defaultStatus: selectedProject.status,
              focusSection: 'banner',
            })
          }
          onUpdateProject={handleUpdateProject}
          onDeleteProject={handleDeleteProject}
          onOpenTask={(taskId) => onOpenTask?.(taskId)}
          onCreateTask={handleCreateTask}
          onLinkTask={handleLinkTask}
          onCompleteTask={handleCompleteTask}
          onReopenTask={handleReopenTask}
          onToggleSubtask={handleToggleSubtask}
          onAddMilestone={handleAddMilestone}
          onToggleMilestone={handleToggleMilestone}
          onDeleteMilestone={handleDeleteMilestone}
          onAddResource={handleAddResource}
          onDeleteResource={handleDeleteResource}
          onAddNote={handleAddNote}
          onUpdateNote={handleUpdateNote}
          onDeleteNote={handleDeleteNote}
        />
        <ProjectModal
          open={modalState.open}
          editingProject={modalState.editing}
          defaultStatus={modalState.defaultStatus}
          initialFocusSection={modalState.focusSection}
          onClose={() =>
            setModalState({
              open: false,
              editing: null,
              defaultStatus: 'active',
              focusSection: 'general',
            })
          }
          onCreate={handleCreateProject}
          onUpdate={handleUpdateProject}
        />
        <ToastStack
          toasts={toasts}
          onDismiss={(id) =>
            setToasts((prev) => prev.filter((t) => t.id !== id))
          }
        />
      </>
    );
  }

  return (
    <div
      id="page-projects"
      className="col-span-12 flex-1 flex flex-col gap-gutter-lg animate-page-enter"
    >
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-gutter-md">
          <h1 className="font-headline text-headline-lg text-on-surface">
            Projects
          </h1>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container px-2.5 py-0.5 font-mono text-mono-sm text-secondary tabular-nums">
            <span className="h-1.5 w-1.5 rounded-full bg-success" />
            {activeCount} Active · {projects.length} Total
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <div className="relative">
            <span
              className="material-symbols-outlined pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-base text-on-surface-variant"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search projects..."
              className="h-9 w-52 rounded-lg border border-outline-variant bg-surface-container pl-8 pr-3 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
            />
          </div>

          <CustomDropdown
            value={statusFilter}
            options={STATUS_FILTER_OPTIONS}
            ariaLabel="Filter projects by status"
            onChange={(v) => setStatusFilter(v as ProjectStatus | 'all')}
          />

          <div
            role="group"
            aria-label="Project view switcher"
            className="inline-flex h-9 items-center rounded-lg border border-outline-variant bg-surface-container p-0.5"
          >
            {(
              [
                { mode: 'grid', label: 'Grid', icon: 'grid_view' },
                { mode: 'list', label: 'List', icon: 'view_list' },
                { mode: 'board', label: 'Board', icon: 'view_kanban' },
              ] as const
            ).map((v) => {
              const active = viewMode === v.mode;
              return (
                <button
                  key={v.mode}
                  type="button"
                  onClick={() => setViewMode(v.mode)}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 font-label text-label-sm transition-colors ${
                    active
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    {v.icon}
                  </span>
                  <span>{v.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() =>
              setModalState({
                open: true,
                editing: null,
                defaultStatus: 'active',
              })
            }
            className="twh-btn twh-btn-primary"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              add
            </span>
            <span>New Project</span>
          </button>
        </div>
      </div>

      {selectedIds.size > 0 && (
        <div className="rounded-xl border border-primary/40 bg-primary-container/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="font-title text-title-md text-on-surface">
              {selectedIds.size} {selectedIds.size === 1 ? 'project' : 'projects'} selected
            </span>
            <button
              type="button"
              onClick={() =>
                setSelectedIds(new Set(visibleProjects.map((p) => p.id)))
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
                  await handleUpdateProject(id, { status: 'completed' });
                }
                setSelectedIds(new Set());
                pushToast('Marked selected projects as Completed');
              }}
              className="twh-btn twh-btn-secondary h-9 px-3"
            >
              Mark Completed
            </button>
            <button
              type="button"
              onClick={() => handleBulkDeleteProjects(Array.from(selectedIds))}
              className="twh-btn twh-btn-danger h-9 px-3"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                delete
              </span>
              <span>Delete Selected</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-error/40 bg-error/15 p-gutter-lg flex items-center justify-between text-error">
          <span className="font-body text-body-sm">{error}</span>
          <button
            type="button"
            onClick={() => void loadData()}
            className="twh-btn twh-btn-danger h-8 px-3"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-lg">
          {[1, 2, 3].map((k) => (
            <div
              key={k}
              className="h-56 rounded-xl border border-outline-variant bg-surface-container skeleton-bar"
            />
          ))}
        </div>
      ) : visibleProjects.length === 0 ? (
        <div className="rounded-xl border border-outline-variant bg-surface-container p-12 flex flex-col items-center justify-center text-center gap-3">
          <span
            className="material-symbols-outlined text-4xl text-secondary"
            aria-hidden="true"
          >
            folder_open
          </span>
          <p className="font-headline text-title-lg text-on-surface">
            No projects found
          </p>
          <p className="font-body text-body-sm text-on-surface-variant max-w-md">
            Create a project to organize tasks, milestones, and resources in one place.
          </p>
          <button
            type="button"
            onClick={() =>
              setModalState({ open: true, editing: null, defaultStatus: 'active' })
            }
            className="twh-btn twh-btn-primary mt-1"
          >
            + New Project
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-lg">
          {visibleProjects.map((p) => {
            const stats = computeProjectProgress(
              p,
              tasks,
              settings.projects.progressCalc
            );
            const isSelected = selectedIds.has(p.id);
            return (
              <article
                key={p.id}
                onClick={(e) => {
                  if (e.ctrlKey || e.metaKey || selectedIds.size > 0) {
                    toggleSelectProject(p.id);
                  } else {
                    setSelectedProjectId(p.id);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  openContextMenuAt(p, e.clientX, e.clientY);
                }}
                className={`group rounded-xl border bg-surface-container overflow-hidden cursor-pointer transition-all duration-state-change hover:border-primary/60 hover:shadow-lg hover:shadow-primary/10 flex flex-col ${
                  isSelected
                    ? 'border-primary ring-2 ring-primary/50'
                    : 'border-outline-variant'
                }`}
              >
                {settings.projects.coverVisibility && (
                  <div className="relative">
                    <ProjectCoverBanner
                      coverImage={p.coverImage}
                      coverSettings={p.coverSettings}
                      className={
                        settings.projects.cardAppearance === 'Compact'
                          ? 'h-16'
                          : 'h-24'
                      }
                    />
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                      {(selectedIds.size > 0 || isSelected) && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleSelectProject(p.id)}
                          aria-label={`Select ${p.name}`}
                          className="twh-chk"
                        />
                      )}
                      {p.isPinned && (
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/50 text-secondary backdrop-blur-sm">
                          <span className="material-symbols-outlined text-xs" aria-hidden="true">
                            push_pin
                          </span>
                        </span>
                      )}
                      <span
                        className={`rounded-full border px-2 py-0.5 font-label text-label-sm backdrop-blur-sm ${getProjectStatusBadgeClasses(
                          p.status
                        )}`}
                      >
                      {getProjectStatusLabel(p.status)}
                    </span>
                  </div>
                </div>
                )}

                <div
                  className={`px-gutter-xl pb-gutter-xl ${
                    settings.projects.coverVisibility ? '-mt-5' : 'pt-4'
                  } relative flex-1 flex flex-col gap-3`}
                >
                  <div className="flex items-end justify-between gap-2">
                    <ProjectIconBadge
                      iconType={p.iconType}
                      iconValue={p.iconValue}
                      name={p.name}
                      size="md"
                    />
                    <span
                      className={`rounded-full border px-2 py-0.5 font-label text-label-sm ${getPriorityBadgeClasses(
                        p.priority
                      )}`}
                    >
                      {getPriorityLabel(p.priority)}
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-mono-sm text-secondary">
                        {getProjectCode(p)}
                      </span>
                    </div>
                    <h3 className="mt-0.5 font-headline text-title-lg text-on-surface group-hover:text-secondary transition-colors truncate">
                      {p.name}
                    </h3>
                    {p.description && settings.projects.cardAppearance !== 'Compact' && (
                      <p className="mt-1 font-body text-body-sm text-on-surface-variant line-clamp-2">
                        {p.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-auto pt-2 flex flex-col gap-2">
                    <div className="flex items-center justify-between font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      <span>Progress</span>
                      <span className="text-on-surface font-medium">
                        {stats.percent}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-surface-container-highest overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-primary to-secondary transition-all duration-300"
                        style={{ width: `${stats.percent}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between pt-1 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      <span>
                        {stats.completedTasks}/{stats.totalTasks} tasks ·{' '}
                        {stats.completedMilestones}/{stats.totalMilestones} ms
                      </span>
                      <span>
                        {p.targetDate ? formatCompactDate(p.targetDate) : 'No target'}
                      </span>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : viewMode === 'list' ? (
        <div className="rounded-xl border border-outline-variant bg-surface-container overflow-hidden">
          <div className="hidden lg:flex items-center justify-between border-b border-outline-variant bg-surface-container-low px-gutter-xl py-2.5 font-label text-label-sm text-on-surface-variant">
            <span>Project</span>
            <div className="flex items-center gap-gutter-md">
              <span className="w-28 text-center">Progress</span>
              <span className="w-20 text-center">Tasks</span>
              <span className="w-20 text-left">Target</span>
              <span className="w-24 text-center">Status</span>
              <span className="w-20 text-center">Priority</span>
            </div>
          </div>
          <ul className="divide-y divide-outline-variant">
            {visibleProjects.map((p) => {
              const stats = computeProjectProgress(
              p,
              tasks,
              settings.projects.progressCalc
            );
              const isSelected = selectedIds.has(p.id);
              return (
                <li
                  key={p.id}
                  onClick={(e) => {
                    if (e.ctrlKey || e.metaKey || selectedIds.size > 0) {
                      toggleSelectProject(p.id);
                    } else {
                      setSelectedProjectId(p.id);
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openContextMenuAt(p, e.clientX, e.clientY);
                  }}
                  className={`flex items-center justify-between gap-gutter-md px-gutter-xl py-3.5 cursor-pointer hover:bg-surface-container-high/50 transition-colors ${
                    isSelected ? 'bg-primary/10 ring-1 ring-inset ring-primary/40' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {(selectedIds.size > 0 || isSelected) && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleSelectProject(p.id)}
                        aria-label={`Select ${p.name}`}
                        className="twh-chk"
                      />
                    )}
                    <ProjectIconBadge
                      iconType={p.iconType}
                      iconValue={p.iconValue}
                      name={p.name}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-mono-sm text-secondary shrink-0">
                          {getProjectCode(p)}
                        </span>
                        <span className="font-title text-title-md text-on-surface truncate">
                          {p.name}
                        </span>
                      </div>
                      {p.description && (
                        <p className="font-body text-body-sm text-on-surface-variant truncate">
                          {p.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-gutter-md shrink-0">
                    <div className="hidden lg:flex w-28 items-center gap-2">
                      <div className="h-1.5 flex-1 rounded-full bg-surface-container-highest overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-primary to-secondary"
                          style={{ width: `${stats.percent}%` }}
                        />
                      </div>
                      <span className="font-mono text-mono-sm text-on-surface tabular-nums w-9 text-right">
                        {stats.percent}%
                      </span>
                    </div>
                    <span className="hidden md:inline-block w-20 text-center font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      {stats.completedTasks}/{stats.totalTasks}
                    </span>
                    <span className="w-20 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      {formatCompactDate(p.targetDate)}
                    </span>
                    <span
                      className={`hidden sm:inline-flex w-24 justify-center rounded-full border px-2 py-0.5 font-label text-label-sm ${getProjectStatusBadgeClasses(
                        p.status
                      )}`}
                    >
                      {getProjectStatusLabel(p.status)}
                    </span>
                    <span
                      className={`inline-flex w-20 justify-center rounded-full border px-2 py-0.5 font-label text-label-sm ${getPriorityBadgeClasses(
                        p.priority
                      )}`}
                    >
                      {getPriorityLabel(p.priority)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-start">
          {BOARD_COLUMNS.map((col) => {
            const colProjects = visibleProjects.filter(
              (p) => p.status === col.status
            );
            return (
              <div
                key={col.status}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = draggedProjectId ?? e.dataTransfer.getData('text/plain');
                  setDraggedProjectId(null);
                  if (!id) return;
                  const target = projects.find((pr) => pr.id === id);
                  if (
                    col.status === 'completed' &&
                    target &&
                    target.status !== 'completed' &&
                    settings.projects.completionConfirm
                  ) {
                    setConfirmState({
                      title: 'Complete Project',
                      message: `Mark "${target.name}" as Completed?`,
                      onConfirm: () => handleUpdateProject(id, { status: 'completed' }),
                    });
                    return;
                  }
                  void handleUpdateProject(id, { status: col.status });
                }}
                className="rounded-xl border border-outline-variant bg-surface-container flex flex-col min-h-[340px]"
              >
                <div className="flex items-center justify-between border-b border-outline-variant bg-surface-container-low px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: col.dot }}
                    />
                    <span className="font-title text-title-sm text-on-surface">
                      {col.title}
                    </span>
                    <span className="rounded-full bg-surface-container-high px-2 py-0.5 font-mono text-mono-sm text-on-surface-variant">
                      {colProjects.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setModalState({
                        open: true,
                        editing: null,
                        defaultStatus: col.status,
                      })
                    }
                    aria-label={`Add project in ${col.title}`}
                    className="twh-btn-icon h-7 w-7"
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      add
                    </span>
                  </button>
                </div>

                <div className="p-2.5 flex flex-col gap-2.5">
                  {colProjects.map((p) => {
                    const stats = computeProjectProgress(
              p,
              tasks,
              settings.projects.progressCalc
            );
                    return (
                      <div
                        key={p.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedProjectId(p.id);
                          e.dataTransfer.setData('text/plain', p.id);
                        }}
                        onClick={() => setSelectedProjectId(p.id)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openContextMenuAt(p, e.clientX, e.clientY);
                        }}
                        className="rounded-lg border border-outline-variant bg-surface-container-low p-3 cursor-pointer hover:border-primary/60 transition-colors flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <ProjectIconBadge
                            iconType={p.iconType}
                            iconValue={p.iconValue}
                            name={p.name}
                            size="sm"
                          />
                          <span
                            className={`rounded-full border px-2 py-0.5 font-label text-label-sm ${getPriorityBadgeClasses(
                              p.priority
                            )}`}
                          >
                            {getPriorityLabel(p.priority)}
                          </span>
                        </div>
                        <div className="font-title text-title-sm text-on-surface truncate">
                          {p.name}
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-surface-container-highest overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-primary to-secondary"
                            style={{ width: `${stats.percent}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between font-mono text-[11px] text-on-surface-variant tabular-nums">
                          <span>
                            {stats.completedTasks}/{stats.totalTasks} tasks
                          </span>
                          <span>{stats.percent}%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          ref={ctxMenuRef}
          className="animate-modal-enter fixed z-50 w-52 rounded-lg border border-outline bg-surface-container p-1 shadow-xl shadow-primary/20"
          style={{ left: `${contextMenu.left}px`, top: `${contextMenu.top}px` }}
        >
          <button
            type="button"
            onClick={() => {
              setSelectedProjectId(contextMenu.project.id);
              setContextMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-high"
          >
            <span className="material-symbols-outlined text-base text-tertiary" aria-hidden="true">
              open_in_full
            </span>
            <span>Open Workspace</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const target = contextMenu.project;
              setContextMenu(null);
              toggleSelectProject(target.id);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-high"
          >
            <span className="material-symbols-outlined text-base text-secondary" aria-hidden="true">
              check_box
            </span>
            <span>
              {selectedIds.has(contextMenu.project.id) ? 'Deselect' : 'Select'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              const target = contextMenu.project;
              setContextMenu(null);
              setModalState({
                open: true,
                editing: target,
                defaultStatus: target.status,
              });
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-high"
          >
            <span className="material-symbols-outlined text-base text-secondary" aria-hidden="true">
              edit
            </span>
            <span>Edit / Customize</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const target = contextMenu.project;
              setContextMenu(null);
              toggleSelectProject(target.id);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-high"
          >
            <span className="material-symbols-outlined text-base text-secondary" aria-hidden="true">
              check_box
            </span>
            <span>
              {selectedIds.has(contextMenu.project.id) ? 'Deselect' : 'Select'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              const target = contextMenu.project;
              setContextMenu(null);
              const nextStatus: ProjectStatus =
                target.status === 'completed' ? 'active' : 'completed';
              if (nextStatus === 'completed' && settings.projects.completionConfirm) {
                setConfirmState({
                  title: 'Complete Project',
                  message: `Mark "${target.name}" as Completed?`,
                  onConfirm: () =>
                    handleUpdateProject(target.id, { status: 'completed' }),
                });
                return;
              }
              void handleUpdateProject(target.id, { status: nextStatus });
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-high"
          >
            <span className="material-symbols-outlined text-base text-success" aria-hidden="true">
              check_circle
            </span>
            <span>
              {contextMenu.project.status === 'completed'
                ? 'Reopen Project'
                : 'Mark Completed'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              const target = contextMenu.project;
              setContextMenu(null);
              toggleSelectProject(target.id);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-high"
          >
            <span className="material-symbols-outlined text-base text-secondary" aria-hidden="true">
              check_box
            </span>
            <span>
              {selectedIds.has(contextMenu.project.id) ? 'Deselect' : 'Select'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              const target = contextMenu.project;
              setContextMenu(null);
              if (!settings.general.confirmDelete) {
                void handleDeleteProject(target.id);
                return;
              }
              setConfirmState({
                title: 'Delete Project',
                message: `Delete "${target.name}"? Linked tasks will remain in My Tasks without a project link.`,
                onConfirm: () => handleDeleteProject(target.id),
              });
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-error hover:bg-error/15"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              delete
            </span>
            <span>Delete Project</span>
          </button>
        </div>
      )}

      <ProjectModal
        open={modalState.open}
        editingProject={modalState.editing}
        defaultStatus={modalState.defaultStatus}
        onClose={() =>
          setModalState({ open: false, editing: null, defaultStatus: 'active' })
        }
        onCreate={handleCreateProject}
        onUpdate={handleUpdateProject}
      />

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
        onDismiss={(id) =>
          setToasts((prev) => prev.filter((t) => t.id !== id))
        }
      />
    </div>
  );
}
