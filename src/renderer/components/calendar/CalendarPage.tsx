import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  CalendarEventCategory,
  CalendarEventRecord,
} from '../../../shared/calendar';
import type { ProjectMilestoneRecord, ProjectRecord } from '../../../shared/projects';
import type { TaskRecord } from '../../../shared/tasks';
import { DatePicker } from '../common/DatePicker';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';
import { ToastStack, type ToastItem } from '../common/ToastStack';
import { AnalogClock3D } from './AnalogClock3D';

type CalendarMode = 'month' | 'week' | 'day' | 'agenda';

interface CalendarPageProps {
  searchQuery: string;
  onOpenTask: (taskId: string) => void;
  onOpenProject: (projectId: string) => void;
}

type UnifiedCalendarItem =
  | {
      id: string;
      kind: 'event';
      date: string;
      timeLabel: string;
      title: string;
      badge: string;
      accentClass: string;
      event: CalendarEventRecord;
    }
  | {
      id: string;
      kind: 'task-due';
      date: string;
      timeLabel: string;
      title: string;
      badge: string;
      accentClass: string;
      isCompleted: boolean;
      task: TaskRecord;
    }
  | {
      id: string;
      kind: 'task-scheduled';
      date: string;
      timeLabel: string;
      title: string;
      badge: string;
      accentClass: string;
      isCompleted: boolean;
      task: TaskRecord;
    }
  | {
      id: string;
      kind: 'milestone';
      date: string;
      timeLabel: string;
      title: string;
      badge: string;
      accentClass: string;
      isCompleted: boolean;
      project: ProjectRecord;
      milestone: ProjectMilestoneRecord;
    };

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const CATEGORY_OPTIONS: DropdownOption<CalendarEventCategory>[] = [
  { value: 'meeting', label: 'Meeting', icon: 'groups' },
  { value: 'focus', label: 'Focus Session', icon: 'bolt' },
  { value: 'deadline', label: 'Deadline', icon: 'flag' },
  { value: 'reminder', label: 'Reminder', icon: 'notifications' },
  { value: 'personal', label: 'Personal', icon: 'person' },
];

const CATEGORY_COLORS: Record<CalendarEventCategory, string> = {
  meeting: '#7545F5',
  focus: '#36C5F0',
  deadline: '#EF4444',
  reminder: '#F59E0B',
  personal: '#10B981',
};

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDays(d: Date, delta: number): Date {
  const copy = new Date(d);
  copy.setDate(copy.getDate() + delta);
  return copy;
}

function normalizeDatePrefix(isoOrDate: string | null | undefined): string | null {
  if (!isoOrDate) return null;
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(isoOrDate.trim());
  return m ? m[1] : null;
}

