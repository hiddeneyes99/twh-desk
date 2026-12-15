import { useMemo } from 'react';
import type { CalendarUnifiedItem } from '../../../shared/calendar';

interface CalendarMonthGridProps {
  year: number;
  monthIndex: number;
  weekStartsOn: 'monday' | 'sunday';
  timeFormat: '12h' | '24h';
  todayIso: string;
  selectedDate: string;
  items: readonly CalendarUnifiedItem[];
  onSelectDate: (isoDate: string) => void;
  onCreateAtDate: (isoDate: string) => void;
  onClickItem: (item: CalendarUnifiedItem) => void;
}

interface MonthCell {
  iso: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildMonthCells(
  year: number,
  monthIndex: number,
  weekStartsOn: 'monday' | 'sunday'
): MonthCell[] {
  const firstDay = new Date(year, monthIndex, 1);
  const rawDay = firstDay.getDay(); // 0=Sun..6=Sat
  const offset = weekStartsOn === 'monday' ? (rawDay + 6) % 7 : rawDay;
  const gridStart = new Date(year, monthIndex, 1 - offset);

  const cells: MonthCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    cells.push({
      iso: toIsoDate(d),
      dayNumber: d.getDate(),
      inCurrentMonth: d.getMonth() === monthIndex,
    });
  }
  return cells;
}

function formatCompactTime(
  iso: string,
  timeFormat: '12h' | '24h'
): string | null {
  if (iso.length <= 10 || iso[10] !== 'T') return null;
  const hh = Number(iso.slice(11, 13));
  const mm = iso.slice(14, 16);
  if (!Number.isFinite(hh)) return null;
  if (timeFormat === '24h') {
    return `${String(hh).padStart(2, '0')}:${mm}`;
  }
  const suffix = hh >= 12 ? 'p' : 'a';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return mm === '00' ? `${h12}${suffix}` : `${h12}:${mm}${suffix}`;
}

function getKindMeta(
  item: CalendarUnifiedItem,
  cellIso: string,
  todayIso: string
): {
  icon: string;
  badgeText: string;
  className: string;
  style?: React.CSSProperties;
} {
  const isCompleted = item.status === 'completed';

  switch (item.kind) {
    case 'event':
      return {
        icon: 'event',
        badgeText: 'Event',
        className: 'border text-on-surface hover:brightness-110',
        style: {
          borderColor: `${item.color}66`,
          backgroundColor: `${item.color}24`,
        },
      };
    case 'scheduled_task':
      return {
        icon: isCompleted ? 'check_circle' : 'schedule',
        badgeText: 'Scheduled',
        className: isCompleted
          ? 'border border-success/35 bg-success/10 text-success/85 line-through'
          : 'border border-primary/35 bg-primary-container/75 text-on-primary-container hover:border-secondary/60',
      };
    case 'due_task': {
      const isOverdue = !isCompleted && cellIso < todayIso;
      return {
        icon: 'flag',
        badgeText: 'Due',
        className: isCompleted
          ? 'border border-success/35 bg-success/10 text-success/85 line-through'
          : isOverdue
          ? 'border border-error/45 bg-error/15 text-error hover:bg-error/25'
          : 'border border-tertiary/40 bg-tertiary/15 text-tertiary hover:bg-tertiary/25',
      };
    }
    case 'milestone':
      return {
        icon: isCompleted ? 'verified' : 'diamond',
        badgeText: 'Milestone',
        className: isCompleted
          ? 'border border-success/40 bg-success/15 text-success'
          : 'border border-warning/45 bg-warning/15 text-warning hover:bg-warning/25',
      };
  }
}

