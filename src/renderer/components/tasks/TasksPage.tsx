import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ProjectRecord } from '../../../shared/projects';
import { DEFAULT_SETTINGS } from '../../../shared/settings';
import type {
  CreateTaskInput,
  TaskPriority,
  TaskRecord,
  TaskStatus,
  UpdateTaskInput,
} from '../../../shared/tasks';
import type { AppRouteTarget, EntityDomain } from '../../../shared/workspace';
import { ErrorBanner, LoadingSkeleton } from '../common/AsyncState';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CustomDropdown } from '../common/CustomDropdown';
import { SubtaskDetailsPage } from './SubtaskDetailsPage';
import { TaskBoardView } from './TaskBoardView';
import { TaskCalendarView } from './TaskCalendarView';
import { TaskCreateModal } from './TaskCreateModal';
import { TaskDetailsPage } from './TaskDetailsPage';
import { TaskListView } from './TaskListView';
import {
  getTodayIso,
  type TaskSortField,
  type TaskViewMode,
} from './task-utils';
import {
  buildProjectDropdownOptions,
  filterAndSortParityTasks,
  getTaskScopeCounts,
  GROUP_BY_OPTIONS,
  PRIORITY_FILTER_OPTIONS,
  SORT_BY_OPTIONS,
  STATUS_FILTER_OPTIONS,
  type ParityTaskScope,
  type TaskGroupBy,
} from './task-view-helpers';

interface TasksPageProps {
  searchQuery: string;
  routeTarget?: AppRouteTarget | null;
  onConsumeTarget?: () => void;
  onNavigateTarget?: (target: AppRouteTarget) => void;
}

