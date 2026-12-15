import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  CreateTaskInput,
  TaskPriority,
  TaskRecord,
  TaskStatus,
  UpdateTaskInput,
} from '../../../shared/tasks';
import { TaskBoardView } from './TaskBoardView';
import { TaskCalendarView } from './TaskCalendarView';
import { TaskCreateModal } from './TaskCreateModal';
import { TaskDetailsPage } from './TaskDetailsPage';
import { TaskListView } from './TaskListView';
import {
  filterAndSortTasks,
  getTodayIso,
  type TaskScopeTab,
  type TaskSortField,
  type TaskViewMode,
} from './task-utils';

interface TasksPageProps {
  searchQuery: string;
}

export function TasksPage({ searchQuery }: TasksPageProps) {
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scope, setScope] = useState<TaskScopeTab>('active');
  const [viewMode, setViewMode] = useState<TaskViewMode>('list');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');
  const [localSearch, setLocalSearch] = useState('');
  const [sortBy, setSortBy] = useState<TaskSortField>('priority');
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [undoToast, setUndoToast] = useState<{ id: string; title: string } | null>(
    null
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
  }, [loadTasks]);

  useEffect(() => {
    if (!undoToast) return;
    const timer = window.setTimeout(() => setUndoToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [undoToast]);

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

  const handleDelete = useCallback(async (id: string) => {
    const api = window.twhDesk;
    if (!api) return;
    await api.deleteTask(id);
    setTasks((prev) => prev.filter((t) => t.id !== id));
    setSelectedTaskId(null);
  }, []);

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

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId]
  );

  const combinedSearch = [searchQuery, localSearch].filter(Boolean).join(' ');

  const visibleTasks = useMemo(
    () =>
      filterAndSortTasks(tasks, {
        scope,
        statusFilter,
        priorityFilter,
        searchQuery: combinedSearch,
        sortBy,
      }),
    [tasks, scope, statusFilter, priorityFilter, combinedSearch, sortBy]
  );

  const todayIso = getTodayIso();
  const activeCount = useMemo(
    () => tasks.filter((t) => t.status !== 'completed').length,
    [tasks]
  );
  const completedCount = useMemo(
    () => tasks.filter((t) => t.status === 'completed').length,
    [tasks]
  );
  const todayCount = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.status !== 'completed' &&
          (t.scheduledDate === todayIso ||
            t.dueDate === todayIso ||
            (t.dueDate !== null && t.dueDate < todayIso))
      ).length,
    [tasks, todayIso]
  );

  const handleDuplicate = useCallback(async (input: CreateTaskInput) => {
    const api = window.twhDesk;
    if (!api) return;
    const created = await api.createTask(input);
    setTasks((prev) => [created, ...prev]);
    setSelectedTaskId(created.id);
  }, []);

  if (selectedTask) {
    return (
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
        onDeleteSubtask={handleDeleteSubtask}
      />
    );
  }

  return (
    <div className="col-span-12 flex flex-col gap-gutter-lg">
      {/* Header */}
      <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            My Tasks
          </h1>
          <p className="font-body text-body-sm text-on-surface-variant">
            {activeCount} active · {todayCount} for today · {completedCount} completed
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
            onClick={() => setCreateOpen(true)}
            className="inline-flex h-9 items-center gap-2 rounded bg-primary px-4 font-label text-label-lg text-on-primary shadow-sm shadow-primary/30 hover:bg-primary/90"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            Add Task
          </button>
        </div>
      </section>

      {/* Scope Tabs & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'today', label: `Today (${todayCount})` },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'active', label: `All Tasks > Active (${activeCount})` },
              { id: 'completed', label: `All Tasks > Completed (${completedCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScope(tab.id)}
              className={`rounded-md border px-3 py-1.5 font-label text-label-sm transition-colors ${
                scope === tab.id
                  ? 'border-primary bg-primary-container text-on-primary-container'
                  : 'border-outline-variant bg-surface-container text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <input
            type="search"
            aria-label="Search tasks"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Filter tasks..."
            className="h-9 w-44 rounded-md border border-outline-variant bg-surface-container px-3 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
          />

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as TaskStatus | 'all')
            }
            className="h-9 rounded-md border border-outline-variant bg-surface-container px-2.5 font-body text-body-sm text-on-surface"
          >
            <option value="all">All Statuses</option>
            <option value="todo">To Do</option>
            <option value="in_progress">In Progress</option>
            <option value="blocked">Blocked</option>
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) =>
              setPriorityFilter(e.target.value as TaskPriority | 'all')
            }
            className="h-9 rounded-md border border-outline-variant bg-surface-container px-2.5 font-body text-body-sm text-on-surface"
          >
            <option value="all">All Priorities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
            <option value="none">None</option>
          </select>

          <select
            aria-label="Sort tasks"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as TaskSortField)}
            className="h-9 rounded-md border border-outline-variant bg-surface-container px-2.5 font-body text-body-sm text-on-surface"
          >
            <option value="priority">Sort: Priority</option>
            <option value="scheduledDate">Sort: Scheduled Date</option>
            <option value="dueDate">Sort: Due Date</option>
            <option value="updatedAt">Sort: Recently Updated</option>
          </select>
        </div>
      </div>

      {/* States: Error / Loading / Empty / Content */}
      {error && (
        <div className="rounded-lg border border-error/40 bg-error/15 p-gutter-lg flex items-center justify-between gap-3 text-error">
          <span className="font-body text-body-sm">{error}</span>
          <button
            type="button"
            onClick={() => void loadTasks()}
            className="rounded border border-error/40 px-3 py-1 font-label text-label-sm"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
          Loading tasks from local SQLite workspace...
        </div>
      ) : visibleTasks.length === 0 ? (
        <div className="rounded-lg border border-outline-variant bg-surface-container p-10 flex flex-col items-center justify-center text-center gap-3">
          <span
            className="material-symbols-outlined text-4xl text-secondary"
            aria-hidden="true"
          >
            {scope === 'completed' ? 'task_alt' : 'check_circle'}
          </span>
          <h3 className="font-headline text-title-lg text-on-surface">
            {scope === 'completed'
              ? 'No completed tasks yet'
              : 'No tasks match this view'}
          </h3>
          <p className="font-body text-body-sm text-on-surface-variant max-w-md">
            {scope === 'completed'
              ? 'Completed tasks appear here with their completion date and can be reopened anytime.'
              : 'Create a task or adjust your filters to see your active work.'}
          </p>
          {scope !== 'completed' && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="mt-1 inline-flex h-9 items-center gap-2 rounded bg-primary px-4 font-label text-label-lg text-on-primary"
            >
              + Add Task
            </button>
          )}
        </div>
      ) : viewMode === 'list' || scope === 'completed' ? (
        <TaskListView
          tasks={visibleTasks}
          isCompletedView={scope === 'completed'}
          onOpenDetails={(id) => setSelectedTaskId(id)}
          onComplete={(id) => void handleComplete(id)}
          onReopen={(id) => void handleReopen(id)}
        />
      ) : viewMode === 'board' ? (
        <TaskBoardView
          tasks={visibleTasks}
          onOpenDetails={(id) => setSelectedTaskId(id)}
          onChangeStatus={(id, nextStatus: TaskStatus) =>
            void handleUpdate(id, { status: nextStatus })
          }
          onComplete={(id) => void handleComplete(id)}
        />
      ) : (
        <TaskCalendarView
          tasks={visibleTasks}
          onOpenDetails={(id) => setSelectedTaskId(id)}
        />
      )}

      {/* Undo Completion Toast */}
      {undoToast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-lg border border-success/40 bg-surface-container px-4 py-3 shadow-lg"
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
        onClose={() => setCreateOpen(false)}
        onCreate={handleCreate}
      />
    </div>
  );
}
