import { useEffect, useState } from 'react';
import type { TaskRecord } from '../../../shared/tasks';
import {
  formatCompactDate,
  formatCompletedTimestamp,
  formatDurationMinutes,
  getPriorityBadgeClasses,
  getPriorityLabel,
  getStatusBadgeClasses,
  getStatusLabel,
  getTaskCode,
  isTaskOverdue,
  type TaskCategoryTab,
  type TaskGroupBy,
} from './task-utils';

interface TaskListViewProps {
  tasks: readonly TaskRecord[];
  categoryTab: TaskCategoryTab;
  groupBy: TaskGroupBy;
  overdueHighlight?: boolean;
  completedDisplay?: 'Strikethrough' | 'Dimmed Text' | 'Collapsed Group';
  completionBehaviour?:
    | 'Mark Done & Keep Visible'
    | 'Move to Completed Section'
    | 'Archive After 24 Hours';
  selectedIds: ReadonlySet<string>;
  onToggleSelect: (taskId: string) => void;
  onOpenDetails: (taskId: string) => void;
  onComplete: (taskId: string) => void;
  onReopen: (taskId: string) => void;
  onOpenContextMenuAtPoint: (task: TaskRecord, x: number, y: number) => void;
  onResetFilters: () => void;
  onOpenCreate: () => void;
}