export function TasksPage({
  searchQuery,
  routeTarget,
  onConsumeTarget,
}: TasksPageProps) {
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [scope, setScope] = useState<ParityTaskScope>('My Day');
  const [viewMode, setViewMode] = useState<TaskViewMode>(
    DEFAULT_SETTINGS.tasks.defaultView
  );
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [groupBy, setGroupBy] = useState<TaskGroupBy>('none');
  const [localSearch, setLocalSearch] = useState('');
  const [sortBy, setSortBy] = useState<TaskSortField>(
    DEFAULT_SETTINGS.tasks.autoSortBy
  );
  const [showCompletedInAllTasks, setShowCompletedInAllTasks] = useState<boolean>(
    DEFAULT_SETTINGS.tasks.showCompletedInAllTasks
  );
  const [confirmTaskDelete, setConfirmTaskDelete] = useState<boolean>(
    DEFAULT_SETTINGS.tasks.confirmTaskDelete
  );

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [createOpen, setCreateOpen] = useState(false);
  const [createDefaultStatus, setCreateDefaultStatus] = useState<TaskStatus>('todo');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [selectedSubtaskId, setSelectedSubtaskId] = useState<string | null>(null);
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[] | null>(null);
  const [busyBulk, setBusyBulk] = useState(false);
  const [undoToast, setUndoToast] = useState<{ id: string; title: string } | null>(
    null
  );

  const loadTasksAndProjects = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) {
      setError('Task IPC bridge is unavailable.');
      setLoading(false);
      return;
    }

    try {
      setError(null);
      const [taskList, projectList] = await Promise.all([
        api.listTasks(),
        api.listProjects(),
      ]);
      setTasks(taskList);
      setProjects(projectList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tasks.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTaskSettings = useCallback(async () => {
    const api = window.twhDesk;
    if (!api?.getAllSettings) return;
    try {
      const settings = await api.getAllSettings();
      setShowCompletedInAllTasks(settings.tasks.showCompletedInAllTasks);
      setConfirmTaskDelete(settings.tasks.confirmTaskDelete);
    } catch {
      // Keep defaults on error
    }
  }, []);

  useEffect(() => {
    void loadTasksAndProjects();
    void loadTaskSettings();
    const api = window.twhDesk;
    if (!api?.getAllSettings) return;
    api
      .getAllSettings()
      .then((settings) => {
        setViewMode(settings.tasks.defaultView);
        setSortBy(settings.tasks.autoSortBy);
      })
      .catch(() => {
        // Keep defaults
      });
  }, [loadTaskSettings, loadTasksAndProjects]);

  useEffect(() => {
    const api = window.twhDesk;
    if (!api?.onEntityChanged) return;

    const pending = new Set<EntityDomain>();
    let timer: number | undefined;

    const flush = () => {
      const domains = new Set(pending);
      pending.clear();
      if (
        domains.has('tasks') ||
        domains.has('projects') ||
        domains.has('milestones')
      ) {
        void loadTasksAndProjects();
      }
      if (domains.has('settings')) {
        void loadTaskSettings();
      }
    };

    const unsubscribe = api.onEntityChanged((event) => {
      if (
        event.domain === 'tasks' ||
        event.domain === 'projects' ||
        event.domain === 'milestones' ||
        event.domain === 'settings'
      ) {
        pending.add(event.domain);
        if (timer !== undefined) window.clearTimeout(timer);
        timer = window.setTimeout(flush, 120);
      }
    });

    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      unsubscribe();
    };
  }, [loadTaskSettings, loadTasksAndProjects]);

  useEffect(() => {
    if (!routeTarget || routeTarget.route !== 'tasks') return;
    if (routeTarget.subtaskId) {
      setSelectedSubtaskId(routeTarget.subtaskId);
      setSelectedTaskId(routeTarget.taskId ?? null);
    } else if (routeTarget.taskId) {
      setSelectedSubtaskId(null);
      setSelectedTaskId(routeTarget.taskId);
    }
    onConsumeTarget?.();
  }, [onConsumeTarget, routeTarget]);

  useEffect(() => {
    if (!undoToast) return;
    const timer = window.setTimeout(() => setUndoToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [undoToast]);

  const projectNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projects) {
      map.set(p.id, p.name);
    }
    return map;
  }, [projects]);

  const projectFilterOptions = useMemo(
    () => buildProjectDropdownOptions(projects, true),
    [projects]
  );

  const handleCreate = useCallback(async (input: CreateTaskInput) => {
    const api = window.twhDesk;
    if (!api) return;
    const created = await api.createTask(input);
    setTasks((prev) => [created, ...prev]);
  }, []);

  const handleUpdate = useCallback(async (id: string, input: UpdateTaskInput) => {
    const api = window.twhDesk;
    if (!api) return;
    const updated = await api.updateTask(id, input);
    setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
  }, []);

  const handleComplete = useCallback(async (id: string) => {
    const api = window.twhDesk;
    if (!api) return;
    const result = await api.completeTask(id);
    setTasks((prev) => {
      const next = prev.map((t) => (t.id === id ? result.completedTask : t));
      return result.nextOccurrence ? [result.nextOccurrence, ...next] : next;
    });
    setUndoToast({
      id: result.completedTask.id,
      title: result.completedTask.title,
    });
  }, []);

  const handleReopen = useCallback(async (id: string) => {
    const api = window.twhDesk;
    if (!api) return;
    const reopened = await api.reopenTask(id);
    setTasks((prev) => prev.map((t) => (t.id === id ? reopened : t)));
    setUndoToast(null);
  }, []);

  const executeDeleteIds = useCallback(async (ids: readonly string[]) => {
    const api = window.twhDesk;
    if (!api || ids.length === 0) return;
    setBusyBulk(true);
    try {
      if (ids.length === 1) {
        await api.deleteTask(ids[0]);
      } else {
        await api.bulkDeleteTasks(ids);
      }
      const deletedSet = new Set(ids);
      setTasks((prev) => prev.filter((t) => !deletedSet.has(t.id)));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.delete(id);
        return next;
      });
      setSelectedTaskId((prev) => (prev && deletedSet.has(prev) ? null : prev));
    } finally {
      setBusyBulk(false);
      setPendingDeleteIds(null);
    }
  }, []);

  const handleDeleteDirect = useCallback(
    async (id: string) => {
      await executeDeleteIds([id]);
    },
    [executeDeleteIds]
  );

  const requestDeleteIds = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      if (confirmTaskDelete) {
        setPendingDeleteIds(ids);
      } else {
        void executeDeleteIds(ids);
      }
    },
    [confirmTaskDelete, executeDeleteIds]
  );

  const handleDuplicate = useCallback(
    async (taskId: string) => {
      const api = window.twhDesk;
      if (!api) return;
      const source = tasks.find((t) => t.id === taskId);
      if (!source) return;
      const created = await api.createTask({
        title: `${source.title} (Copy)`,
        description: source.description,
        priority: source.priority,
        status: source.status === 'completed' ? 'todo' : source.status,
        category: source.category,
        dueDate: source.dueDate,
        startDate: source.startDate,
        scheduledDate: source.scheduledDate,
        estimatedMinutes: source.estimatedMinutes,
        recurrenceRule: source.recurrenceRule,
        reminder: source.reminder,
        projectId: source.projectId,
        milestoneId: source.milestoneId,
        tags: [...source.tags],
      });
      setTasks((prev) => [created, ...prev]);
    },
    [tasks]
  );

  const handleReorder = useCallback(async (orderedIds: string[]) => {
    const api = window.twhDesk;
    if (!api) return;
    setSortBy('manual');
    const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));
    setTasks((prev) =>
      prev.map((t) =>
        orderMap.has(t.id) ? { ...t, sortOrder: orderMap.get(t.id)! } : t
      )
    );
    await api.reorderTasks(orderedIds);
  }, []);

  const handleToggleSelect = useCallback((taskId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) {
        next.delete(taskId);
      } else {
        next.add(taskId);
      }
      return next;
    });
  }, []);

  const handleBulkComplete = useCallback(async () => {
    const api = window.twhDesk;
    if (!api || selectedIds.size === 0) return;
    setBusyBulk(true);
    try {
      const ids = Array.from(selectedIds);
      const updated = await api.bulkUpdateTasks(ids, { status: 'completed' });
      const updatedMap = new Map(updated.map((t) => [t.id, t]));
      setTasks((prev) => prev.map((t) => updatedMap.get(t.id) ?? t));
      setSelectedIds(new Set());
    } finally {
      setBusyBulk(false);
    }
  }, [selectedIds]);

  const handleAddSubtask = useCallback(async (taskId: string, title: string) => {
    const api = window.twhDesk;
    if (!api) return;
    const sub = await api.createSubtask({ taskId, title });
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId ? { ...t, subtasks: [...t.subtasks, sub] } : t
      )
    );
  }, []);

  const handleToggleSubtask = useCallback(async (subtaskId: string) => {
    const api = window.twhDesk;
    if (!api) return;
    const updated = await api.toggleSubtask(subtaskId);
    setTasks((prev) =>
      prev.map((t) =>
        t.id === updated.taskId
          ? {
              ...t,
              subtasks: t.subtasks.map((s) => (s.id === subtaskId ? updated : s)),
            }
          : t
      )
    );
  }, []);

  const handleDeleteSubtask = useCallback(async (subtaskId: string) => {
    const api = window.twhDesk;
    if (!api) return;
    await api.deleteSubtask(subtaskId);
    setTasks((prev) =>
      prev.map((t) => ({
        ...t,
        subtasks: t.subtasks.filter((s) => s.id !== subtaskId),
      }))
    );
  }, []);

  const handleResetFilters = useCallback(() => {
    setScope('all');
    setStatusFilter('all');
    setPriorityFilter('all');
    setProjectFilter('all');
    setGroupBy('none');
    setLocalSearch('');
  }, []);

  const openCreateModal = useCallback((defaultStatus: TaskStatus = 'todo') => {
    setCreateDefaultStatus(defaultStatus === 'completed' ? 'todo' : defaultStatus);
    setCreateOpen(true);
  }, []);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId]
  );

  const combinedSearch = [searchQuery, localSearch].filter(Boolean).join(' ');

  const visibleTasks = useMemo(
    () =>
      filterAndSortParityTasks(
        tasks,
        {
          scope,
          statusFilter,
          priorityFilter,
          projectFilter,
          searchQuery: combinedSearch,
          sortBy,
        },
        projectNameById
      ),
    [
      combinedSearch,
      priorityFilter,
      projectFilter,
      projectNameById,
      scope,
      sortBy,
      statusFilter,
      tasks,
    ]
  );

  const todayIso = getTodayIso();
  const counts = useMemo(
    () => getTaskScopeCounts(tasks, todayIso),
    [tasks, todayIso]
  );

  if (selectedSubtaskId) {
    return (
      <SubtaskDetailsPage
        subtaskId={selectedSubtaskId}
        onBackToTask={(taskId) => {
          setSelectedSubtaskId(null);
          setSelectedTaskId(taskId);
        }}
        onBackToList={() => {
          setSelectedSubtaskId(null);
          setSelectedTaskId(null);
        }}
        onSubtaskChanged={() => void loadTasksAndProjects()}
      />
    );
  }

  if (selectedTaskId) {
    if (loading && !selectedTask) {
      return (
        <div className="col-span-12">
          <LoadingSkeleton rows={5} label="Loading task details..." />
        </div>
      );
    }

    if (selectedTask) {
      return (
        <TaskDetailsPage
          task={selectedTask}
          onBack={() => setSelectedTaskId(null)}
          onUpdate={handleUpdate}
          onComplete={handleComplete}
          onReopen={handleReopen}
          onDelete={handleDeleteDirect}
          onAddSubtask={handleAddSubtask}
          onToggleSubtask={handleToggleSubtask}
          onDeleteSubtask={handleDeleteSubtask}
        />
      );
    }
  }

  const hasActiveFilters =
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    projectFilter !== 'all' ||
    groupBy !== 'none' ||
    localSearch.trim() !== '';

  const scopeTabs: {
    id: ParityTaskScope;
    label: string;
    count: number;
    icon: string;
  }[] = [
    { id: 'My Day', label: 'My Day', count: counts.myDay, icon: 'wb_sunny' },
    { id: 'Upcoming', label: 'Upcoming', count: counts.upcoming, icon: 'date_range' },
    { id: 'Overdue', label: 'Overdue', count: counts.overdue, icon: 'warning' },
    { id: 'all', label: 'All Tasks', count: counts.all, icon: 'checklist' },
    { id: 'Someday', label: 'Someday', count: counts.someday, icon: 'schedule' },
    { id: 'Completed', label: 'Completed', count: counts.completed, icon: 'task_alt' },
  ];

  return (
    <div className="col-span-12 flex flex-col gap-gutter-lg animate-page-enter">
      {/* Header */}
      <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            My Tasks
          </h1>
          <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
            {counts.myDay} in My Day · {counts.overdue} overdue · {counts.completed}{' '}
            completed
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          {/* View Switcher */}
          <div className="inline-flex rounded-md border border-outline-variant bg-surface-container-low p-1">
            {(
              [
                { id: 'list', label: 'List', icon: 'view_list' },
                { id: 'board', label: 'Board', icon: 'view_kanban' },
                { id: 'calendar', label: 'Calendar', icon: 'calendar_month' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewMode(mode.id)}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1 font-label text-label-sm transition-colors ${
                  viewMode === mode.id
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {mode.icon}
                </span>
                {mode.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => openCreateModal('todo')}
            className="twh-btn twh-btn-primary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span>Add Task</span>
          </button>
        </div>
      </section>

      {/* Scope Tabs & Filters */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {scopeTabs.map((tab) => {
              const active = scope === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setScope(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-label text-label-sm transition-colors ${
                    active
                      ? 'border-primary bg-primary-container text-on-primary-container'
                      : 'border-outline-variant bg-surface-container text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                      active
                        ? 'bg-primary/25 text-on-primary-container'
                        : 'bg-surface-container-high text-on-surface-variant'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="twh-btn twh-btn-ghost h-8 text-secondary"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                filter_alt_off
              </span>
              <span>Reset Filters</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <input
            type="search"
            aria-label="Filter tasks"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Filter tasks..."
            className="h-9 w-48 rounded-lg border border-outline-variant bg-surface-container px-3 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
          />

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
            value={projectFilter}
            options={projectFilterOptions}
            onChange={setProjectFilter}
            ariaLabel="Filter by project"
          />

          {viewMode === 'list' && (
            <CustomDropdown
              value={groupBy}
              options={GROUP_BY_OPTIONS}
              onChange={setGroupBy}
              prefixLabel="Group:"
              ariaLabel="Group tasks"
            />
          )}

          <CustomDropdown
            value={sortBy}
            options={SORT_BY_OPTIONS}
            onChange={setSortBy}
            prefixLabel="Sort:"
            ariaLabel="Sort tasks"
          />
        </div>
      </div>

      {/* Bulk Selection Bar */}
      {selectedIds.size > 0 && (
        <div className="rounded-lg border border-primary/40 bg-primary-container/50 px-gutter-xl py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="font-label text-label-lg text-on-primary-container tabular-nums">
              {selectedIds.size} selected
            </span>
            <button
              type="button"
              onClick={() =>
                setSelectedIds(new Set(visibleTasks.map((t) => t.id)))
              }
              className="font-label text-label-sm text-secondary hover:underline"
            >
              Select all visible ({visibleTasks.length})
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busyBulk}
              onClick={() => void handleBulkComplete()}
              className="twh-btn twh-btn-primary h-8 px-3"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                check_circle
              </span>
              <span>Complete Selected</span>
            </button>
            <button
              type="button"
              disabled={busyBulk}
              onClick={() => requestDeleteIds(Array.from(selectedIds))}
              className="twh-btn twh-btn-danger h-8 px-3"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                delete
              </span>
              <span>Delete Selected</span>
            </button>
            <button
              type="button"
              disabled={busyBulk}
              onClick={() => setSelectedIds(new Set())}
              className="twh-btn twh-btn-secondary h-8 px-3"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* States: Error / Loading / Content */}
      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => void loadTasksAndProjects()}
        />
      )}

      {loading ? (
        <LoadingSkeleton rows={6} label="Loading tasks from local SQLite workspace..." />
      ) : viewMode === 'list' ? (
        <TaskListView
          tasks={visibleTasks}
          scope={scope}
          groupBy={groupBy}
          projectNameById={projectNameById}
          selectedIds={selectedIds}
          showCompletedInAllTasks={showCompletedInAllTasks}
          onToggleSelect={handleToggleSelect}
          onOpenDetails={(id) => {
            setSelectedSubtaskId(null);
            setSelectedTaskId(id);
          }}
          onComplete={(id) => void handleComplete(id)}
          onReopen={(id) => void handleReopen(id)}
          onDuplicate={(id) => void handleDuplicate(id)}
          onDelete={(id) => requestDeleteIds([id])}
          onReorder={(orderedIds) => void handleReorder(orderedIds)}
          onOpenAddTask={() => openCreateModal('todo')}
          onResetFilters={handleResetFilters}
        />
      ) : viewMode === 'board' ? (
        <TaskBoardView
          tasks={visibleTasks}
          projectNameById={projectNameById}
          onOpenDetails={(id) => {
            setSelectedSubtaskId(null);
            setSelectedTaskId(id);
          }}
          onChangeStatus={(id, nextStatus: TaskStatus) =>
            void handleUpdate(id, { status: nextStatus })
          }
          onComplete={(id) => void handleComplete(id)}
          onReopen={(id) => void handleReopen(id)}
          onDuplicate={(id) => void handleDuplicate(id)}
          onDelete={(id) => requestDeleteIds([id])}
          onQuickAddInStatus={(status) => openCreateModal(status)}
        />
      ) : (
        <TaskCalendarView
          tasks={visibleTasks}
          onOpenDetails={(id) => {
            setSelectedSubtaskId(null);
            setSelectedTaskId(id);
          }}
        />
      )}

      {/* Undo Completion Toast */}
      {undoToast && (
        <div
          role="status"
          className="animate-toast-enter fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-lg border border-success/40 bg-surface-container px-4 py-3 shadow-lg"
        >
          <span
            className="material-symbols-outlined text-lg text-success"
            style={{ fontVariationSettings: "'FILL' 1" }}
            aria-hidden="true"
          >
            check_circle
          </span>
          <span className="font-body text-body-sm text-on-surface">
            Completed <strong>{undoToast.title}</strong>
          </span>
          <button
            type="button"
            onClick={() => void handleReopen(undoToast.id)}
            className="rounded border border-outline bg-surface-container-high px-2.5 py-1 font-label text-label-sm text-secondary hover:text-on-surface"
          >
            Undo
          </button>
        </div>
      )}

      <TaskCreateModal
        open={createOpen}
        projects={projects}
        defaultStatus={createDefaultStatus}
        defaultProjectId={
          projectFilter !== 'all' && projectFilter !== '__unassigned__'
            ? projectFilter
            : null
        }
        onClose={() => setCreateOpen(false)}
        onCreate={handleCreate}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteIds && pendingDeleteIds.length > 0)}
        title={
          pendingDeleteIds && pendingDeleteIds.length > 1
            ? `Delete ${pendingDeleteIds.length} Tasks`
            : 'Delete Task'
        }
        message={
          pendingDeleteIds && pendingDeleteIds.length > 1
            ? `Delete ${pendingDeleteIds.length} selected tasks and their subtasks? This action cannot be undone.`
            : 'Delete this task and its subtasks? This action cannot be undone.'
        }
        confirmLabel="Delete"
        busy={busyBulk}
        onConfirm={() => {
          if (pendingDeleteIds) {
            void executeDeleteIds(pendingDeleteIds);
          }
        }}
        onCancel={() => setPendingDeleteIds(null)}
      />
    </div>
  );
}
