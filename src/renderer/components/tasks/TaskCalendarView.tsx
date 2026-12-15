import { useMemo, useState } from 'react';
import type { TaskRecord } from '../../../shared/tasks';
import { getTodayIso } from './task-utils';

interface TaskCalendarViewProps {
  tasks: readonly TaskRecord[];
  onOpenDetails: (taskId: string) => void;
}

interface CalendarCell {
  iso: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

function buildMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstDay = new Date(year, monthIndex, 1);
  const startWeekday = (firstDay.getDay() + 6) % 7; // Monday-first
  const gridStart = new Date(year, monthIndex, 1 - startWeekday);
  const cells: CalendarCell[] = [];

  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    cells.push({
      iso: `${y}-${m}-${day}`,
      dayNumber: d.getDate(),
      inCurrentMonth: d.getMonth() === monthIndex,
    });
  }
  return cells;
}

export function TaskCalendarView({ tasks, onOpenDetails }: TaskCalendarViewProps) {
  const todayIso = getTodayIso();
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const cells = useMemo(
    () => buildMonthGrid(cursor.year, cursor.month),
    [cursor.year, cursor.month]
  );

  const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleDateString(
    'en-GB',
    { month: 'long', year: 'numeric' }
  );

  const entriesByDay = useMemo(() => {
    const map = new Map<
      string,
      { id: string; title: string; kind: 'scheduled' | 'due' }[]
    >();
    for (const task of tasks) {
      if (task.scheduledDate) {
        const list = map.get(task.scheduledDate) ?? [];
        list.push({ id: task.id, title: task.title, kind: 'scheduled' });
        map.set(task.scheduledDate, list);
      }
      if (task.dueDate) {
        const list = map.get(task.dueDate) ?? [];
        list.push({ id: task.id, title: task.title, kind: 'due' });
        map.set(task.dueDate, list);
      }
    }
    return map;
  }, [tasks]);

  const shiftMonth = (delta: number) => {
    setCursor((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  return (
    <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-lg flex flex-col gap-gutter-md">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-gutter-sm">
          <h3 className="font-headline text-headline-md text-on-surface">
            {monthLabel}
          </h3>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-outline-variant bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                chevron_left
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setCursor({ year: now.getFullYear(), month: now.getMonth() });
              }}
              className="inline-flex h-8 items-center rounded border border-outline-variant bg-surface-container-low px-2.5 font-label text-label-sm text-on-surface hover:bg-surface-container-high"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-outline-variant bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                chevron_right
              </span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3 font-label text-label-sm">
          <span className="inline-flex items-center gap-1.5 text-secondary">
            <span className="h-2 w-2 rounded-full bg-secondary" />
            Scheduled
          </span>
          <span className="inline-flex items-center gap-1.5 text-tertiary">
            <span className="h-2 w-2 rounded-full bg-tertiary" />
            Due Deadline
          </span>
        </div>
      </header>

      <div className="grid grid-cols-7 gap-1 text-center font-label text-label-sm text-on-surface-variant">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {cells.map((cell) => {
          const items = entriesByDay.get(cell.iso) ?? [];
          const isToday = cell.iso === todayIso;
          return (
            <div
              key={cell.iso}
              className={`min-h-[96px] rounded-md border p-1.5 flex flex-col gap-1 ${
                isToday
                  ? 'border-primary bg-primary-container/25'
                  : cell.inCurrentMonth
                  ? 'border-outline-variant bg-surface-container-low'
                  : 'border-outline-variant/50 bg-surface-container-low/40 opacity-55'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`font-mono text-mono-sm tabular-nums ${
                    isToday ? 'text-secondary font-bold' : 'text-on-surface-variant'
                  }`}
                >
                  {cell.dayNumber}
                </span>
              </div>

              <div className="flex flex-col gap-1 overflow-y-auto max-h-[70px]">
                {items.map((item, idx) => (
                  <button
                    key={`${item.id}-${item.kind}-${idx}`}
                    type="button"
                    onClick={() => onOpenDetails(item.id)}
                    title={`${item.kind === 'due' ? 'Due' : 'Scheduled'}: ${item.title}`}
                    className={`truncate rounded px-1.5 py-0.5 text-left font-label text-[11px] ${
                      item.kind === 'due'
                        ? 'bg-tertiary/15 text-tertiary border border-tertiary/30'
                        : 'bg-primary-container text-on-primary-container border border-primary/30'
                    }`}
                  >
                    {item.kind === 'due' ? '⚑ ' : ''}
                    {item.title}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
