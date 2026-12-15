import { useMemo, useState } from 'react';
import type { TaskRecord } from '../../../shared/tasks';
import {
  formatCompactDate,
  formatDurationMinutes,
  getPriorityBadgeClasses,
  getPriorityLabel,
  getStatusBadgeClasses,
  getStatusLabel,
  getTaskCode,
  getTodayIso,
} from './task-utils';

export type CalendarMode = 'day' | 'week' | 'month' | 'agenda';

interface TaskCalendarViewProps {
  tasks: readonly TaskRecord[];
  onOpenDetails: (taskId: string) => void;
  onRescheduleTask: (taskId: string, newScheduledIso: string) => void;
  onCreateOnDate: (scheduledIso: string) => void;
}

const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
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
const MONTH_SHORT = [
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

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function TaskCalendarView({
  tasks,
  onOpenDetails,
  onRescheduleTask,
  onCreateOnDate,
}: TaskCalendarViewProps) {
  const todayIso = getTodayIso();
  const [calMode, setCalMode] = useState<CalendarMode>('month');
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => new Date().getFullYear());
  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>({});
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);

  const curYear = cursorDate.getFullYear();
  const curMonth = cursorDate.getMonth();
  const curMonthShort = MONTH_SHORT[curMonth];

  const monthCells = useMemo(() => {
    const first = new Date(curYear, curMonth, 1);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(curYear, curMonth, 1 - offset);
    const cells: { iso: string; day: number; inMonth: boolean }[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      cells.push({
        iso: toIsoDate(d),
        day: d.getDate(),
        inMonth: d.getMonth() === curMonth,
      });
    }
    return cells;
  }, [curYear, curMonth]);

  const weekDays = useMemo(() => {
    const dayOfWeek = (cursorDate.getDay() + 6) % 7;
    const monday = new Date(cursorDate);
    monday.setDate(cursorDate.getDate() - dayOfWeek);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return {
        iso: toIsoDate(d),
        label: `${WEEKDAY_NAMES[i]} ${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`,
      };
    });
  }, [cursorDate]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, TaskRecord[]>();
    for (const t of tasks) {
      const targetIso = t.scheduledDate ?? t.dueDate;
      if (!targetIso) continue;
      const list = map.get(targetIso) ?? [];
      list.push(t);
      map.set(targetIso, list);
    }
    return map;
  }, [tasks]);

  const shiftPeriod = (dir: -1 | 1) => {
    setCursorDate((prev) => {
      const next = new Date(prev);
      if (calMode === 'day') next.setDate(prev.getDate() + dir);
      else if (calMode === 'week') next.setDate(prev.getDate() + dir * 7);
      else next.setMonth(prev.getMonth() + dir);
      return next;
    });
  };

  const periodTitle = useMemo(() => {
    if (calMode === 'day') {
      return cursorDate.toLocaleDateString('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
    if (calMode === 'week') {
      return `Week of ${weekDays[0].label} – ${weekDays[6].label}`;
    }
    if (calMode === 'agenda') {
      return `Agenda · ${MONTH_NAMES[curMonth]} ${curYear}`;
    }
    return `${MONTH_NAMES[curMonth]} ${curYear}`;
  }, [calMode, cursorDate, curMonth, curYear, weekDays]);

  const selectedIso = toIsoDate(cursorDate);

  return (
    <div
      id="view-calendar"
      className="flex-1 rounded-lg border border-outline-variant bg-surface-container p-gutter-lg flex flex-col gap-gutter-md"
    >
      {/* Calendar Header */}
      <header className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-outline-variant pb-gutter-md">
        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => shiftPeriod(-1)}
            aria-label="Previous period"
            className="twh-btn-icon h-8 w-8"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              chevron_left
            </span>
          </button>
          <button
            type="button"
            onClick={() => setCursorDate(new Date())}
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
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              chevron_right
            </span>
          </button>

          <div className="relative ml-2">
            <button
              type="button"
              onClick={() => {
                setPickerYear(curYear);
                setPickerOpen((p) => !p);
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-transparent px-2.5 py-1 hover:border-outline-variant hover:bg-surface-container-high transition-colors"
            >
              <span
                className="material-symbols-outlined text-lg text-secondary"
                aria-hidden="true"
              >
                calendar_month
              </span>
              <h3 className="font-headline text-title-lg text-on-surface">
                {periodTitle}
              </h3>
              <span
                className="material-symbols-outlined text-base text-on-surface-variant"
                aria-hidden="true"
              >
                expand_more
              </span>
            </button>

            {pickerOpen && (
              <div className="animate-modal-enter absolute left-0 top-full z-50 mt-2 w-72 rounded-lg border border-outline bg-surface-container p-3 shadow-2xl shadow-primary/25 flex flex-col gap-3">
                <div className="flex items-center justify-between border-b border-outline-variant pb-2">
                  <button
                    type="button"
                    onClick={() => setPickerYear((y) => y - 1)}
                    className="twh-btn-icon h-7 w-7"
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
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
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      chevron_right
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {MONTH_SHORT.map((mLabel, mIdx) => {
                    const isActive = pickerYear === curYear && mIdx === curMonth;
                    return (
                      <button
                        key={mLabel}
                        type="button"
                        onClick={() => {
                          setCursorDate(new Date(pickerYear, mIdx, 1));
                          setPickerOpen(false);
                        }}
                        className={`rounded-md border px-2 py-1.5 font-label text-label-sm transition-colors ${
                          isActive
                            ? 'border-primary bg-primary text-on-primary font-semibold'
                            : 'border-outline-variant bg-surface-container-low text-on-surface hover:border-outline hover:bg-surface-container-high'
                        }`}
                      >
                        {mLabel}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between border-t border-outline-variant pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCursorDate(new Date());
                      setPickerOpen(false);
                    }}
                    className="font-label text-label-sm text-secondary hover:underline"
                  >
                    Jump to Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickerOpen(false)}
                    className="twh-btn twh-btn-secondary h-7 px-2.5"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <div
            role="tablist"
            aria-label="Calendar mode"
            className="inline-flex h-8 items-center rounded-lg border border-outline-variant bg-surface-container-low p-0.5 gap-0.5"
          >
            {(['day', 'week', 'month', 'agenda'] as const).map((mode) => {
              const active = calMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCalMode(mode)}
                  className={`rounded-md px-2.5 py-1 font-label text-label-sm capitalize transition-colors ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {mode}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onCreateOnDate(selectedIso)}
            className="twh-btn twh-btn-primary h-8 px-3"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              add
            </span>
            <span>Schedule Task</span>
          </button>
        </div>
      </header>

      {/* MONTH VIEW */}
      {calMode === 'month' && (
        <div className="flex flex-col flex-1">
          <div className="grid grid-cols-7 gap-2 text-center border-b border-outline-variant pb-2 mb-2">
            {WEEKDAY_NAMES.map((w) => (
              <span
                key={w}
                className="font-label text-label-sm text-on-surface-variant"
              >
                {w}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2 flex-1">
            {monthCells.map((cell) => {
              const dayTasks = tasksByDate.get(cell.iso) ?? [];
              const isToday = cell.iso === todayIso;
              const isExpanded = Boolean(expandedDays[cell.iso]);
              const maxShow = isExpanded ? dayTasks.length : 2;

              return (
                <div
                  key={cell.iso}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = e.dataTransfer.getData('text/plain') || draggedTaskId;
                    if (id) onRescheduleTask(id, cell.iso);
                    setDraggedTaskId(null);
                  }}
                  onClick={() => onCreateOnDate(cell.iso)}
                  className={`group rounded-lg border p-2 min-h-[118px] flex flex-col gap-1.5 cursor-pointer transition-colors ${
                    !cell.inMonth
                      ? 'border-outline-variant/40 bg-surface-container-low/30 opacity-50'
                      : isToday
                      ? 'border-primary bg-primary/10'
                      : 'border-outline-variant bg-surface-container-low hover:border-secondary/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`font-mono text-mono-sm tabular-nums ${
                          isToday
                            ? 'text-secondary font-bold'
                            : 'text-on-surface-variant'
                        }`}
                      >
                        {cell.day} {cell.inMonth ? curMonthShort : ''}
                      </span>
                      {isToday && (
                        <span className="rounded-full bg-tertiary/20 px-1.5 py-0.5 font-label text-label-sm text-tertiary">
                          Today
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCreateOnDate(cell.iso);
                      }}
                      title={`Add task on ${cell.iso}`}
                      className="opacity-0 group-hover:opacity-100 inline-flex h-5 w-5 items-center justify-center rounded border border-outline-variant bg-surface-container text-on-surface-variant hover:border-secondary hover:text-secondary transition-opacity"
                    >
                      <span className="material-symbols-outlined text-xs" aria-hidden="true">
                        add
                      </span>
                    </button>
                  </div>

                  {dayTasks.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center rounded border border-dashed border-transparent group-hover:border-outline-variant/70 transition-colors">
                      <span className="opacity-0 group-hover:opacity-100 inline-flex items-center gap-1 font-label text-label-sm text-on-surface-variant transition-opacity">
                        <span
                          className="material-symbols-outlined text-xs text-secondary"
                          aria-hidden="true"
                        >
                          add_circle
                        </span>
                        Add task
                      </span>
                    </div>
                  ) : (
                    <>
                      {dayTasks.slice(0, maxShow).map((t) => {
                        const isDone = t.status === 'completed';
                        const dueDiff =
                          t.dueDate && t.dueDate !== cell.iso
                            ? ` · Due ${formatCompactDate(t.dueDate)}`
                            : '';
                        return (
                          <button
                            key={t.id}
                            type="button"
                            draggable
                            onDragStart={(e) => {
                              setDraggedTaskId(t.id);
                              e.dataTransfer.setData('text/plain', t.id);
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenDetails(t.id);
                            }}
                            className={`w-full text-left rounded-md border px-2 py-1 flex flex-col gap-0.5 transition-all hover:opacity-95 ${
                              isDone
                                ? 'status-done opacity-80'
                                : getPriorityBadgeClasses(t.priority)
                            }`}
                          >
                            <span
                              className={`font-label text-label-sm leading-tight truncate ${
                                isDone ? 'line-through' : ''
                              }`}
                            >
                              {t.title}
                            </span>
                            <span className="font-mono text-mono-sm opacity-80 truncate">
                              {formatDurationMinutes(t.estimatedMinutes)}
                              {dueDiff}
                            </span>
                          </button>
                        );
                      })}
                      {dayTasks.length > 2 && !isExpanded && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedDays((p) => ({ ...p, [cell.iso]: true }));
                          }}
                          className="mt-auto text-left font-label text-label-sm text-secondary hover:underline"
                        >
                          +{dayTasks.length - 2} more
                        </button>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* WEEK VIEW */}
      {calMode === 'week' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-2 flex-1">
          {weekDays.map((wd) => {
            const dayTasks = tasksByDate.get(wd.iso) ?? [];
            const isT = wd.iso === todayIso;
            return (
              <div
                key={wd.iso}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData('text/plain') || draggedTaskId;
                  if (id) onRescheduleTask(id, wd.iso);
                  setDraggedTaskId(null);
                }}
                className={`rounded-lg border p-2.5 flex flex-col gap-2 min-h-[280px] ${
                  isT
                    ? 'border-primary bg-primary/10'
                    : 'border-outline-variant bg-surface-container-low'
                }`}
              >
                <div className="flex items-center justify-between border-b border-outline-variant pb-1.5">
                  <span
                    className={`font-label text-label-sm ${
                      isT ? 'text-secondary font-bold' : 'text-on-surface-variant'
                    }`}
                  >
                    {wd.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => onCreateOnDate(wd.iso)}
                    className="text-on-surface-variant hover:text-secondary"
                  >
                    <span className="material-symbols-outlined text-sm" aria-hidden="true">
                      add
                    </span>
                  </button>
                </div>

                <div className="flex flex-col gap-1.5">
                  {dayTasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        setDraggedTaskId(t.id);
                        e.dataTransfer.setData('text/plain', t.id);
                      }}
                      onClick={() => onOpenDetails(t.id)}
                      className={`w-full text-left rounded-md border p-2 flex flex-col gap-0.5 ${
                        t.status === 'completed'
                          ? 'status-done line-through opacity-80'
                          : getPriorityBadgeClasses(t.priority)
                      }`}
                    >
                      <span className="font-label text-label-sm truncate">
                        {t.title}
                      </span>
                      <span className="font-mono text-mono-sm opacity-80">
                        {formatDurationMinutes(t.estimatedMinutes)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* DAY VIEW */}
      {calMode === 'day' && (() => {
        const scheduledToday = tasksByDate.get(selectedIso) ?? [];
        const unscheduled = tasks.filter(
          (t) => !t.scheduledDate && !t.dueDate && t.status !== 'completed'
        );
        return (
          <div className="grid grid-cols-12 gap-gutter-lg flex-1">
            <div className="col-span-12 lg:col-span-8 rounded-lg border border-outline-variant bg-surface-container-low p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between border-b border-outline-variant pb-2">
                <span className="font-title text-title-md text-on-surface">
                  Scheduled for {formatCompactDate(selectedIso)}
                </span>
                <button
                  type="button"
                  onClick={() => onCreateOnDate(selectedIso)}
                  className="twh-btn twh-btn-secondary h-7 px-2.5"
                >
                  + Add Task
                </button>
              </div>
              {scheduledToday.length === 0 ? (
                <div className="py-12 text-center font-body text-body-sm text-on-surface-variant">
                  No tasks scheduled on this date. Schedule one from the right panel.
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {scheduledToday.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onOpenDetails(t.id)}
                      className={`w-full text-left rounded-md border px-3 py-2.5 flex items-center justify-between gap-3 ${
                        t.status === 'completed'
                          ? 'status-done line-through'
                          : getPriorityBadgeClasses(t.priority)
                      }`}
                    >
                      <div>
                        <div className="font-title text-title-md">
                          {getTaskCode(t)} · {t.title}
                        </div>
                        <div className="font-mono text-mono-sm opacity-80">
                          {t.category || 'Workspace'} ·{' '}
                          {formatDurationMinutes(t.estimatedMinutes)}
                        </div>
                      </div>
                      <span
                        className={`rounded-full border px-2 py-0.5 font-label text-label-sm ${getStatusBadgeClasses(
                          t.status
                        )}`}
                      >
                        {getStatusLabel(t.status)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <aside className="col-span-12 lg:col-span-4 rounded-lg border border-outline-variant bg-surface-container-low p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between border-b border-outline-variant pb-2">
                <span className="font-title text-title-md text-on-surface">
                  Unscheduled Tasks
                </span>
                <span className="rounded-full bg-surface-container-high px-2 py-0.5 font-mono text-mono-sm text-on-surface-variant">
                  {unscheduled.length}
                </span>
              </div>
              {unscheduled.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">
                  All active tasks have dates assigned.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {unscheduled.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-md border border-outline-variant bg-surface-container p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-title text-title-md text-on-surface truncate">
                          {t.title}
                        </div>
                        <div className="font-mono text-mono-sm text-on-surface-variant">
                          {getPriorityLabel(t.priority)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRescheduleTask(t.id, selectedIso)}
                        className="twh-btn twh-btn-secondary h-7 px-2 text-tertiary shrink-0"
                      >
                        Schedule
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </aside>
          </div>
        );
      })()}

      {/* AGENDA VIEW */}
      {calMode === 'agenda' && (() => {
        const grouped = new Map<string, TaskRecord[]>();
        for (const t of tasks) {
          const dIso = t.scheduledDate ?? t.dueDate;
          const label = dIso ? formatCompactDate(dIso) : 'Unscheduled';
          const list = grouped.get(label) ?? [];
          list.push(t);
          grouped.set(label, list);
        }
        return (
          <div className="flex flex-col gap-gutter-md">
            {Array.from(grouped.entries()).map(([label, list]) => (
              <div
                key={label}
                className="rounded-lg border border-outline-variant bg-surface-container-low overflow-hidden"
              >
                <div className="border-b border-outline-variant bg-surface-container px-4 py-2 flex items-center justify-between">
                  <span className="font-title text-title-md text-secondary">
                    {label}
                  </span>
                  <span className="font-mono text-mono-sm text-on-surface-variant">
                    {list.length} {list.length === 1 ? 'task' : 'tasks'}
                  </span>
                </div>
                <ul className="divide-y divide-outline-variant">
                  {list.map((t) => (
                    <li
                      key={t.id}
                      onClick={() => onOpenDetails(t.id)}
                      className="flex items-center justify-between gap-4 px-4 py-2.5 cursor-pointer hover:bg-surface-container-high/50"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono text-mono-sm text-secondary shrink-0">
                          {getTaskCode(t)}
                        </span>
                        <span
                          className={`font-title text-title-md truncate ${
                            t.status === 'completed'
                              ? 'line-through text-on-surface-variant'
                              : 'text-on-surface'
                          }`}
                        >
                          {t.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`rounded-full border px-2 py-0.5 font-label text-label-sm ${getStatusBadgeClasses(
                            t.status
                          )}`}
                        >
                          {getStatusLabel(t.status)}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 font-label text-label-sm ${getPriorityBadgeClasses(
                            t.priority
                          )}`}
                        >
                          {getPriorityLabel(t.priority)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        );
      })()}
    </div>
  );
}
