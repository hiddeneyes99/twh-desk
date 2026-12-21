import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { WatchFont } from './Clock3DWidget';

export type AgendaFaceId =
  | 'calendar-split'
  | 'week-strip'
  | 'month-grid'
  | 'upcoming-feed';

export const AGENDA_FACES: { id: AgendaFaceId; label: string }[] = [
  { id: 'calendar-split', label: 'Calendar Split' },
  { id: 'week-strip', label: 'Week Strip' },
  { id: 'month-grid', label: 'Month Grid' },
  { id: 'upcoming-feed', label: 'Upcoming Feed' },
];

export function normalizeAgendaStyle(style?: string): AgendaFaceId {
  const s = (style ?? '').toLowerCase();
  if (s.includes('week') || s.includes('neon')) return 'week-strip';
  if (s.includes('month') || s.includes('minimal')) return 'month-grid';
  if (s.includes('upcoming') || s.includes('feed') || s.includes('midnight')) {
    return 'upcoming-feed';
  }
  return 'calendar-split';
}

export interface AgendaEventItem {
  id: string;
  title: string;
  eventDate: string;
  startTime: string | null;
  isAllDay: boolean;
  color: string;
}

export interface AgendaTaskItem {
  id: string;
  title: string;
  status: string;
  dueDate?: string | null;
  scheduledDate?: string | null;
}

interface AgendaCalendarWidgetProps {
  events: AgendaEventItem[];
  tasks: AgendaTaskItem[];
  todayKey: string;
  onQuickAddEvent?: (title: string, eventDate: string) => Promise<void> | void;
  initialStyle?: string;
  accent?: string;
  compact?: boolean;
  font?: WatchFont;
  showTaskDeadlines?: boolean;
  showQuickAdd?: boolean;
  showEventDots?: boolean;
  dialMode?: 'glass' | 'solid';
  dialColor1?: string;
  dialColor2?: string;
  useGradient?: boolean;
  opacity?: number;
  radius?: number;
}

const FONT_STACK: Record<WatchFont, string> = {
  sans: "'Instrument Sans', system-ui, sans-serif",
  display: "'Mulish', system-ui, sans-serif",
  mono: "'Spline Sans Mono', ui-monospace, monospace",
  serif: "Georgia, Cambria, 'Times New Roman', serif",
  rounded: "ui-rounded, 'SF Pro Rounded', 'Mulish', system-ui, sans-serif",
};

