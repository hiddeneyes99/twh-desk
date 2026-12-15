import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { TaskRecord } from '../../../shared/tasks';
import {
  formatCompactDate,
  formatCompletedTimestamp,
  getPriorityBadgeClasses,
  getPriorityLabel,
  getRecurrenceLabel,
  getStatusBadgeClasses,
  getStatusLabel,
  getTodayIso,
} from './task-utils';
import {
  formatMinutesCompact,
  groupTasksByField,
  isTaskOverdue,
  type ParityTaskScope,
  type TaskGroupBy,
} from './task-view-helpers';

interface TaskListViewProps {
  tasks: readonly TaskRecord[];
  scope: ParityTaskScope;
  groupBy: TaskGroupBy;
  projectNameById: ReadonlyMap<string, string>;
  selectedIds: ReadonlySet<string>;
  showCompletedInAllTasks?: boolean;
  onToggleSelect: (taskId: string) => void;
  onOpenDetails: (taskId: string) => void;
  onComplete: (taskId: string) => void;
  onReopen: (taskId: string) => void;
  onDuplicate: (taskId: string) => void;
  onDelete: (taskId: string) => void;
  onReorder?: (orderedIds: string[]) => void;
  onOpenAddTask: () => void;
  onResetFilters: () => void;
}

