import { useEffect, useState } from 'react';
import type {
  SystemMetricsSnapshot,
  WidgetStyleConfig,
} from '../../../../shared/widgets';

interface SystemMonitorWidgetProps {
  settings: Record<string, unknown>;
  styleConfig: WidgetStyleConfig;
}

function formatGigabytes(bytes: number): string {
  const gb = bytes / (1024 * 1024 * 1024);
  return `${gb.toFixed(1)} GB`;
}

function formatUptime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export function SystemMonitorWidget({
  styleConfig,
}: SystemMonitorWidgetProps) {
  const [snapshot, setSnapshot] = useState<SystemMetricsSnapshot | null>(null);

  useEffect(() => {
    const api = window.twhDesk;
    if (!api) return;

    let active = true;
    void api.subscribeSystemMetrics(true);
    void api
      .getSystemMetrics()
      .then((initial) => {
        if (active) setSnapshot(initial);
      })
      .catch(() => undefined);

    const unsub = api.onMetricsUpdate((next) => {
      if (active) setSnapshot(next);
    });

    return () => {
      active = false;
      unsub();
      void api.subscribeSystemMetrics(false);
    };
  }, []);

  const cpuPct = snapshot ? Math.min(100, Math.max(0, snapshot.cpuPercent)) : 0;
  const memPct = snapshot ? Math.min(100, Math.max(0, snapshot.memoryPercent)) : 0;

  return (
    <div className="flex h-full flex-col justify-between gap-2.5">
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="flex items-center gap-1.5 opacity-80">
            <span
              className="material-symbols-outlined text-[14px]"
              style={{ color: styleConfig.accentColor }}
              aria-hidden="true"
            >
              memory
            </span>
            <span>CPU Load</span>
          </span>
          <span className="font-mono font-bold tabular-nums">
            {snapshot ? `${cpuPct.toFixed(1)}%` : '—'}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${cpuPct}%`,
              background: `linear-gradient(90deg, ${styleConfig.accentColor}, #36C5F0)`,
            }}
          />
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="flex items-center gap-1.5 opacity-80">
            <span
              className="material-symbols-outlined text-[14px] text-tertiary"
              aria-hidden="true"
            >
              developer_board
            </span>
            <span>Memory</span>
          </span>
          <span className="font-mono font-bold tabular-nums">
            {snapshot
              ? `${formatGigabytes(snapshot.memoryUsedBytes)} / ${formatGigabytes(
                  snapshot.memoryTotalBytes
                )}`
              : '—'}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${memPct}%`,
              backgroundColor: memPct > 85 ? '#F87171' : '#34D399',
            }}
          />
        </div>
      </div>

      <div className="flex items-center justify-between rounded-md border border-white/10 bg-black/20 px-2.5 py-1.5 text-[11px]">
        <span className="opacity-70">System Uptime</span>
        <span className="font-mono font-semibold tabular-nums">
          {snapshot ? formatUptime(snapshot.uptimeSeconds) : '—'}
        </span>
      </div>
    </div>
  );
}