const WEEKDAYS_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function formatShortDate(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  if (!y || !m || !d) return key;
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function AgendaCalendarWidget({
  events,
  tasks,
  todayKey,
  onQuickAddEvent,
  initialStyle,
  accent = '#7545F5',
  compact = false,
  font = 'sans',
  showTaskDeadlines = true,
  showQuickAdd = true,
  showEventDots = true,
  dialMode = 'glass',
  dialColor1,
  dialColor2,
  useGradient = false,
  opacity = 88,
  radius = 18,
}: AgendaCalendarWidgetProps) {
  const [face, setFace] = useState<AgendaFaceId>(() =>
    normalizeAgendaStyle(initialStyle)
  );
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(
    () => {
      const [y, m] = todayKey.split('-').map(Number);
      return {
        year: y || new Date().getFullYear(),
        month: (m || new Date().getMonth() + 1) - 1,
      };
    }
  );
  const [adding, setAdding] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number }>({
    w: compact ? 270 : 380,
    h: compact ? 175 : 230,
  });

  useEffect(() => {
    setFace(normalizeAgendaStyle(initialStyle));
  }, [initialStyle]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBox({ w: rect.width, h: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const activeFont = FONT_STACK[font] ?? FONT_STACK.sans;
  const c1 = dialColor1 || '#FFFFFF';
  const c2 = useGradient ? dialColor2 || '#38BDF8' : c1;
  const isNeutralClear =
    dialMode === 'glass' &&
    (!dialColor1 || dialColor1.toLowerCase() === '#ffffff') &&
    !useGradient;
  const effectiveAccent =
    dialColor1 && dialColor1.toLowerCase() !== '#ffffff' ? dialColor1 : accent;

  const alpha = Math.max(0.28, Math.min(0.96, opacity / 100));
  const surfaceStyle: CSSProperties =
    dialMode === 'solid'
      ? {
          background: useGradient
            ? `linear-gradient(145deg, ${c1}, ${c2})`
            : c1.toLowerCase() === '#ffffff'
            ? `rgba(15, 23, 42, ${Math.max(0.84, alpha)})`
            : c1,
          border: '1px solid rgba(255,255,255,0.22)',
          borderRadius: `${radius}px`,
          boxShadow: '0 8px 24px rgba(0,0,0,0.42)',
        }
      : {
          background: isNeutralClear
            ? 'linear-gradient(145deg, rgba(255,255,255,0.13) 0%, rgba(15,23,42,0.34) 100%)'
            : `linear-gradient(145deg, ${c1}33 0%, ${c2}1f 100%)`,
          border: isNeutralClear
            ? '1px solid rgba(255,255,255,0.28)'
            : `1px solid ${c1}75`,
          borderRadius: `${radius}px`,
          backdropFilter: 'blur(10px) saturate(160%)',
          WebkitBackdropFilter: 'blur(10px) saturate(160%)',
          boxShadow:
            'inset 0 1px 2px rgba(255,255,255,0.35), 0 8px 22px rgba(0,0,0,0.28)',
        };

  // Merge Calendar Events + Optional Task Deadlines
  const allEntries = useMemo(() => {
    const rows: {
      id: string;
      date: string;
      title: string;
      tag: string;
      color: string;
      kind: 'event' | 'task';
    }[] = [];

    for (const ev of events) {
      rows.push({
        id: `ev-${ev.id}`,
        date: ev.eventDate,
        title: ev.title,
        tag: ev.isAllDay ? 'All day' : ev.startTime ?? 'Event',
        color: ev.color || effectiveAccent,
        kind: 'event',
      });
    }

    if (showTaskDeadlines) {
      for (const t of tasks) {
        if (t.status === 'completed') continue;
        const d = t.scheduledDate?.slice(0, 10) ?? t.dueDate?.slice(0, 10);
        if (d) {
          rows.push({
            id: `t-${t.id}`,
            date: d,
            title: t.title,
            tag: t.dueDate?.slice(0, 10) === d ? 'Due' : 'Scheduled',
            color: '#38BDF8',
            kind: 'task',
          });
        }
      }
    }

    return rows.sort((a, b) => a.date.localeCompare(b.date));
  }, [events, tasks, showTaskDeadlines, effectiveAccent]);

  const dateHasItems = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of allEntries) {
      if (!map.has(row.date)) map.set(row.date, row.color);
    }
    return map;
  }, [allEntries]);

  const selectedEntries = useMemo(() => {
    const exact = allEntries.filter((r) => r.date === selectedDate);
    if (exact.length > 0 || selectedDate !== todayKey) return exact;
    return allEntries.filter((r) => r.date >= todayKey).slice(0, 4);
  }, [allEntries, selectedDate, todayKey]);

  const upcomingEntries = useMemo(
    () => allEntries.filter((r) => r.date >= todayKey).slice(0, 6),
    [allEntries, todayKey]
  );

  // Build 42-cell (or 35-cell) Monday-first month grid
  const monthCells = useMemo(() => {
    const first = new Date(viewMonth.year, viewMonth.month, 1);
    const daysInMonth = new Date(
      viewMonth.year,
      viewMonth.month + 1,
      0
    ).getDate();
    const startOffset = (first.getDay() + 6) % 7; // Monday = 0
    const totalCells = startOffset + daysInMonth > 35 ? 42 : 35;
    const cells: Array<{ day: number; key: string; inMonth: boolean }> = [];

    for (let i = 0; i < totalCells; i++) {
      const d = new Date(viewMonth.year, viewMonth.month, 1 - startOffset + i);
      cells.push({
        day: d.getDate(),
        key: toDateKey(d),
        inMonth: d.getMonth() === viewMonth.month,
      });
    }
    return cells;
  }, [viewMonth]);

  // Build 7-day strip starting from todayKey's Monday
  const weekDays = useMemo(() => {
    const [y, m, d] = todayKey.split('-').map(Number);
    const base = new Date(y || 2026, (m || 1) - 1, d || 1);
    const mondayOffset = (base.getDay() + 6) % 7;
    return Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(
        base.getFullYear(),
        base.getMonth(),
        base.getDate() - mondayOffset + i
      );
      return {
        label: WEEKDAYS_SHORT[i],
        day: dt.getDate(),
        key: toDateKey(dt),
      };
    });
  }, [todayKey]);

  const monthTitle = new Date(
    viewMonth.year,
    viewMonth.month,
    1
  ).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

  const shiftMonth = (delta: number) => {
    setViewMonth((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const resetToday = () => {
    const [y, m] = todayKey.split('-').map(Number);
    setViewMonth({
      year: y || new Date().getFullYear(),
      month: (m || new Date().getMonth() + 1) - 1,
    });
    setSelectedDate(todayKey);
  };

  const submitQuickEvent = async () => {
    const title = draftTitle.trim();
    if (!title) {
      setAdding(false);
      return;
    }
    setDraftTitle('');
    setAdding(false);
    await onQuickAddEvent?.(title, selectedDate);
  };

  const isNarrow = box.w < 305;

  const miniMonthNav = (
    <div className="flex items-center justify-between gap-1 mb-1">
      <button
        type="button"
        onClick={resetToday}
        className="text-[11px] font-bold text-white hover:text-cyan-200 transition-colors truncate"
        title="Jump to Today"
      >
        {monthTitle}
      </button>
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          className="h-4 w-4 rounded hover:bg-white/15 flex items-center justify-center text-[11px] text-slate-200"
        >
          ‹
        </button>
        <button
          type="button"
          onClick={() => shiftMonth(1)}
          className="h-4 w-4 rounded hover:bg-white/15 flex items-center justify-center text-[11px] text-slate-200"
        >
          ›
        </button>
      </div>
    </div>
  );

  const miniMonthGrid = (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="grid grid-cols-7 gap-0.5 text-center mb-0.5">
        {WEEKDAYS_SHORT.map((wd, idx) => (
          <span
            key={idx}
            className="text-[8px] font-semibold text-slate-300/75"
          >
            {wd}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5 flex-1">
        {monthCells.map((cell) => {
          const isToday = cell.key === todayKey;
          const isSelected = cell.key === selectedDate;
          const dotColor = showEventDots ? dateHasItems.get(cell.key) : undefined;
          return (
            <button
              key={cell.key}
              type="button"
              onClick={() => setSelectedDate(cell.key)}
              className={`relative flex flex-col items-center justify-center rounded-md text-[10px] leading-none py-0.5 transition-colors ${
                isSelected
                  ? 'text-white font-bold'
                  : isToday
                  ? 'bg-white/15 text-cyan-200 font-bold'
                  : cell.inMonth
                  ? 'text-slate-100 hover:bg-white/10'
                  : 'text-slate-500/70 hover:bg-white/5'
              }`}
              style={
                isSelected ? { backgroundColor: `${effectiveAccent}cc` } : undefined
              }
            >
              <span>{cell.day}</span>
              {dotColor && (
                <span
                  className="mt-0.5 h-1 w-1 rounded-full"
                  style={{ backgroundColor: isSelected ? '#FFFFFF' : dotColor }}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  const quickAddForm = adding && (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submitQuickEvent();
      }}
      className="flex items-center gap-1 mb-1"
    >
      <input
        type="text"
        autoFocus
        value={draftTitle}
        onChange={(e) => setDraftTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setAdding(false);
            setDraftTitle('');
          }
        }}
        placeholder={`Event on ${formatShortDate(selectedDate)}...`}
        className="flex-1 min-w-0 rounded bg-white/12 border border-white/20 px-1.5 py-0.5 text-[10px] text-white placeholder:text-slate-300/70 outline-none"
      />
      <button
        type="submit"
        className="px-1.5 py-0.5 rounded text-[10px] font-semibold text-white"
        style={{ backgroundColor: effectiveAccent }}
      >
        Add
      </button>
    </form>
  );

  return (
    <div
      ref={containerRef}
      style={{ ...surfaceStyle, fontFamily: activeFont }}
      className="relative flex flex-col justify-between w-full h-full min-w-0 p-3 text-slate-100 select-none overflow-hidden"
    >
      {/* FACE 1: CALENDAR SPLIT (Mini Month Left + Schedule Right) */}
      {face === 'calendar-split' && (
        <div
          className={`grid ${
            isNarrow ? 'grid-cols-1 gap-2' : 'grid-cols-12 gap-3'
          } h-full min-h-0`}
        >
          <div
            className={`${
              isNarrow ? 'hidden' : 'col-span-6'
            } flex flex-col min-h-0 pr-1 border-r border-white/10`}
          >
            {miniMonthNav}
            {miniMonthGrid}
          </div>

          <div
            className={`${
              isNarrow ? 'col-span-1' : 'col-span-6'
            } flex flex-col justify-between min-w-0 min-h-0`}
          >
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-[11px] font-bold text-white truncate">
                {selectedDate === todayKey
                  ? 'Today · Schedule'
                  : formatShortDate(selectedDate)}
              </span>
              {showQuickAdd && onQuickAddEvent && (
                <button
                  type="button"
                  title="Add Calendar Event"
                  onClick={() => setAdding((v) => !v)}
                  className="h-4 w-4 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                  style={{ backgroundColor: `${effectiveAccent}cc` }}
                >
                  +
                </button>
              )}
            </div>

            {quickAddForm}

            <div className="flex-1 flex flex-col gap-1 min-h-0 overflow-hidden">
              {selectedEntries.slice(0, 4).map((row) => (
                <div
                  key={row.id}
                  className="rounded-md bg-white/8 border border-white/10 px-2 py-1 text-[11px] flex items-center justify-between gap-1.5"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: row.color }}
                    />
                    <span className="truncate font-medium text-white/95">
                      {row.title}
                    </span>
                  </div>
                  <span className="text-[9px] font-mono text-cyan-200/90 shrink-0">
                    {row.tag}
                  </span>
                </div>
              ))}
              {selectedEntries.length === 0 && (
                <div className="flex-1 flex items-center justify-center text-[11px] text-slate-300/80 text-center">
                  Clear on {formatShortDate(selectedDate)}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* FACE 2: WEEK STRIP + AGENDA */}
      {face === 'week-strip' && (
        <div className="flex flex-col justify-between gap-2 h-full min-h-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-white truncate">
              {monthTitle}
            </span>
            <div className="flex items-center gap-1">
              {selectedDate !== todayKey && (
                <button
                  type="button"
                  onClick={resetToday}
                  className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] text-cyan-200"
                >
                  Today
                </button>
              )}
              {showQuickAdd && onQuickAddEvent && (
                <button
                  type="button"
                  onClick={() => setAdding((v) => !v)}
                  className="h-4 w-4 rounded-full flex items-center justify-center text-[11px] font-bold text-white"
                  style={{ backgroundColor: `${effectiveAccent}cc` }}
                >
                  +
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {weekDays.map((wd) => {
              const isSelected = wd.key === selectedDate;
              const isToday = wd.key === todayKey;
              const dot = showEventDots ? dateHasItems.get(wd.key) : undefined;
              return (
                <button
                  key={wd.key}
                  type="button"
                  onClick={() => setSelectedDate(wd.key)}
                  className={`flex flex-col items-center py-1 rounded-lg transition-colors ${
                    isSelected
                      ? 'text-white font-bold'
                      : isToday
                      ? 'bg-white/14 text-cyan-200'
                      : 'bg-white/5 text-slate-200 hover:bg-white/10'
                  }`}
                  style={
                    isSelected ? { backgroundColor: `${effectiveAccent}cc` } : undefined
                  }
                >
                  <span className="text-[8px] opacity-75">{wd.label}</span>
                  <span className="text-[11px] font-bold leading-tight">
                    {wd.day}
                  </span>
                  <span
                    className="mt-0.5 h-1 w-1 rounded-full"
                    style={{
                      backgroundColor: dot
                        ? isSelected
                          ? '#FFFFFF'
                          : dot
                        : 'transparent',
                    }}
                  />
                </button>
              );
            })}
          </div>

          {quickAddForm}

          <div className="flex-1 flex flex-col gap-1 min-h-0 overflow-hidden">
            {selectedEntries.slice(0, 3).map((row) => (
              <div
                key={row.id}
                className="rounded-lg bg-white/8 border border-white/10 px-2.5 py-1 text-xs flex items-center justify-between gap-2"
              >
                <span className="truncate font-medium text-white">
                  {row.title}
                </span>
                <span className="text-[10px] font-mono text-cyan-200 shrink-0">
                  {row.tag}
                </span>
              </div>
            ))}
            {selectedEntries.length === 0 && (
              <span className="text-[11px] text-slate-300/80 text-center my-auto">
                No events on {formatShortDate(selectedDate)}
              </span>
            )}
          </div>
        </div>
      )}

      {/* FACE 3: MONTH GRID */}
      {face === 'month-grid' && (
        <div className="flex flex-col justify-between gap-1.5 h-full min-h-0">
          {miniMonthNav}
          {miniMonthGrid}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/12 text-[10px]">
            <span className="truncate text-slate-200">
              {selectedEntries[0]
                ? `${formatShortDate(selectedEntries[0].date)}: ${
                    selectedEntries[0].title
                  }`
                : `${formatShortDate(selectedDate)}: Clear`}
            </span>
            {showQuickAdd && onQuickAddEvent && (
              <button
                type="button"
                onClick={() => setAdding((v) => !v)}
                className="px-1.5 py-0.5 rounded bg-white/12 hover:bg-white/20 text-[9px] font-semibold text-white shrink-0"
              >
                + Event
              </button>
            )}
          </div>
          {quickAddForm}
        </div>
      )}

      {/* FACE 4: UPCOMING FEED */}
      {face === 'upcoming-feed' && (
        <div className="flex flex-col justify-between gap-1.5 h-full min-h-0">
          <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/12">
            <span className="text-[11px] font-bold text-white">
              Upcoming · {monthTitle}
            </span>
            {showQuickAdd && onQuickAddEvent && (
              <button
                type="button"
                onClick={() => setAdding((v) => !v)}
                className="h-4 w-4 rounded-full flex items-center justify-center text-[11px] font-bold text-white"
                style={{ backgroundColor: `${effectiveAccent}cc` }}
              >
                +
              </button>
            )}
          </div>
          {quickAddForm}
          <div className="flex-1 flex flex-col gap-1 min-h-0 overflow-hidden">
            {upcomingEntries.slice(0, 5).map((row) => (
              <div
                key={row.id}
                className="rounded-lg bg-white/7 border border-white/10 px-2.5 py-1 text-xs flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="h-1.5 w-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: row.color }}
                  />
                  <span className="truncate font-medium text-white">
                    {row.title}
                  </span>
                </div>
                <span className="text-[10px] font-mono text-slate-300 shrink-0">
                  {row.date === todayKey ? 'Today' : formatShortDate(row.date)} ·{' '}
                  {row.tag}
                </span>
              </div>
            ))}
            {upcomingEntries.length === 0 && (
              <span className="text-xs text-slate-300/80 m-auto">
                No upcoming events or deadlines.
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
