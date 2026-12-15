import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { TaskRecord, TaskStatus } from '../../../shared/tasks';
import {
  formatCompactDate,
  formatCompletedTimestamp,
  getPriorityBadgeClasses,
  getPriorityLabel,
  getTodayIso,
} from './task-utils';
import {
  formatMinutesCompact,
  formatTaskShortCode,
  isTaskOverdue,
} from './task-view-helpers';

interface TaskBoardViewProps {
  tasks: readonly TaskRecord[];
  projectNameById: ReadonlyMap<string, string>;
  onOpenDetails: (taskId: string) => void;
  onChangeStatus: (taskId: string, status: TaskStatus) => void;
  onComplete: (taskId: string) => void;
  onReopen: (taskId: string) => void;
  onDuplicate: (taskId: string) => void;
  onDelete: (taskId: string) => void;
  onQuickAddInStatus: (status: TaskStatus) => void;
}

interface BoardColumnDef {
  status: TaskStatus;
  title: string;
  icon: string;
  dotColor: string;
  badgeClass: string;
}

const BOARD_COLUMNS: readonly BoardColumnDef[] = [
  {
    status: 'todo',
    title: 'To Do',
    icon: 'radio_button_unchecked',
    dotColor: '#929BB0',
    badgeClass: 'status-todo',
  },
  {
    status: 'in_progress',
    title: 'In Progress',
    icon: 'pending',
    dotColor: '#38BDF8',
    badgeClass: 'status-progress',
  },
  {
    status: 'in_review',
    title: 'In Review',
    icon: 'rate_review',
    dotColor: '#A78BFA',
    badgeClass: 'status-review',
  },
  {
    status: 'blocked',
    title: 'Blocked',
    icon: 'block',
    dotColor: '#F87171',
    badgeClass: 'status-blocked',
  },
  {
    status: 'completed',
    title: 'Completed',
    icon: 'check_circle',
    dotColor: '#34D399',
    badgeClass: 'status-done',
  },
];

