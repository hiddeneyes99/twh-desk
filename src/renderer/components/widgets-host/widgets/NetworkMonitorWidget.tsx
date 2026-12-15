import { useEffect, useState } from 'react';
import type {
  SystemMetricsSnapshot,
  WidgetStyleConfig,
} from '../../../../shared/widgets';

interface NetworkMonitorWidgetProps {
  settings: Record<string, unknown>;
  styleConfig: WidgetStyleConfig;
}

function formatRate(bytesPerSec: number): string {
  if (bytesPerSec >= 1024 * 1024) {
    return `${(bytesPerSec / (1024 * 1024)).toFixed(2)} MB/s`;
  }
  if (bytesPerSec >= 1024) {
    return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
  }
  return `${Math.round(bytesPerSec)} B/s`;
}

function formatTotalBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${Math.round(bytes)} B`;
}

export function NetworkMonitorWidget({
  styleConfig,
}: NetworkMonitorWidgetProps) {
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

  const net = snapshot?.network;
  const rxPct = net
    ? Math.min(100, Math.round((net.rxBytesPerSec / (5 * 1024 * 1024)) * 100))
    : 0;
  const txPct = net
    ? Math.min(100, Math.round((net.txBytesPerSec / (5 * 1024 * 1024)) * 100))
    : 0;

  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <div className="flex items-center justify-between text-[11px] opacity-75">
        <span className="truncate font-label">
          {net?.interfaceName ?? 'Primary Adapter'}
        </span>
        <span className="inline-flex items-center gap-1 font-mono text-[10px]">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: net ? '#34D399' : '#FBBF24' }}
          />
          {net ? 'Live' : 'Sampling'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-md border border-white/10 bg-black/25 p-2">
          <div className="flex items-center gap-1 text-[10px] opacity-70">
            <span className="material-symbols-outlined text-[13px] text-tertiary" aria-hidden="true">
              arrow_downward
            </span>
            <span>Download</span>
          </div>
          <div className="mt-0.5 font-mono text-[13px] font-bold tabular-nums">
            {net ? formatRate(net.rxBytesPerSec) : '—'}
          </div>
          <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${Math.max(4, rxPct)}%`, backgroundColor: '#36C5F0' }}
            />
          </div>
        </div>

        <div className="rounded-md border border-white/10 bg-black/25 p-2">
          <div className="flex items-center gap-1 text-[10px] opacity-70">
            <span
              className="material-symbols-outlined text-[13px]"
              style={{ color: styleConfig.accentColor }}
              aria-hidden="true"
            >
              arrow_upward
            </span>
            <span>Upload</span>
          </div>
          <div className="mt-0.5 font-mono text-[13px] font-bold tabular-nums">
            {net ? formatRate(net.txBytesPerSec) : '—'}
          </div>
          <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.max(4, txPct)}%`,
                backgroundColor: styleConfig.accentColor,
              }}
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-md border border-white/10 bg-black/20 px-2.5 py-1.5 font-mono text-[10px] tabular-nums opacity-85">
        <span>Rx: {net ? formatTotalBytes(net.totalRxBytes) : '—'}</span>
        <span>Tx: {net ? formatTotalBytes(net.totalTxBytes) : '—'}</span>
      </div>
    </div>
  );
}
