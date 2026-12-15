import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CalendarUnifiedItem } from '../../../../shared/calendar';
import type { WidgetStyleConfig } from '../../../../shared/widgets';

interface UpcomingEventsWidgetProps {
  settings: Record<string, unknown>;
  styleConfig: WidgetStyleConfig;
}

function getLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDayMonth(iso: string): { day: string; month: string } {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) {
    return { day: '--', month: '' };
  }
  return {
    day: String(d.getDate()).padStart(2, '0'),
    month: d.toLocaleDateString('en-GB', { month: 'short' }),
  };
}

function getKindLabel(kind: CalendarUnifiedItem['kind']): string {
  switch (kind) {
    case 'event':
      return 'Event';
    case 'scheduled_task':
      return 'Scheduled';
    case 'due_task':
      return 'Deadline';
    case 'milestone':
      return 'Milestone';
  }
}

export function UpcomingEventsWidget({
  settings,
  styleConfig,
}: UpcomingEventsWidgetProps) {
  const [items, setItems] = useState<CalendarUnifiedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const daysAhead =
    typeof settings.daysAhead === 'number' && settings.daysAhead > 0
      ? Math.min(60, Math.floor(settings.daysAhead))
      : 7;

  const loadUpcoming = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) {
      setError('Workspace bridge unavailable.');
      setLoading(false);
      return;
    }

    const start = new Date();
    const end = new Date();
    end.setDate(start.getDate() + daysAhead);

    try {
      const list = await api.listCalendarUnified({
        startAt: getLocalIsoDate(start),
        endAt: `${getLocalIsoDate(end)}T23:59:59`,
      });
      setItems(list);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load upcoming items.');
    } finally {
      setLoading(false);
    }
  }, [daysAhead]);

  useEffect(() => {
    void loadUpcoming();
    const unsub = window.twhDesk?.onEntityChanged((ev) => {
      if (
        ev.domain === 'calendar' ||
        ev.domain === 'tasks' ||
        ev.domain === 'projects' ||
        ev.domain === 'milestones'
      ) {
        void loadUpcoming();
      }
    });
    return () => unsub?.();
  }, [loadUpcoming]);

  const sortedItems = useMemo(() => {
    const today = getLocalIsoDate(new Date());
    return [...items]
      .filter((item) => item.date.slice(0, 10) >= today && item.status !== 'completed')
      .sort((a, b) => a.startAt.localeCompare(b.startAt))
      .slice(0, 8);
  }, [items]);

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between text-[11px] opacity-75">
        <span className="font-label">Next {daysAhead} Days</span>
        <span className="font-mono tabular-nums">{sortedItems.length} items</span>
      </div>

      {error && (
        <div className="rounded border border-error/40 bg-error/15 px-2 py-1 text-[11px] text-error">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex flex-1 items-center justify-center text-[11px] opacity-60">
          Loading schedule...
        </div>
      ) : sortedItems.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1 text-center opacity-65">
          <span className="material-symbols-outlined text-2xl" aria-hidden="true">
            event_available
          </span>
          <span className="text-[11px]">No upcoming events or deadlines</span>
        </div>
      ) : (
        <ul className="flex flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
          {sortedItems.map((item) => {
            const { day, month } = formatDayMonth(item.date);
            const hasTime = !item.allDay && item.startAt.includes('T');
            const timeLabel = hasTime ? item.startAt.slice(11, 16) : getKindLabel(item.kind);
            return (
              <li
                key={item.id}
                className="flex items-center gap-2 rounded-md border border-white/10 bg-black/20 px-2 py-1.5"
              >
                <div
                  className="flex w-9 shrink-0 flex-col items-center justify-center rounded py-0.5 text-center"
                  style={{ backgroundColor: `${styleConfig.accentColor}28` }}
                >
                  <span className="font-mono text-[11px] font-bold leading-tight tabular-nums">
                    {day}
                  </span>
                  <span className="text-[9px] uppercase opacity-75 leading-tight">
                    {month}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-medium">{item.title}</div>
                  <div className="flex items-center gap-1.5 text-[10px] opacity-70">
                    <span
                      className="h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color || styleConfig.accentColor }}
                    />
                    <span className="font-mono tabular-nums">{timeLabel}</span>
                    {item.location && (
                      <span className="truncate opacity-80">· {item.location}</span>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
