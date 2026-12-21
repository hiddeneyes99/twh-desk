import { useState } from 'react';
import type { TaskRecord, TaskStatus } from '../../../shared/tasks';
import {
  formatCompactDate,
  formatCompletedTimestamp,
  formatDurationMinutes,
  getPriorityBadgeClasses,
  getPriorityLabel,
  getTaskCode,
  isTaskOverdue,
} from './task-utils';

interface TaskBoardViewProps {
  tasks: readonly TaskRecord[];
  overdueHighlight?: boolean;
  completedDisplay?: 'Strikethrough' | 'Dimmed Text' | 'Collapsed Group';
  onOpenDetails: (taskId: string) => void;
  onChangeStatus: (taskId: string, status: TaskStatus) => void;
  onComplete: (taskId: string) => void;
  onQuickCreateInStatus: (status: TaskStatus) => void;
  onOpenContextMenu: (task: TaskRecord, anchorEl: HTMLElement) => void;
}

const BOARD_COLUMNS: readonly {
  status: TaskStatus;
  title: string;
  icon: string;
  dot: string;
  badgeCls: string;
}[] = [
  {
    status: 'todo',
    title: 'To Do',
    icon: 'radio_button_unchecked',
    dot: '#929BB0',
    badgeCls: 'status-todo',
  },
  {
    status: 'in_progress',
    title: 'In Progress',
    icon: 'pending',
    dot: '#38BDF8',
    badgeCls: 'status-progress',
  },
  {
    status: 'in_review',
    title: 'In Review',
    icon: 'rate_review',
    dot: '#A78BFA',
    badgeCls: 'status-review',
  },
  {
    status: 'completed',
    title: 'Completed',
    icon: 'check_circle',
    dot: '#34D399',
    badgeCls: 'status-done',
  },
];

