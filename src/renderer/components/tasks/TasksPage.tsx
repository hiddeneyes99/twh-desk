import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CreateTaskInput,
  TaskPriority,
  TaskRecord,
  TaskStatus,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from '../../../shared/tasks';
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
import { TaskBoardView } from './TaskBoardView';
import { TaskCalendarView } from './TaskCalendarView';
import { TaskCreateModal } from './TaskCreateModal';
import { TaskDetailsPage } from './TaskDetailsPage';
import { TaskListView } from './TaskListView';
import {
  CATEGORY_OPTIONS,
  PRIORITY_OPTIONS,
  STATUS_OPTIONS,
  applyManualOrder,
  filterAndSortTasks,
  getSavedManualOrder,
  getTaskCode,
  getTodayIso,
  isTaskMyDay,
  isTaskOverdue,
  isTaskSomeday,
  isTaskUpcoming,
  saveManualOrder,
  type TaskCategoryTab,
  type TaskGroupBy,
  type TaskSortField,
  type TaskViewMode,
} from './task-utils';

interface TasksPageProps {
  searchQuery: string;
  selectedTaskId?: string | null;
  onSelectTaskId?: (taskId: string | null) => void;
}

const GROUP_OPTIONS: readonly DropdownOption<TaskGroupBy>[] = [
  { value: 'none', label: 'None', icon: 'workspaces' },
  { value: 'status', label: 'Status', icon: 'sync_alt' },
  { value: 'priority', label: 'Priority', icon: 'flag' },
  { value: 'category', label: 'Category', icon: 'label' },
];

const SORT_OPTIONS: readonly DropdownOption<TaskSortField>[] = [
  { value: 'priority', label: 'Priority' },
  { value: 'dueDate', label: 'Due Date' },
  { value: 'scheduledDate', label: 'Scheduled Date' },
  { value: 'duration', label: 'Est. Duration' },
  { value: 'alpha', label: 'Alphabetical' },
  { value: 'manual', label: 'Manual Order' },
];

