import type { TaskRecord } from '../../../shared/tasks';
import {
  formatCompactDate,
  formatCompletedTimestamp,
  getPriorityBadgeClasses,
  getPriorityLabel,
  getRecurrenceLabel,
  getStatusLabel,
} from './task-utils';

interface TaskListViewProps {
  tasks: readonly TaskRecord[];
  isCompletedView: boolean;
  onOpenDetails: (taskId: string) => void;
  onComplete: (taskId: string) => void;
  onReopen: (taskId: string) => void;
}

export function TaskListView({
  tasks,
  isCompletedView,
  onOpenDetails,
  onComplete,
  onReopen,
}: TaskListViewProps) {
  return (
    <div className="rounded-lg border border-outline-variant bg-surface-container overflow-hidden">
      <ul className="divide-y divide-outline-variant">
        {tasks.map((task) => {
          const completedSubtasks = task.subtasks.filter((s) => s.isCompleted).length;
          const isCompleted = task.status === 'completed';

          return (
            <li
              key={task.id}
              className="flex flex-wrap items-center justify-between gap-gutter-md px-gutter-xl py-3.5 hover:bg-surface-container-high/60 transition-colors duration-state-change"
            >
              <div className="flex items-center gap-gutter-md min-w-0 flex-1">
                {isCompleted ? (
                  <span
                    className="material-symbols-outlined text-xl text-success shrink-0"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                    aria-label="Completed"
                  >
                    check_circle
                  </span>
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
                        isCompleted
                          ? 'text-on-surface-variant line-through'
                          : 'text-on-surface'
                      }`}
                    >
                      {task.title}
                    </span>

                    {isCompleted && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-success/30 bg-success/15 px-2 py-0.5 font-label text-label-sm text-success shrink-0">
                        Completed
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
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-2 font-body text-body-sm text-on-surface-variant">
                    {!isCompleted && (
                      <span className="rounded bg-surface-container-low px-1.5 py-0.5 font-label text-label-sm">
                        {getStatusLabel(task.status)}
                      </span>
                    )}
                    {task.category && <span>#{task.category}</span>}
                    {task.subtasks.length > 0 && (
                      <span className="inline-flex items-center gap-1 font-mono text-mono-sm tabular-nums">
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          checklist
                        </span>
                        {completedSubtasks}/{task.subtasks.length}
                      </span>
                    )}
                    {task.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-primary-container/70 px-2 py-0.5 font-label text-label-sm text-on-primary-container"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-gutter-sm shrink-0">
                {isCompletedView ? (
                  <>
                    <span className="font-mono text-mono-sm text-success tabular-nums">
                      Completed {formatCompletedTimestamp(task.completedAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onReopen(task.id)}
                      className="inline-flex h-8 items-center gap-1.5 rounded border border-outline bg-surface-container-low px-3 font-label text-label-sm text-on-surface hover:border-secondary/50 hover:bg-surface-container-high"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        replay
                      </span>
                      Reopen
                    </button>
                  </>
                ) : (
                  <>
                    {task.startDate && (
                      <span
                        title="Start Date"
                        className="inline-flex items-center gap-1 rounded border border-outline-variant bg-surface-container-low px-2 py-1 font-mono text-mono-sm text-on-surface-variant tabular-nums"
                      >
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                          play_circle
                        </span>
                        {formatCompactDate(task.startDate)}
                      </span>
                    )}
                    {task.scheduledDate && (
                      <span
                        title="Scheduled Date"
                        className="inline-flex items-center gap-1 rounded border border-outline-variant bg-surface-container-low px-2 py-1 font-mono text-mono-sm text-secondary tabular-nums"
                      >
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                          schedule
                        </span>
                        {formatCompactDate(task.scheduledDate)}
                      </span>
                    )}
                    {task.dueDate && (
                      <span
                        title="Due Date (Deadline)"
                        className="inline-flex items-center gap-1 rounded border border-outline-variant bg-surface-container-low px-2 py-1 font-mono text-mono-sm text-tertiary tabular-nums"
                      >
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                          flag
                        </span>
                        {formatCompactDate(task.dueDate)}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-label text-label-sm ${getPriorityBadgeClasses(
                        task.priority
                      )}`}
                    >
                      {getPriorityLabel(task.priority)}
                    </span>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
