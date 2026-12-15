import type { DropdownOption } from '../common/CustomDropdown';
import type { ProjectRecord } from '../../../shared/projects';
import type {
  RecurrenceRule,
  TaskPriority,
  TaskRecord,
  TaskStatus,
} from '../../../shared/tasks';
import {
  getPriorityLabel,
  getStatusLabel,
  getTodayIso,
  type TaskSortField,
} from './task-utils';

export type ParityTaskScope =
  | 'all'
  | 'My Day'
  | 'Upcoming'
  | 'Overdue'
  | 'Completed'
  | 'Someday';

export type TaskGroupBy = 'none' | 'priority' | 'status' | 'project';

export interface TaskScopeCounts {
  all: number;
  myDay: number;
  upcoming: number;
  overdue: number;
  completed: number;
  someday: number;
}

export const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
  none: 4,
};

export const STATUS_DROPDOWN_OPTIONS: readonly DropdownOption<TaskStatus>[] = [
  { value: 'todo', label: 'To Do', dotColor: '#929BB0', icon: 'radio_button_unchecked' },
  { value: 'in_progress', label: 'In Progress', dotColor: '#38BDF8', icon: 'pending' },
  { value: 'in_review', label: 'In Review', dotColor: '#A78BFA', icon: 'rate_review' },
  { value: 'blocked', label: 'Blocked', dotColor: '#F87171', icon: 'block' },
  { value: 'completed', label: 'Completed', dotColor: '#34D399', icon: 'check_circle' },
];

export const ACTIVE_STATUS_OPTIONS: readonly DropdownOption<TaskStatus>[] =
  STATUS_DROPDOWN_OPTIONS.filter((o) => o.value !== 'completed');

export const PRIORITY_DROPDOWN_OPTIONS: readonly DropdownOption<TaskPriority>[] = [
  { value: 'urgent', label: 'Urgent', dotColor: '#F87171', icon: 'error' },
  { value: 'high', label: 'High', dotColor: '#FB923C', icon: 'arrow_upward' },
  { value: 'medium', label: 'Medium', dotColor: '#FBBF24', icon: 'drag_handle' },
  { value: 'low', label: 'Low', dotColor: '#34D399', icon: 'arrow_downward' },
  { value: 'none', label: 'None', dotColor: '#929BB0', icon: 'remove' },
];

export const STATUS_FILTER_OPTIONS: readonly DropdownOption<TaskStatus | 'all'>[] = [
  { value: 'all', label: 'All Statuses', icon: 'filter_list' },
  ...STATUS_DROPDOWN_OPTIONS,
];

export const PRIORITY_FILTER_OPTIONS: readonly DropdownOption<TaskPriority | 'all'>[] = [
  { value: 'all', label: 'All Priorities', icon: 'flag' },
  ...PRIORITY_DROPDOWN_OPTIONS,
];

export const GROUP_BY_OPTIONS: readonly DropdownOption<TaskGroupBy>[] = [
  { value: 'none', label: 'None', icon: 'view_stream' },
  { value: 'priority', label: 'Priority', icon: 'flag' },
  { value: 'status', label: 'Status', icon: 'donut_large' },
  { value: 'project', label: 'Project', icon: 'folder_open' },
];

export const SORT_BY_OPTIONS: readonly DropdownOption<TaskSortField>[] = [
  { value: 'manual', label: 'Manual Order', icon: 'drag_indicator' },
  { value: 'priority', label: 'Priority', icon: 'flag' },
  { value: 'dueDate', label: 'Due Date', icon: 'event' },
  { value: 'scheduledDate', label: 'Scheduled Date', icon: 'schedule' },
  { value: 'updatedAt', label: 'Recently Updated', icon: 'update' },
];

export const RECURRENCE_OPTIONS: readonly DropdownOption<RecurrenceRule>[] = [
  { value: 'none', label: 'No Repeat', icon: 'block' },
  { value: 'daily', label: 'Daily', icon: 'today' },
  { value: 'weekdays', label: 'Weekdays (Mon–Fri)', icon: 'date_range' },
  { value: 'weekly', label: 'Weekly', icon: 'view_week' },
  { value: 'monthly', label: 'Monthly', icon: 'calendar_month' },
];

export const CATEGORY_OPTIONS: readonly DropdownOption<string>[] = [
  { value: 'My Day', label: 'My Day', icon: 'wb_sunny' },
  { value: 'Upcoming', label: 'Upcoming', icon: 'date_range' },
  { value: 'Someday', label: 'Someday', icon: 'schedule' },
  { value: 'Engineering', label: 'Engineering', icon: 'terminal' },
  { value: 'Operations', label: 'Operations', icon: 'settings' },
];

export const REMINDER_OPTIONS: readonly DropdownOption<string>[] = [
  { value: 'none', label: 'None', icon: 'notifications_off' },
  { value: '09:00 AM (On due date)', label: '09:00 AM (On due date)', icon: 'alarm' },
  { value: '30 mins before', label: '30 mins before', icon: 'alarm' },
  { value: '1 day before', label: '1 day before', icon: 'alarm' },
];