export function TaskBoardView({
  tasks,
  projectNameById,
  onOpenDetails,
  onChangeStatus,
  onComplete,
  onReopen,
  onDuplicate,
  onDelete,
  onQuickAddInStatus,
}: TaskBoardViewProps) {
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [hoverStatus, setHoverStatus] = useState<TaskStatus | null>(null);
  const [collapsedCols, setCollapsedCols] = useState<Record<string, boolean>>({});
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
  const contextTask = ctxMenu
    ? tasks.find((t) => t.id === ctxMenu.taskId) ?? null
    : null;

  return (
    <div
      id="view-board"
      className="flex flex-col lg:flex-row gap-gutter-md items-stretch overflow-x-auto pb-2"
    >
      {BOARD_COLUMNS.map((col) => {
        const colTasks = tasks.filter((t) => t.status === col.status);
        const totalEstMins = colTasks.reduce(
          (sum, t) => sum + (t.estimatedMinutes ?? 0),
          0
        );
        const isCollapsed = Boolean(collapsedCols[col.status]);
        const isDropTarget = hoverStatus === col.status;

        const handleDropToColumn = (e: React.DragEvent) => {
          e.preventDefault();
          setHoverStatus(null);
          const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
          setDraggedTaskId(null);
          if (!taskId) return;
          const dragged = tasks.find((t) => t.id === taskId);
          if (!dragged || dragged.status === col.status) return;
          if (col.status === 'completed') {
            onComplete(taskId);
          } else {
            onChangeStatus(taskId, col.status);
          }
        };

        if (isCollapsed) {
          return (
            <section
              key={col.status}
              onDragOver={(e) => {
                e.preventDefault();
                setHoverStatus(col.status);
              }}
              onDragLeave={() => setHoverStatus(null)}
              onDrop={handleDropToColumn}
              className={`board-col-drop w-14 shrink-0 rounded-lg border bg-surface-container flex flex-col items-center py-3 px-2 gap-3 transition-all duration-200 ${
                isDropTarget
                  ? 'border-primary bg-primary-container/25'
                  : 'border-outline-variant'
              }`}
            >
              <button
                type="button"
                data-tooltip={`Expand ${col.title}`}
                aria-label={`Expand ${col.title} column`}
                onClick={() =>
                  setCollapsedCols((prev) => ({ ...prev, [col.status]: false }))
                }
                className="twh-btn-icon h-8 w-8"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  chevron_right
                </span>
              </button>
              <span
                className="material-symbols-outlined text-lg"
                style={{ color: col.dotColor }}
                aria-hidden="true"
              >
                {col.icon}
              </span>
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {colTasks.length}
              </span>
              <span
                className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider mt-2"
                style={{ writingMode: 'vertical-rl' }}
              >
                {col.title}
              </span>
            </section>
          );
        }

        return (
          <section
            key={col.status}
            onDragOver={(e) => {
              e.preventDefault();
              setHoverStatus(col.status);
            }}
            onDragLeave={() => {
              if (hoverStatus === col.status) setHoverStatus(null);
            }}
            onDrop={handleDropToColumn}
            className={`board-col-drop flex-1 min-w-[260px] rounded-lg border p-gutter-md flex flex-col gap-gutter-md min-h-[340px] transition-colors duration-200 ${
              isDropTarget
                ? 'drag-over-col border-primary bg-primary/10'
                : 'border-outline-variant bg-surface-container'
            }`}
          >
            <header className="flex items-center justify-between gap-2 border-b border-outline-variant pb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="material-symbols-outlined text-base shrink-0"
                  style={{ color: col.dotColor }}
                  aria-hidden="true"
                >
                  {col.icon}
                </span>
                <h3 className="font-title text-title-md text-on-surface truncate">
                  {col.title}
                </h3>
                <span
                  className={`rounded-full border px-1.5 py-0.5 font-mono text-mono-sm tabular-nums ${col.badgeClass}`}
                >
                  {colTasks.length}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <span
                  title="Estimated workload total"
                  className="font-mono text-mono-sm text-on-surface-variant tabular-nums mr-1"
                >
                  {totalEstMins > 0 ? formatMinutesCompact(totalEstMins) : '0m'}
                </span>
                {col.status !== 'completed' && (
                  <button
                    type="button"
                    data-tooltip={`Add to ${col.title}`}
                    aria-label={`Add task to ${col.title}`}
                    onClick={() => onQuickAddInStatus(col.status)}
                    className="twh-btn-icon h-7 w-7"
                  >
                    <span className="material-symbols-outlined text-sm" aria-hidden="true">
                      add
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  data-tooltip="Collapse column"
                  aria-label={`Collapse ${col.title} column`}
                  onClick={() =>
                    setCollapsedCols((prev) => ({ ...prev, [col.status]: true }))
                  }
                  className="twh-btn-icon h-7 w-7"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    chevron_left
                  </span>
                </button>
              </div>
            </header>

            <div className="flex flex-col gap-gutter-sm flex-1 min-h-[160px]">
              {colTasks.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center rounded-md border border-dashed border-outline-variant p-6 text-center font-body text-body-sm text-on-surface-variant">
                  Drop tasks here
                </div>
              ) : (
                colTasks.map((task) => {
                  const isCompleted = task.status === 'completed';
                  const overdue = isTaskOverdue(task, todayIso);
                  const doneSubs = task.subtasks.filter((s) => s.isCompleted).length;
                  const subPct = task.subtasks.length
                    ? Math.round((doneSubs / task.subtasks.length) * 100)
                    : 0;
                  const projectName = task.projectId
                    ? projectNameById.get(task.projectId) ?? 'Project'
                    : null;

                  return (
                    <article
                      key={task.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggedTaskId(task.id);
                        e.dataTransfer.setData('text/plain', task.id);
                      }}
                      onDragEnd={() => {
                        setDraggedTaskId(null);
                        setHoverStatus(null);
                      }}
                      onClick={() => onOpenDetails(task.id)}
                      className={`board-card group rounded-lg border p-3.5 flex flex-col gap-2.5 cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/10 ${
                        isCompleted
                          ? 'border-success/35 bg-success/5 hover:border-success/60'
                          : 'border-outline-variant bg-surface-container-low hover:border-secondary/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-mono-sm text-secondary">
                            {formatTaskShortCode(task.id)}
                          </span>
                          {isCompleted && (
                            <span className="inline-flex items-center gap-0.5 rounded-full border status-done px-1.5 py-0.5 font-label text-label-sm">
                              <span
                                className="material-symbols-outlined text-xs"
                                aria-hidden="true"
                              >
                                check
                              </span>
                              DONE
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 font-label text-label-sm ${getPriorityBadgeClasses(
                              task.priority
                            )}`}
                          >
                            {getPriorityLabel(task.priority)}
                          </span>
                          <button
                            type="button"
                            aria-label={`Card actions for ${task.title}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              setCtxMenu({
                                taskId: task.id,
                                x: Math.min(rect.right - 180, window.innerWidth - 200),
                                y: Math.min(rect.bottom + 4, window.innerHeight - 190),
                              });
                            }}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-on-surface-variant opacity-0 group-hover:opacity-100 hover:bg-surface-container-high"
                          >
                            <span
                              className="material-symbols-outlined text-sm"
                              aria-hidden="true"
                            >
                              more_vert
                            </span>
                          </button>
                        </div>
                      </div>

                      <div>
                        <div
                          className={`font-title text-title-md leading-snug ${
                            isCompleted
                              ? 'line-through text-on-surface-variant'
                              : 'text-on-surface'
                          }`}
                        >
                          {task.title}
                        </div>
                        {task.description && (
                          <p className="mt-1 font-body text-body-sm text-on-surface-variant line-clamp-2">
                            {task.description.replace(/[#*_`]/g, '')}
                          </p>
                        )}
                      </div>

                      {(projectName || task.tags.length > 0) && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {projectName && (
                            <span className="rounded border border-outline-variant bg-surface-container px-2 py-0.5 font-label text-label-sm text-secondary">
                              {projectName}
                            </span>
                          )}
                          {task.tags.slice(0, 2).map((tag) => (
                            <span
                              key={tag}
                              className="rounded border border-outline-variant bg-surface-container px-1.5 py-0.5 font-mono text-mono-sm text-on-surface-variant"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {task.subtasks.length > 0 && (
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-container-highest">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                isCompleted ? 'bg-success' : 'bg-tertiary'
                              }`}
                              style={{ width: `${subPct}%` }}
                            />
                          </div>
                          <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                            {doneSubs}/{task.subtasks.length}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between border-t border-outline-variant pt-2 text-on-surface-variant">
                        <span className="inline-flex items-center gap-1 font-mono text-mono-sm tabular-nums">
                          <span
                            className="material-symbols-outlined text-xs"
                            aria-hidden="true"
                          >
                            schedule
                          </span>
                          {formatMinutesCompact(task.estimatedMinutes)}
                        </span>
                        <span
                          className={`font-mono text-mono-sm tabular-nums ${
                            isCompleted
                              ? 'text-success'
                              : overdue
                              ? 'text-error font-medium'
                              : ''
                          }`}
                        >
                          {isCompleted && task.completedAt
                            ? `Done ${formatCompletedTimestamp(task.completedAt)}`
                            : task.dueDate
                            ? `Due ${formatCompactDate(task.dueDate)}`
                            : 'No due date'}
                        </span>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        );
      })}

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
