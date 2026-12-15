import { useCallback, useEffect, useMemo, useState } from 'react';
import type { WidgetStyleConfig } from '../../../../shared/widgets';

interface MiniCalendarWidgetProps {
  settings: Record<string, unknown>;
  styleConfig: WidgetStyleConfig;
}

const WEEKDAYS_MON = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;
const WEEKDAYS_SUN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function MiniCalendarWidget({
  settings,
  styleConfig,
}: MiniCalendarWidgetProps) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [markedDates, setMarkedDates] = useState<Set<string>>(() => new Set());
  const weekStartsSunday = settings.weekStartsOn === 'sunday';

  const loadMarkers = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) return;
    const marks = new Set<string>();
    try {
      const tasks = await api.listTasks();
      for (const task of tasks) {
        if (task.status === 'completed') continue;
        if (task.dueDate) marks.add(task.dueDate.slice(0, 10));
        if (task.scheduledDate) marks.add(task.scheduledDate.slice(0, 10));
      }
    } catch {
      // ignore if tasks IPC unavailable
    }
    try {
      const events = await api.listCalendarEvents();
      for (const ev of events) {
        marks.add(ev.startAt.slice(0, 10));
      }
    } catch {
      // ignore if calendar IPC unavailable
    }
    setMarkedDates(marks);
  }, []);

  useEffect(() => {
    void loadMarkers();
    const unsub = window.twhDesk?.onEntityChanged((ev) => {
      if (ev.domain === 'tasks' || ev.domain === 'calendar') {
        void loadMarkers();
      }
    });
    return () => unsub?.();
  }, [loadMarkers]);

  const todayIso = toIsoDate(new Date());

  const cells = useMemo(() => {
    const firstDay = new Date(cursor.year, cursor.month, 1);
    const dayOfWeek = firstDay.getDay();
    const offset = weekStartsSunday ? dayOfWeek : (dayOfWeek + 6) % 7;
    const gridStart = new Date(cursor.year, cursor.month, 1 - offset);
    const items: { iso: string; day: number; inMonth: boolean }[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      items.push({
        iso: toIsoDate(d),
        day: d.getDate(),
        inMonth: d.getMonth() === cursor.month,
      });
    }
    return items;
  }, [cursor.month, cursor.year, weekStartsSunday]);

  const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleDateString(
    'en-GB',
    { month: 'long', year: 'numeric' }
  );

  const shiftMonth = (delta: number) => {
    setCursor((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const weekdays = weekStartsSunday ? WEEKDAYS_SUN : WEEKDAYS_MON;

  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <div className="flex items-center justify-between gap-1">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => shiftMonth(-1)}
          className="inline-flex h-6 w-6 items-center justify-center rounded border border-white/10 bg-white/5 hover:bg-white/15"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            chevron_left
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            const now = new Date();
            setCursor({ year: now.getFullYear(), month: now.getMonth() });
          }}
          className="font-headline text-[13px] font-bold hover:underline"
          title="Jump to Today"
        >
          {monthLabel}
        </button>

        <button
          type="button"
          aria-label="Next month"
          onClick={() => shiftMonth(1)}
          className="inline-flex h-6 w-6 items-center justify-center rounded border border-white/10 bg-white/5 hover:bg-white/15"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            chevron_right
          </span>
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center font-label text-[10px] opacity-60">
        {weekdays.map((wd, i) => (
          <span key={i}>{wd}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 flex-1">
        {cells.map((cell) => {
          const isToday = cell.iso === todayIso;
          const hasMarker = markedDates.has(cell.iso);
          return (
            <div
              key={cell.iso}
              className={`relative flex flex-col items-center justify-center rounded-md font-mono text-[11px] tabular-nums ${
                isToday
                  ? 'font-bold text-white'
                  : cell.inMonth
                  ? 'opacity-90'
                  : 'opacity-30'
              }`}
              style={
                isToday
                  ? {
                      backgroundColor: styleConfig.accentColor,
                    }
                  : undefined
              }
            >
              <span>{cell.day}</span>
              {hasMarker && (
                <span
                  className="h-1 w-1 rounded-full mt-0.5"
                  style={{
                    backgroundColor: isToday ? '#FFFFFF' : '#36C5F0',
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
