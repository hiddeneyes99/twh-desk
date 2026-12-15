import type {
  RecurrenceRule,
  TaskPriority,
  TaskRecord,
  TaskStatus,
} from '../../../shared/tasks';
import type { DropdownOption } from '../common/CustomDropdown';

export type TaskCategoryTab =
  | 'all'
  | 'My Day'
  | 'Upcoming'
  | 'Overdue'
  | 'Completed'
  | 'Someday';

export type TaskViewMode = 'list' | 'board' | 'calendar';
export type TaskGroupBy = 'none' | 'status' | 'priority' | 'category';
export type TaskSortField =
  | 'manual'
  | 'priority'
  | 'dueDate'
  | 'scheduledDate'
  | 'duration'
  | 'alpha';

export const STATUS_OPTIONS: readonly DropdownOption<TaskStatus>[] = [
  { value: 'todo', label: 'To Do', dot: '#929BB0', icon: 'radio_button_unchecked' },
  { value: 'in_progress', label: 'In Progress', dot: '#38BDF8', icon: 'pending' },
  { value: 'in_review', label: 'In Review', dot: '#A78BFA', icon: 'rate_review' },
  { value: 'blocked', label: 'Blocked', dot: '#FBBF24', icon: 'block' },
  { value: 'completed', label: 'Completed', dot: '#34D399', icon: 'check_circle' },
];

export const PRIORITY_OPTIONS: readonly DropdownOption<TaskPriority>[] = [
  { value: 'urgent', label: 'Urgent', dot: '#F87171', icon: 'error' },
  { value: 'high', label: 'High', dot: '#FB923C', icon: 'keyboard_double_arrow_up' },
  { value: 'medium', label: 'Medium', dot: '#FBBF24', icon: 'drag_handle' },
  { value: 'low', label: 'Low', dot: '#34D399', icon: 'keyboard_double_arrow_down' },
  { value: 'none', label: 'None', dot: '#929BB0', icon: 'remove' },
];

export const CATEGORY_OPTIONS: readonly DropdownOption<string>[] = [
  { value: 'My Day', label: 'My Day', icon: 'wb_sunny' },
  { value: 'Upcoming', label: 'Upcoming', icon: 'date_range' },
  { value: 'Someday', label: 'Someday', icon: 'schedule' },
  { value: 'Engineering', label: 'Engineering', icon: 'code' },
  { value: 'Design', label: 'Design', icon: 'palette' },
  { value: 'Operations', label: 'Operations', icon: 'build' },
];

export const RECURRENCE_OPTIONS: readonly DropdownOption<RecurrenceRule>[] = [
  { value: 'none', label: 'None' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekdays', label: 'Weekdays' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTaskCode(task: TaskRecord): string {
  return `TWH-${task.id.slice(0, 4).toUpperCase()}`;
}

export function isTaskOverdue(task: TaskRecord, today = getTodayIso()): boolean {
  return (
    task.status !== 'completed' &&
    task.dueDate !== null &&
    task.dueDate < today
  );
}

export function isTaskMyDay(task: TaskRecord, today = getTodayIso()): boolean {
  if (task.status === 'completed') return false;
  return (
    task.category === 'My Day' ||
    task.scheduledDate === today ||
    task.dueDate === today
  );
}

export function isTaskUpcoming(task: TaskRecord, today = getTodayIso()): boolean {
  if (task.status === 'completed') return false;
  return (
    task.category === 'Upcoming' ||
    (task.dueDate !== null && task.dueDate > today) ||
    (task.scheduledDate !== null && task.scheduledDate > today)
  );
}

export function isTaskSomeday(task: TaskRecord): boolean {
  if (task.status === 'completed') return false;
  return (
    task.category === 'Someday' ||
    (task.dueDate === null && task.scheduledDate === null)
  );
}

export function formatCompactDate(isoDate: string | null): string {
  if (!isoDate) return '—';
  const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function formatFullDate(isoDate: string | null): string {
  if (!isoDate) return 'Not set';
  const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatCompletedTimestamp(isoTimestamp: string | null): string {
  if (!isoTimestamp) return '—';
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) return isoTimestamp;
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
}

export function formatDurationMinutes(mins: number | null | undefined): string {
  if (mins === null || mins === undefined || mins <= 0) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h 00m`;
  return `${m}m`;
}

export function parseDurationInput(raw: string): number | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (/^\d+$/.test(s)) return Math.max(0, Number(s));

  let total = 0;
  const hMatch = s.match(/(\d+)\s*h/);
  const mMatch = s.match(/(\d+)\s*m/);
  if (hMatch) total += Number(hMatch[1]) * 60;
  if (mMatch) total += Number(mMatch[1]);
  if (!hMatch && !mMatch) return null;
  return Math.max(0, total);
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
      return 'None';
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
    categoryTab: TaskCategoryTab;
    statusFilter: TaskStatus | 'all';
    priorityFilter: TaskPriority | 'all';
    categoryFilter: string;
    searchQuery: string;
    sortBy: TaskSortField;
  }
): TaskRecord[] {
  const today = getTodayIso();
  const q = options.searchQuery.trim().toLowerCase();

  const filtered = tasks.filter((task) => {
    if (options.categoryTab === 'My Day' && !isTaskMyDay(task, today)) {
      return false;
    }
    if (options.categoryTab === 'Upcoming' && !isTaskUpcoming(task, today)) {
      return false;
    }
    if (options.categoryTab === 'Overdue' && !isTaskOverdue(task, today)) {
      return false;
    }
    if (options.categoryTab === 'Completed' && task.status !== 'completed') {
      return false;
    }
    if (options.categoryTab === 'Someday' && !isTaskSomeday(task)) {
      return false;
    }

    if (
      options.categoryTab !== 'Completed' &&
      options.statusFilter !== 'all' &&
      task.status !== options.statusFilter
    ) {
      return false;
    }

    if (options.priorityFilter !== 'all' && task.priority !== options.priorityFilter) {
      return false;
    }

    if (
      options.categoryFilter !== 'all' &&
      (task.category || 'Workspace') !== options.categoryFilter
    ) {
      return false;
    }

    if (q) {
      const code = getTaskCode(task).toLowerCase();
      const haystack = [
        code,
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

  if (options.sortBy === 'manual') {
    return filtered;
  }

  return [...filtered].sort((a, b) => {
    switch (options.sortBy) {
      case 'priority':
        return PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      case 'dueDate':
        return (a.dueDate ?? '9999-99-99').localeCompare(b.dueDate ?? '9999-99-99');
      case 'scheduledDate':
        return (a.scheduledDate ?? '9999-99-99').localeCompare(
          b.scheduledDate ?? '9999-99-99'
        );
      case 'duration':
        return (b.estimatedMinutes ?? 0) - (a.estimatedMinutes ?? 0);
      case 'alpha':
        return a.title.localeCompare(b.title);
      default:
        return 0;
    }
  });
}
