import type {
  RecurrenceRule,
  TaskPriority,
  TaskRecord,
  TaskStatus,
} from '../../../shared/tasks';

export type TaskScopeTab = 'today' | 'upcoming' | 'active' | 'completed';
export type TaskViewMode = 'list' | 'board' | 'calendar';
export type TaskSortField =
  | 'manual'
  | 'priority'
  | 'dueDate'
  | 'scheduledDate'
  | 'updatedAt';

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatCompactDate(isoDate: string | null): string {
  if (!isoDate) return '—';
  const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function formatCompletedTimestamp(isoTimestamp: string | null): string {
  if (!isoTimestamp) return '—';
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) return isoTimestamp;
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getPriorityBadgeClasses(priority: TaskPriority): string {
  switch (priority) {
    case 'urgent':
      return 'prio-urgent';
    case 'high':
      return 'prio-high';
    case 'medium':
      return 'prio-medium';
    case 'low':
      return 'prio-low';
    case 'none':
      return 'prio-none';
  }
}

export function getPriorityLabel(priority: TaskPriority): string {
  switch (priority) {
    case 'urgent':
      return 'Urgent';
    case 'high':
      return 'High';
    case 'medium':
      return 'Medium';
    case 'low':
      return 'Low';
    case 'none':
      return 'None';
  }
}

export function getStatusBadgeClasses(status: TaskStatus): string {
  switch (status) {
    case 'todo':
      return 'status-todo';
    case 'in_progress':
      return 'status-progress';
    case 'in_review':
      return 'status-review';
    case 'blocked':
      return 'status-blocked';
    case 'completed':
      return 'status-done';
  }
}

export function getStatusLabel(status: TaskStatus): string {
  switch (status) {
    case 'todo':
      return 'To Do';
    case 'in_progress':
      return 'In Progress';
    case 'in_review':
      return 'In Review';
    case 'blocked':
      return 'Blocked';
    case 'completed':
      return 'Completed';
  }
}

export function getRecurrenceLabel(rule: RecurrenceRule): string {
  switch (rule) {
    case 'none':
      return 'No Repeat';
    case 'daily':
      return 'Daily';
    case 'weekdays':
      return 'Weekdays';
    case 'weekly':
      return 'Weekly';
    case 'monthly':
      return 'Monthly';
  }
}

const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
  none: 4,
};

export function filterAndSortTasks(
  tasks: readonly TaskRecord[],
  options: {
    scope: TaskScopeTab;
    statusFilter: TaskStatus | 'all';
    priorityFilter: TaskPriority | 'all';
    searchQuery: string;
    sortBy: TaskSortField;
  }
): TaskRecord[] {
  const today = getTodayIso();
  const q = options.searchQuery.trim().toLowerCase();

  const filtered = tasks.filter((task) => {
    if (options.scope === 'completed') {
      if (task.status !== 'completed') return false;
    } else {
      // Strict Task Completion Behavior: remove completed tasks from all active views
      if (task.status === 'completed') return false;

      if (options.scope === 'today') {
        const isToday =
          task.scheduledDate === today ||
          task.dueDate === today ||
          (task.dueDate !== null && task.dueDate < today);
        if (!isToday) return false;
      } else if (options.scope === 'upcoming') {
        const hasFutureDate =
          (task.scheduledDate !== null && task.scheduledDate >= today) ||
          (task.dueDate !== null && task.dueDate >= today);
        if (!hasFutureDate) return false;
      }
    }

    if (
      options.scope !== 'completed' &&
      options.statusFilter !== 'all' &&
      task.status !== options.statusFilter
    ) {
      return false;
    }

    if (options.priorityFilter !== 'all' && task.priority !== options.priorityFilter) {
      return false;
    }

    if (q) {
      const haystack = [
        task.title,
        task.description,
        task.category,
        ...task.tags,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    if (options.scope === 'completed') {
      return (b.completedAt ?? '').localeCompare(a.completedAt ?? '');
    }

    switch (options.sortBy) {
      case 'manual':
        return a.sortOrder - b.sortOrder || b.createdAt.localeCompare(a.createdAt);
      case 'priority':
        return PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      case 'dueDate':
        return (a.dueDate ?? '9999-99-99').localeCompare(b.dueDate ?? '9999-99-99');
      case 'scheduledDate':
        return (a.scheduledDate ?? '9999-99-99').localeCompare(
          b.scheduledDate ?? '9999-99-99'
        );
      case 'updatedAt':
        return b.updatedAt.localeCompare(a.updatedAt);
    }
  });
}
