import { useState } from 'react';
import type { TaskRecord, TaskStatus } from '../../../shared/tasks';
import {
  formatCompactDate,
  getPriorityBadgeClasses,
  getPriorityLabel,
} from './task-utils';

interface TaskBoardViewProps {
  tasks: readonly TaskRecord[];
  onOpenDetails: (taskId: string) => void;
  onChangeStatus: (taskId: string, status: TaskStatus) => void;
  onComplete: (taskId: string) => void;
}

const BOARD_COLUMNS: readonly { status: Exclude<TaskStatus, 'completed'>; title: string; dotClass: string }[] = [
  { status: 'todo', title: 'To Do', dotClass: 'bg-secondary' },
  { status: 'in_progress', title: 'In Progress', dotClass: 'bg-tertiary' },
  { status: 'blocked', title: 'Blocked', dotClass: 'bg-warning' },
];

export function TaskBoardView({
  tasks,
  onOpenDetails,
  onChangeStatus,
  onComplete,
}: TaskBoardViewProps) {
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [hoverStatus, setHoverStatus] = useState<string | null>(null);

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-start">
      {BOARD_COLUMNS.map((col) => {
        const colTasks = tasks.filter((t) => t.status === col.status);
        const isDropTarget = hoverStatus === col.status;

        return (
          <section
            key={col.status}
            onDragOver={(e) => {
              e.preventDefault();
              setHoverStatus(col.status);
            }}
            onDragLeave={() => setHoverStatus(null)}
            onDrop={(e) => {
              e.preventDefault();
              setHoverStatus(null);
              const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
              if (taskId) {
                onChangeStatus(taskId, col.status);
              }
              setDraggedTaskId(null);
            }}
            className={`rounded-lg border p-gutter-lg flex flex-col gap-gutter-md min-h-[320px] transition-colors duration-state-change ${
              isDropTarget
                ? 'border-primary bg-primary-container/25'
                : 'border-outline-variant bg-surface-container'
            }`}
          >
            <header className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className={`inline-block h-2.5 w-2.5 rounded-full ${col.dotClass}`} />
                <h3 className="font-headline text-title-lg text-on-surface">
                  {col.title}
                </h3>
              </div>
              <span className="rounded-full bg-surface-container-high px-2 py-0.5 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {colTasks.length}
              </span>
            </header>

            <div className="flex flex-col gap-gutter-sm">
              {colTasks.length === 0 ? (
                <div className="rounded-md border border-dashed border-outline-variant p-4 text-center font-body text-body-sm text-on-surface-variant">
                  Drop tasks here
                </div>
              ) : (
                colTasks.map((task) => {
                  const doneSubs = task.subtasks.filter((s) => s.isCompleted).length;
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
                      className="rounded-md border border-outline-variant bg-surface-container-low p-3 hover:border-outline hover:bg-surface-container-high transition-colors duration-state-change cursor-grab active:cursor-grabbing"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenDetails(task.id)}
                          className="text-left font-title text-title-md text-on-surface hover:text-secondary flex-1"
                        >
                          {task.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => onComplete(task.id)}
                          title="Mark Completed"
                          aria-label={`Mark "${task.title}" completed`}
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-outline text-on-surface-variant hover:border-success hover:text-success"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            check
                          </span>
                        </button>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 font-label text-label-sm ${getPriorityBadgeClasses(
                            task.priority
                          )}`}
                        >
                          {getPriorityLabel(task.priority)}
                        </span>

                        <div className="flex items-center gap-2 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                          {task.subtasks.length > 0 && (
                            <span>
                              {doneSubs}/{task.subtasks.length}
                            </span>
                          )}
                          {task.dueDate && (
                            <span className="text-tertiary">
                              Due {formatCompactDate(task.dueDate)}
                            </span>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
