import { useEffect, useMemo, useRef } from 'react';
import type { CalendarUnifiedItem } from '../../../shared/calendar';

interface CalendarWeekDayViewProps {
  mode: 'week' | 'day';
  cursorDate: string;
  weekStartsOn: 'monday' | 'sunday';
  timeFormat: '12h' | '24h';
  todayIso: string;
  selectedDate: string;
  now: Date;
  items: readonly CalendarUnifiedItem[];
  onSelectDate: (isoDate: string) => void;
  onCreateAtSlot: (isoDate: string, startTime?: string) => void;
  onClickItem: (item: CalendarUnifiedItem) => void;
}

const HOUR_HEIGHT = 48;
const HOURS = Array.from({ length: 24 }, (_, i) => i);

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getWeekDays(
  cursorDate: string,
  weekStartsOn: 'monday' | 'sunday'
): Date[] {
  const base = new Date(`${cursorDate.slice(0, 10)}T00:00:00`);
  const valid = Number.isNaN(base.getTime()) ? new Date() : base;
  const rawDay = valid.getDay();
  const diff = weekStartsOn === 'monday' ? (rawDay + 6) % 7 : rawDay;
  const start = new Date(valid);
  start.setDate(valid.getDate() - diff);

  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

function formatHourLabel(hour: number, timeFormat: '12h' | '24h'): string {
  if (timeFormat === '24h') {
    return `${String(hour).padStart(2, '0')}:00`;
  }
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12} ${suffix}`;
}

function parseMinutesOnDay(
  iso: string,
  dayIso: string,
  isEnd: boolean
): number {
  const itemDay = iso.slice(0, 10);
  if (itemDay < dayIso) return 0;
  if (itemDay > dayIso) return 24 * 60;
  if (iso.length > 10 && iso[10] === 'T') {
    const hh = Number(iso.slice(11, 13));
    const mm = Number(iso.slice(14, 16));
    if (Number.isFinite(hh) && Number.isFinite(mm)) {
      return Math.min(24 * 60, Math.max(0, hh * 60 + mm));
    }
  }
  return isEnd ? 24 * 60 : 0;
}

interface PositionedTimedEvent {
  item: CalendarUnifiedItem;
  topPx: number;
  heightPx: number;
  colIndex: number;
  colCount: number;
}

function layoutDayTimedEvents(
  events: readonly CalendarUnifiedItem[],
  dayIso: string
): PositionedTimedEvent[] {
  const spans = events
    .map((item) => {
      const startMin = parseMinutesOnDay(item.startAt, dayIso, false);
      const rawEndMin = parseMinutesOnDay(item.endAt, dayIso, true);
      const endMin = Math.max(startMin + 30, rawEndMin);
      return { item, startMin, endMin };
    })
    .sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);

  const placed: PositionedTimedEvent[] = [];
  let cluster: { item: CalendarUnifiedItem; startMin: number; endMin: number; col: number }[] = [];
  let clusterEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const totalCols = Math.max(...cluster.map((c) => c.col)) + 1;
    for (const c of cluster) {
      placed.push({
        item: c.item,
        topPx: (c.startMin / 60) * HOUR_HEIGHT,
        heightPx: Math.max(22, ((c.endMin - c.startMin) / 60) * HOUR_HEIGHT),
        colIndex: c.col,
        colCount: totalCols,
      });
    }
    cluster = [];
    clusterEnd = -1;
  };

  const colEndTimes: number[] = [];
  for (const span of spans) {
    if (span.startMin >= clusterEnd && cluster.length > 0) {
      flushCluster();
      colEndTimes.length = 0;
    }

    let col = colEndTimes.findIndex((end) => end <= span.startMin);
    if (col === -1) {
      col = colEndTimes.length;
      colEndTimes.push(span.endMin);
    } else {
      colEndTimes[col] = span.endMin;
    }

    cluster.push({ ...span, col });
    clusterEnd = Math.max(clusterEnd, span.endMin);
  }
  flushCluster();

  return placed;
}

function getAllDayChipStyle(item: CalendarUnifiedItem, dayIso: string, todayIso: string) {
  const isCompleted = item.status === 'completed';
  switch (item.kind) {
    case 'event':
      return {
        icon: 'event',
        className: 'border text-on-surface',
        style: {
          borderColor: `${item.color}66`,
          backgroundColor: `${item.color}26`,
        },
      };
    case 'scheduled_task':
      return {
        icon: isCompleted ? 'check_circle' : 'schedule',
        className: isCompleted
          ? 'border border-success/35 bg-success/10 text-success/85 line-through'
          : 'border border-primary/35 bg-primary-container/80 text-on-primary-container',
      };
    case 'due_task': {
      const overdue = !isCompleted && dayIso < todayIso;
      return {
        icon: 'flag',
        className: isCompleted
          ? 'border border-success/35 bg-success/10 text-success/85 line-through'
          : overdue
          ? 'border border-error/45 bg-error/15 text-error'
          : 'border border-tertiary/40 bg-tertiary/15 text-tertiary',
      };
    }
    case 'milestone':
      return {
        icon: isCompleted ? 'verified' : 'diamond',
        className: isCompleted
          ? 'border border-success/40 bg-success/15 text-success'
          : 'border border-warning/45 bg-warning/15 text-warning',
      };
  }
}

export function CalendarWeekDayView({
  mode,
  cursorDate,
  weekStartsOn,
  timeFormat,
  todayIso,
  selectedDate,
  now,
  items,
  onSelectDate,
  onCreateAtSlot,
  onClickItem,
}: CalendarWeekDayViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 7 * HOUR_HEIGHT;
    }
  }, [mode]);

  const days = useMemo(() => {
    if (mode === 'day') {
      const d = new Date(`${cursorDate.slice(0, 10)}T00:00:00`);
      return [Number.isNaN(d.getTime()) ? new Date() : d];
    }
    return getWeekDays(cursorDate, weekStartsOn);
  }, [cursorDate, mode, weekStartsOn]);

  const dayColumns = useMemo(() => {
    return days.map((d) => {
      const iso = toIsoDate(d);
      const allDayItems: CalendarUnifiedItem[] = [];
      const timedEvents: CalendarUnifiedItem[] = [];

      for (const item of items) {
        const startDay = item.startAt.slice(0, 10);
        const endDay = item.endAt.slice(0, 10) || startDay;
        if (iso < startDay || iso > endDay) continue;

        if (item.kind === 'event' && !item.allDay && item.startAt.includes('T')) {
          timedEvents.push(item);
        } else {
          allDayItems.push(item);
        }
      }

      return {
        date: d,
        iso,
        allDayItems,
        positionedEvents: layoutDayTimedEvents(timedEvents, iso),
      };
    });
  }, [days, items]);

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowTopPx = (nowMinutes / 60) * HOUR_HEIGHT;

  return (
    <div className="flex flex-col rounded-md border border-outline-variant bg-surface-container-low overflow-hidden">
      {/* Column headers + All-day / Tasks / Milestones strip */}
      <div
        className="grid border-b border-outline-variant bg-surface-container"
        style={{
          gridTemplateColumns: `64px repeat(${dayColumns.length}, minmax(0, 1fr))`,
        }}
      >
        <div className="border-r border-outline-variant px-2 py-2.5 flex items-end justify-end">
          <span className="font-mono text-[10px] text-on-surface-variant uppercase">
            All Day
          </span>
        </div>

        {dayColumns.map((col) => {
          const isToday = col.iso === todayIso;
          const isSelected = col.iso === selectedDate;
          const weekday = col.date.toLocaleDateString('en-GB', {
            weekday: mode === 'day' ? 'long' : 'short',
          });
          const dayNum = col.date.getDate();
          const monthShort = col.date.toLocaleDateString('en-GB', {
            month: 'short',
          });

          return (
            <div
              key={col.iso}
              className={`border-r last:border-r-0 border-outline-variant p-2 flex flex-col gap-1.5 ${
                isSelected ? 'bg-primary-container/15' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => onSelectDate(col.iso)}
                  className="flex items-center gap-1.5 text-left hover:opacity-85"
                >
                  <span
                    className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-full px-1.5 font-mono text-mono-sm tabular-nums ${
                      isToday
                        ? 'bg-tertiary text-on-tertiary font-bold'
                        : isSelected
                        ? 'bg-primary text-on-primary font-semibold'
                        : 'bg-surface-container-high text-on-surface'
                    }`}
                  >
                    {dayNum}
                  </span>
                  <span className="font-label text-label-sm text-on-surface-variant">
                    {weekday}
                    {mode === 'day' ? `, ${monthShort}` : ''}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onSelectDate(col.iso);
                    onCreateAtSlot(col.iso, '09:00');
                  }}
                  title={`Add item on ${col.iso}`}
                  aria-label={`Add item on ${col.iso}`}
                  className="inline-flex h-5 w-5 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    add
                  </span>
                </button>
              </div>

              {col.allDayItems.length > 0 && (
                <div className="flex flex-col gap-1 max-h-24 overflow-y-auto">
                  {col.allDayItems.map((item, idx) => {
                    const chip = getAllDayChipStyle(item, col.iso, todayIso);
                    return (
                      <button
                        key={`${item.id}-${col.iso}-${idx}`}
                        type="button"
                        onClick={() => onClickItem(item)}
                        style={chip.style}
                        className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-left font-label text-[11px] truncate ${chip.className}`}
                      >
                        <span
                          className="material-symbols-outlined text-[12px] shrink-0"
                          style={
                            item.kind === 'event' ? { color: item.color } : undefined
                          }
                          aria-hidden="true"
                        >
                          {chip.icon}
                        </span>
                        <span className="truncate">{item.title}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Scrollable hourly timeline */}
      <div
        ref={scrollRef}
        className="relative max-h-[540px] overflow-y-auto"
      >
        <div
          className="grid relative"
          style={{
            gridTemplateColumns: `64px repeat(${dayColumns.length}, minmax(0, 1fr))`,
            height: `${24 * HOUR_HEIGHT}px`,
          }}
        >
          {/* Time axis column */}
          <div className="border-r border-outline-variant bg-surface-container/60 select-none">
            {HOURS.map((hour) => (
              <div
                key={hour}
                style={{ height: `${HOUR_HEIGHT}px` }}
                className="pr-2 pt-1 text-right font-mono text-[10px] text-on-surface-variant tabular-nums border-b border-outline-variant/40"
              >
                {formatHourLabel(hour, timeFormat)}
              </div>
            ))}
          </div>

          {/* Day timeline columns */}
          {dayColumns.map((col) => {
            const isToday = col.iso === todayIso;
            return (
              <div
                key={col.iso}
                className={`relative border-r last:border-r-0 border-outline-variant ${
                  col.iso === selectedDate ? 'bg-primary-container/5' : ''
                }`}
              >
                {HOURS.map((hour) => {
                  const slotTime = `${String(hour).padStart(2, '0')}:00`;
                  return (
                    <button
                      key={hour}
                      type="button"
                      onClick={() => {
                        onSelectDate(col.iso);
                        onCreateAtSlot(col.iso, slotTime);
                      }}
                      aria-label={`Schedule at ${col.iso} ${slotTime}`}
                      style={{ height: `${HOUR_HEIGHT}px` }}
                      className="block w-full border-b border-outline-variant/40 text-left hover:bg-surface-container-high/40 transition-colors"
                    />
                  );
                })}

                {/* Current time indicator */}
                {isToday && (
                  <div
                    className="pointer-events-none absolute left-0 right-0 z-20 flex items-center"
                    style={{ top: `${nowTopPx}px` }}
                  >
                    <span className="h-2.5 w-2.5 -ml-1 rounded-full bg-tertiary shadow-sm" />
                    <div className="h-[2px] flex-1 bg-tertiary/85" />
                  </div>
                )}

                {/* Timed events */}
                {col.positionedEvents.map((ev) => {
                  const widthPct = 100 / ev.colCount;
                  const leftPct = ev.colIndex * widthPct;
                  return (
                    <button
                      key={`${ev.item.id}-${col.iso}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onClickItem(ev.item);
                      }}
                      style={{
                        top: `${ev.topPx + 1}px`,
                        height: `${ev.heightPx - 2}px`,
                        left: `calc(${leftPct}% + 2px)`,
                        width: `calc(${widthPct}% - 4px)`,
                        borderColor: ev.item.color,
                        backgroundColor: `${ev.item.color}26`,
                      }}
                      className="absolute z-10 rounded-md border-l-4 border px-2 py-1 text-left overflow-hidden shadow-sm hover:brightness-110 transition-all"
                    >
                      <div className="font-label text-[11px] font-semibold text-on-surface truncate">
                        {ev.item.title}
                      </div>
                      <div className="font-mono text-[10px] text-on-surface-variant truncate tabular-nums">
                        {ev.item.startAt.slice(11, 16)}–{ev.item.endAt.slice(11, 16)}
                        {ev.item.location ? ` · ${ev.item.location}` : ''}
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
