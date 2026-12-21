import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { TaskRecord } from '../../../shared/tasks';
import type { WatchFont } from './Clock3DWidget';

export type BriefingFaceId =
  | 'executive'
  | 'focus-strip'
  | 'split-agenda'
  | 'compact-pill';

export const BRIEFING_FACES: { id: BriefingFaceId; label: string }[] = [
  { id: 'executive', label: 'Executive Glass' },
  { id: 'focus-strip', label: 'Focus Strip' },
  { id: 'split-agenda', label: 'Split Agenda' },
  { id: 'compact-pill', label: 'Compact Pill' },
];

export function normalizeBriefingStyle(style?: string): BriefingFaceId {
  const s = (style ?? '').toLowerCase();
  if (s.includes('focus') || s.includes('neon')) return 'focus-strip';
  if (s.includes('split') || s.includes('agenda') || s.includes('frosted')) {
    return 'split-agenda';
  }
  if (s.includes('compact') || s.includes('pill') || s.includes('midnight')) {
    return 'compact-pill';
  }
  return 'executive';
}

interface BriefingWidgetProps {
  greeting: string;
  dateLabel: string;
  dueTodayCount: number;
  overdueCount: number;
  completedTodayCount: number;
  topTasks: Array<Pick<TaskRecord, 'id' | 'title' | 'priority'>>;
  nextEvent: { id: string; title: string; startTime?: string | null } | null;
  todayEventsCount: number;
  onCompleteTask?: (taskId: string) => void;
  initialStyle?: string;
  accent?: string;
  compact?: boolean;
  font?: WatchFont;
  showGreeting?: boolean;
  showNextEvent?: boolean;
  showStats?: boolean;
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

function priorityDotColor(priority: TaskRecord['priority']): string {
  if (priority === 'urgent') return '#FB7185';
  if (priority === 'high') return '#F59E0B';
  if (priority === 'medium') return '#38BDF8';
  return '#94A3B8';
}

export function BriefingWidget({
  greeting,
  dateLabel,
  dueTodayCount,
  overdueCount,
  completedTodayCount,
  topTasks,
  nextEvent,
  todayEventsCount,
  onCompleteTask,
  initialStyle,
  accent = '#7545F5',
  compact = false,
  font = 'sans',
  showGreeting = true,
  showNextEvent = true,
  showStats = true,
  dialMode = 'glass',
  dialColor1,
  dialColor2,
  useGradient = false,
  opacity = 88,
  radius = 18,
}: BriefingWidgetProps) {
  const [face, setFace] = useState<BriefingFaceId>(() =>
    normalizeBriefingStyle(initialStyle)
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number }>({
    w: compact ? 250 : 340,
    h: compact ? 150 : 210,
  });

  useEffect(() => {
    setFace(normalizeBriefingStyle(initialStyle));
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
            ? `rgba(15, 23, 42, ${Math.max(0.82, alpha)})`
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

  const totalToday = dueTodayCount + completedTodayCount;
  const donePct =
    totalToday > 0 ? Math.round((completedTodayCount / totalToday) * 100) : 100;

  const isSmall = box.w < 270 || box.h < 155;
  const visibleTasks = topTasks.slice(0, box.h < 170 ? 2 : 3);
  const eventLabel = nextEvent
    ? `${nextEvent.title}${nextEvent.startTime ? ` · ${nextEvent.startTime}` : ''}`
    : null;

  return (
    <div
      ref={containerRef}
      style={{ ...surfaceStyle, fontFamily: activeFont }}
      className="relative flex flex-col justify-between w-full h-full min-w-0 p-3 text-slate-100 select-none overflow-hidden"
    >
      {/* FACE 1: EXECUTIVE GLASS */}
      {face === 'executive' && (
        <div className="flex flex-col justify-between gap-2 h-full min-h-0">
          {(showGreeting || showStats) && (
            <div className="flex items-start justify-between gap-2">
              {showGreeting ? (
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">
                    {greeting}
                  </div>
                  <div className="text-[10px] text-slate-300/90 truncate">
                    {dateLabel}
                  </div>
                </div>
              ) : (
                <span className="text-[11px] font-semibold text-white">
                  Today&apos;s Plan
                </span>
              )}

              {showStats && (
                <div className="flex items-center gap-1 shrink-0 font-mono text-[10px]">
                  <span
                    className="px-1.5 py-0.5 rounded-full border border-white/15 bg-white/10 text-cyan-200"
                  >
                    {dueTodayCount} due
                  </span>
                  {overdueCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-500/25 border border-rose-400/40 text-rose-200">
                      {overdueCount} late
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col gap-1 min-h-0 overflow-hidden">
            {visibleTasks.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onCompleteTask?.(t.id)}
                className="group/item w-full text-left rounded-lg bg-white/8 hover:bg-white/16 border border-white/10 px-2.5 py-1.5 text-xs flex items-center gap-2 transition-colors"
              >
                <span
                  className="h-3.5 w-3.5 rounded-full border-2 shrink-0 flex items-center justify-center transition-colors group-hover/item:border-emerald-300"
                  style={{ borderColor: effectiveAccent }}
                />
                <span
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: priorityDotColor(t.priority) }}
                />
                <span className="truncate flex-1 font-medium text-white/95">
                  {t.title}
                </span>
              </button>
            ))}
            {visibleTasks.length === 0 && (
              <div className="rounded-lg bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-2 text-xs text-emerald-200 font-medium">
                All caught up for today!
              </div>
            )}
          </div>

          {showNextEvent && (
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/12 text-[11px] text-slate-200/90">
              <span className="truncate">
                {eventLabel ? `Next: ${eventLabel}` : 'No more events today'}
              </span>
              {todayEventsCount > 1 && (
                <span className="shrink-0 font-mono text-[10px] text-cyan-300">
                  +{todayEventsCount - 1}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* FACE 2: FOCUS STRIP (Progress Ring + Priority Focus) */}
      {face === 'focus-strip' && (
        <div className="flex items-center gap-3 h-full min-h-0">
          <div className="relative shrink-0 flex items-center justify-center">
            <svg width={isSmall ? 58 : 72} height={isSmall ? 58 : 72} viewBox="0 0 64 64">
              <circle
                cx="32"
                cy="32"
                r="26"
                fill="none"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="5.5"
              />
              <circle
                cx="32"
                cy="32"
                r="26"
                fill="none"
                stroke={effectiveAccent}
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeDasharray={`${(donePct / 100) * 163.36} 163.36`}
                transform="rotate(-90 32 32)"
              />
              <text
                x="32"
                y="35"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="12"
                fontWeight="800"
              >
                {donePct}%
              </text>
            </svg>
          </div>

          <div className="flex flex-col justify-center gap-1.5 min-w-0 flex-1">
            {showGreeting && (
              <div className="text-[11px] font-bold text-white truncate">
                {greeting} · {dueTodayCount} left
              </div>
            )}
            {visibleTasks[0] ? (
              <button
                type="button"
                onClick={() => onCompleteTask?.(visibleTasks[0].id)}
                className="w-full text-left rounded-lg bg-white/10 hover:bg-white/18 border border-white/15 px-2.5 py-1.5 text-xs flex items-center gap-2 transition-colors"
              >
                <span
                  className="h-3 w-3 rounded-full border-2 shrink-0"
                  style={{ borderColor: effectiveAccent }}
                />
                <span className="truncate font-semibold text-white">
                  {visibleTasks[0].title}
                </span>
              </button>
            ) : (
              <div className="text-xs text-emerald-300 font-medium">
                Zero pending tasks
              </div>
            )}
            {showNextEvent && eventLabel && (
              <div className="text-[10px] text-cyan-200/90 truncate">
                Next: {eventLabel}
              </div>
            )}
          </div>
        </div>
      )}

      {/* FACE 3: SPLIT AGENDA (Tasks Left + Schedule/Status Right) */}
      {face === 'split-agenda' && (
        <div className="grid grid-cols-12 gap-2.5 h-full min-h-0">
          <div className="col-span-7 flex flex-col justify-between min-w-0 min-h-0">
            {showGreeting && (
              <div className="text-[11px] font-bold text-white truncate mb-1">
                {greeting}
              </div>
            )}
            <div className="flex flex-col gap-1 min-h-0 overflow-hidden">
              {visibleTasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onCompleteTask?.(t.id)}
                  className="w-full text-left rounded-md bg-white/8 hover:bg-white/16 px-2 py-1 text-[11px] flex items-center gap-1.5 transition-colors"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-sm border shrink-0"
                    style={{ borderColor: effectiveAccent }}
                  />
                  <span className="truncate text-white/95">{t.title}</span>
                </button>
              ))}
              {visibleTasks.length === 0 && (
                <span className="text-[11px] text-emerald-300">
                  All tasks done!
                </span>
              )}
            </div>
          </div>

          <div className="col-span-5 flex flex-col justify-between rounded-xl bg-white/8 border border-white/10 p-2 min-w-0">
            {showStats && (
              <div className="flex flex-col gap-0.5">
                <span className="text-[9px] uppercase tracking-wider text-slate-300">
                  Summary
                </span>
                <div className="text-sm font-extrabold text-white tabular-nums">
                  {dueTodayCount} due
                </div>
                {overdueCount > 0 && (
                  <div className="text-[10px] font-semibold text-rose-300">
                    {overdueCount} overdue
                  </div>
                )}
              </div>
            )}
            {showNextEvent && (
              <div className="pt-1 border-t border-white/10 text-[10px] text-cyan-200 leading-snug line-clamp-2">
                {eventLabel ? eventLabel : 'Clear schedule'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* FACE 4: COMPACT PILL */}
      {face === 'compact-pill' && (
        <div className="flex flex-col justify-center gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-white truncate">
              {showGreeting ? greeting : "Today's Plan"}
            </span>
            {showStats && (
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold text-white shrink-0"
                style={{ backgroundColor: `${effectiveAccent}55` }}
              >
                {dueTodayCount} today{overdueCount > 0 ? ` · ${overdueCount}!` : ''}
              </span>
            )}
          </div>
          {visibleTasks[0] ? (
            <button
              type="button"
              onClick={() => onCompleteTask?.(visibleTasks[0].id)}
              className="w-full text-left rounded-full bg-white/10 hover:bg-white/18 border border-white/15 px-3 py-1.5 text-xs flex items-center gap-2 transition-colors"
            >
              <span
                className="h-3 w-3 rounded-full border-2 shrink-0"
                style={{ borderColor: effectiveAccent }}
              />
              <span className="truncate font-medium text-white">
                {visibleTasks[0].title}
              </span>
            </button>
          ) : (
            <div className="text-xs text-emerald-300 font-medium">
              All caught up!
            </div>
          )}
          {showNextEvent && eventLabel && (
            <div className="text-[10px] text-slate-300 truncate px-1">
              Next: {eventLabel}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