export function TasksPage({
  searchQuery,
  selectedTaskId: controlledTaskId,
  onSelectTaskId,
}: TasksPageProps) {
  const { settings } = useAppSettings();
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [categoryTab, setCategoryTab] = useState<TaskCategoryTab>('all');
  const [viewMode, setViewMode] = useState<TaskViewMode>(() =>
    settings.tasks.defaultView === 'Board'
      ? 'board'
      : settings.tasks.defaultView === 'Calendar'
      ? 'calendar'
      : 'list'
  );
  const [groupBy, setGroupBy] = useState<TaskGroupBy>('none');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<TaskSortField>(() =>
    settings.tasks.defaultSort === 'Due Date'
      ? 'dueDate'
      : settings.tasks.defaultSort === 'Title (A–Z)'
      ? 'alpha'
      : settings.tasks.defaultSort === 'Created Date'
      ? 'scheduledDate'
      : 'priority'
  );
  const [localSearch, setLocalSearch] = useState('');

  const [filterPopoverOpen, setFilterPopoverOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [internalTaskId, setInternalTaskId] = useState<string | null>(null);
  const selectedTaskId =
    controlledTaskId !== undefined ? controlledTaskId : internalTaskId;
  const setSelectedTaskId = useCallback(
    (taskId: string | null) => {
      if (onSelectTaskId) {
        onSelectTaskId(taskId);
      } else {
        setInternalTaskId(taskId);
      }
    },
    [onSelectTaskId]
  );

  const [createModalState, setCreateModalState] = useState<{
    open: boolean;
    status: TaskStatus;
    scheduledDate: string | null;
  }>({
    open: false,
    status:
      settings.tasks.defaultStatus === 'in_progress' ? 'in_progress' : 'todo',
    scheduledDate: null,
  });

  const [contextMenu, setContextMenu] = useState<{
    task: TaskRecord;
    left: number;
    top: number;
  } | null>(null);

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [manualOrder, setManualOrder] = useState<string[]>(() =>
    getSavedManualOrder()
  );
  const filterWrapRef = useRef<HTMLDivElement>(null);
  const ctxMenuRef = useRef<HTMLDivElement>(null);

  const pushToast = useCallback(
    (
      message: string,
      tone: ToastItem['tone'] = 'success',
      actionLabel?: string,
      onAction?: () => void
    ) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, message, tone, actionLabel, onAction }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const loadTasks = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) {
      setError('Task IPC bridge is unavailable.');
      setLoading(false);
      return;
    }

    try {
      setError(null);
      const list = await api.listTasks();
      setTasks(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tasks.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks();
    const onChanged = () => void loadTasks();
    window.addEventListener(DATA_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onChanged);
  }, [loadTasks]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (filterWrapRef.current && !filterWrapRef.current.contains(target)) {
        setFilterPopoverOpen(false);
      }
      if (ctxMenuRef.current && !ctxMenuRef.current.contains(target)) {
        setContextMenu(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFilterPopoverOpen(false);
        setContextMenu(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const handleCreate = useCallback(
    async (input: CreateTaskInput) => {
      const api = window.twhDesk;
      if (!api) return;
      const created = await api.createTask(input);
      setTasks((prev) => [created, ...prev]);
      emitDataChanged();
      pushToast(`Created ${getTaskCode(created)} — ${created.title}`);
      return created;
    },
    [pushToast]
  );

  const handleUpdate = useCallback(async (id: string, input: UpdateTaskInput) => {
    const api = window.twhDesk;
    if (!api) return;
    const updated = await api.updateTask(id, input);
    setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
    emitDataChanged();
  }, []);

  const handleReopen = useCallback(
    async (id: string) => {
      const api = window.twhDesk;
      if (!api) return;
      const reopened = await api.reopenTask(id);
      setTasks((prev) => prev.map((t) => (t.id === id ? reopened : t)));
      emitDataChanged();
      pushToast(`Reopened ${getTaskCode(reopened)}`, 'info');
    },
    [pushToast]
  );

  const handleComplete = useCallback(
    async (id: string) => {
      const api = window.twhDesk;
      if (!api) return;
      const result = await api.completeTask(id);
      setTasks((prev) => {
        const next = prev.map((t) => (t.id === id ? result.completedTask : t));
        return result.nextOccurrence ? [result.nextOccurrence, ...next] : next;
      });
      emitDataChanged();
      pushToast(
        `Completed ${getTaskCode(result.completedTask)} — moved to Completed`,
        'success',
        'Undo',
        () => void handleReopen(result.completedTask.id)
      );
    },
    [handleReopen, pushToast]
  );

  const handleDelete = useCallback(
    async (id: string) => {
      const api = window.twhDesk;
      if (!api) return;
      await api.deleteTask(id);
      setTasks((prev) => prev.filter((t) => t.id !== id));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      if (selectedTaskId === id) setSelectedTaskId(null);
      emitDataChanged();
      pushToast('Task deleted', 'info');
    },
    [pushToast, selectedTaskId]
  );

  const handleDuplicate = useCallback(
    async (input: CreateTaskInput) => {
      const api = window.twhDesk;
      if (!api) return;
      const created = await api.createTask(input);
      setTasks((prev) => [created, ...prev]);
      setSelectedTaskId(created.id);
      pushToast(`Duplicated as ${getTaskCode(created)}`);
    },
    [pushToast]
  );

  const handleAddSubtask = useCallback(
    async (taskId: string, title: string, dueDate?: string | null) => {
      const api = window.twhDesk;
      if (!api) return;
      const sub = await api.createSubtask({ taskId, title, dueDate });
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId ? { ...t, subtasks: [...t.subtasks, sub] } : t
        )
      );
    },
    []
  );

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

  const handleUpdateSubtask = useCallback(
    async (subtaskId: string, input: UpdateSubtaskInput) => {
      const api = window.twhDesk;
      if (!api) return;
      const updated = await api.updateSubtask(subtaskId, input);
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
    },
    []
  );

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

  const combinedSearch = [searchQuery, localSearch].filter(Boolean).join(' ');

  const orderedTasks = useMemo(
    () =>
      sortBy === 'manual' ? applyManualOrder(tasks, manualOrder) : tasks,
    [tasks, sortBy, manualOrder]
  );

  const visibleTasks = useMemo(() => {
    const filtered = filterAndSortTasks(orderedTasks, {
      categoryTab,
      statusFilter,
      priorityFilter,
      categoryFilter,
      searchQuery: combinedSearch,
      sortBy,
    });
    if (categoryTab !== 'Completed') {
      if (settings.tasks.hideCompleted) {
        return filtered.filter((t) => t.status !== 'completed');
      }
      if (settings.tasks.completionBehaviour === 'Archive After 24 Hours') {
        const cutoff = Date.now() - 24 * 60 * 60 * 1000;
        return filtered.filter((t) => {
          if (t.status !== 'completed' || !t.completedAt) return true;
          const completedMs = new Date(t.completedAt).getTime();
          return Number.isNaN(completedMs) || completedMs >= cutoff;
        });
      }
    }
    return filtered;
  }, [
    orderedTasks,
    categoryTab,
    statusFilter,
    priorityFilter,
    categoryFilter,
    combinedSearch,
    sortBy,
    settings.tasks.hideCompleted,
    settings.tasks.completionBehaviour,
  ]);

  const todayIso = getTodayIso();
  const counts = useMemo(
    () => ({
      all: tasks.length,
      'My Day': tasks.filter((t) => isTaskMyDay(t, todayIso)).length,
      Upcoming: tasks.filter((t) => isTaskUpcoming(t, todayIso)).length,
      Overdue: tasks.filter((t) => isTaskOverdue(t, todayIso)).length,
      Completed: tasks.filter((t) => t.status === 'completed').length,
      Someday: tasks.filter((t) => isTaskSomeday(t)).length,
      active: tasks.filter((t) => t.status !== 'completed').length,
    }),
    [tasks, todayIso]
  );

  const activeFilterCount =
    (priorityFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (categoryFilter !== 'all' ? 1 : 0);

  const resetAllFilters = () => {
    setPriorityFilter('all');
    setStatusFilter('all');
    setCategoryFilter('all');
    setLocalSearch('');
    setSortBy('priority');
  };

  const toggleSelectTask = (taskId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  };

  const allVisibleSelected =
    visibleTasks.length > 0 && visibleTasks.every((t) => selectedIds.has(t.id));

  const openContextMenuAt = useCallback(
    (task: TaskRecord, clientX: number, clientY: number) => {
      const menuW = 208;
      const menuH = 310;
      setContextMenu({
        task,
        left: Math.max(8, Math.min(clientX, window.innerWidth - menuW - 8)),
        top: Math.max(8, Math.min(clientY, window.innerHeight - menuH - 8)),
      });
    },
    []
  );

  const handleMoveTask = useCallback(
    (taskId: string, direction: 'up' | 'down') => {
      const target = visibleTasks.find((t) => t.id === taskId);
      if (!target) return;

      const isCompletedGroup = target.status === 'completed';
      const siblings = visibleTasks.filter(
        (t) => (t.status === 'completed') === isCompletedGroup
      );
      const idx = siblings.findIndex((t) => t.id === taskId);
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (idx === -1 || swapIdx < 0 || swapIdx >= siblings.length) return;

      const nextSiblings = [...siblings];
      const [moved] = nextSiblings.splice(idx, 1);
      nextSiblings.splice(swapIdx, 0, moved);

      // Rebuild full order preserving relative positions of non-sibling tasks
      const siblingIds = new Set(siblings.map((t) => t.id));
      let siblingCursor = 0;
      const baseSequence = visibleTasks.map((t) =>
        siblingIds.has(t.id) ? nextSiblings[siblingCursor++].id : t.id
      );
      const seen = new Set(baseSequence);
      for (const t of orderedTasks) {
        if (!seen.has(t.id)) {
          baseSequence.push(t.id);
          seen.add(t.id);
        }
      }

      setManualOrder(baseSequence);
      saveManualOrder(baseSequence);
      if (sortBy !== 'manual') {
        setSortBy('manual');
      }
    },
    [orderedTasks, sortBy, visibleTasks]
  );

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleTasks.map((t) => t.id)));
    }
  };

  const handleBulkComplete = async () => {
    const ids = Array.from(selectedIds);
    for (const id of ids) {
      await handleComplete(id);
    }
    setSelectedIds(new Set());
  };

  const handleBulkPriority = async (priority: TaskPriority) => {
    const ids = Array.from(selectedIds);
    for (const id of ids) {
      await handleUpdate(id, { priority });
    }
    pushToast(`Updated priority for ${ids.length} tasks`);
  };

  const handleBulkDelete = useCallback(() => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    const runDelete = async () => {
      for (const id of ids) {
        await handleDelete(id);
      }
      setSelectedIds(new Set());
    };
    if (!settings.general.confirmDelete) {
      void runDelete();
      return;
    }
    setConfirmState({
      title: `Delete ${ids.length} Tasks`,
      message: `Are you sure you want to delete ${ids.length} selected tasks? This action cannot be undone.`,
      onConfirm: runDelete,
    });
  }, [handleDelete, selectedIds, settings.general.confirmDelete]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' || isTextEditingElement(e.target) || hasOpenModalDialog()) {
        return;
      }
      if (selectedIds.size > 0) {
        e.preventDefault();
        handleBulkDelete();
      } else if (selectedTaskId) {
        e.preventDefault();
        if (!settings.general.confirmDelete) {
          void handleDelete(selectedTaskId);
          return;
        }
        setConfirmState({
          title: 'Delete Task',
          message: 'Delete this task? This action cannot be undone.',
          onConfirm: () => handleDelete(selectedTaskId),
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleBulkDelete,
    handleDelete,
    selectedIds.size,
    selectedTaskId,
    settings.general.confirmDelete,
  ]);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId]
  );

  if (selectedTask) {
    return (
      <>
        <TaskDetailsPage
          task={selectedTask}
          onBack={() => setSelectedTaskId(null)}
          onUpdate={handleUpdate}
          onComplete={handleComplete}
          onReopen={handleReopen}
          onDelete={handleDelete}
          onDuplicate={handleDuplicate}
          onAddSubtask={handleAddSubtask}
          onToggleSubtask={handleToggleSubtask}
          onUpdateSubtask={handleUpdateSubtask}
          onDeleteSubtask={handleDeleteSubtask}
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
      id="page-all-tasks"
      className="col-span-12 flex-1 flex flex-col gap-gutter-lg animate-page-enter"
    >
      {/* Workspace Header (Exact Stitch Layout) */}
      <section
        aria-label="Task Workspace Header"
        className="flex flex-wrap items-center justify-between gap-gutter-lg"
      >
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-gutter-md">
            <h1
              data-design-text-token="headline-lg"
              className="font-headline text-headline-lg text-on-surface"
            >
              My Tasks
            </h1>
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container px-2.5 py-0.5 font-mono text-mono-sm text-on-surface-variant tabular-nums">
              <span className="h-1.5 w-1.5 rounded-full bg-tertiary" />
              <span>
                {counts.active} active · {counts.Completed} completed
              </span>
            </span>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            Click any task to open its dedicated workspace. Completed tasks move to the Completed section.
          </p>
        </div>

        {/* Header Controls */}
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <label className="relative flex items-center">
            <span className="sr-only">Filter tasks by keyword</span>
            <span
              aria-hidden="true"
              className="material-symbols-outlined pointer-events-none absolute left-3 text-base text-on-surface-variant"
            >
              search
            </span>
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search tasks, tags, ID..."
              className="h-9 w-52 rounded-lg border border-outline-variant bg-surface-container pl-9 pr-3 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </label>

          {/* View Switcher: List | Board | Calendar */}
          <div
            role="tablist"
            aria-label="Task view mode"
            className="inline-flex h-9 items-center rounded-lg border border-outline-variant bg-surface-container p-1 gap-1"
          >
            {(
              [
                { id: 'list', label: 'List', icon: 'view_list' },
                { id: 'board', label: 'Board', icon: 'view_kanban' },
                { id: 'calendar', label: 'Calendar', icon: 'calendar_month' },
              ] as const
            ).map((mode) => {
              const active = viewMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setViewMode(mode.id)}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 transition-colors duration-state-change ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    {mode.icon}
                  </span>
                  <span className="font-label text-label-lg">{mode.label}</span>
                </button>
              );
            })}
          </div>

          <CustomDropdown
            prefix="Group:"
            value={groupBy}
            options={GROUP_OPTIONS}
            ariaLabel="Group tasks by"
            onChange={setGroupBy}
          />

          {/* Filter & Sort Popover */}
          <div ref={filterWrapRef} className="relative">
            <button
              type="button"
              aria-expanded={filterPopoverOpen}
              onClick={() => setFilterPopoverOpen((p) => !p)}
              className="twh-btn twh-btn-secondary"
            >
              <span
                className="material-symbols-outlined text-base text-secondary"
                aria-hidden="true"
              >
                tune
              </span>
              <span className="font-label text-label-lg">Filter &amp; Sort</span>
              {activeFilterCount > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-mono text-mono-sm text-on-primary">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {filterPopoverOpen && (
              <div className="animate-modal-enter absolute right-0 top-full z-40 mt-2 w-80 rounded-lg border border-outline bg-surface-container p-gutter-lg shadow-2xl shadow-primary/20 flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between border-b border-outline-variant pb-2">
                  <span className="font-title text-title-md text-on-surface">
                    Filter &amp; Sort
                  </span>
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="font-label text-label-sm text-secondary hover:underline"
                  >
                    Reset all
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-gutter-sm">
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Priority
                    </span>
                    <CustomDropdown
                      value={priorityFilter}
                      options={[
                        { value: 'all', label: 'All' },
                        ...PRIORITY_OPTIONS,
                      ]}
                      fullWidth
                      onChange={setPriorityFilter}
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Status
                    </span>
                    <CustomDropdown
                      value={statusFilter}
                      options={[{ value: 'all', label: 'All' }, ...STATUS_OPTIONS]}
                      fullWidth
                      onChange={setStatusFilter}
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Category
                    </span>
                    <CustomDropdown
                      value={categoryFilter}
                      options={[
                        { value: 'all', label: 'All Categories' },
                        ...CATEGORY_OPTIONS,
                      ]}
                      fullWidth
                      onChange={setCategoryFilter}
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Sort By
                    </span>
                    <CustomDropdown
                      value={sortBy}
                      options={SORT_OPTIONS}
                      fullWidth
                      onChange={setSortBy}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Add Task Primary CTA */}
          <button
            type="button"
            onClick={() =>
              setCreateModalState({
                open: true,
                status: 'todo',
                scheduledDate: null,
              })
            }
            className="twh-btn twh-btn-primary"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              add
            </span>
            <span className="font-label text-label-lg">Add Task</span>
          </button>
        </div>
      </section>

      {/* Secondary Navigation: Category Tabs + Bulk Selection Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-outline-variant pb-gutter-md">
        <nav aria-label="Task Categories" className="flex flex-wrap items-center gap-gutter-sm">
          {(
            [
              { id: 'all', label: 'All Tasks', count: counts.all, pillCls: 'bg-primary/30 text-on-primary-container' },
              { id: 'My Day', label: 'My Day', count: counts['My Day'], pillCls: 'bg-surface-container-high text-on-surface-variant' },
              { id: 'Upcoming', label: 'Upcoming', count: counts.Upcoming, pillCls: 'bg-surface-container-high text-on-surface-variant' },
              { id: 'Overdue', label: 'Overdue', count: counts.Overdue, pillCls: 'bg-error/15 text-error' },
              { id: 'Completed', label: 'Completed', count: counts.Completed, pillCls: 'bg-success/15 text-success' },
              { id: 'Someday', label: 'Someday', count: counts.Someday, pillCls: 'bg-surface-container-high text-on-surface-variant' },
            ] as const
          ).map((tab) => {
            const active = categoryTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 transition-colors duration-state-change ${
                  active
                    ? 'border-primary/40 bg-primary/20 text-secondary'
                    : 'border-transparent text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                }`}
              >
                <span className="font-label text-label-lg">{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-mono-sm tabular-nums ${
                    active ? 'bg-primary/30 text-on-primary-container' : tab.pillCls
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bulk Selection Bar */}
        <div className="flex items-center gap-gutter-sm">
          {selectedIds.size > 0 && (
            <div className="animate-modal-enter inline-flex items-center gap-2 rounded-lg border border-primary/50 bg-primary-container px-3 py-1">
              <span className="font-label text-label-lg text-on-primary-container tabular-nums">
                {selectedIds.size} selected
              </span>
              <span className="h-4 w-px bg-outline" />
              <button
                type="button"
                onClick={() => void handleBulkComplete()}
                className="twh-btn twh-btn-ghost h-7 px-2 text-success"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  done_all
                </span>
                <span>Complete</span>
              </button>
              <CustomDropdown
                value=""
                options={[
                  { value: '', label: 'Set Priority...' },
                  ...PRIORITY_OPTIONS,
                ]}
                onChange={(p) => {
                  if (p) void handleBulkPriority(p as TaskPriority);
                }}
              />
              <button
                type="button"
                onClick={handleBulkDelete}
                className="twh-btn twh-btn-danger h-7 px-2"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  delete
                </span>
                <span>Delete</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                aria-label="Clear selection"
                className="inline-flex h-6 w-6 items-center justify-center rounded text-on-primary-container hover:bg-primary/30"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          )}

          <label className="inline-flex h-9 items-center gap-2 rounded-lg border border-outline-variant bg-surface-container px-3 cursor-pointer hover:bg-surface-container-high">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              onChange={toggleSelectAllVisible}
              className="h-3.5 w-3.5 rounded border-outline bg-surface-container-low accent-primary focus:ring-0 cursor-pointer"
            />
            <span className="font-label text-label-sm text-on-surface-variant">
              Select All
            </span>
          </label>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="rounded-lg border border-error/40 bg-error/15 p-gutter-lg flex items-center justify-between gap-3 text-error">
          <span className="font-body text-body-sm">{error}</span>
          <button
            type="button"
            onClick={() => void loadTasks()}
            className="twh-btn twh-btn-danger h-8 px-3"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton State (Exact Stitch Skeleton Bars) */}
      {loading ? (
        <div className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-4">
          <div className="h-5 w-40 rounded bg-surface-container-highest skeleton-bar" />
          <div className="h-14 w-full rounded-md bg-surface-container-high skeleton-bar" />
          <div className="h-14 w-full rounded-md bg-surface-container-high skeleton-bar" />
          <div className="h-14 w-full rounded-md bg-surface-container-high skeleton-bar" />
          <div className="h-14 w-full rounded-md bg-surface-container-high skeleton-bar" />
        </div>
      ) : viewMode === 'list' ? (
        <TaskListView
          tasks={visibleTasks}
          categoryTab={categoryTab}
          groupBy={groupBy}
          overdueHighlight={settings.tasks.overdueHighlight}
          completedDisplay={settings.tasks.completedDisplay}
          completionBehaviour={settings.tasks.completionBehaviour}
          selectedIds={selectedIds}
          onToggleSelect={toggleSelectTask}
          onOpenDetails={(id) => setSelectedTaskId(id)}
          onComplete={(id) => void handleComplete(id)}
          onReopen={(id) => void handleReopen(id)}
          onOpenContextMenuAtPoint={openContextMenuAt}
          onResetFilters={resetAllFilters}
          onOpenCreate={() =>
            setCreateModalState({
              open: true,
              status: 'todo',
              scheduledDate: null,
            })
          }
        />
      ) : viewMode === 'board' ? (
        <TaskBoardView
          tasks={visibleTasks}
          overdueHighlight={settings.tasks.overdueHighlight}
          completedDisplay={settings.tasks.completedDisplay}
          onOpenDetails={(id) => setSelectedTaskId(id)}
          onChangeStatus={(id, nextStatus) =>
            void handleUpdate(id, { status: nextStatus })
          }
          onComplete={(id) => void handleComplete(id)}
          onQuickCreateInStatus={(status) =>
            setCreateModalState({ open: true, status, scheduledDate: null })
          }
          onOpenContextMenu={(task, anchor) => {
            const r = anchor.getBoundingClientRect();
            setContextMenu({
              task,
              left: Math.min(r.left - 150, window.innerWidth - 208),
              top: r.bottom + 4,
            });
          }}
        />
      ) : (
        <TaskCalendarView
          tasks={visibleTasks}
          onOpenDetails={(id) => setSelectedTaskId(id)}
          onRescheduleTask={(id, newIso) =>
            void handleUpdate(id, { scheduledDate: newIso }).then(() =>
              pushToast(`Scheduled for ${newIso}`, 'info')
            )
          }
          onCreateOnDate={(iso) =>
            setCreateModalState({ open: true, status: 'todo', scheduledDate: iso })
          }
        />
      )}

      {/* Floating Right-Click Task Context Menu */}
      {contextMenu && (() => {
        const ctxTask = contextMenu.task;
        const isSelected = selectedIds.has(ctxTask.id);
        const siblings = visibleTasks.filter(
          (t) => (t.status === 'completed') === (ctxTask.status === 'completed')
        );
        const siblingIdx = siblings.findIndex((t) => t.id === ctxTask.id);
        const canMoveUp = siblingIdx > 0;
        const canMoveDown = siblingIdx >= 0 && siblingIdx < siblings.length - 1;

        return (
          <div
            ref={ctxMenuRef}
            className="animate-modal-enter fixed z-50 w-52 rounded-lg border border-outline bg-surface-container p-1 shadow-xl shadow-primary/20"
            style={{ left: `${contextMenu.left}px`, top: `${contextMenu.top}px` }}
          >
            <button
              type="button"
              onClick={() => {
                setSelectedTaskId(ctxTask.id);
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-high"
            >
              <span
                className="material-symbols-outlined text-base text-tertiary"
                aria-hidden="true"
              >
                open_in_full
              </span>
              <span>Open Full Details</span>
            </button>

            <button
              type="button"
              onClick={() => {
                toggleSelectTask(ctxTask.id);
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-high"
            >
              <span
                className="material-symbols-outlined text-base text-primary"
                aria-hidden="true"
              >
                {isSelected ? 'check_box' : 'check_box_outline_blank'}
              </span>
              <span>{isSelected ? 'Deselect Task' : 'Select Task'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                if (ctxTask.status === 'completed') void handleReopen(ctxTask.id);
                else void handleComplete(ctxTask.id);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-high"
            >
              <span
                className="material-symbols-outlined text-base text-success"
                aria-hidden="true"
              >
                check_circle
              </span>
              <span>
                {ctxTask.status === 'completed' ? 'Reopen Task' : 'Complete Task'}
              </span>
            </button>

            {viewMode === 'list' && (
              <>
                <div className="my-1 border-t border-outline-variant" />
                <button
                  type="button"
                  disabled={!canMoveUp}
                  onClick={() => {
                    handleMoveTask(ctxTask.id, 'up');
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-high disabled:opacity-40 disabled:pointer-events-none"
                >
                  <span
                    className="material-symbols-outlined text-base text-secondary"
                    aria-hidden="true"
                  >
                    arrow_upward
                  </span>
                  <span>Move Up</span>
                </button>
                <button
                  type="button"
                  disabled={!canMoveDown}
                  onClick={() => {
                    handleMoveTask(ctxTask.id, 'down');
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-high disabled:opacity-40 disabled:pointer-events-none"
                >
                  <span
                    className="material-symbols-outlined text-base text-secondary"
                    aria-hidden="true"
                  >
                    arrow_downward
                  </span>
                  <span>Move Down</span>
                </button>
                <div className="my-1 border-t border-outline-variant" />
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                void handleDuplicate({
                  title: `${ctxTask.title} (Copy)`,
                  description: ctxTask.description,
                  status: 'todo',
                  priority: ctxTask.priority,
                  category: ctxTask.category,
                  startDate: ctxTask.startDate,
                  scheduledDate: ctxTask.scheduledDate,
                  dueDate: ctxTask.dueDate,
                  estimatedMinutes: ctxTask.estimatedMinutes,
                  recurrenceRule: ctxTask.recurrenceRule,
                  tags: ctxTask.tags,
                });
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-high"
            >
              <span
                className="material-symbols-outlined text-base text-secondary"
                aria-hidden="true"
              >
                content_copy
              </span>
              <span>Duplicate Task</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                if (!settings.general.confirmDelete) {
                  void handleDelete(ctxTask.id);
                  return;
                }
                setConfirmState({
                  title: 'Confirm Deletion',
                  message: `Are you sure you want to delete "${ctxTask.title}"? This action cannot be undone.`,
                  onConfirm: () => handleDelete(ctxTask.id),
                });
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-error hover:bg-error/15"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                delete
              </span>
              <span>Delete Task</span>
            </button>
          </div>
        );
      })()}

      <TaskCreateModal
        open={createModalState.open}
        defaultStatus={createModalState.status}
        defaultScheduledDate={createModalState.scheduledDate}
        availableCategories={Array.from(
          new Set(tasks.map((t) => t.category).filter(Boolean))
        )}
        onClose={() =>
          setCreateModalState({ open: false, status: 'todo', scheduledDate: null })
        }
        onCreate={handleCreate}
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