export function CalendarPage({
  searchQuery,
  onOpenTask,
  onOpenProject,
}: CalendarPageProps) {
  const today = useMemo(() => new Date(), []);
  const todayKey = toDateKey(today);

  const [mode, setMode] = useState<CalendarMode>('month');
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [selectedDayKey, setSelectedDayKey] = useState<string>(todayKey);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState<number>(today.getFullYear());

  const [events, setEvents] = useState<CalendarEventRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Event Modal
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(todayKey);
  const [evAllDay, setEvAllDay] = useState(false);
  const [evStartTime, setEvStartTime] = useState('09:00');
  const [evEndTime, setEvEndTime] = useState('10:00');
  const [evCategory, setEvCategory] = useState<CalendarEventCategory>('meeting');
  const [evProjectId, setEvProjectId] = useState('');
  const [evDescription, setEvDescription] = useState('');

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback(
    (message: string, tone: ToastItem['tone'] = 'success') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3000);
    },
    []
  );

  const loadAll = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) {
      setError('Calendar IPC bridge unavailable.');
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const [evList, taskList, projList] = await Promise.all([
        api.listCalendarEvents(),
        api.listTasks(),
        api.listProjects(),
      ]);
      setEvents(evList);
      setTasks(taskList);
      setProjects(projList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load calendar.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Unified items map across Events, Task Deadlines (dueDate), Scheduled Tasks (scheduledDate), and Project Milestones
  const unifiedItems = useMemo<UnifiedCalendarItem[]>(() => {
    const list: UnifiedCalendarItem[] = [];
    const q = searchQuery.trim().toLowerCase();

    for (const ev of events) {
      if (q && !`${ev.title} ${ev.description} ${ev.category}`.toLowerCase().includes(q)) {
        continue;
      }
      list.push({
        id: `ev-${ev.id}`,
        kind: 'event',
        date: ev.eventDate,
        timeLabel: ev.isAllDay
          ? 'All day'
          : `${ev.startTime ?? ''}${ev.endTime ? `–${ev.endTime}` : ''}`.trim() ||
            'Timed',
        title: ev.title,
        badge: ev.category,
        accentClass:
          ev.category === 'focus'
            ? 'border-secondary/45 bg-secondary/15 text-secondary'
            : ev.category === 'deadline'
            ? 'border-error/45 bg-error/15 text-error'
            : ev.category === 'reminder'
            ? 'border-warning/45 bg-warning/15 text-warning'
            : ev.category === 'personal'
            ? 'border-success/45 bg-success/15 text-success'
            : 'border-primary/45 bg-primary/15 text-tertiary',
        event: ev,
      });
    }

    for (const t of tasks) {
      if (q && !`${t.title} ${t.description} ${t.category}`.toLowerCase().includes(q)) {
        continue;
      }
      const due = normalizeDatePrefix(t.dueDate);
      const sched = normalizeDatePrefix(t.scheduledDate);

      if (due) {
        list.push({
          id: `due-${t.id}`,
          kind: 'task-due',
          date: due,
          timeLabel: 'Deadline',
          title: t.title,
          badge: 'Due',
          accentClass:
            t.status === 'completed'
              ? 'border-success/40 bg-success/15 text-success line-through opacity-75'
              : 'border-error/45 bg-error/15 text-error',
          isCompleted: t.status === 'completed',
          task: t,
        });
      }

      if (sched) {
        list.push({
          id: `sched-${t.id}`,
          kind: 'task-scheduled',
          date: sched,
          timeLabel: 'Scheduled',
          title: t.title,
          badge: 'Scheduled',
          accentClass:
            t.status === 'completed'
              ? 'border-success/40 bg-success/15 text-success line-through opacity-75'
              : 'border-secondary/45 bg-secondary/15 text-secondary',
          isCompleted: t.status === 'completed',
          task: t,
        });
      }
    }

    for (const p of projects) {
      for (const m of p.milestones) {
        const target = normalizeDatePrefix(m.targetDate);
        if (!target) continue;
        if (q && !`${m.title} ${p.name}`.toLowerCase().includes(q)) continue;
        list.push({
          id: `ms-${m.id}`,
          kind: 'milestone',
          date: target,
          timeLabel: p.name,
          title: m.title,
          badge: 'Milestone',
          accentClass: m.isCompleted
            ? 'border-success/40 bg-success/15 text-success line-through opacity-75'
            : 'border-warning/45 bg-warning/15 text-warning',
          isCompleted: m.isCompleted,
          project: p,
          milestone: m,
        });
      }
    }

    return list;
  }, [events, tasks, projects, searchQuery]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, UnifiedCalendarItem[]>();
    for (const item of unifiedItems) {
      const arr = map.get(item.date) ?? [];
      arr.push(item);
      map.set(item.date, arr);
    }
    return map;
  }, [unifiedItems]);

  // Daily Completion Statistics
  const completionStats = useMemo(() => {
    const todayCompleted = tasks.filter(
      (t) => normalizeDatePrefix(t.completedAt) === todayKey
    ).length;
    const todayTotalScheduledOrDue = tasks.filter(
      (t) =>
        normalizeDatePrefix(t.dueDate) === todayKey ||
        normalizeDatePrefix(t.scheduledDate) === todayKey ||
        normalizeDatePrefix(t.completedAt) === todayKey
    ).length;

    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(today, i - 6);
      const key = toDateKey(d);
      const count = tasks.filter(
        (t) => normalizeDatePrefix(t.completedAt) === key
      ).length;
      return {
        key,
        label: WEEKDAYS[d.getDay()].slice(0, 2),
        count,
      };
    });
    const maxCount = Math.max(1, ...last7Days.map((x) => x.count));

    return {
      todayCompleted,
      todayTotalScheduledOrDue,
      last7Days,
      maxCount,
    };
  }, [tasks, today, todayKey]);

  const selectedDayItems = itemsByDate.get(selectedDayKey) ?? [];

  const upcomingItems = useMemo(() => {
    const next7End = toDateKey(addDays(today, 7));
    return unifiedItems
      .filter((item) => item.date >= todayKey && item.date <= next7End)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 8);
  }, [unifiedItems, today, todayKey]);

  // Month Grid Cells (42 cells)
  const monthCells = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);
    return Array.from({ length: 42 }, (_, i) => {
      const d = addDays(gridStart, i);
      return {
        date: d,
        key: toDateKey(d),
        inMonth: d.getMonth() === month,
      };
    });
  }, [cursorDate]);

  // Week Columns (7 days around cursorDate)
  const weekDays = useMemo(() => {
    const start = addDays(cursorDate, -cursorDate.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(start, i);
      return { date: d, key: toDateKey(d) };
    });
  }, [cursorDate]);

  const periodTitle = useMemo(() => {
    if (mode === 'day') {
      return cursorDate.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
    }
    if (mode === 'week') {
      const s = weekDays[0].date;
      const e = weekDays[6].date;
      return `${SHORT_MONTHS[s.getMonth()]} ${s.getDate()} – ${SHORT_MONTHS[e.getMonth()]} ${e.getDate()}, ${e.getFullYear()}`;
    }
    return `${MONTH_NAMES[cursorDate.getMonth()]} ${cursorDate.getFullYear()}`;
  }, [mode, cursorDate, weekDays]);

  const shiftPeriod = (dir: -1 | 1) => {
    if (mode === 'day') {
      const next = addDays(cursorDate, dir);
      setCursorDate(next);
      setSelectedDayKey(toDateKey(next));
    } else if (mode === 'week') {
      setCursorDate(addDays(cursorDate, dir * 7));
    } else {
      setCursorDate(
        new Date(cursorDate.getFullYear(), cursorDate.getMonth() + dir, 1)
      );
    }
  };

  const openCreateEvent = (dateKey = selectedDayKey) => {
    setEditingEventId(null);
    setEvTitle('');
    setEvDate(dateKey);
    setEvAllDay(false);
    setEvStartTime('09:00');
    setEvEndTime('10:00');
    setEvCategory('meeting');
    setEvProjectId('');
    setEvDescription('');
    setEventModalOpen(true);
  };

  const openEditEvent = (ev: CalendarEventRecord) => {
    setEditingEventId(ev.id);
    setEvTitle(ev.title);
    setEvDate(ev.eventDate);
    setEvAllDay(ev.isAllDay);
    setEvStartTime(ev.startTime ?? '09:00');
    setEvEndTime(ev.endTime ?? '10:00');
    setEvCategory(ev.category);
    setEvProjectId(ev.projectId ?? '');
    setEvDescription(ev.description);
    setEventModalOpen(true);
  };

  const handleSaveEvent = async (e: FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    try {
      const payload = {
        title: evTitle.trim(),
        description: evDescription.trim(),
        eventDate: evDate,
        isAllDay: evAllDay,
        startTime: evAllDay ? null : evStartTime || null,
        endTime: evAllDay ? null : evEndTime || null,
        category: evCategory,
        color: CATEGORY_COLORS[evCategory],
        projectId: evProjectId || null,
      };
      if (editingEventId) {
        const updated = await window.twhDesk?.updateCalendarEvent(
          editingEventId,
          payload
        );
        if (updated) {
          setEvents((prev) =>
            prev.map((x) => (x.id === updated.id ? updated : x))
          );
          pushToast('Event updated');
        }
      } else {
        const created = await window.twhDesk?.createCalendarEvent(payload);
        if (created) {
          setEvents((prev) => [...prev, created]);
          pushToast('Event created');
        }
      }
      setEventModalOpen(false);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to save event.',
        'error'
      );
    }
  };

  const handleToggleTaskComplete = async (task: TaskRecord) => {
    try {
      if (task.status === 'completed') {
        const reopened = await window.twhDesk?.reopenTask(task.id);
        if (reopened) {
          setTasks((prev) =>
            prev.map((t) => (t.id === reopened.id ? reopened : t))
          );
          pushToast(`Reopened "${reopened.title}"`);
        }
      } else {
        const res = await window.twhDesk?.completeTask(task.id);
        if (res?.completedTask) {
          setTasks((prev) => {
            const next = prev.map((t) =>
              t.id === res.completedTask.id ? res.completedTask : t
            );
            return res.nextOccurrence ? [res.nextOccurrence, ...next] : next;
          });
          pushToast(`Completed "${res.completedTask.title}"`);
        }
      }
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to update task.',
        'error'
      );
    }
  };

  const handleItemClick = (item: UnifiedCalendarItem) => {
    if (item.kind === 'event') {
      openEditEvent(item.event);
    } else if (item.kind === 'task-due' || item.kind === 'task-scheduled') {
      onOpenTask(item.task.id);
    } else if (item.kind === 'milestone') {
      onOpenProject(item.project.id);
    }
  };

  const projectOptions: DropdownOption<string>[] = [
    { value: '', label: 'No Project', icon: 'folder_off' },
    ...projects.map((p) => ({
      value: p.id,
      label: p.name,
      icon: 'folder_special',
    })),
  ];

  const agendaDates = useMemo(() => {
    const keys = Array.from(itemsByDate.keys()).sort();
    return keys;
  }, [itemsByDate]);

  return (
    <div
      id="page-calendar"
      className="col-span-12 flex-1 flex flex-col gap-4 animate-page-enter"
    >
      {/* Top Page Header */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-headline text-headline-lg text-on-surface">
            Calendar
          </h1>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container px-3 py-0.5 font-mono text-mono-sm text-secondary">
            <span className="h-1.5 w-1.5 rounded-full bg-secondary" />
            {events.length} events ·{' '}
            {tasks.filter((t) => t.dueDate && t.status !== 'completed').length}{' '}
            deadlines ·{' '}
            {tasks.filter((t) => t.scheduledDate && t.status !== 'completed').length}{' '}
            scheduled
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openCreateEvent(selectedDayKey)}
            className="twh-btn twh-btn-primary h-9 px-3.5"
          >
            <span className="material-symbols-outlined text-base">add</span>
            <span>New Event</span>
          </button>
        </div>
      </section>

      {error && (
        <div className="rounded-lg border border-error/40 bg-error/15 p-3 text-error flex justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="twh-btn twh-btn-danger h-7 px-3"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main 12-Col Grid: Left Calendar Workspace + Right Live Clocks & Schedule */}
      <div className="grid grid-cols-12 gap-4 items-start">
        {/* Left: Main Calendar Panel */}
        <section className="col-span-12 lg:col-span-8 xl:col-span-9 rounded-xl border border-outline-variant bg-surface-container p-4 md:p-5 flex flex-col gap-4 min-h-[620px]">
          {/* Stitch Calendar Toolbar */}
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-3.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => shiftPeriod(-1)}
                aria-label="Previous period"
                className="twh-btn-icon h-8 w-8"
              >
                <span className="material-symbols-outlined text-base">
                  chevron_left
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setCursorDate(now);
                  setSelectedDayKey(toDateKey(now));
                }}
                className="twh-btn twh-btn-secondary h-8 px-3"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => shiftPeriod(1)}
                aria-label="Next period"
                className="twh-btn-icon h-8 w-8"
              >
                <span className="material-symbols-outlined text-base">
                  chevron_right
                </span>
              </button>

              <div className="relative ml-1">
                <button
                  type="button"
                  onClick={() => {
                    setPickerYear(cursorDate.getFullYear());
                    setMonthPickerOpen((v) => !v);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg border border-transparent px-2.5 py-1 hover:border-outline-variant hover:bg-surface-container-high transition-colors"
                >
                  <span className="material-symbols-outlined text-lg text-secondary">
                    calendar_month
                  </span>
                  <h2 className="font-headline text-title-lg text-on-surface">
                    {periodTitle}
                  </h2>
                  <span className="material-symbols-outlined text-base text-on-surface-variant">
                    expand_more
                  </span>
                </button>

                {monthPickerOpen && (
                  <div className="animate-modal-enter absolute left-0 top-full z-50 mt-2 w-72 rounded-xl border border-outline bg-surface-container p-3 shadow-2xl flex flex-col gap-3">
                    <div className="flex items-center justify-between border-b border-outline-variant pb-2">
                      <button
                        type="button"
                        onClick={() => setPickerYear((y) => y - 1)}
                        className="twh-btn-icon h-7 w-7"
                      >
                        <span className="material-symbols-outlined text-base">
                          chevron_left
                        </span>
                      </button>
                      <span className="font-mono text-mono-sm font-bold text-on-surface">
                        {pickerYear}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPickerYear((y) => y + 1)}
                        className="twh-btn-icon h-7 w-7"
                      >
                        <span className="material-symbols-outlined text-base">
                          chevron_right
                        </span>
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {SHORT_MONTHS.map((mName, idx) => {
                        const active =
                          cursorDate.getFullYear() === pickerYear &&
                          cursorDate.getMonth() === idx;
                        return (
                          <button
                            key={mName}
                            type="button"
                            onClick={() => {
                              setCursorDate(new Date(pickerYear, idx, 1));
                              setMonthPickerOpen(false);
                            }}
                            className={`rounded-md py-1.5 font-label text-label-sm transition-colors ${
                              active
                                ? 'bg-primary text-on-primary'
                                : 'bg-surface-container-low text-on-surface hover:bg-surface-container-high'
                            }`}
                          >
                            {mName}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex justify-between border-t border-outline-variant pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          const now = new Date();
                          setCursorDate(now);
                          setSelectedDayKey(toDateKey(now));
                          setMonthPickerOpen(false);
                        }}
                        className="font-label text-label-sm text-secondary hover:underline"
                      >
                        Jump to Today
                      </button>
                      <button
                        type="button"
                        onClick={() => setMonthPickerOpen(false)}
                        className="twh-btn twh-btn-secondary h-7 px-2.5"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Day | Week | Month | Agenda Mode Tabs */}
            <div
              role="tablist"
              aria-label="Calendar mode"
              className="inline-flex h-8 items-center rounded-lg border border-outline-variant bg-surface-container-low p-0.5 gap-0.5"
            >
              {(['day', 'week', 'month', 'agenda'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => setMode(m)}
                  className={`rounded-md px-2.5 py-1 font-label text-label-sm capitalize transition-colors ${
                    mode === m
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </header>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-on-surface-variant">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-primary" /> Event
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-error" /> Task Deadline (Due)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-secondary" /> Scheduled Task
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-warning" /> Project Milestone
            </span>
          </div>

          {loading ? (
            <div className="grid grid-cols-7 gap-2 flex-1">
              {Array.from({ length: 14 }, (_, i) => (
                <div
                  key={i}
                  className="h-24 rounded-lg bg-surface-container-high skeleton-bar"
                />
              ))}
            </div>
          ) : mode === 'month' ? (
            <div className="flex-1 flex flex-col gap-1.5">
              <div className="grid grid-cols-7 gap-1.5 text-center font-label text-label-sm text-on-surface-variant pb-1">
                {WEEKDAYS.map((w) => (
                  <div key={w}>{w}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5 flex-1">
                {monthCells.map((cell) => {
                  const dayItems = itemsByDate.get(cell.key) ?? [];
                  const isToday = cell.key === todayKey;
                  const isSelected = cell.key === selectedDayKey;
                  return (
                    <div
                      key={cell.key}
                      onClick={() => setSelectedDayKey(cell.key)}
                      onDoubleClick={() => openCreateEvent(cell.key)}
                      className={`min-h-[92px] rounded-lg border p-1.5 cursor-pointer transition-colors flex flex-col gap-1 ${
                        isSelected
                          ? 'border-primary bg-primary/10 ring-1 ring-primary/40'
                          : isToday
                          ? 'border-secondary/60 bg-secondary/5'
                          : cell.inMonth
                          ? 'border-outline-variant bg-surface-container-low hover:border-primary/40'
                          : 'border-outline-variant/40 bg-surface-container-low/35 opacity-55'
                      }`}
                    >
                      <div className="flex items-center justify-between px-1">
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs ${
                            isToday
                              ? 'bg-secondary text-surface font-bold'
                              : 'text-on-surface'
                          }`}
                        >
                          {cell.date.getDate()}
                        </span>
                        {dayItems.length > 0 && (
                          <span className="font-mono text-[10px] text-on-surface-variant">
                            {dayItems.length}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col gap-0.5 overflow-hidden">
                        {dayItems.slice(0, 3).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDayKey(cell.key);
                              handleItemClick(item);
                            }}
                            className={`w-full truncate rounded border px-1.5 py-0.5 text-left text-[10px] font-medium ${item.accentClass}`}
                          >
                            {item.title}
                          </button>
                        ))}
                        {dayItems.length > 3 && (
                          <span className="px-1 font-mono text-[10px] text-secondary">
                            +{dayItems.length - 3} more
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : mode === 'week' ? (
            <div className="grid grid-cols-1 md:grid-cols-7 gap-2 flex-1">
              {weekDays.map((wd) => {
                const dayItems = itemsByDate.get(wd.key) ?? [];
                const isToday = wd.key === todayKey;
                const isSelected = wd.key === selectedDayKey;
                return (
                  <div
                    key={wd.key}
                    onClick={() => setSelectedDayKey(wd.key)}
                    className={`rounded-xl border p-2.5 flex flex-col gap-2 cursor-pointer min-h-[420px] ${
                      isSelected
                        ? 'border-primary bg-primary/10'
                        : isToday
                        ? 'border-secondary/60 bg-secondary/5'
                        : 'border-outline-variant bg-surface-container-low'
                    }`}
                  >
                    <div className="flex items-center justify-between border-b border-outline-variant pb-2">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        {WEEKDAYS[wd.date.getDay()]}
                      </span>
                      <span
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-full font-mono text-xs ${
                          isToday
                            ? 'bg-secondary text-surface font-bold'
                            : 'text-on-surface'
                        }`}
                      >
                        {wd.date.getDate()}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {dayItems.length === 0 ? (
                        <span className="text-[11px] text-on-surface-variant/60">
                          No items
                        </span>
                      ) : (
                        dayItems.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleItemClick(item);
                            }}
                            className={`rounded-lg border p-2 text-left text-xs flex flex-col gap-0.5 ${item.accentClass}`}
                          >
                            <span className="font-mono text-[10px] opacity-80">
                              {item.timeLabel}
                            </span>
                            <span className="font-medium line-clamp-2">
                              {item.title}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : mode === 'day' ? (
            <div className="flex-1 flex flex-col gap-3">
              {(() => {
                const dayKey = toDateKey(cursorDate);
                const dayItems = itemsByDate.get(dayKey) ?? [];
                return dayItems.length === 0 ? (
                  <div className="flex-1 rounded-xl border border-outline-variant bg-surface-container-low p-12 flex flex-col items-center justify-center text-center gap-3">
                    <span className="material-symbols-outlined text-4xl text-secondary">
                      event_available
                    </span>
                    <p className="font-headline text-title-lg text-on-surface">
                      Nothing scheduled for this day
                    </p>
                    <button
                      type="button"
                      onClick={() => openCreateEvent(dayKey)}
                      className="twh-btn twh-btn-primary"
                    >
                      + Add Event
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {dayItems.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => handleItemClick(item)}
                        className={`rounded-xl border p-3.5 cursor-pointer flex items-center justify-between gap-3 ${item.accentClass}`}
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-[11px] opacity-85">
                            {item.timeLabel} · {item.badge}
                          </div>
                          <div className="font-title text-title-md">
                            {item.title}
                          </div>
                        </div>
                        <span className="material-symbols-outlined text-base">
                          chevron_right
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          ) : (
            /* Agenda View */
            <div className="flex-1 flex flex-col gap-3 max-h-[560px] overflow-y-auto pr-1">
              {agendaDates.length === 0 ? (
                <div className="rounded-xl border border-outline-variant bg-surface-container-low p-12 text-center text-on-surface-variant">
                  No events, task deadlines, or milestones found.
                </div>
              ) : (
                agendaDates.map((dKey) => {
                  const dObj = parseDateKey(dKey);
                  const dayItems = itemsByDate.get(dKey) ?? [];
                  return (
                    <div
                      key={dKey}
                      className="rounded-xl border border-outline-variant bg-surface-container-low p-3.5 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between border-b border-outline-variant pb-1.5">
                        <span className="font-title text-title-sm text-on-surface">
                          {dObj.toLocaleDateString('en-US', {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </span>
                        {dKey === todayKey && (
                          <span className="rounded-full bg-secondary/20 px-2 py-0.5 font-mono text-[10px] text-secondary font-semibold">
                            Today
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col gap-1.5">
                        {dayItems.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleItemClick(item)}
                            className={`rounded-lg border px-3 py-2 text-left flex items-center justify-between gap-2 ${item.accentClass}`}
                          >
                            <span className="font-medium truncate">
                              {item.title}
                            </span>
                            <span className="font-mono text-[11px] shrink-0">
                              {item.timeLabel} · {item.badge}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </section>

        {/* Right: 3D Analog Clock + Live Digital Clock + Daily Stats + Schedule */}
        <aside className="col-span-12 lg:col-span-4 xl:col-span-3 flex flex-col gap-4">
          <AnalogClock3D />

          {/* Daily Completion Statistics */}
          <div className="rounded-xl border border-outline-variant bg-surface-container p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="font-title text-title-sm text-on-surface">
                Daily Completion Stats
              </h3>
              <span className="font-mono text-mono-sm text-success font-semibold">
                {completionStats.todayCompleted} done today
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1.5 items-end h-20 pt-2">
              {completionStats.last7Days.map((d) => {
                const pct = Math.round(
                  (d.count / completionStats.maxCount) * 100
                );
                return (
                  <div
                    key={d.key}
                    className="flex flex-col items-center gap-1 h-full justify-end"
                    title={`${d.key}: ${d.count} completed`}
                  >
                    <div className="w-full rounded-t bg-surface-container-highest flex items-end h-12 overflow-hidden">
                      <div
                        className="w-full rounded-t bg-gradient-to-t from-primary to-secondary transition-all"
                        style={{ height: `${Math.max(pct, d.count > 0 ? 18 : 6)}%` }}
                      />
                    </div>
                    <span className="font-mono text-[10px] text-on-surface-variant">
                      {d.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Day / Today's Schedule */}
          <div className="rounded-xl border border-outline-variant bg-surface-container p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-title text-title-sm text-on-surface">
                  {selectedDayKey === todayKey
                    ? "Today's Schedule"
                    : `Schedule · ${selectedDayKey}`}
                </h3>
                <span className="font-mono text-[11px] text-on-surface-variant">
                  {selectedDayItems.length}{' '}
                  {selectedDayItems.length === 1 ? 'item' : 'items'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => openCreateEvent(selectedDayKey)}
                className="twh-btn twh-btn-secondary h-7 px-2.5 text-xs"
              >
                + Add
              </button>
            </div>

            {selectedDayItems.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant py-2">
                No events or tasks on this date.
              </p>
            ) : (
              <ul className="flex flex-col gap-2 max-h-60 overflow-y-auto pr-0.5">
                {selectedDayItems.map((item) => (
                  <li
                    key={item.id}
                    className={`rounded-lg border p-2.5 flex items-start justify-between gap-2 ${item.accentClass}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleItemClick(item)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="font-mono text-[10px] opacity-85">
                        {item.timeLabel} · {item.badge}
                      </div>
                      <div className="font-body text-body-sm font-medium truncate">
                        {item.title}
                      </div>
                    </button>

                    {(item.kind === 'task-due' ||
                      item.kind === 'task-scheduled') && (
                      <button
                        type="button"
                        title={
                          item.isCompleted ? 'Reopen task' : 'Complete task'
                        }
                        onClick={() => void handleToggleTaskComplete(item.task)}
                        className="shrink-0 rounded p-1 hover:bg-black/20"
                      >
                        <span className="material-symbols-outlined text-base">
                          {item.isCompleted ? 'undo' : 'check_circle'}
                        </span>
                      </button>
                    )}

                    {item.kind === 'event' && (
                      <button
                        type="button"
                        title="Delete event"
                        onClick={() => {
                          setConfirmState({
                            title: 'Delete Event',
                            message: `Delete "${item.title}"?`,
                            onConfirm: async () => {
                              await window.twhDesk?.deleteCalendarEvent(
                                item.event.id
                              );
                              setEvents((prev) =>
                                prev.filter((x) => x.id !== item.event.id)
                              );
                              pushToast('Event deleted');
                            },
                          });
                        }}
                        className="shrink-0 rounded p-1 hover:bg-black/20"
                      >
                        <span className="material-symbols-outlined text-base">
                          delete
                        </span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Upcoming Next 7 Days */}
          <div className="rounded-xl border border-outline-variant bg-surface-container p-4 flex flex-col gap-2.5">
            <h3 className="font-title text-title-sm text-on-surface">
              Upcoming (Next 7 Days)
            </h3>
            {upcomingItems.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant">
                Clear week ahead.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {upcomingItems.map((item) => (
                  <li key={`up-${item.id}`}>
                    <button
                      type="button"
                      onClick={() => handleItemClick(item)}
                      className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-2.5 py-2 text-left hover:border-primary/50 flex items-center justify-between gap-2"
                    >
                      <span className="font-body text-xs text-on-surface truncate">
                        {item.title}
                      </span>
                      <span className="font-mono text-[10px] text-secondary shrink-0">
                        {item.date.slice(5)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>

      {/* Create / Edit Calendar Event Modal */}
      {eventModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEventModalOpen(false);
          }}
        >
          <form
            onSubmit={(e) => void handleSaveEvent(e)}
            className="animate-modal-enter w-full max-w-lg rounded-xl border border-outline bg-surface-container p-6 shadow-2xl flex flex-col gap-4"
          >
            <h2 className="font-headline text-title-lg text-on-surface">
              {editingEventId ? 'Edit Calendar Event' : 'Create Calendar Event'}
            </h2>

            <input
              type="text"
              autoFocus
              required
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder="Event title (e.g. YouTube Video Shoot)"
              className="h-10 rounded-lg border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Date
                </span>
                <DatePicker
                  value={evDate}
                  fullWidth
                  allowClear={false}
                  onChange={(d) => setEvDate(d || todayKey)}
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Category
                </span>
                <CustomDropdown
                  value={evCategory}
                  options={CATEGORY_OPTIONS}
                  fullWidth
                  onChange={setEvCategory}
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 font-body text-body-sm text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={evAllDay}
                  onChange={(e) => setEvAllDay(e.target.checked)}
                  className="accent-primary"
                />
                <span>All-day event</span>
              </label>
            </div>

            {!evAllDay && (
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Start Time
                  </span>
                  <input
                    type="time"
                    value={evStartTime}
                    onChange={(e) => setEvStartTime(e.target.value)}
                    className="h-10 rounded-lg border border-outline-variant bg-surface-container-low px-3 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    End Time
                  </span>
                  <input
                    type="time"
                    value={evEndTime}
                    onChange={(e) => setEvEndTime(e.target.value)}
                    className="h-10 rounded-lg border border-outline-variant bg-surface-container-low px-3 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Link Project (Optional)
              </span>
              <CustomDropdown
                value={evProjectId}
                options={projectOptions}
                fullWidth
                onChange={setEvProjectId}
              />
            </div>

            <textarea
              rows={3}
              value={evDescription}
              onChange={(e) => setEvDescription(e.target.value)}
              placeholder="Notes or agenda..."
              className="rounded-lg border border-outline-variant bg-surface-container-low p-3 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEventModalOpen(false)}
                className="twh-btn twh-btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" className="twh-btn twh-btn-primary">
                {editingEventId ? 'Save Changes' : 'Create Event'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={confirmState !== null}
        title={confirmState?.title ?? 'Confirm'}
        message={confirmState?.message ?? ''}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          const action = confirmState?.onConfirm;
          setConfirmState(null);
          if (action) void action();
        }}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