export function TaskBoardView({
  tasks,
  overdueHighlight = true,
  completedDisplay = 'Strikethrough',
  onOpenDetails,
  onChangeStatus,
  onComplete,
  onQuickCreateInStatus,
  onOpenContextMenu,
}: TaskBoardViewProps) {
  const [collapsedCols, setCollapsedCols] = useState<Record<string, boolean>>({});
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [hoverCol, setHoverCol] = useState<TaskStatus | null>(null);

  const toggleCollapse = (status: TaskStatus) => {
    setCollapsedCols((prev) => ({ ...prev, [status]: !prev[status] }));
  };

  return (
    <div
      id="view-board"
      className="flex-1 flex flex-col lg:flex-row gap-gutter-md items-stretch overflow-x-auto pb-2"
    >
      {BOARD_COLUMNS.map((col) => {
        const colTasks = tasks.filter((t) => {
          if (col.status === 'todo') {
            return t.status === 'todo' || t.status === 'blocked';
          }
          return t.status === col.status;
        });

        const totalMins = colTasks.reduce(
          (acc, t) => acc + (t.estimatedMinutes ?? 30),
          0
        );
        const isCollapsed = Boolean(collapsedCols[col.status]);
        const isDragOver = hoverCol === col.status;

        if (isCollapsed) {
          return (
            <div
              key={col.status}
              onDragOver={(e) => {
                e.preventDefault();
                setHoverCol(col.status);
              }}
              onDragLeave={() => setHoverCol(null)}
              onDrop={(e) => {
                e.preventDefault();
                setHoverCol(null);
                const id = e.dataTransfer.getData('text/plain') || draggedTaskId;
                if (!id) return;
                if (col.status === 'completed') onComplete(id);
                else onChangeStatus(id, col.status);
                setDraggedTaskId(null);
              }}
              className={`board-col-drop rounded-lg border border-outline-variant bg-surface-container flex flex-col transition-all duration-200 w-14 shrink-0 items-center py-3 px-2 gap-3 ${
                isDragOver ? 'drag-over-col' : ''
              }`}
            >
              <button
                type="button"
                onClick={() => toggleCollapse(col.status)}
                title={`Expand ${col.title}`}
                className="twh-btn-icon h-8 w-8"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  chevron_right
                </span>
              </button>
              <span
                className="material-symbols-outlined text-lg"
                style={{ color: col.dot }}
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
            </div>
          );
        }

        return (
          <div
            key={col.status}
            onDragOver={(e) => {
              e.preventDefault();
              setHoverCol(col.status);
            }}
            onDragLeave={() => setHoverCol(null)}
            onDrop={(e) => {
              e.preventDefault();
              setHoverCol(null);
              const id = e.dataTransfer.getData('text/plain') || draggedTaskId;
              if (!id) return;
              if (col.status === 'completed') onComplete(id);
              else onChangeStatus(id, col.status);
              setDraggedTaskId(null);
            }}
            className={`board-col-drop rounded-lg border border-outline-variant bg-surface-container flex flex-col transition-all duration-200 flex-1 min-w-[270px] p-gutter-md gap-gutter-md ${
              isDragOver ? 'drag-over-col' : ''
            }`}
          >
            <header className="flex items-center justify-between gap-2 border-b border-outline-variant pb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="material-symbols-outlined text-base shrink-0"
                  style={{ color: col.dot }}
                  aria-hidden="true"
                >
                  {col.icon}
                </span>
                <h3 className="font-title text-title-md text-on-surface truncate">
                  {col.title}
                </h3>
                <span
                  className={`rounded-full border px-1.5 py-0.5 font-mono text-mono-sm tabular-nums ${col.badgeCls}`}
                >
                  {colTasks.length}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums mr-1">
                  {formatDurationMinutes(totalMins)}
                </span>
                {col.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() => onQuickCreateInStatus(col.status)}
                    title={`Add to ${col.title}`}
                    className="twh-btn-icon h-7 w-7"
                  >
                    <span className="material-symbols-outlined text-sm" aria-hidden="true">
                      add
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleCollapse(col.status)}
                  title="Collapse column"
                  className="twh-btn-icon h-7 w-7"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    chevron_left
                  </span>
                </button>
              </div>
            </header>

            <div className="flex flex-col gap-gutter-sm flex-1 min-h-[180px]">
              {colTasks.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center rounded-md border border-dashed border-outline-variant p-6 text-center font-body text-body-sm text-on-surface-variant">
                  Drop tasks here
                </div>
              ) : (
                colTasks.map((t) => {
                  const isCompleted = t.status === 'completed';
                  const overdue = overdueHighlight && isTaskOverdue(t);
                  const doneSub = t.subtasks.filter((s) => s.isCompleted).length;
                  const pct = t.subtasks.length
                    ? Math.round((doneSub / t.subtasks.length) * 100)
                    : 0;

                  return (
                    <div
                      key={t.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggedTaskId(t.id);
                        e.dataTransfer.setData('text/plain', t.id);
                      }}
                      onDragEnd={() => {
                        setDraggedTaskId(null);
                        setHoverCol(null);
                      }}
                      onClick={() => onOpenDetails(t.id)}
                      className={`board-card group rounded-lg border p-3.5 flex flex-col gap-2.5 cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/10 ${
                        isCompleted
                          ? 'border-success/35 bg-success/5 hover:border-success/60'
                          : 'border-outline-variant bg-surface-container-low hover:border-secondary/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-mono-sm text-secondary">
                            {getTaskCode(t)}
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
                              t.priority
                            )}`}
                          >
                            {getPriorityLabel(t.priority)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenContextMenu(t, e.currentTarget);
                            }}
                            aria-label="Card actions"
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-on-surface-variant opacity-0 group-hover:opacity-100 hover:bg-surface-container-high"
                          >
                            <span className="material-symbols-outlined text-sm" aria-hidden="true">
                              more_vert
                            </span>
                          </button>
                        </div>
                      </div>

                      <div>
                        <div
                          className={`font-title text-title-md leading-snug ${
                            isCompleted
                              ? completedDisplay === 'Dimmed Text'
                                ? 'text-on-surface-variant/60'
                                : 'line-through text-on-surface-variant'
                              : 'text-on-surface'
                          }`}
                        >
                          {t.title}
                        </div>
                        {t.description && (
                          <p className="mt-1 font-body text-body-sm text-on-surface-variant line-clamp-2">
                            {t.description}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded border border-outline-variant bg-surface-container px-2 py-0.5 font-label text-label-sm text-secondary">
                          {t.category || 'Workspace'}
                        </span>
                        {t.tags.slice(0, 2).map((tg) => (
                          <span
                            key={tg}
                            className="rounded border border-outline-variant bg-surface-container px-1.5 py-0.5 font-mono text-mono-sm text-on-surface-variant"
                          >
                            #{tg}
                          </span>
                        ))}
                      </div>

                      {t.subtasks.length > 0 && (
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-container-highest">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                isCompleted ? 'bg-success' : 'bg-tertiary'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                            {doneSub}/{t.subtasks.length}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between border-t border-outline-variant pt-2 text-on-surface-variant">
                        <span className="inline-flex items-center gap-1 font-mono text-mono-sm tabular-nums">
                          <span className="material-symbols-outlined text-xs" aria-hidden="true">
                            schedule
                          </span>
                          {formatDurationMinutes(t.estimatedMinutes)}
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
                          {isCompleted && t.completedAt
                            ? `Done ${formatCompletedTimestamp(t.completedAt)}`
                            : `Due ${formatCompactDate(t.dueDate)}`}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