export function CalendarMonthGrid({
  year,
  monthIndex,
  weekStartsOn,
  timeFormat,
  todayIso,
  selectedDate,
  items,
  onSelectDate,
  onCreateAtDate,
  onClickItem,
}: CalendarMonthGridProps) {
  const cells = useMemo(
    () => buildMonthCells(year, monthIndex, weekStartsOn),
    [year, monthIndex, weekStartsOn]
  );

  const weekdayLabels =
    weekStartsOn === 'monday'
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const itemsByDay = useMemo(() => {
    const map = new Map<string, CalendarUnifiedItem[]>();
    for (const cell of cells) {
      map.set(cell.iso, []);
    }
    for (const item of items) {
      const startDay = item.startAt.slice(0, 10);
      const endDay = item.endAt.slice(0, 10) || startDay;
      for (const cell of cells) {
        if (cell.iso >= startDay && cell.iso <= endDay) {
          map.get(cell.iso)?.push(item);
        }
      }
    }
    return map;
  }, [cells, items]);

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-7 gap-1.5 text-center font-label text-label-sm text-on-surface-variant">
        {weekdayLabels.map((label) => (
          <div key={label} className="py-1 uppercase tracking-wider">
            {label}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {cells.map((cell) => {
          const dayItems = itemsByDay.get(cell.iso) ?? [];
          const isToday = cell.iso === todayIso;
          const isSelected = cell.iso === selectedDate;
          const visibleItems = dayItems.slice(0, 3);
          const hiddenCount = Math.max(0, dayItems.length - visibleItems.length);

          return (
            <div
              key={cell.iso}
              role="button"
              tabIndex={0}
              aria-label={`${cell.iso}, ${dayItems.length} items`}
              aria-pressed={isSelected}
              onClick={() => onSelectDate(cell.iso)}
              onDoubleClick={() => onCreateAtDate(cell.iso)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectDate(cell.iso);
                }
              }}
              className={`group min-h-[112px] rounded-md border p-1.5 flex flex-col gap-1 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
                isSelected
                  ? 'border-primary bg-primary-container/25 ring-1 ring-primary/50'
                  : isToday
                  ? 'border-tertiary/60 bg-tertiary/10'
                  : cell.inCurrentMonth
                  ? 'border-outline-variant bg-surface-container-low hover:border-outline hover:bg-surface-container-high/50'
                  : 'border-outline-variant/45 bg-surface-container-low/40 opacity-55 hover:opacity-85'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-full px-1 font-mono text-mono-sm tabular-nums ${
                    isToday
                      ? 'bg-tertiary text-on-tertiary font-bold'
                      : isSelected
                      ? 'bg-primary text-on-primary font-semibold'
                      : 'text-on-surface-variant'
                  }`}
                >
                  {cell.dayNumber}
                </span>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectDate(cell.iso);
                    onCreateAtDate(cell.iso);
                  }}
                  title={`Create event or task on ${cell.iso}`}
                  aria-label={`Create event or task on ${cell.iso}`}
                  className="inline-flex h-5 w-5 items-center justify-center rounded text-on-surface-variant opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-surface-container-highest hover:text-on-surface transition-opacity"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    add
                  </span>
                </button>
              </div>

              <div className="flex flex-col gap-1 min-w-0">
                {visibleItems.map((item, idx) => {
                  const meta = getKindMeta(item, cell.iso, todayIso);
                  const timePrefix =
                    item.kind === 'event' && !item.allDay
                      ? formatCompactTime(item.startAt, timeFormat)
                      : null;

                  return (
                    <button
                      key={`${item.id}-${cell.iso}-${idx}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onClickItem(item);
                      }}
                      title={`${meta.badgeText}: ${item.title}`}
                      style={meta.style}
                      className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-left font-label text-[11px] leading-tight transition-all truncate ${meta.className}`}
                    >
                      <span
                        className="material-symbols-outlined text-[12px] shrink-0"
                        style={
                          item.kind === 'event' ? { color: item.color } : undefined
                        }
                        aria-hidden="true"
                      >
                        {meta.icon}
                      </span>
                      {timePrefix && (
                        <span className="font-mono text-[10px] opacity-80 shrink-0 tabular-nums">
                          {timePrefix}
                        </span>
                      )}
                      <span className="truncate">{item.title}</span>
                    </button>
                  );
                })}

                {hiddenCount > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectDate(cell.iso);
                    }}
                    className="px-1 text-left font-mono text-[10px] text-secondary hover:underline tabular-nums"
                  >
                    +{hiddenCount} more
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
