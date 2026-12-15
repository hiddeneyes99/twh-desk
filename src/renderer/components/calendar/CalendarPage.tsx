import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  CalendarEventRecord,
  CalendarUnifiedItem,
  CalendarUnifiedItemKind,
  CreateCalendarEventInput,
  DailyCompletionStats,
  UpdateCalendarEventInput,
} from '../../../shared/calendar';
import type { ProjectRecord } from '../../../shared/projects';
import type { CreateTaskInput } from '../../../shared/tasks';
import type { AppRouteTarget } from '../../../shared/workspace';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../common/AsyncState';
import { ToastStack, type ToastItem } from '../common/ToastStack';
import { AnalogClock3D } from './AnalogClock3D';
import {
  CalendarEventModal,
  type CalendarModalCreateMode,
} from './CalendarEventModal';
import { CalendarMonthGrid } from './CalendarMonthGrid';
import { CalendarWeekDayView } from './CalendarWeekDayView';
import { DigitalClockCard } from './DigitalClockCard';

export interface CalendarPageProps {
  searchQuery?: string;
  routeTarget?: AppRouteTarget | null;
  onConsumeTarget?: () => void;
  onNavigateTarget?: (target: AppRouteTarget) => void;
}

type CalendarViewMode = 'month' | 'week' | 'day' | 'agenda';

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(isoDate: string, delta: number): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setDate(d.getDate() + delta);
  return toIsoDate(d);
}

function addMonths(isoDate: string, delta: number): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setMonth(d.getMonth() + delta);
  return toIsoDate(d);
}

function computeVisibleRange(
  viewMode: CalendarViewMode,
  cursorDate: string
): { startAt: string; endAt: string } {
  const base = new Date(`${cursorDate.slice(0, 10)}T00:00:00`);
  const valid = Number.isNaN(base.getTime()) ? new Date() : base;

  if (viewMode === 'month') {
    const first = new Date(valid.getFullYear(), valid.getMonth(), 1);
    first.setDate(first.getDate() - 7);
    const last = new Date(valid.getFullYear(), valid.getMonth() + 1, 0);
    last.setDate(last.getDate() + 14);
    return { startAt: toIsoDate(first), endAt: toIsoDate(last) };
  }

  if (viewMode === 'week') {
    const start = new Date(valid);
    start.setDate(valid.getDate() - 7);
    const end = new Date(valid);
    end.setDate(valid.getDate() + 7);
    return { startAt: toIsoDate(start), endAt: toIsoDate(end) };
  }

  if (viewMode === 'day') {
    const iso = toIsoDate(valid);
    return { startAt: addDays(iso, -1), endAt: addDays(iso, 1) };
  }

  // Agenda: next 30 days from cursorDate
  const startIso = toIsoDate(valid);
  return { startAt: startIso, endAt: addDays(startIso, 30) };
}

