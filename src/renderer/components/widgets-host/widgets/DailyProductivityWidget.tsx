import { useCallback, useEffect, useState } from 'react';
import type { DailyCompletionStats } from '../../../../shared/calendar';
import type { WidgetStyleConfig } from '../../../../shared/widgets';

interface DailyProductivityWidgetProps {
  settings: Record<string, unknown>;
  styleConfig: WidgetStyleConfig;
}

const RING_CIRCUMFERENCE = 213.6;

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function DailyProductivityWidget({
  settings,
  styleConfig,
}: DailyProductivityWidgetProps) {
  const [stats, setStats] = useState<DailyCompletionStats>({
    date: getTodayIso(),
    completedTasks: 0,
    totalScheduledOrDue: 0,
    focusMinutes: 0,
  });
  const [completedTodayTotal, setCompletedTodayTotal] = useState(0);
  const [activeQueueTotal, setActiveQueueTotal] = useState(0);
  const [focusSessions, setFocusSessions] = useState(0);

  const dailyGoalTasks =
    typeof settings.dailyGoalTasks === 'number' && settings.dailyGoalTasks > 0
      ? Math.round(settings.dailyGoalTasks)
      : 3;

  const loadStats = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) return;
    const today = getTodayIso();
    try {
      const [daily, tasks, focus] = await Promise.all([
        api.getDailyCompletionStats(today),
        api.listTasks(),
        api.getFocusState(),
      ]);
      setStats(daily);
      const completedToday = tasks.filter(
        (t) => t.status === 'completed' && t.completedAt?.slice(0, 10) === today
      ).length;
      const dueOrScheduledActive = tasks.filter(
        (t) =>
          t.status !== 'completed' &&
          (t.scheduledDate === today || t.dueDate === today)
      ).length;
      setCompletedTodayTotal(Math.max(daily.completedTasks, completedToday));
      setActiveQueueTotal(
        Math.max(daily.totalScheduledOrDue, completedToday + dueOrScheduledActive)
      );
      setFocusSessions(focus.completedSessions);
    } catch {
      // keep last known stats
    }
  }, []);

  useEffect(() => {
    void loadStats();
    const unsubEntity = window.twhDesk?.onEntityChanged((ev) => {
      if (
        ev.domain === 'tasks' ||
        ev.domain === 'time_entries' ||
        ev.domain === 'focus_state'
      ) {
        void loadStats();
      }
    });
    const unsubTick = window.twhDesk?.onFocusTick((state) => {
      setFocusSessions(state.completedSessions);
    });
    return () => {
      unsubEntity?.();
      unsubTick?.();
    };
  }, [loadStats]);

  const pct =
    activeQueueTotal > 0
      ? Math.min(100, Math.round((completedTodayTotal / activeQueueTotal) * 100))
      : completedTodayTotal > 0
      ? 100
      : 0;
  const dashOffset = RING_CIRCUMFERENCE - (RING_CIRCUMFERENCE * pct) / 100;
  const goalPct = Math.min(
    100,
    Math.round((completedTodayTotal / dailyGoalTasks) * 100)
  );

  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <div className="flex items-center gap-3">
        <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
          <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
            <circle
              cx="40"
              cy="40"
              r="34"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="7"
              fill="none"
            />
            <circle
              cx="40"
              cy="40"
              r="34"
              stroke={styleConfig.accentColor}
              strokeWidth="7"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <span className="absolute font-headline text-[16px] font-extrabold tabular-nums">
            {pct}%
          </span>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="text-[11px] opacity-70">Today&apos;s Output</div>
          <div className="font-mono text-[13px] font-bold tabular-nums">
            {completedTodayTotal} / {activeQueueTotal} tasks
          </div>
          <div className="flex items-center gap-2 text-[11px] opacity-80 font-mono tabular-nums">
            <span style={{ color: '#36C5F0' }}>{stats.focusMinutes}m focus</span>
            <span>·</span>
            <span>{focusSessions} sets</span>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1 rounded-md border border-white/10 bg-black/20 px-2.5 py-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="opacity-75">Daily Goal</span>
          <span className="font-mono tabular-nums">
            {Math.min(completedTodayTotal, dailyGoalTasks)}/{dailyGoalTasks} major tasks
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${goalPct}%`,
              backgroundColor: '#34D399',
            }}
          />
        </div>
      </div>
    </div>
  );
}