export function TaskListView({
  tasks,
  categoryTab,
  groupBy,
  overdueHighlight = true,
  completedDisplay = 'Strikethrough',
  completionBehaviour = 'Move to Completed Section',
  selectedIds,
  onToggleSelect,
  onOpenDetails,
  onComplete,
  onReopen,
  onOpenContextMenuAtPoint,
  onResetFilters,
  onOpenCreate,
}: TaskListViewProps) {
  const [completedCollapsed, setCompletedCollapsed] = useState(
    completedDisplay === 'Collapsed Group'
  );

  useEffect(() => {
    setCompletedCollapsed(completedDisplay === 'Collapsed Group');
  }, [completedDisplay]);

  const keepCompletedInline =
    completionBehaviour === 'Mark Done & Keep Visible' &&
    categoryTab !== 'Completed';

  const activeList = keepCompletedInline
    ? [...tasks]
    : tasks.filter((t) => t.status !== 'completed');
  const completedList = keepCompletedInline
    ? []
    : tasks.filter((t) => t.status === 'completed');

  const showActiveCard = categoryTab !== 'Completed';
  const showCompletedCard =
    !keepCompletedInline &&
    (categoryTab === 'all' || categoryTab === 'Completed') &&
    completedList.length > 0;

  // Group active tasks if groupBy !== 'none'
  const groups: { key: string; items: TaskRecord[] }[] = [];
  if (showActiveCard && activeList.length > 0) {
    if (groupBy === 'none') {
      groups.push({ key: '__all__', items: activeList });
    } else {
      const map = new Map<string, TaskRecord[]>();
      for (const t of activeList) {
        const key =
          groupBy === 'status'
            ? getStatusLabel(t.status)
            : groupBy === 'priority'
            ? getPriorityLabel(t.priority)
            : t.category || 'Workspace';
        const list = map.get(key) ?? [];
        list.push(t);
        map.set(key, list);
      }
      for (const [key, items] of map.entries()) {
        groups.push({ key, items });
      }
    }
  }

  const selectionMode = selectedIds.size > 0;

  const renderRow = (t: TaskRecord) => {
    const isCompleted = t.status === 'completed';
    const overdue = overdueHighlight && isTaskOverdue(t);
    const doneSub = t.subtasks.filter((s) => s.isCompleted).length;
    const isCheckedBulk = selectedIds.has(t.id);
    const code = getTaskCode(t);
    const dueText =
      isCompleted && t.completedAt
        ? `Done ${formatCompletedTimestamp(t.completedAt)}`
        : `${formatCompactDate(t.dueDate)}${overdue ? ' !' : ''}`;

    return (
      <li
        key={t.id}
        onClick={() => {
          if (selectionMode) {
            onToggleSelect(t.id);
          } else {
            onOpenDetails(t.id);
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onOpenContextMenuAtPoint(t, e.clientX, e.clientY);
        }}
        className={`task-list-item flex items-center justify-between gap-gutter-md px-gutter-xl py-3.5 cursor-pointer transition-colors duration-state-change hover:bg-surface-container-high/50 ${
          isCompleted ? 'py-3 hover:bg-surface-container-high/40' : ''
        } ${isCheckedBulk ? 'bg-primary/10 ring-1 ring-inset ring-primary/35' : ''}`}
      >
        <div className="flex items-center gap-gutter-md min-w-0 flex-1">
          <span
            onClick={(e) => e.stopPropagation()}
            className="material-symbols-outlined text-base text-on-surface-variant/60 shrink-0"
            aria-hidden="true"
          >
            drag_indicator
          </span>

          {selectionMode && (
            <input
              type="checkbox"
              checked={isCheckedBulk}
              onClick={(e) => e.stopPropagation()}
              onChange={() => onToggleSelect(t.id)}
              aria-label={`Select ${t.title}`}
              className="h-3.5 w-3.5 shrink-0 rounded border-outline bg-surface-container-low accent-primary focus:ring-0 cursor-pointer"
            />
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (isCompleted) onReopen(t.id);
              else onComplete(t.id);
            }}
            aria-label={`${isCompleted ? 'Reopen' : 'Complete'} ${t.title}`}
            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-all duration-state-change ${
              isCompleted
                ? 'border-success bg-success text-on-success animate-check-pop'
                : 'border-outline bg-surface-container-low text-transparent hover:border-primary'
            }`}
          >
            <span className="material-symbols-outlined text-xs" aria-hidden="true">
              check
            </span>
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-mono-sm text-secondary shrink-0">
                {code}
              </span>
              <span
                data-design-text-token="title-md"
                className={`font-title text-title-md truncate ${
                  isCompleted
                    ? completedDisplay === 'Dimmed Text'
                      ? 'text-on-surface-variant/60'
                      : 'line-through text-on-surface-variant'
                    : 'text-on-surface'
                }`}
              >
                {t.title}
              </span>
            </div>
            {t.description && (
              <p
                data-design-text-token="body-sm"
                className="mt-0.5 font-body text-body-sm text-on-surface-variant truncate"
              >
                {t.description}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-gutter-md shrink-0">
          <span className="hidden lg:inline-flex w-28 truncate rounded border border-outline-variant bg-surface-container-low px-2 py-0.5 font-label text-label-sm text-on-surface-variant">
            {t.category || 'Workspace'}
          </span>

          <span className="hidden md:inline-flex w-14 items-center justify-center gap-1 font-mono text-mono-sm text-on-surface-variant tabular-nums">
            <span
              className="material-symbols-outlined text-sm text-tertiary"
              aria-hidden="true"
            >
              checklist
            </span>
            {doneSub}/{t.subtasks.length}
          </span>

          <span className="hidden lg:inline-block w-14 text-center font-mono text-mono-sm text-on-surface-variant tabular-nums">
            {formatDurationMinutes(t.estimatedMinutes)}
          </span>

          <span
            className={`w-20 font-mono text-mono-sm tabular-nums ${
              isCompleted
                ? 'text-success'
                : overdue
                ? 'text-error font-medium'
                : 'text-on-surface-variant'
            }`}
          >
            {dueText}
          </span>

          <span
            className={`hidden sm:inline-flex w-24 justify-center rounded-full border px-2 py-0.5 font-label text-label-sm ${getStatusBadgeClasses(
              t.status
            )}`}
          >
            {isCompleted ? 'COMPLETED' : getStatusLabel(t.status)}
          </span>

          <span
            className={`inline-flex w-20 justify-center rounded-full border px-2.5 py-0.5 font-label text-label-sm ${getPriorityBadgeClasses(
              t.priority
            )}`}
          >
            {getPriorityLabel(t.priority)}
          </span>

          {isCompleted && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onReopen(t.id);
              }}
              className="twh-btn twh-btn-secondary h-7 px-2.5 text-tertiary"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                restart_alt
              </span>
              <span>Reopen</span>
            </button>
          )}
        </div>
      </li>
    );
  };

  return (
    <div id="view-list" className="flex-1 flex flex-col gap-gutter-lg">
      {showActiveCard && (
        <div className="rounded-lg border border-outline-variant bg-surface-container overflow-hidden flex flex-col">
          <div className="flex items-center justify-between border-b border-outline-variant bg-surface-container-low px-gutter-xl py-2.5">
            <div className="flex items-center gap-gutter-sm">
              <span
                className="material-symbols-outlined text-base text-secondary"
                aria-hidden="true"
              >
                checklist
              </span>
              <span
                data-design-text-token="title-md"
                className="font-title text-title-md text-on-surface"
              >
                Active Tasks
              </span>
              <span
                data-design-text-token="mono-sm"
                className="ml-1 rounded-full bg-surface-container-high px-2 py-0.5 font-mono text-mono-sm text-on-surface-variant tabular-nums"
              >
                {activeList.length} {activeList.length === 1 ? 'task' : 'tasks'}
              </span>
            </div>

            <div className="hidden lg:flex items-center gap-gutter-md font-label text-label-sm text-on-surface-variant">
              <span className="w-28 text-left">Category</span>
              <span className="w-14 text-center">Subtasks</span>
              <span className="w-14 text-center">Est.</span>
              <span className="w-20 text-left">Due</span>
              <span className="w-24 text-center">Status</span>
              <span className="w-20 text-center">Priority</span>
            </div>
          </div>

          {activeList.length === 0 ? (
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
                  onClick={onOpenCreate}
                  className="twh-btn twh-btn-primary"
                >
                  + Add Task
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-outline-variant">
              {groups.map((grp) => (
                <div key={grp.key}>
                  {grp.key !== '__all__' && (
                    <div className="flex items-center justify-between bg-surface-container-low/70 px-gutter-xl py-2">
                      <span className="font-label text-label-sm uppercase tracking-wider text-secondary">
                        {grp.key}
                      </span>
                      <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                        {grp.items.length}
                      </span>
                    </div>
                  )}
                  <ul className="divide-y divide-outline-variant">
                    {grp.items.map(renderRow)}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showCompletedCard && (
        <div className="rounded-lg border border-success/25 bg-surface-container overflow-hidden flex flex-col">
          <button
            type="button"
            aria-expanded={!completedCollapsed}
            onClick={() => setCompletedCollapsed((p) => !p)}
            className="flex w-full items-center justify-between border-b border-outline-variant bg-surface-container-low px-gutter-xl py-2.5 text-left hover:bg-surface-container-high/50 transition-colors"
          >
            <div className="flex items-center gap-gutter-sm">
              <span
                className="material-symbols-outlined text-base text-success transition-transform duration-200"
                aria-hidden="true"
              >
                {completedCollapsed && categoryTab !== 'Completed'
                  ? 'chevron_right'
                  : 'expand_more'}
              </span>
              <span className="inline-flex h-2 w-2 rounded-full bg-success" />
              <span className="font-title text-title-md text-on-surface">
                Completed
              </span>
              <span className="ml-1 rounded-full bg-success/15 px-2 py-0.5 font-mono text-mono-sm text-success tabular-nums">
                {completedList.length}{' '}
                {completedList.length === 1 ? 'task' : 'tasks'}
              </span>
            </div>
            <span className="font-label text-label-sm text-on-surface-variant">
              Click Reopen to return a task to Active
            </span>
          </button>

          {(!completedCollapsed || categoryTab === 'Completed') && (
            <ul className="divide-y divide-outline-variant">
              {completedList.map(renderRow)}
            </ul>
          )}
        </div>
      )}

      {categoryTab === 'Completed' && completedList.length === 0 && (
        <div className="rounded-lg border border-outline-variant bg-surface-container flex flex-col items-center justify-center p-12 text-center gap-3">
          <span
            className="material-symbols-outlined text-4xl text-success"
            aria-hidden="true"
          >
            task_alt
          </span>
          <p className="font-headline text-title-lg text-on-surface">
            No completed tasks yet
          </p>
          <p className="font-body text-body-sm text-on-surface-variant max-w-md">
            Completed tasks appear here with their completion date and can be reopened anytime.
          </p>
        </div>
      )}
    </div>
  );
}