function formatPeriodHeader(
  viewMode: CalendarViewMode,
  cursorDate: string
): string {
  const d = new Date(`${cursorDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return cursorDate;

  if (viewMode === 'month') {
    return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  }
  if (viewMode === 'day') {
    return d.toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }
  if (viewMode === 'agenda') {
    const end = new Date(`${addDays(cursorDate, 30)}T00:00:00`);
    return `${d.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
    })} – ${end.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })}`;
  }
  return `Week of ${d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })}`;
}

function getKindLabel(kind: CalendarUnifiedItemKind): {
  label: string;
  icon: string;
  badgeClass: string;
} {
  switch (kind) {
    case 'event':
      return {
        label: 'Event',
        icon: 'event',
        badgeClass: 'border-primary/40 bg-primary-container/70 text-on-primary-container',
      };
    case 'scheduled_task':
      return {
        label: 'Scheduled',
        icon: 'schedule',
        badgeClass: 'border-secondary/40 bg-secondary/15 text-secondary',
      };
    case 'due_task':
      return {
        label: 'Due Task',
        icon: 'flag',
        badgeClass: 'border-tertiary/40 bg-tertiary/15 text-tertiary',
      };
    case 'milestone':
      return {
        label: 'Milestone',
        icon: 'diamond',
        badgeClass: 'border-warning/40 bg-warning/15 text-warning',
      };
  }
}

export function CalendarPage({
  searchQuery = '',
  routeTarget = null,
  onConsumeTarget,
  onNavigateTarget,
}: CalendarPageProps) {
  const todayIso = useMemo(() => toIsoDate(new Date()), []);
  const [now, setNow] = useState(() => new Date());

  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [cursorDate, setCursorDate] = useState<string>(todayIso);
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);

  // Settings-driven preferences
  const [weekStartsOn, setWeekStartsOn] = useState<'monday' | 'sunday'>('monday');
  const [timeFormat, setTimeFormat] = useState<'12h' | '24h'>('24h');
  const [showClock3D, setShowClock3D] = useState(true);
  const [showCompleted, setShowCompleted] = useState(true);

  const [enabledKinds, setEnabledKinds] = useState<Set<CalendarUnifiedItemKind>>(
    () => new Set(['event', 'scheduled_task', 'due_task', 'milestone'])
  );

  // Data state
  const [unifiedItems, setUnifiedItems] = useState<CalendarUnifiedItem[]>([]);
  const [events, setEvents] = useState<CalendarEventRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [dailyStats, setDailyStats] = useState<DailyCompletionStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialDate, setModalInitialDate] = useState(todayIso);
  const [modalInitialTime, setModalInitialTime] = useState('09:00');
  const [modalMode, setModalMode] = useState<CalendarModalCreateMode>('event');
  const [editingEvent, setEditingEvent] = useState<CalendarEventRecord | null>(
    null
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback(
    (message: string, variant: ToastItem['variant'] = 'info') => {
      setToasts((prev) => [
        ...prev,
        { id: `${Date.now()}-${Math.random()}`, message, variant },
      ]);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Consume any routeTarget cleanly
  useEffect(() => {
    if (routeTarget) {
      onConsumeTarget?.();
    }
  }, [routeTarget, onConsumeTarget]);

  // Live 1s clock tick while CalendarPage is active
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Load initial settings once
  useEffect(() => {
    const api = window.twhDesk;
    if (!api) return;
    let active = true;
    void api
      .getAllSettings()
      .then((s) => {
        if (!active) return;
        setWeekStartsOn(s.calendar.weekStartsOn);
        setTimeFormat(s.calendar.timeFormat);
        setViewMode(s.calendar.defaultView);
        setShowClock3D(s.calendar.showClock3D);
        setShowCompleted(s.calendar.showCompletedTasksOnCalendar);
      })
      .catch(() => {
        // Use defaults
      });
    return () => {
      active = false;
    };
  }, []);

  const range = useMemo(
    () => computeVisibleRange(viewMode, cursorDate),
    [cursorDate, viewMode]
  );

  const loadCalendarData = useCallback(
    async (silent = false) => {
      const api = window.twhDesk;
      if (!api) {
        setError('Calendar IPC bridge is unavailable.');
        setLoading(false);
        return;
      }

      if (!silent) setLoading(true);
      setError(null);
      try {
        const [unifiedRes, eventsRes, projectsRes, statsRes] =
          await Promise.allSettled([
            api.listCalendarUnified(range),
            api.listCalendarEvents(range),
            api.listProjects(),
            api.getDailyCompletionStats(selectedDate),
          ]);

        if (unifiedRes.status === 'fulfilled') setUnifiedItems(unifiedRes.value);
        if (eventsRes.status === 'fulfilled') setEvents(eventsRes.value);
        if (projectsRes.status === 'fulfilled') setProjects(projectsRes.value);
        if (statsRes.status === 'fulfilled') setDailyStats(statsRes.value);

        if (unifiedRes.status === 'rejected') {
          setError('Failed to load calendar data from SQLite.');
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to load calendar.'
        );
      } finally {
        setLoading(false);
      }
    },
    [range, selectedDate]
  );

  useEffect(() => {
    void loadCalendarData(false);
  }, [loadCalendarData]);

  useEffect(() => {
    const api = window.twhDesk;
    if (!api?.onEntityChanged) return;
    return api.onEntityChanged((event) => {
      if (
        event.domain === 'calendar' ||
        event.domain === 'tasks' ||
        event.domain === 'projects' ||
        event.domain === 'milestones' ||
        event.domain === 'focus_state'
      ) {
        void loadCalendarData(true);
      } else if (event.domain === 'settings') {
        void api.getAllSettings().then((s) => {
          setWeekStartsOn(s.calendar.weekStartsOn);
          setTimeFormat(s.calendar.timeFormat);
          setShowClock3D(s.calendar.showClock3D);
          setShowCompleted(s.calendar.showCompletedTasksOnCalendar);
        });
      }
    });
  }, [loadCalendarData]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedItems.filter((item) => {
      if (!enabledKinds.has(item.kind)) return false;
      if (
        !showCompleted &&
        (item.kind === 'scheduled_task' || item.kind === 'due_task') &&
        item.status === 'completed'
      ) {
        return false;
      }
      if (q) {
        const hay = `${item.title} ${item.location ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enabledKinds, searchQuery, showCompleted, unifiedItems]);

  const eventsById = useMemo(
    () => new Map(events.map((ev) => [ev.id, ev])),
    [events]
  );

  const selectedDayItems = useMemo(() => {
    return filteredItems.filter((item) => {
      const startDay = item.startAt.slice(0, 10);
      const endDay = item.endAt.slice(0, 10) || startDay;
      return selectedDate >= startDay && selectedDate <= endDay;
    });
  }, [filteredItems, selectedDate]);

  const agendaGroups = useMemo(() => {
    const grouped = new Map<string, CalendarUnifiedItem[]>();
    for (const item of filteredItems) {
      const day = item.startAt.slice(0, 10);
      if (day < range.startAt || day > range.endAt) continue;
      const arr = grouped.get(day) ?? [];
      arr.push(item);
      grouped.set(day, arr);
    }
    return Array.from(grouped.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredItems, range.endAt, range.startAt]);

  const handleStepPeriod = (direction: -1 | 1) => {
    if (viewMode === 'month') {
      setCursorDate((prev) => addMonths(prev, direction));
    } else if (viewMode === 'week') {
      setCursorDate((prev) => addDays(prev, direction * 7));
    } else if (viewMode === 'day') {
      const next = addDays(cursorDate, direction);
      setCursorDate(next);
      setSelectedDate(next);
    } else {
      setCursorDate((prev) => addDays(prev, direction * 14));
    }
  };

  const handleJumpToday = () => {
    setCursorDate(todayIso);
    setSelectedDate(todayIso);
  };

  const openCreateModal = (
    dateIso: string,
    startTime = '09:00',
    mode: CalendarModalCreateMode = 'event'
  ) => {
    setEditingEvent(null);
    setModalInitialDate(dateIso);
    setModalInitialTime(startTime);
    setModalMode(mode);
    setModalOpen(true);
  };

  const handleClickUnifiedItem = (item: CalendarUnifiedItem) => {
    if (item.kind === 'event') {
      const ev = eventsById.get(item.entityId);
      if (ev) {
        setEditingEvent(ev);
        setModalOpen(true);
      }
      return;
    }
    if (item.kind === 'scheduled_task' || item.kind === 'due_task') {
      onNavigateTarget?.({ route: 'tasks', taskId: item.entityId });
      return;
    }
    if (item.kind === 'milestone' && item.projectId) {
      onNavigateTarget?.({ route: 'projects', projectId: item.projectId });
    }
  };

  const handleCreateEvent = async (input: CreateCalendarEventInput) => {
    const api = window.twhDesk;
    if (!api) return;
    const created = await api.createCalendarEvent(input);
    await loadCalendarData(true);
    pushToast(`Created event "${created.title}".`, 'success');
  };

  const handleUpdateEvent = async (id: string, input: UpdateCalendarEventInput) => {
    const api = window.twhDesk;
    if (!api) return;
    const updated = await api.updateCalendarEvent(id, input);
    await loadCalendarData(true);
    pushToast(`Updated event "${updated.title}".`, 'success');
  };

  const handleDeleteEvent = async (id: string) => {
    const api = window.twhDesk;
    if (!api) return;
    await api.deleteCalendarEvent(id);
    await loadCalendarData(true);
    pushToast('Calendar event deleted.', 'info');
  };

  const handleCreateScheduledTask = async (input: CreateTaskInput) => {
    const api = window.twhDesk;
    if (!api) return;
    const created = await api.createTask(input);
    await loadCalendarData(true);
    pushToast(`Scheduled task "${created.title}".`, 'success');
  };

  const handleToggleTimeFormat = () => {
    const next: '12h' | '24h' = timeFormat === '24h' ? '12h' : '24h';
    setTimeFormat(next);
    void window.twhDesk?.updateSettingsSection('calendar', { timeFormat: next });
  };

  const toggleKind = (kind: CalendarUnifiedItemKind) => {
    setEnabledKinds((prev) => {
      const next = new Set(prev);
      if (next.has(kind)) {
        if (next.size > 1) next.delete(kind);
      } else {
        next.add(kind);
      }
      return next;
    });
  };

  const cursorDateObj = useMemo(() => {
    const d = new Date(`${cursorDate.slice(0, 10)}T00:00:00`);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }, [cursorDate]);

  const statsCompletionPct =
    dailyStats && dailyStats.totalScheduledOrDue > 0
      ? Math.round(
          (dailyStats.completedTasks / dailyStats.totalScheduledOrDue) * 100
        )
      : 0;

  return (
    <div className="col-span-12 flex flex-col gap-gutter-lg animate-page-enter">
      {/* Header & Controls */}
      <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl shadow-sm flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              Calendar &amp; Schedule
            </h1>
            <p className="mt-0.5 font-body text-body-sm text-on-surface-variant">
              Unified timeline for events, scheduled tasks, deadlines, and project
              milestones.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          {/* Navigation Controls */}
          <div className="inline-flex items-center rounded-md border border-outline-variant bg-surface-container-low p-0.5">
            <button
              type="button"
              onClick={() => handleStepPeriod(-1)}
              aria-label="Previous period"
              className="twh-btn-icon h-8 w-8 border-0 bg-transparent"
            >
              <span className="material-symbols-outlined text-base">
                chevron_left
              </span>
            </button>
            <button
              type="button"
              onClick={handleJumpToday}
              className="px-3 h-8 font-label text-label-sm text-on-surface hover:text-secondary"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => handleStepPeriod(1)}
              aria-label="Next period"
              className="twh-btn-icon h-8 w-8 border-0 bg-transparent"
            >
              <span className="material-symbols-outlined text-base">
                chevron_right
              </span>
            </button>
          </div>

          <span className="font-headline text-title-lg text-on-surface px-2 min-w-[160px] text-center">
            {formatPeriodHeader(viewMode, cursorDate)}
          </span>

          {/* View Switcher */}
          <div
            role="tablist"
            aria-label="Calendar view mode"
            className="inline-flex rounded-md border border-outline-variant bg-surface-container-low p-1 gap-0.5"
          >
            {(
              [
                { id: 'month', label: 'Month' },
                { id: 'week', label: 'Week' },
                { id: 'day', label: 'Day' },
                { id: 'agenda', label: 'Agenda' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={viewMode === tab.id}
                onClick={() => setViewMode(tab.id)}
                className={`rounded px-3 py-1 font-label text-label-sm transition-colors ${
                  viewMode === tab.id
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => openCreateModal(selectedDate, '09:00', 'event')}
            className="twh-btn twh-btn-primary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span>New Event</span>
          </button>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            ['event', 'scheduled_task', 'due_task', 'milestone'] as const
          ).map((kind) => {
            const meta = getKindLabel(kind);
            const active = enabledKinds.has(kind);
            return (
              <button
                key={kind}
                type="button"
                onClick={() => toggleKind(kind)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-label text-label-sm transition-all ${
                  active
                    ? meta.badgeClass
                    : 'border-outline-variant bg-surface-container text-on-surface-variant opacity-55'
                }`}
              >
                <span className="material-symbols-outlined text-[14px]">
                  {meta.icon}
                </span>
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowCompleted((prev) => !prev)}
          className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 font-label text-label-sm transition-colors ${
            showCompleted
              ? 'border-success/40 bg-success/15 text-success'
              : 'border-outline-variant bg-surface-container text-on-surface-variant'
          }`}
        >
          <span className="material-symbols-outlined text-[15px]">
            {showCompleted ? 'visibility' : 'visibility_off'}
          </span>
          <span>Completed Tasks</span>
        </button>
      </div>

      {error && (
        <ErrorBanner message={error} onRetry={() => void loadCalendarData(false)} />
      )}

      {/* Main 12-Col Grid: Calendar Left (8/9 cols) + Clocks & Daily Stats Right (4/3 cols) */}
      <div className="grid grid-cols-12 gap-gutter-lg items-start">
        <section className="col-span-12 xl:col-span-9 rounded-lg border border-outline-variant bg-surface-container p-gutter-lg shadow-sm">
          {loading ? (
            <LoadingSkeleton rows={6} label="Loading calendar schedule..." />
          ) : viewMode === 'month' ? (
            <CalendarMonthGrid
              year={cursorDateObj.getFullYear()}
              monthIndex={cursorDateObj.getMonth()}
              weekStartsOn={weekStartsOn}
              timeFormat={timeFormat}
              todayIso={todayIso}
              selectedDate={selectedDate}
              items={filteredItems}
              onSelectDate={setSelectedDate}
              onCreateAtDate={(iso) => openCreateModal(iso, '09:00', 'event')}
              onClickItem={handleClickUnifiedItem}
            />
          ) : viewMode === 'week' || viewMode === 'day' ? (
            <CalendarWeekDayView
              mode={viewMode}
              cursorDate={cursorDate}
              weekStartsOn={weekStartsOn}
              timeFormat={timeFormat}
              todayIso={todayIso}
              selectedDate={selectedDate}
              now={now}
              items={filteredItems}
              onSelectDate={(iso) => {
                setSelectedDate(iso);
                if (viewMode === 'day') setCursorDate(iso);
              }}
              onCreateAtSlot={(iso, slotTime) =>
                openCreateModal(iso, slotTime ?? '09:00', 'event')
              }
              onClickItem={handleClickUnifiedItem}
            />
          ) : (
            /* Agenda View */
            <div className="flex flex-col gap-3">
              {agendaGroups.length === 0 ? (
                <EmptyState
                  icon="calendar_today"
                  title="No items in the next 30 days"
                  description="Create a calendar event or schedule tasks to populate your upcoming agenda."
                  actionLabel="Create Event"
                  onAction={() => openCreateModal(selectedDate, '09:00', 'event')}
                />
              ) : (
                agendaGroups.map(([dayIso, dayItems]) => {
                  const dayObj = new Date(`${dayIso}T00:00:00`);
                  const isToday = dayIso === todayIso;
                  return (
                    <div
                      key={dayIso}
                      className={`rounded-md border p-3 flex flex-col gap-2 ${
                        isToday
                          ? 'border-tertiary/50 bg-tertiary/5'
                          : 'border-outline-variant bg-surface-container-low'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-headline text-title-md ${
                              isToday ? 'text-tertiary' : 'text-on-surface'
                            }`}
                          >
                            {dayObj.toLocaleDateString('en-GB', {
                              weekday: 'long',
                              day: 'numeric',
                              month: 'short',
                            })}
                          </span>
                          {isToday && (
                            <span className="rounded-full bg-tertiary px-2 py-0.5 font-label text-[10px] font-bold text-on-tertiary">
                              TODAY
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => openCreateModal(dayIso, '09:00', 'event')}
                          className="twh-btn twh-btn-ghost h-7 px-2 text-label-sm"
                        >
                          + Add
                        </button>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        {dayItems.map((item, idx) => {
                          const meta = getKindLabel(item.kind);
                          return (
                            <button
                              key={`${item.id}-${idx}`}
                              type="button"
                              onClick={() => handleClickUnifiedItem(item)}
                              className="flex items-center justify-between gap-3 rounded-md border border-outline-variant bg-surface-container px-3 py-2 text-left hover:border-outline hover:bg-surface-container-high transition-colors"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className="h-2.5 w-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: item.color }}
                                />
                                <div className="min-w-0">
                                  <div
                                    className={`font-body text-body-sm font-medium text-on-surface truncate ${
                                      item.status === 'completed'
                                        ? 'line-through opacity-65'
                                        : ''
                                    }`}
                                  >
                                    {item.title}
                                  </div>
                                  {item.location && (
                                    <div className="font-body text-[11px] text-on-surface-variant truncate">
                                      {item.location}
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {!item.allDay && item.startAt.includes('T') && (
                                  <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                                    {item.startAt.slice(11, 16)}
                                  </span>
                                )}
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-label text-[10px] ${meta.badgeClass}`}
                                >
                                  {meta.label}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </section>

        {/* Right Command Rail: 3D Analog Clock, Digital Clock, Stats & Selected Day */}
        <aside className="col-span-12 xl:col-span-3 flex flex-col gap-gutter-lg">
          {/* Clocks Card */}
          <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-lg shadow-sm flex flex-col gap-4">
            {showClock3D && (
              <div className="py-1">
                <AnalogClock3D now={now} showSeconds size={178} />
              </div>
            )}

            <DigitalClockCard
              now={now}
              timeFormat={timeFormat}
              showSeconds
              onToggleTimeFormat={handleToggleTimeFormat}
            />
          </section>

          {/* Daily Completion Stats Card */}
          <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-lg shadow-sm flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-title-lg text-on-surface">
                Day Summary
              </h2>
              <span className="font-mono text-mono-sm text-tertiary tabular-nums">
                {selectedDate}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-md border border-outline-variant bg-surface-container-low p-2.5">
                <div className="font-mono text-title-lg font-bold text-success tabular-nums">
                  {dailyStats?.completedTasks ?? 0}
                </div>
                <div className="font-label text-[11px] text-on-surface-variant">
                  Done
                </div>
              </div>
              <div className="rounded-md border border-outline-variant bg-surface-container-low p-2.5">
                <div className="font-mono text-title-lg font-bold text-on-surface tabular-nums">
                  {dailyStats?.totalScheduledOrDue ?? 0}
                </div>
                <div className="font-label text-[11px] text-on-surface-variant">
                  Planned
                </div>
              </div>
              <div className="rounded-md border border-outline-variant bg-surface-container-low p-2.5">
                <div className="font-mono text-title-lg font-bold text-secondary tabular-nums">
                  {dailyStats?.focusMinutes ?? 0}m
                </div>
                <div className="font-label text-[11px] text-on-surface-variant">
                  Focus
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between font-mono text-[11px] text-on-surface-variant tabular-nums">
                <span>Completion Rate</span>
                <span className="text-tertiary">{statsCompletionPct}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-surface-container-low overflow-hidden border border-outline-variant/60">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary to-tertiary transition-all duration-300"
                  style={{ width: `${statsCompletionPct}%` }}
                />
              </div>
            </div>
          </section>

          {/* Selected Day Agenda */}
          <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-lg shadow-sm flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-title-lg text-on-surface">
                {selectedDate === todayIso ? "Today's Items" : 'Selected Day'}
              </h2>
              <button
                type="button"
                onClick={() => openCreateModal(selectedDate, '09:00', 'task')}
                className="twh-btn twh-btn-secondary h-7 px-2.5 text-label-sm"
              >
                + Schedule
              </button>
            </div>

            {selectedDayItems.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant py-3 text-center">
                No events, tasks, or milestones on {selectedDate}.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5 max-h-[280px] overflow-y-auto">
                {selectedDayItems.map((item, idx) => {
                  const meta = getKindLabel(item.kind);
                  return (
                    <button
                      key={`${item.id}-side-${idx}`}
                      type="button"
                      onClick={() => handleClickUnifiedItem(item)}
                      className="flex items-start gap-2.5 rounded-md border border-outline-variant bg-surface-container-low p-2.5 text-left hover:border-outline hover:bg-surface-container-high transition-colors"
                    >
                      <span
                        className="material-symbols-outlined text-[17px] mt-0.5 shrink-0"
                        style={{ color: item.color }}
                        aria-hidden="true"
                      >
                        {meta.icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div
                          className={`font-body text-body-sm font-medium text-on-surface truncate ${
                            item.status === 'completed'
                              ? 'line-through opacity-65'
                              : ''
                          }`}
                        >
                          {item.title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] text-on-surface-variant tabular-nums">
                          <span>{meta.label}</span>
                          {!item.allDay && item.startAt.includes('T') && (
                            <span>· {item.startAt.slice(11, 16)}</span>
                          )}
                          {item.location && (
                            <span className="truncate">· {item.location}</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </aside>
      </div>

      <CalendarEventModal
        open={modalOpen}
        initialDate={modalInitialDate}
        initialStartTime={modalInitialTime}
        initialMode={modalMode}
        editingEvent={editingEvent}
        projects={projects}
        onClose={() => {
          setModalOpen(false);
          setEditingEvent(null);
        }}
        onCreateEvent={handleCreateEvent}
        onUpdateEvent={handleUpdateEvent}
        onDeleteEvent={handleDeleteEvent}
        onCreateScheduledTask={handleCreateScheduledTask}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