export function TaskListView({
  tasks,
  scope,
  groupBy,
  projectNameById,
  selectedIds,
  showCompletedInAllTasks = true,
  onToggleSelect,
  onOpenDetails,
  onComplete,
  onReopen,
  onDuplicate,
  onDelete,
  onReorder,
  onOpenAddTask,
  onResetFilters,
}: TaskListViewProps) {
  const [completedCollapsed, setCompletedCollapsed] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{
    taskId: string;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('mousedown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [ctxMenu]);

  const todayIso = getTodayIso();
  const activeTasks = tasks.filter((t) => t.status !== 'completed');
  const completedTasks = tasks.filter((t) => t.status === 'completed');

  const showActiveCard = scope !== 'Completed';
  const showCompletedCard =
    (scope === 'Completed' || (scope === 'all' && showCompletedInAllTasks)) &&
    completedTasks.length > 0;

  const groupedActive = groupTasksByField(activeTasks, groupBy, projectNameById);

  const scopeTitleMap: Record<ParityTaskScope, string> = {
    all: 'Active Tasks',
    'My Day': 'My Day',
    Upcoming: 'Upcoming',
    Overdue: 'Overdue',
    Completed: 'Completed',
    Someday: 'Someday',
  };

  const renderTaskRow = (task: TaskRecord, draggableRow: boolean) => {
    const isCompleted = task.status === 'completed';
    const overdue = isTaskOverdue(task, todayIso);
    const doneSubtasks = task.subtasks.filter((s) => s.isCompleted).length;
    const projectName = task.projectId
      ? projectNameById.get(task.projectId) ?? 'Project'
      : 'Inbox';
    const isChecked = selectedIds.has(task.id);

    return (
      <li
        key={task.id}
        draggable={draggableRow && Boolean(onReorder)}
        onDragStart={(e) => {
          if (!draggableRow) return;
          setDraggedId(task.id);
          e.dataTransfer.setData('text/plain', task.id);
        }}
        onDragOver={(e) => {
          if (!draggableRow || !draggedId || draggedId === task.id) return;
          e.preventDefault();
          setDragOverId(task.id);
        }}
        onDragLeave={() => {
          if (dragOverId === task.id) setDragOverId(null);
        }}
        onDrop={(e) => {
          if (!draggableRow || !onReorder) return;
          e.preventDefault();
          const sourceId = e.dataTransfer.getData('text/plain') || draggedId;
          setDragOverId(null);
          setDraggedId(null);
          if (!sourceId || sourceId === task.id) return;
          const ids = activeTasks.map((t) => t.id);
          const fromIdx = ids.indexOf(sourceId);
          const toIdx = ids.indexOf(task.id);
          if (fromIdx === -1 || toIdx === -1) return;
          ids.splice(fromIdx, 1);
          ids.splice(toIdx, 0, sourceId);
          onReorder(ids);
        }}
        onDragEnd={() => {
          setDraggedId(null);
          setDragOverId(null);
        }}
        className={`task-list-item flex flex-wrap lg:flex-nowrap items-center justify-between gap-gutter-md px-gutter-xl py-3.5 transition-colors duration-state-change hover:bg-surface-container-high/50 ${
          draggedId === task.id ? 'dragging' : ''
        } ${dragOverId === task.id ? 'drag-over' : ''}`}
      >
        <div className="flex items-center gap-gutter-md min-w-0 flex-1">
          <input
            type="checkbox"
            checked={isChecked}
            onChange={() => onToggleSelect(task.id)}
            aria-label={`Select "${task.title}"`}
            className="h-3.5 w-3.5 rounded border-outline bg-surface-container-low accent-primary cursor-pointer shrink-0"
          />

          {isCompleted ? (
            <button
              type="button"
              onClick={() => onReopen(task.id)}
              title="Reopen Task"
              aria-label={`Reopen "${task.title}"`}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-success hover:bg-success/15"
            >
              <span
                className="material-symbols-outlined text-xl"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                check_circle
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onComplete(task.id)}
              aria-label={`Mark "${task.title}" completed`}
              title="Mark as Completed"
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-outline bg-surface-container-low text-transparent hover:border-success hover:text-success transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                check
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenDetails(task.id)}
            className="min-w-0 flex-1 text-left group"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`font-title text-title-md truncate group-hover:text-secondary transition-colors ${
                  isCompleted ? 'text-on-surface-variant line-through' : 'text-on-surface'
                }`}
              >
                {task.title}
              </span>

              {overdue && (
                <span className="inline-flex items-center rounded-full border border-error/40 bg-error/15 px-2 py-0.5 font-label text-label-sm text-error shrink-0">
                  Overdue
                </span>
              )}

              {task.recurrenceRule !== 'none' && (
                <span
                  title={`Repeats: ${getRecurrenceLabel(task.recurrenceRule)}`}
                  className="inline-flex items-center gap-1 rounded border border-outline-variant bg-surface-container-low px-1.5 py-0.5 font-label text-label-sm text-tertiary shrink-0"
                >
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    repeat
                  </span>
                  {getRecurrenceLabel(task.recurrenceRule)}
                </span>
              )}

              {task.tags.slice(0, 2).map((tag) => (
                <span
                  key={tag}
                  className="hidden sm:inline-flex rounded-full bg-primary-container/70 px-2 py-0.5 font-label text-label-sm text-on-primary-container shrink-0"
                >
                  #{tag}
                </span>
              ))}
            </div>

            {task.description && (
              <p className="mt-0.5 font-body text-body-sm text-on-surface-variant truncate max-w-2xl">
                {task.description.replace(/[#*_`]/g, '')}
              </p>
            )}
          </button>
        </div>

        <div className="flex items-center gap-gutter-md shrink-0">
          {isCompleted ? (
            <>
              <span className="font-mono text-mono-sm text-success tabular-nums">
                Done {formatCompletedTimestamp(task.completedAt)}
              </span>
              <button
                type="button"
                onClick={() => onReopen(task.id)}
                className="twh-btn twh-btn-secondary h-8 px-3"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  replay
                </span>
                <span>Reopen</span>
              </button>
            </>
          ) : (
            <>
              <span className="hidden lg:inline-flex w-28 truncate font-label text-label-sm text-secondary">
                {projectName}
              </span>
              <span className="hidden lg:inline-flex w-14 justify-center font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {task.subtasks.length > 0
                  ? `${doneSubtasks}/${task.subtasks.length}`
                  : '—'}
              </span>
              <span className="hidden lg:inline-flex w-12 justify-center font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {formatMinutesCompact(task.estimatedMinutes)}
              </span>
              <span
                className={`w-16 text-left font-mono text-mono-sm tabular-nums ${
                  overdue ? 'text-error font-semibold' : 'text-on-surface-variant'
                }`}
              >
                {formatCompactDate(task.dueDate)}
              </span>
              <span
                className={`inline-flex w-24 items-center justify-center rounded-full border px-2 py-0.5 font-label text-label-sm ${getStatusBadgeClasses(
                  task.status
                )}`}
              >
                {getStatusLabel(task.status)}
              </span>
              <span
                className={`inline-flex w-20 items-center justify-center rounded-full border px-2 py-0.5 font-label text-label-sm ${getPriorityBadgeClasses(
                  task.priority
                )}`}
              >
                {getPriorityLabel(task.priority)}
              </span>
            </>
          )}

          <button
            type="button"
            aria-label={`Actions for "${task.title}"`}
            onClick={(e) => {
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              setCtxMenu({
                taskId: task.id,
                x: Math.min(rect.right - 180, window.innerWidth - 200),
                y: Math.min(rect.bottom + 4, window.innerHeight - 190),
              });
            }}
            className="inline-flex h-7 w-7 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              more_vert
            </span>
          </button>
        </div>
      </li>
    );
  };

  const contextTask = ctxMenu
    ? tasks.find((t) => t.id === ctxMenu.taskId) ?? null
    : null;

  return (
    <div className="flex flex-col gap-gutter-lg">
      {showActiveCard && (
        <div
          id="active-tasks-card"
          className="rounded-lg border border-outline-variant bg-surface-container overflow-hidden flex flex-col"
        >
          <div className="flex items-center justify-between border-b border-outline-variant bg-surface-container-low px-gutter-xl py-2.5">
            <div className="flex items-center gap-gutter-sm">
              <span
                className="material-symbols-outlined text-base text-secondary"
                aria-hidden="true"
              >
                checklist
              </span>
              <span className="font-title text-title-md text-on-surface">
                {scopeTitleMap[scope]}
              </span>
              <span className="ml-1 rounded-full bg-surface-container-high px-2 py-0.5 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {activeTasks.length} {activeTasks.length === 1 ? 'task' : 'tasks'}
              </span>
            </div>

            <div className="hidden lg:flex items-center gap-gutter-md pr-10 font-label text-label-sm text-on-surface-variant">
              <span className="w-28 text-left">Project</span>
              <span className="w-14 text-center">Subtasks</span>
              <span className="w-12 text-center">Est.</span>
              <span className="w-16 text-left">Due</span>
              <span className="w-24 text-center">Status</span>
              <span className="w-20 text-center">Priority</span>
            </div>
          </div>

          {activeTasks.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 text-center gap-3">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-outline-variant bg-surface-container-low text-on-surface-variant">
                <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                  inbox
                </span>
              </div>
              <p className="font-headline text-title-lg text-on-surface">
                No tasks match this view
              </p>
              <p className="font-body text-body-sm text-on-surface-variant max-w-md">
                Try clearing your search or filters, or create a new task to get started.
              </p>
              <div className="mt-1 flex items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="twh-btn twh-btn-secondary"
                >
                  Reset Filters
                </button>
                <button
                  type="button"
                  onClick={onOpenAddTask}
                  className="twh-btn twh-btn-primary"
                >
                  + Add Task
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-outline-variant">
              {groupedActive.map((bucket) => (
                <div key={bucket.key}>
                  {groupBy !== 'none' && (
                    <div className="flex items-center justify-between bg-surface-container-low/70 px-gutter-xl py-2 border-b border-outline-variant">
                      <span className="font-label text-label-sm uppercase tracking-wider text-secondary">
                        {bucket.label}
                      </span>
                      <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                        {bucket.tasks.length}
                      </span>
                    </div>
                  )}
                  <ul className="divide-y divide-outline-variant">
                    {bucket.tasks.map((task) =>
                      renderTaskRow(task, groupBy === 'none')
                    )}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showCompletedCard && (
        <div
          id="completed-tasks-card"
          className="rounded-lg border border-success/25 bg-surface-container overflow-hidden flex flex-col"
        >
          <button
            type="button"
            aria-expanded={!completedCollapsed || scope === 'Completed'}
            onClick={() => setCompletedCollapsed((prev) => !prev)}
            className="flex w-full items-center justify-between border-b border-outline-variant bg-surface-container-low px-gutter-xl py-2.5 text-left hover:bg-surface-container-high/50 transition-colors"
          >
            <div className="flex items-center gap-gutter-sm">
              <span
                className={`material-symbols-outlined text-base text-success transition-transform duration-200 ${
                  completedCollapsed && scope !== 'Completed' ? '-rotate-90' : ''
                }`}
                aria-hidden="true"
              >
                expand_more
              </span>
              <span className="inline-flex h-2 w-2 rounded-full bg-success" />
              <span className="font-title text-title-md text-on-surface">
                Completed
              </span>
              <span className="ml-1 rounded-full bg-success/15 px-2 py-0.5 font-mono text-mono-sm text-success tabular-nums">
                {completedTasks.length}{' '}
                {completedTasks.length === 1 ? 'task' : 'tasks'}
              </span>
            </div>
            <span className="font-label text-label-sm text-on-surface-variant">
              Click Reopen to return a task to Active
            </span>
          </button>

          {(!completedCollapsed || scope === 'Completed') && (
            <ul className="divide-y divide-outline-variant">
              {completedTasks.map((task) => renderTaskRow(task, false))}
            </ul>
          )}
        </div>
      )}

      {ctxMenu &&
        contextTask &&
        createPortal(
          <div
            role="menu"
            style={{ top: `${ctxMenu.y}px`, left: `${ctxMenu.x}px` }}
            onMouseDown={(e) => e.stopPropagation()}
            className="animate-modal-enter fixed z-[80] w-48 rounded-lg border border-outline bg-surface-container p-1 shadow-xl shadow-primary/20"
          >
            <button
              type="button"
              onClick={() => {
                setCtxMenu(null);
                onOpenDetails(contextTask.id);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-high"
            >
              <span
                className="material-symbols-outlined text-base text-tertiary"
                aria-hidden="true"
              >
                open_in_full
              </span>
              <span>Open Details</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCtxMenu(null);
                if (contextTask.status === 'completed') {
                  onReopen(contextTask.id);
                } else {
                  onComplete(contextTask.id);
                }
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-high"
            >
              <span
                className="material-symbols-outlined text-base text-success"
                aria-hidden="true"
              >
                {contextTask.status === 'completed' ? 'replay' : 'check_circle'}
              </span>
              <span>
                {contextTask.status === 'completed' ? 'Reopen Task' : 'Complete Task'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCtxMenu(null);
                onDuplicate(contextTask.id);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-high"
            >
              <span
                className="material-symbols-outlined text-base text-secondary"
                aria-hidden="true"
              >
                content_copy
              </span>
              <span>Duplicate</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCtxMenu(null);
                onDelete(contextTask.id);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-error hover:bg-error/15"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                delete
              </span>
              <span>Delete</span>
            </button>
          </div>,
          document.body
        )}
    </div>
  );
}