export function isTaskOverdue(task: TaskRecord, todayIso = getTodayIso()): boolean {
  if (task.status === 'completed' || !task.dueDate) return false;
  return task.dueDate.slice(0, 10) < todayIso;
}

export function isTaskMyDay(task: TaskRecord, todayIso = getTodayIso()): boolean {
  if (task.status === 'completed') return false;
  if (task.category === 'My Day') return true;
  if (task.scheduledDate?.slice(0, 10) === todayIso) return true;
  if (task.dueDate?.slice(0, 10) === todayIso) return true;
  return isTaskOverdue(task, todayIso);
}

export function isTaskUpcoming(task: TaskRecord, todayIso = getTodayIso()): boolean {
  if (task.status === 'completed') return false;
  if (task.category === 'Upcoming') return true;
  const sched = task.scheduledDate?.slice(0, 10);
  const due = task.dueDate?.slice(0, 10);
  return Boolean((sched && sched > todayIso) || (due && due > todayIso));
}

export function isTaskSomeday(task: TaskRecord): boolean {
  if (task.status === 'completed') return false;
  if (task.category === 'Someday') return true;
  return !task.scheduledDate && !task.dueDate;
}

export function getTaskScopeCounts(
  tasks: readonly TaskRecord[],
  todayIso = getTodayIso()
): TaskScopeCounts {
  let active = 0;
  let myDay = 0;
  let upcoming = 0;
  let overdue = 0;
  let completed = 0;
  let someday = 0;

  for (const task of tasks) {
    if (task.status === 'completed') {
      completed++;
      continue;
    }
    active++;
    if (isTaskMyDay(task, todayIso)) myDay++;
    if (isTaskUpcoming(task, todayIso)) upcoming++;
    if (isTaskOverdue(task, todayIso)) overdue++;
    if (isTaskSomeday(task)) someday++;
  }

  return {
    all: active + completed,
    myDay,
    upcoming,
    overdue,
    completed,
    someday,
  };
}

