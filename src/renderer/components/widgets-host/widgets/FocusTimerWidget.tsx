import { useCallback, useEffect, useState } from 'react';
import type {
  FocusTimerAction,
  FocusTimerState,
  WidgetStyleConfig,
} from '../../../../shared/widgets';

interface FocusTimerWidgetProps {
  settings: Record<string, unknown>;
  styleConfig: WidgetStyleConfig;
}

const DEFAULT_FOCUS_STATE: FocusTimerState = {
  status: 'idle',
  remainingSeconds: 25 * 60,
  durationSeconds: 25 * 60,
  completedSessions: 0,
  activeTaskId: null,
  activeTaskTitle: null,
  updatedAt: new Date().toISOString(),
};

const RING_CIRCUMFERENCE = 251.2;

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function FocusTimerWidget({
  settings,
  styleConfig,
}: FocusTimerWidgetProps) {
  const [focus, setFocus] = useState<FocusTimerState>(DEFAULT_FOCUS_STATE);
  const [busy, setBusy] = useState(false);

  const defaultMinutes =
    typeof settings.defaultMinutes === 'number' && settings.defaultMinutes > 0
      ? Math.round(settings.defaultMinutes)
      : 25;

  const refreshState = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) return;
    try {
      const next = await api.getFocusState();
      setFocus(next);
    } catch {
      // keep current state on transient failure
    }
  }, []);

  useEffect(() => {
    void refreshState();
    const unsubTick = window.twhDesk?.onFocusTick((state) => {
      setFocus(state);
    });
    const unsubEntity = window.twhDesk?.onEntityChanged((ev) => {
      if (ev.domain === 'focus_state') {
        void refreshState();
      }
    });
    return () => {
      unsubTick?.();
      unsubEntity?.();
    };
  }, [refreshState]);

  const sendControl = async (
    action: FocusTimerAction,
    durationMinutes?: number
  ) => {
    const api = window.twhDesk;
    if (!api || busy) return;
    setBusy(true);
    try {
      const next = await api.controlFocusTimer(
        action,
        durationMinutes ? { durationMinutes } : undefined
      );
      setFocus(next);
    } finally {
      setBusy(false);
    }
  };

  const progress =
    focus.durationSeconds > 0
      ? Math.min(
          1,
          Math.max(0, 1 - focus.remainingSeconds / focus.durationSeconds)
        )
      : 0;
  const dashOffset = RING_CIRCUMFERENCE - RING_CIRCUMFERENCE * progress;

  return (
    <div className="flex h-full flex-col items-center justify-between gap-2">
      <div className="flex w-full items-center justify-between text-[10px] opacity-75">
        <span className="font-mono uppercase tracking-wider">
          {focus.status === 'running'
            ? 'Focusing'
            : focus.status === 'paused'
            ? 'Paused'
            : 'Ready'}
        </span>
        <span className="font-mono tabular-nums">
          {focus.completedSessions} sessions
        </span>
      </div>

      <div className="relative flex h-28 w-28 items-center justify-center">
        <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
          <circle
            cx="50"
            cy="50"
            r="40"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="8"
            fill="none"
          />
          <circle
            cx="50"
            cy="50"
            r="40"
            stroke={styleConfig.accentColor}
            strokeWidth="8"
            strokeLinecap="round"
            fill="none"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <div className="absolute flex flex-col items-center text-center">
          <span className="font-headline text-[24px] font-extrabold tabular-nums leading-none">
            {formatClock(focus.remainingSeconds)}
          </span>
          <span className="mt-1 max-w-[82px] truncate text-[10px] opacity-70">
            {focus.activeTaskTitle ?? 'Deep Focus'}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void sendControl(focus.status === 'running' ? 'pause' : 'start')
          }
          className="inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
          style={{ backgroundColor: styleConfig.accentColor }}
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            {focus.status === 'running' ? 'pause' : 'play_arrow'}
          </span>
          <span>{focus.status === 'running' ? 'Pause' : 'Start'}</span>
        </button>

        <button
          type="button"
          disabled={busy}
          title="Reset Timer"
          aria-label="Reset Timer"
          onClick={() => void sendControl('reset', defaultMinutes)}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-white/5 hover:bg-white/15 disabled:opacity-40"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            restart_alt
          </span>
        </button>

        <button
          type="button"
          disabled={busy || focus.status === 'idle'}
          title="Complete & Log Session"
          aria-label="Complete & Log Session"
          onClick={() => void sendControl('complete')}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-white/5 hover:bg-success/25 hover:text-success disabled:opacity-35"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            check
          </span>
        </button>
      </div>

      <div className="flex items-center gap-1 text-[10px]">
        {[15, 25, 45].map((mins) => (
          <button
            key={mins}
            type="button"
            disabled={busy || focus.status === 'running'}
            onClick={() => void sendControl('reset', mins)}
            className={`rounded px-1.5 py-0.5 font-mono border transition-colors disabled:opacity-40 ${
              Math.round(focus.durationSeconds / 60) === mins
                ? 'border-white/35 bg-white/15'
                : 'border-white/10 bg-black/20 opacity-70 hover:opacity-100'
            }`}
          >
            {mins}m
          </button>
        ))}
      </div>
    </div>
  );
}
