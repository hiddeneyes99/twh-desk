import { Fragment, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import type {
  CalendarEventCategory,
  CalendarEventRecord,
} from '../../../shared/calendar';
import type { ProjectMilestoneRecord, ProjectRecord } from '../../../shared/projects';
import type { TaskRecord } from '../../../shared/tasks';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useAppSettings } from '../../contexts/SettingsContext';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';
import { DATA_CHANGED_EVENT } from '../../utils/data-sync';
import { DatePicker } from '../common/DatePicker';
import { TimePicker } from '../common/TimePicker';
import { ToastStack, type ToastItem } from '../common/ToastStack';
import { computeProjectProgress } from '../projects/project-utils';
import { AnalogClock3D } from './AnalogClock3D';

type CalendarMode = 'month' | 'week' | 'day' | 'agenda';

interface CalendarPageProps {
  searchQuery: string;
  onOpenTask: (taskId: string) => void;
  onOpenProject: (projectId: string) => void;
  onNavigateTasks?: () => void;
  onNavigateNotes?: () => void;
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
  onNavigateTasks,
  onNavigateNotes,
}: CalendarPageProps) {
  const { settings } = useAppSettings();
  const today = useMemo(() => new Date(), []);
  const todayKey = toDateKey(today);

  const [mode, setMode] = useState<CalendarMode>(
    () => settings.calendar.defaultView ?? 'month'
  );
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [selectedDayKey, setSelectedDayKey] = useState<string>(todayKey);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState<number>(today.getFullYear());
  const [filterOpen, setFilterOpen] = useState(false);
  const [filters, setFilters] = useState(() => ({
    events: true,
    deadlines: true,
    scheduled: true,
    milestones: settings.calendar.showMilestones ?? true,
  }));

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
  const [customCategories, setCustomCategories] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('twh.calendar.customCategories.v1');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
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
      const hasCalendarApi = typeof api.listCalendarEvents === 'function';
      const [evList, taskList, projList] = await Promise.all([
        hasCalendarApi ? api.listCalendarEvents() : Promise.resolve([]),
        api.listTasks(),
        api.listProjects(),
      ]);
      setEvents(evList);
      setTasks(taskList);
      setProjects(projList);
      if (!hasCalendarApi) {
        setError(
          'Calendar preload bridge is outdated in the running Electron window. Please close TWH Desk and restart "pnpm run dev" once.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load calendar.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
    const onChanged = () => void loadAll();
    window.addEventListener(DATA_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onChanged);
  }, [loadAll]);

  const unifiedItems = useMemo<UnifiedCalendarItem[]>(() => {
    const list: UnifiedCalendarItem[] = [];
    const q = searchQuery.trim().toLowerCase();

    if (filters.events) {
      for (const ev of events) {
        if (
          q &&
          !`${ev.title} ${ev.description} ${ev.category}`
            .toLowerCase()
            .includes(q)
        ) {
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
    }

    for (const t of tasks) {
      if (!settings.calendar.showCompleted && t.status === 'completed') {
        continue;
      }
      if (
        q &&
        !`${t.title} ${t.description} ${t.category}`.toLowerCase().includes(q)
      ) {
        continue;
      }
      const due = normalizeDatePrefix(t.dueDate);
      const sched = normalizeDatePrefix(t.scheduledDate);

      if (due && filters.deadlines) {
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

      if (sched && filters.scheduled) {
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

    if (filters.milestones) {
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
    }

    return list;
  }, [events, tasks, projects, searchQuery, filters, settings.calendar.showCompleted]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, UnifiedCalendarItem[]>();
    for (const item of unifiedItems) {
      const arr = map.get(item.date) ?? [];
      arr.push(item);
      map.set(item.date, arr);
    }
    return map;
  }, [unifiedItems]);

  // Top Productivity Summary Cards
  const topSummary = useMemo(() => {
    const todayTasks = tasks.filter(
      (t) =>
        normalizeDatePrefix(t.dueDate) === todayKey ||
        normalizeDatePrefix(t.scheduledDate) === todayKey ||
        normalizeDatePrefix(t.completedAt) === todayKey
    );
    const todayDone = todayTasks.filter((t) => t.status === 'completed').length;
    const todayPct =
      todayTasks.length > 0
        ? Math.round((todayDone / todayTasks.length) * 100)
        : 0;

    const upcomingEv = events
      .filter((e) => e.eventDate >= todayKey)
      .sort((a, b) => a.eventDate.localeCompare(b.eventDate));

    const activeProjects = projects.filter(
      (p) => p.status === 'active' || p.status === 'planned'
    );
    const avgProjPct =
      activeProjects.length > 0
        ? Math.round(
            activeProjects.reduce(
              (acc, p) => acc + computeProjectProgress(p, tasks).percent,
              0
            ) / activeProjects.length
          )
        : 0;

    return {
      todayTotal: todayTasks.length,
      todayDone,
      todayPct,
      upcomingEventCount: upcomingEv.length,
      nextEventTitle: upcomingEv[0]?.title ?? 'None',
      activeProjectCount: activeProjects.length,
      avgProjPct,
    };
  }, [tasks, events, projects, todayKey]);

  // Selected Date Panel Metrics
  const selectedDayItems = itemsByDate.get(selectedDayKey) ?? [];
  const selectedDateMetrics = useMemo(() => {
    const dayTasks = tasks.filter(
      (t) =>
        normalizeDatePrefix(t.dueDate) === selectedDayKey ||
        normalizeDatePrefix(t.scheduledDate) === selectedDayKey
    );
    const completed = dayTasks.filter((t) => t.status === 'completed').length;
    const pending = dayTasks.filter((t) => t.status !== 'completed').length;
    const overdue = tasks.filter((t) => {
      const due = normalizeDatePrefix(t.dueDate);
      return due && due < todayKey && t.status !== 'completed';
    }).length;
    const pct =
      dayTasks.length > 0 ? Math.round((completed / dayTasks.length) * 100) : 0;
    const dayEvents = selectedDayItems.filter((i) => i.kind === 'event').length;

    return {
      total: dayTasks.length,
      completed,
      pending,
      overdue,
      pct,
      dayEvents,
    };
  }, [tasks, selectedDayKey, selectedDayItems, todayKey]);

  const upcomingThisWeek = useMemo(() => {
    const next7End = toDateKey(addDays(today, 7));
    return unifiedItems
      .filter((item) => item.date >= todayKey && item.date <= next7End)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 6);
  }, [unifiedItems, today, todayKey]);

  const overdueTasks = useMemo(() => {
    return tasks
      .filter((t) => {
        const due = normalizeDatePrefix(t.dueDate);
        return due && due < todayKey && t.status !== 'completed';
      })
      .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
      .slice(0, 6);
  }, [tasks, todayKey]);

  const firstDayMonday = settings.calendar.firstDay === 'Monday';
  const orderedWeekdays = useMemo(
    () =>
      firstDayMonday
        ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
        : WEEKDAYS,
    [firstDayMonday]
  );

  // Month Grid Cells (42 cells)
  const monthCells = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDayMonday
      ? (firstDay.getDay() + 6) % 7
      : firstDay.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);
    return Array.from({ length: 42 }, (_, i) => {
      const d = addDays(gridStart, i);
      return {
        date: d,
        key: toDateKey(d),
        inMonth: d.getMonth() === month,
      };
    });
  }, [cursorDate, firstDayMonday]);

  // Week Columns
  const weekDays = useMemo(() => {
    const offset = firstDayMonday
      ? (cursorDate.getDay() + 6) % 7
      : cursorDate.getDay();
    const start = addDays(cursorDate, -offset);
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(start, i);
      return { date: d, key: toDateKey(d) };
    });
  }, [cursorDate, firstDayMonday]);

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
    const startStr = settings.calendar.workStart || '09:00';
    const [sh, sm] = startStr.split(':').map(Number);
    const nextHour = Number.isFinite(sh) ? Math.min(23, sh + 1) : 10;
    const endStr = `${String(nextHour).padStart(2, '0')}:${String(
      Number.isFinite(sm) ? sm : 0
    ).padStart(2, '0')}`;
    setEditingEventId(null);
    setEvTitle('');
    setEvDate(dateKey);
    setEvAllDay(false);
    setEvStartTime(startStr);
    setEvEndTime(endStr);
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

  const activeFilterCount = Object.values(filters).filter((v) => !v).length;

  const categoryOptions = useMemo<DropdownOption<string>[]>(() => {
    const presetValues = new Set(CATEGORY_OPTIONS.map((o) => o.value));
    const eventCats = events
      .map((e) => e.category)
      .filter((c) => c && !presetValues.has(c));
    const mergedCustom = Array.from(new Set([...customCategories, ...eventCats]));
    return [
      ...CATEGORY_OPTIONS,
      ...mergedCustom.map((c) => ({
        value: c,
        label: c.charAt(0).toUpperCase() + c.slice(1),
        icon: 'label',
      })),
    ];
  }, [customCategories, events]);

  const handleAddCustomCategory = () => {
    const trimmed = newCategoryName.trim().toLowerCase();
    if (!trimmed) return;
    if (!categoryOptions.some((o) => o.value === trimmed)) {
      const next = [...customCategories, trimmed];
      setCustomCategories(next);
      try {
        window.localStorage.setItem(
          'twh.calendar.customCategories.v1',
          JSON.stringify(next)
        );
      } catch {
        // ignore storage quota errors
      }
    }
    setEvCategory(trimmed);
    setNewCategoryName('');
    setCreatingCategory(false);
  };

  const projectOptions: DropdownOption<string>[] = [
    { value: '', label: 'No Project', icon: 'folder_off' },
    ...projects.map((p) => ({
      value: p.id,
      label: p.name,
      icon: 'folder_special',
    })),
  ];

  const selectedDateObj = parseDateKey(selectedDayKey);
  const agendaDates = useMemo(
    () => Array.from(itemsByDate.keys()).sort(),
    [itemsByDate]
  );

  return (
    <div
      id="page-calendar"
      className="col-span-12 flex-1 flex flex-col gap-5 animate-page-enter"
    >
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

      {/* SECTION 1: LIVE 3D CLOCK + PRODUCTIVITY SUMMARY CARDS (STITCH 1:1) */}
      <section
        aria-label="Live Clock and Productivity Summary"
        className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch"
      >
        <AnalogClock3D displayMode={settings.calendar.clockDisplay} />

        <div className="xl:col-span-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Today's Tasks */}
          <div className="rounded-lg border border-outline-variant bg-surface-container p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span className="font-label text-label-lg text-on-surface-variant truncate">
                Today&apos;s Tasks
              </span>
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/20 text-secondary">
                <span className="material-symbols-outlined text-lg">
                  task_alt
                </span>
              </span>
            </div>
            <div>
              <div className="font-headline text-headline-lg text-on-surface tabular-nums">
                {topSummary.todayDone} / {topSummary.todayTotal}
              </div>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                {topSummary.todayDone} completed today
              </p>
            </div>
            <div className="h-2 w-full rounded-full bg-surface-container-low overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${topSummary.todayPct}%` }}
              />
            </div>
          </div>

          {/* Upcoming Events */}
          <div className="rounded-lg border border-outline-variant bg-surface-container p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span className="font-label text-label-lg text-on-surface-variant truncate">
                Upcoming Events
              </span>
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-tertiary/15 text-tertiary">
                <span className="material-symbols-outlined text-lg">event</span>
              </span>
            </div>
            <div>
              <div className="font-headline text-headline-lg text-on-surface tabular-nums">
                {topSummary.upcomingEventCount}
              </div>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5 truncate">
                Next: {topSummary.nextEventTitle}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-tertiary" />
              <span className="font-label text-label-sm text-tertiary">
                Synced with Projects
              </span>
            </div>
          </div>

          {/* Active Projects */}
          <div className="rounded-lg border border-outline-variant bg-surface-container p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-lg text-on-surface-variant">
                Active Projects
              </span>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-success/15 text-success">
                <span className="material-symbols-outlined text-lg">
                  folder_open
                </span>
              </span>
            </div>
            <div>
              <div className="font-headline text-headline-lg text-on-surface tabular-nums">
                {topSummary.activeProjectCount}
              </div>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                {topSummary.avgProjPct}% avg progress
              </p>
            </div>
            <div className="h-2 w-full rounded-full bg-surface-container-low overflow-hidden">
              <div
                className="h-full rounded-full bg-tertiary transition-all"
                style={{ width: `${topSummary.avgProjPct}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: CALENDAR TOOLBAR + MAIN CALENDAR + SELECTED DATE PANEL */}
      <section
        aria-label="Calendar Workspace"
        className="flex flex-col gap-4"
      >
        {/* Calendar Command Toolbar */}
        <div className="rounded-lg border border-outline-variant bg-surface-container p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center rounded-lg border border-outline-variant bg-surface-container-low p-0.5">
              <button
                type="button"
                onClick={() => shiftPeriod(-1)}
                aria-label="Previous period"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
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
                className="px-3 h-8 rounded-md font-label text-label-sm text-secondary hover:bg-surface-container-high"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => shiftPeriod(1)}
                aria-label="Next period"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
              >
                <span className="material-symbols-outlined text-base">
                  chevron_right
                </span>
              </button>
            </div>

            <h1 className="font-headline text-headline-md text-on-surface ml-1">
              {periodTitle}
            </h1>

            {/* Month / Year Picker Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setPickerYear(cursorDate.getFullYear());
                  setMonthPickerOpen((v) => !v);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-low px-2.5 font-mono text-mono-sm text-on-surface hover:border-primary/50"
              >
                <span className="material-symbols-outlined text-base text-secondary">
                  calendar_month
                </span>
                <span>
                  {SHORT_MONTHS[cursorDate.getMonth()]}{' '}
                  {cursorDate.getFullYear()}
                </span>
                <span className="material-symbols-outlined text-sm text-on-surface-variant">
                  expand_more
                </span>
              </button>

              {monthPickerOpen && (
                <div className="animate-modal-enter absolute left-0 top-11 z-40 w-72 rounded-xl border border-outline bg-surface-container p-3 shadow-2xl flex flex-col gap-3">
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
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Filter Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setFilterOpen((v) => !v)}
                className="twh-btn twh-btn-secondary h-8 px-3"
              >
                <span className="material-symbols-outlined text-base">
                  filter_list
                </span>
                <span>Filter</span>
                {activeFilterCount > 0 && (
                  <span className="rounded-full bg-primary px-1.5 py-0.5 font-mono text-[10px] text-on-primary">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {filterOpen && (
                <div className="animate-modal-enter absolute right-0 top-10 z-40 w-64 rounded-xl border border-outline bg-surface-container p-3 shadow-2xl flex flex-col gap-2">
                  <div className="flex items-center justify-between border-b border-outline-variant pb-1.5">
                    <span className="font-label text-label-sm text-on-surface">
                      Show on Calendar
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setFilters({
                          events: true,
                          deadlines: true,
                          scheduled: true,
                          milestones: true,
                        })
                      }
                      className="font-label text-label-sm text-secondary hover:underline"
                    >
                      Reset
                    </button>
                  </div>
                  {(
                    [
                      ['events', 'Calendar Events'],
                      ['deadlines', 'Task Deadlines (Due)'],
                      ['scheduled', 'Scheduled Tasks'],
                      ['milestones', 'Project Milestones'],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 font-body text-body-sm text-on-surface cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={filters[key]}
                        onChange={(e) =>
                          setFilters((prev) => ({
                            ...prev,
                            [key]: e.target.checked,
                          }))
                        }
                        className="accent-primary"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Day | Week | Month | Agenda Tabs */}
            <div
              role="tablist"
              aria-label="Calendar mode"
              className="inline-flex h-8 items-center rounded-lg border border-outline-variant bg-surface-container-low p-0.5 gap-0.5"
            >
              {(['month', 'week', 'day', 'agenda'] as const).map((m) => (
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

            {(mode === 'week' || mode === 'day') && (
              <span
                title="Configured in Settings → Calendar → Working Hours"
                className="hidden md:inline-flex items-center gap-1 rounded-md border border-outline-variant bg-surface-container-low px-2 py-1 font-mono text-[11px] text-on-surface-variant"
              >
                <span className="material-symbols-outlined text-xs text-secondary">
                  schedule
                </span>
                {settings.calendar.workStart}–{settings.calendar.workEnd}
              </span>
            )}

            <button
              type="button"
              onClick={() => openCreateEvent(selectedDayKey)}
              className="twh-btn twh-btn-primary h-8 px-3"
            >
              <span className="material-symbols-outlined text-base">add</span>
              <span>New Event</span>
            </button>
          </div>
        </div>

        {/* 12-Col Grid: 8-Col Calendar Canvas + 4-Col Sticky Selected Date Details */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left: Calendar Grid */}
          <div className="xl:col-span-8 rounded-lg border border-outline-variant bg-surface-container p-4 flex flex-col gap-3 min-h-[540px]">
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
                <div
                  className={`grid ${
                    settings.calendar.showWeekNumbers ? 'grid-cols-8' : 'grid-cols-7'
                  } gap-1.5 text-center font-label text-label-sm text-on-surface-variant pb-1`}
                >
                  {settings.calendar.showWeekNumbers && (
                    <div className="text-secondary/80">WK</div>
                  )}
                  {orderedWeekdays.map((w) => (
                    <div key={w}>{w}</div>
                  ))}
                </div>
                <div
                  className={`grid ${
                    settings.calendar.showWeekNumbers ? 'grid-cols-8' : 'grid-cols-7'
                  } gap-1.5 flex-1`}
                >
                  {monthCells.map((cell, idx) => {
                    const dayItems = itemsByDate.get(cell.key) ?? [];
                    const isToday = cell.key === todayKey;
                    const isSelected = cell.key === selectedDayKey;
                    const isWorkDay = settings.calendar.workingDays.includes(
                      WEEKDAYS[cell.date.getDay()]
                    );
                    const weekBadge =
                      settings.calendar.showWeekNumbers && idx % 7 === 0 ? (() => {
                        const d = new Date(
                          Date.UTC(
                            cell.date.getFullYear(),
                            cell.date.getMonth(),
                            cell.date.getDate()
                          )
                        );
                        const dayNum = d.getUTCDay() || 7;
                        d.setUTCDate(d.getUTCDate() + 4 - dayNum);
                        const yearStart = new Date(
                          Date.UTC(d.getUTCFullYear(), 0, 1)
                        );
                        const wk = Math.ceil(
                          ((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7
                        );
                        return (
                          <div
                            key={`wk-${cell.key}`}
                            className="min-h-[88px] rounded-lg border border-outline-variant/40 bg-surface-container-low/50 flex items-center justify-center font-mono text-xs text-secondary/85"
                          >
                            W{wk}
                          </div>
                        );
                      })() : null;
                    return (
                      <Fragment key={cell.key}>
                        {weekBadge}
                        <div
                          onClick={() => setSelectedDayKey(cell.key)}
                          onDoubleClick={() => openCreateEvent(cell.key)}
                          className={`min-h-[88px] rounded-lg border p-1.5 cursor-pointer transition-colors flex flex-col gap-1 ${
                            isSelected
                              ? 'border-primary bg-primary/10 ring-1 ring-primary/40'
                              : isToday
                              ? 'border-secondary/60 bg-secondary/5'
                              : !cell.inMonth
                              ? 'border-outline-variant/40 bg-surface-container-low/35 opacity-55'
                              : isWorkDay
                              ? 'border-outline-variant bg-surface-container-low hover:border-primary/40'
                              : 'border-outline-variant/50 bg-surface/55 hover:border-primary/35'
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
                      </Fragment>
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
                  const isWorkDay = settings.calendar.workingDays.includes(
                    WEEKDAYS[wd.date.getDay()]
                  );
                  return (
                    <div
                      key={wd.key}
                      onClick={() => setSelectedDayKey(wd.key)}
                      className={`rounded-xl border p-2.5 flex flex-col gap-2 cursor-pointer min-h-[420px] ${
                        isSelected
                          ? 'border-primary bg-primary/10'
                          : isToday
                          ? 'border-secondary/60 bg-secondary/5'
                          : isWorkDay
                          ? 'border-outline-variant bg-surface-container-low'
                          : 'border-outline-variant/50 bg-surface/55'
                      }`}
                    >
                      <div className="flex items-center justify-between border-b border-outline-variant pb-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-label text-label-sm text-on-surface-variant">
                            {WEEKDAYS[wd.date.getDay()]}
                          </span>
                          {!isWorkDay && (
                            <span className="rounded bg-surface-container-high px-1 py-0.5 font-mono text-[9px] text-on-surface-variant">
                              OFF
                            </span>
                          )}
                        </div>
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
              <div className="flex-1 flex flex-col gap-3 max-h-[540px] overflow-y-auto pr-1">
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
          </div>

          {/* Right: Sticky Selected Date Details (STITCH 1:1) */}
          <aside
            aria-label="Selected Date Details"
            className="xl:col-span-4 xl:sticky xl:top-20 rounded-lg border border-outline-variant bg-surface-container p-5 flex flex-col gap-4"
          >
            <div className="flex items-start justify-between gap-2 border-b border-outline-variant pb-3">
              <div className="min-w-0">
                <span className="font-label text-label-sm uppercase tracking-wider text-tertiary">
                  {selectedDateObj.toLocaleDateString('en-US', {
                    weekday: 'long',
                  })}
                </span>
                <h2 className="font-headline text-headline-md text-on-surface mt-0.5 truncate">
                  {selectedDateObj.toLocaleDateString('en-GB', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </h2>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {selectedDayKey === todayKey && (
                  <span className="rounded-full border border-tertiary/40 bg-tertiary/15 px-2.5 py-0.5 font-mono text-mono-sm text-tertiary">
                    Today
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => openCreateEvent(selectedDayKey)}
                  title="Add event on this date"
                  className="twh-btn-icon h-7 w-7"
                >
                  <span className="material-symbols-outlined text-base text-secondary">
                    add
                  </span>
                </button>
              </div>
            </div>

            {/* Daily Completion Progress */}
            <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-lg text-on-surface">
                  Daily Completion
                </span>
                <span className="font-headline text-title-lg text-tertiary tabular-nums">
                  {selectedDateMetrics.pct}%
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-surface-container overflow-hidden">
                <div
                  className="h-full rounded-full bg-tertiary transition-all"
                  style={{ width: `${selectedDateMetrics.pct}%` }}
                />
              </div>
            </div>

            {/* 4 Compact Metrics */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3">
                <div className="font-label text-label-sm text-on-surface-variant">
                  Total Tasks
                </div>
                <div className="font-headline text-title-lg text-on-surface tabular-nums mt-0.5">
                  {selectedDateMetrics.total}
                </div>
              </div>
              <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3">
                <div className="font-label text-label-sm text-success">
                  Completed
                </div>
                <div className="font-headline text-title-lg text-success tabular-nums mt-0.5">
                  {selectedDateMetrics.completed}
                </div>
              </div>
              <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3">
                <div className="font-label text-label-sm text-tertiary">
                  Pending
                </div>
                <div className="font-headline text-title-lg text-tertiary tabular-nums mt-0.5">
                  {selectedDateMetrics.pending}
                </div>
              </div>
              <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3">
                <div className="font-label text-label-sm text-error">
                  Overdue
                </div>
                <div className="font-headline text-title-lg text-error tabular-nums mt-0.5">
                  {selectedDateMetrics.overdue}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5">
              <span className="inline-flex items-center gap-2 font-label text-label-lg text-on-surface">
                <span className="material-symbols-outlined text-base text-secondary">
                  event
                </span>
                <span>Scheduled Events</span>
              </span>
              <span className="font-mono text-mono-sm text-secondary tabular-nums">
                {selectedDateMetrics.dayEvents}
              </span>
            </div>

            {/* Selected Day Schedule List */}
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-headline text-title-lg text-on-surface">
                  Schedule
                </h3>
                <button
                  type="button"
                  onClick={() => setMode('agenda')}
                  className="font-label text-label-lg text-secondary hover:underline inline-flex items-center gap-1"
                >
                  <span>View All</span>
                  <span className="material-symbols-outlined text-sm">
                    arrow_forward
                  </span>
                </button>
              </div>
              {selectedDayItems.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant py-2">
                  No events or tasks on this date.
                </p>
              ) : (
                <ul className="flex flex-col gap-2 max-h-72 overflow-y-auto pr-0.5">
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
                            const performDelete = async () => {
                              await window.twhDesk?.deleteCalendarEvent(
                                item.event.id
                              );
                              setEvents((prev) =>
                                prev.filter((x) => x.id !== item.event.id)
                              );
                              pushToast('Event deleted');
                            };
                            if (!settings.general.confirmDelete) {
                              void performDelete();
                              return;
                            }
                            setConfirmState({
                              title: 'Delete Event',
                              message: `Delete "${item.title}"?`,
                              onConfirm: performDelete,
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
          </aside>
        </div>
      </section>

      {/* SECTION 3: BOTTOM INFORMATION SECTIONS (STITCH 1:1) */}
      <section
        aria-label="Upcoming, Overdue, and Quick Actions"
        className="grid grid-cols-1 lg:grid-cols-3 gap-5"
      >
        {/* 1. Upcoming This Week */}
        <div className="rounded-lg border border-outline-variant bg-surface-container p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-outline-variant pb-2.5">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-xl text-tertiary">
                upcoming
              </span>
              <h2 className="font-headline text-title-lg text-on-surface">
                Upcoming This Week
              </h2>
            </div>
            <span className="rounded-full bg-tertiary/15 px-2.5 py-0.5 font-mono text-mono-sm text-tertiary tabular-nums">
              {upcomingThisWeek.length}
            </span>
          </div>
          {upcomingThisWeek.length === 0 ? (
            <p className="font-body text-body-sm text-on-surface-variant">
              Clear week ahead.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {upcomingThisWeek.map((item) => (
                <button
                  key={`up-${item.id}`}
                  type="button"
                  onClick={() => handleItemClick(item)}
                  className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-left hover:border-primary/50 flex items-center justify-between gap-2"
                >
                  <span className="font-body text-body-sm text-on-surface truncate">
                    {item.title}
                  </span>
                  <span className="font-mono text-[11px] text-secondary shrink-0">
                    {item.date.slice(5)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 2. Overdue Tasks */}
        <div className="rounded-lg border border-error/35 bg-surface-container p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-outline-variant pb-2.5">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-xl text-error">
                warning
              </span>
              <h2 className="font-headline text-title-lg text-on-surface">
                Overdue Tasks
              </h2>
            </div>
            <span className="rounded-full bg-error/15 px-2.5 py-0.5 font-mono text-mono-sm text-error tabular-nums">
              {overdueTasks.length}
            </span>
          </div>
          {overdueTasks.length === 0 ? (
            <p className="font-body text-body-sm text-on-surface-variant">
              No overdue tasks!
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {overdueTasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onOpenTask(t.id)}
                  className="w-full rounded-lg border border-error/30 bg-error/10 px-3 py-2 text-left hover:border-error/60 flex items-center justify-between gap-2"
                >
                  <span className="font-body text-body-sm text-on-surface truncate">
                    {t.title}
                  </span>
                  <span className="font-mono text-[11px] text-error shrink-0">
                    {normalizeDatePrefix(t.dueDate)?.slice(5)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 3. Quick Actions */}
        <div className="rounded-lg border border-outline-variant bg-surface-container p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center gap-2 border-b border-outline-variant pb-2.5">
            <span className="material-symbols-outlined text-xl text-secondary">
              bolt
            </span>
            <h2 className="font-headline text-title-lg text-on-surface">
              Quick Actions
            </h2>
          </div>
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => onNavigateTasks?.()}
              className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-4 py-3 flex items-center justify-between hover:border-tertiary/50 hover:bg-surface-container-high transition-colors text-left"
            >
              <span className="inline-flex items-center gap-3">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-tertiary/15 text-tertiary">
                  <span className="material-symbols-outlined text-lg">
                    add_task
                  </span>
                </span>
                <span>
                  <span className="block font-title text-title-md text-on-surface">
                    Add Task
                  </span>
                  <span className="block font-body text-body-sm text-on-surface-variant">
                    Schedule work date &amp; deadline
                  </span>
                </span>
              </span>
              <span className="material-symbols-outlined text-on-surface-variant">
                chevron_right
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateNotes?.()}
              className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-4 py-3 flex items-center justify-between hover:border-secondary/50 hover:bg-surface-container-high transition-colors text-left"
            >
              <span className="inline-flex items-center gap-3">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary/20 text-secondary">
                  <span className="material-symbols-outlined text-lg">
                    note_add
                  </span>
                </span>
                <span>
                  <span className="block font-title text-title-md text-on-surface">
                    New Note
                  </span>
                  <span className="block font-body text-body-sm text-on-surface-variant">
                    Capture meeting notes &amp; docs
                  </span>
                </span>
              </span>
              <span className="material-symbols-outlined text-on-surface-variant">
                chevron_right
              </span>
            </button>

            <button
              type="button"
              onClick={() => openCreateEvent(selectedDayKey)}
              className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-4 py-3 flex items-center justify-between hover:border-primary/50 hover:bg-surface-container-high transition-colors text-left"
            >
              <span className="inline-flex items-center gap-3">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-success/15 text-success">
                  <span className="material-symbols-outlined text-lg">
                    event
                  </span>
                </span>
                <span>
                  <span className="block font-title text-title-md text-on-surface">
                    Add Event
                  </span>
                  <span className="block font-body text-body-sm text-on-surface-variant">
                    Block focus time or meetings
                  </span>
                </span>
              </span>
              <span className="material-symbols-outlined text-on-surface-variant">
                chevron_right
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Create / Edit Calendar Event Modal */}
      {eventModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[60] overflow-y-auto flex bg-black/65 backdrop-blur-sm p-3 sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setEventModalOpen(false);
            }}
          >
            <form
              onSubmit={(e) => void handleSaveEvent(e)}
              className="animate-modal-enter m-auto w-full max-w-lg max-h-[calc(100vh-2rem)] rounded-xl border border-outline bg-surface-container shadow-2xl flex flex-col overflow-hidden"
            >
              <header className="shrink-0 flex items-center justify-between border-b border-outline-variant px-6 py-4">
                <h2 className="font-headline text-title-lg text-on-surface">
                  {editingEventId ? 'Edit Calendar Event' : 'New Calendar Event'}
                </h2>
                <button
                  type="button"
                  onClick={() => setEventModalOpen(false)}
                  aria-label="Close modal"
                  className="twh-btn-icon h-8 w-8"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    close
                  </span>
                </button>
              </header>

              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 flex flex-col gap-4">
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
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Category
                  </span>
                  <button
                    type="button"
                    onClick={() => setCreatingCategory((v) => !v)}
                    className="font-label text-label-sm text-secondary hover:underline"
                  >
                    {creatingCategory ? 'Cancel' : '+ New Category'}
                  </button>
                </div>
                {creatingCategory ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomCategory();
                        }
                      }}
                      placeholder="e.g. YouTube, Client Call"
                      className="h-10 flex-1 rounded-lg border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomCategory}
                      className="twh-btn twh-btn-primary h-10 px-3"
                    >
                      Add
                    </button>
                  </div>
                ) : (
                  <CustomDropdown
                    value={evCategory}
                    options={categoryOptions}
                    fullWidth
                    onChange={setEvCategory}
                  />
                )}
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
                  <TimePicker
                    ariaLabel="Start Time"
                    value={evStartTime}
                    onChange={setEvStartTime}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    End Time
                  </span>
                  <TimePicker
                    ariaLabel="End Time"
                    value={evEndTime}
                    onChange={setEvEndTime}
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
              </div>

              <footer className="shrink-0 flex justify-end gap-2 border-t border-outline-variant bg-surface-container px-6 py-4">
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
              </footer>
            </form>
          </div>,
          document.body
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