export function filterAndSortParityTasks(
  tasks: readonly TaskRecord[],
  options: {
    scope: ParityTaskScope;
    statusFilter: TaskStatus | 'all';
    priorityFilter: TaskPriority | 'all';
    projectFilter: string;
    searchQuery: string;
    sortBy: TaskSortField;
  },
  projectNameById: ReadonlyMap<string, string>
): TaskRecord[] {
  const today = getTodayIso();
  const q = options.searchQuery.trim().toLowerCase();

  const filtered = tasks.filter((task) => {
    const isCompleted = task.status === 'completed';

    switch (options.scope) {
      case 'all':
        break;
      case 'My Day':
        if (!isTaskMyDay(task, today)) return false;
        break;
      case 'Upcoming':
        if (!isTaskUpcoming(task, today)) return false;
        break;
      case 'Overdue':
        if (!isTaskOverdue(task, today)) return false;
        break;
      case 'Completed':
        if (!isCompleted) return false;
        break;
      case 'Someday':
        if (!isTaskSomeday(task)) return false;
        break;
    }

    if (
      options.scope !== 'Completed' &&
      options.statusFilter !== 'all' &&
      task.status !== options.statusFilter
    ) {
      return false;
    }

    if (options.priorityFilter !== 'all' && task.priority !== options.priorityFilter) {
      return false;
    }

    if (options.projectFilter === '__unassigned__') {
      if (task.projectId) return false;
    } else if (options.projectFilter !== 'all') {
      if (task.projectId !== options.projectFilter) return false;
    }

    if (q) {
      const projectName = task.projectId
        ? projectNameById.get(task.projectId) ?? ''
        : '';
      const haystack = [
        task.title,
        task.description,
        task.category,
        projectName,
        task.id,
        ...task.tags,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    if (a.status === 'completed' && b.status === 'completed') {
      return (b.completedAt ?? '').localeCompare(a.completedAt ?? '');
    }

    switch (options.sortBy) {
      case 'manual':
        return a.sortOrder - b.sortOrder || b.createdAt.localeCompare(a.createdAt);
      case 'priority':
        return (
          PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority] ||
          (a.dueDate ?? '9999-99-99').localeCompare(b.dueDate ?? '9999-99-99')
        );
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

export interface TaskGroupBucket {
  key: string;
  label: string;
  tasks: TaskRecord[];
}

export function groupTasksByField(
  tasks: readonly TaskRecord[],
  groupBy: TaskGroupBy,
  projectNameById: ReadonlyMap<string, string>
): TaskGroupBucket[] {
  if (groupBy === 'none') {
    return [{ key: '__all__', label: '', tasks: [...tasks] }];
  }

  const buckets = new Map<string, TaskRecord[]>();
  const labels = new Map<string, string>();

  for (const task of tasks) {
    let key = '';
    let label = '';
    if (groupBy === 'priority') {
      key = task.priority;
      label = `${getPriorityLabel(task.priority)} Priority`;
    } else if (groupBy === 'status') {
      key = task.status;
      label = getStatusLabel(task.status);
    } else {
      key = task.projectId ?? '__none__';
      label = task.projectId
        ? projectNameById.get(task.projectId) ?? 'Assigned Project'
        : 'No Project';
    }
    labels.set(key, label);
    const list = buckets.get(key) ?? [];
    list.push(task);
    buckets.set(key, list);
  }

  const keys = Array.from(buckets.keys());
  if (groupBy === 'priority') {
    keys.sort(
      (a, b) =>
        PRIORITY_WEIGHT[a as TaskPriority] - PRIORITY_WEIGHT[b as TaskPriority]
    );
  } else if (groupBy === 'status') {
    const order: Record<string, number> = {
      todo: 0,
      in_progress: 1,
      in_review: 2,
      blocked: 3,
      completed: 4,
    };
    keys.sort((a, b) => (order[a] ?? 9) - (order[b] ?? 9));
  }

  return keys.map((key) => ({
    key,
    label: labels.get(key) ?? key,
    tasks: buckets.get(key) ?? [],
  }));
}

export function formatMinutesCompact(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) {
    return '—';
  }
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function parseDurationToMinutes(raw: string): number | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) {
    return Math.max(0, Number(trimmed));
  }
  const hoursMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*h/);
  const minsMatch = trimmed.match(/(\d+)\s*m/);
  if (hoursMatch || minsMatch) {
    const hours = hoursMatch ? Number(hoursMatch[1]) : 0;
    const mins = minsMatch ? Number(minsMatch[1]) : 0;
    return Math.max(0, Math.round(hours * 60 + mins));
  }
  return null;
}

export function formatTaskShortCode(taskId: string): string {
  const clean = taskId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return `TWH-${clean.slice(0, 4) || '001'}`;
}

export function buildProjectDropdownOptions(
  projects: readonly ProjectRecord[],
  includeAll = false
): DropdownOption<string>[] {
  const base: DropdownOption<string>[] = includeAll
    ? [{ value: 'all', label: 'All Projects', icon: 'folder_open' }]
    : [];
  base.push({
    value: includeAll ? '__unassigned__' : '',
    label: 'No Project',
    icon: 'inbox',
  });
  for (const project of projects) {
    base.push({
      value: project.id,
      label: project.name,
      icon: 'folder',
    });
  }
  return base;
}

export type MarkdownFormatAction =
  | 'bold'
  | 'italic'
  | 'heading'
  | 'bullet'
  | 'checklist'
  | 'code'
  | 'link';

export function applyMarkdownFormatting(
  value: string,
  selStart: number,
  selEnd: number,
  action: MarkdownFormatAction
): { nextValue: string; nextStart: number; nextEnd: number } {
  const selected = value.slice(selStart, selEnd);
  const before = value.slice(0, selStart);
  const after = value.slice(selEnd);

  const wrap = (prefix: string, suffix: string, fallback: string) => {
    const inner = selected || fallback;
    const nextValue = `${before}${prefix}${inner}${suffix}${after}`;
    const nextStart = selStart + prefix.length;
    const nextEnd = nextStart + inner.length;
    return { nextValue, nextStart, nextEnd };
  };

  switch (action) {
    case 'bold':
      return wrap('**', '**', 'bold text');
    case 'italic':
      return wrap('*', '*', 'italic text');
    case 'code':
      return wrap('`', '`', 'code');
    case 'link': {
      const label = selected || 'Reference';
      const insertion = `[${label}](https://)`;
      const nextValue = `${before}${insertion}${after}`;
      const urlStart = selStart + label.length + 3;
      return { nextValue, nextStart: urlStart, nextEnd: urlStart + 8 };
    }
    case 'heading': {
      const prefix = before && !before.endsWith('\n') ? '\n## ' : '## ';
      const inner = selected || 'Section Heading';
      const nextValue = `${before}${prefix}${inner}${after}`;
      const nextStart = selStart + prefix.length;
      return { nextValue, nextStart, nextEnd: nextStart + inner.length };
    }
    case 'bullet': {
      const prefix = before && !before.endsWith('\n') ? '\n- ' : '- ';
      const inner = selected || 'List item';
      const nextValue = `${before}${prefix}${inner}${after}`;
      const nextStart = selStart + prefix.length;
      return { nextValue, nextStart, nextEnd: nextStart + inner.length };
    }
    case 'checklist': {
      const prefix = before && !before.endsWith('\n') ? '\n- [ ] ' : '- [ ] ';
      const inner = selected || 'Action item';
      const nextValue = `${before}${prefix}${inner}${after}`;
      const nextStart = selStart + prefix.length;
      return { nextValue, nextStart, nextEnd: nextStart + inner.length };
    }
  }
}
