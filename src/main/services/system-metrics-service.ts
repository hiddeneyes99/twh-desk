import { execFile } from 'node:child_process';
import os from 'node:os';
import { promisify } from 'node:util';
import type { BrowserWindow, WebContents } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc';
import type {
  NetworkMetricsSnapshot,
  SystemMetricsSnapshot,
} from '../../shared/widgets';

const execFileAsync = promisify(execFile);

const DEFAULT_POLL_INTERVAL_MS = 2000;

interface CpuTotals {
  idle: number;
  total: number;
}

interface NetTotals {
  rxBytes: number;
  txBytes: number;
  sampledAtMs: number;
}

function readCpuTotals(): CpuTotals {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total +=
      cpu.times.user +
      cpu.times.nice +
      cpu.times.sys +
      cpu.times.idle +
      cpu.times.irq;
  }
  return { idle, total };
}

export function parseNetstatEOutput(stdout: string): {
  rxBytes: number;
  txBytes: number;
} | null {
  const lines = stdout.split(/\r?\n/);
  for (const line of lines) {
    const match = line.match(/^\s*Bytes\s+(\d+)\s+(\d+)\s*$/i);
    if (match) {
      const rx = Number(match[1]);
      const tx = Number(match[2]);
      if (Number.isFinite(rx) && Number.isFinite(tx)) {
        return { rxBytes: rx, txBytes: tx };
      }
    }
  }
  // Fallback for localized Windows builds: first row with label + 2 large integers
  for (const line of lines) {
    const match = line.match(/^\s*[A-Za-z\u00C0-\u024F]+\s+(\d{4,})\s+(\d{4,})\s*$/);
    if (match) {
      const rx = Number(match[1]);
      const tx = Number(match[2]);
      if (Number.isFinite(rx) && Number.isFinite(tx)) {
        return { rxBytes: rx, txBytes: tx };
      }
    }
  }
  return null;
}

export class SystemMetricsService {
  private readonly pollIntervalMs: number;
  private timer: NodeJS.Timeout | null = null;
  private pollingInFlight = false;
  private prevCpu: CpuTotals | null = null;
  private prevNet: NetTotals | null = null;
  private lastSnapshot: SystemMetricsSnapshot | null = null;

  private readonly webContentsSubscribers = new Set<number>();
  private readonly broadcastWindows = new Set<BrowserWindow>();
  private activeMonitorWidgetCount = 0;

  constructor(pollIntervalMs = DEFAULT_POLL_INTERVAL_MS) {
    this.pollIntervalMs = Math.max(1000, pollIntervalMs);
    this.prevCpu = readCpuTotals();
  }

  public registerBroadcastWindow(win: BrowserWindow): () => void {
    this.broadcastWindows.add(win);
    const cleanup = () => {
      this.broadcastWindows.delete(win);
    };
    win.once('closed', cleanup);
    return cleanup;
  }

  public setWidgetMonitorCount(count: number): void {
    this.activeMonitorWidgetCount = Math.max(0, Math.floor(count));
    this.reconcileTimer();
  }

  public subscribeWebContents(contents: WebContents, enabled: boolean): void {
    const id = contents.id;
    if (enabled) {
      if (!this.webContentsSubscribers.has(id)) {
        this.webContentsSubscribers.add(id);
        contents.once('destroyed', () => {
          this.webContentsSubscribers.delete(id);
          this.reconcileTimer();
        });
      }
    } else {
      this.webContentsSubscribers.delete(id);
    }
    this.reconcileTimer();
  }

  public getRefCount(): number {
    return this.activeMonitorWidgetCount + this.webContentsSubscribers.size;
  }

  public isPolling(): boolean {
    return this.timer !== null;
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.webContentsSubscribers.clear();
    this.activeMonitorWidgetCount = 0;
  }

  private reconcileTimer(): void {
    if (this.getRefCount() > 0) {
      if (!this.timer) {
        this.prevCpu = readCpuTotals();
        this.timer = setInterval(() => {
          void this.tickAndBroadcast();
        }, this.pollIntervalMs);
        void this.tickAndBroadcast();
      }
    } else if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      this.prevNet = null;
    }
  }

  private async tickAndBroadcast(): Promise<void> {
    if (this.pollingInFlight || this.getRefCount() === 0) {
      return;
    }
    this.pollingInFlight = true;
    try {
      const snapshot = await this.getSnapshot();
      for (const win of this.broadcastWindows) {
        if (win.isDestroyed() || win.webContents.isDestroyed()) {
          this.broadcastWindows.delete(win);
          continue;
        }
        win.webContents.send(IPC_CHANNELS.METRICS_UPDATE, snapshot);
      }
    } finally {
      this.pollingInFlight = false;
    }
  }

  private async sampleNetwork(): Promise<NetworkMetricsSnapshot> {
    const nowMs = Date.now();
    if (process.platform !== 'win32') {
      return {
        interfaceName: 'Primary Interface',
        rxBytesPerSec: 0,
        txBytesPerSec: 0,
        totalRxBytes: 0,
        totalTxBytes: 0,
      };
    }

    try {
      const { stdout } = await execFileAsync('netstat', ['-e'], {
        windowsHide: true,
        timeout: 1500,
      });
      const parsed = parseNetstatEOutput(stdout);
      if (!parsed) {
        return (
          this.lastSnapshot?.network ?? {
            interfaceName: 'Primary Adapter',
            rxBytesPerSec: 0,
            txBytesPerSec: 0,
            totalRxBytes: 0,
            totalTxBytes: 0,
          }
        );
      }

      let rxBytesPerSec = 0;
      let txBytesPerSec = 0;

      if (this.prevNet) {
        const elapsedSec = Math.max(0.25, (nowMs - this.prevNet.sampledAtMs) / 1000);
        if (parsed.rxBytes >= this.prevNet.rxBytes) {
          rxBytesPerSec = Math.round(
            (parsed.rxBytes - this.prevNet.rxBytes) / elapsedSec
          );
        }
        if (parsed.txBytes >= this.prevNet.txBytes) {
          txBytesPerSec = Math.round(
            (parsed.txBytes - this.prevNet.txBytes) / elapsedSec
          );
        }
      }

      this.prevNet = {
        rxBytes: parsed.rxBytes,
        txBytes: parsed.txBytes,
        sampledAtMs: nowMs,
      };

      return {
        interfaceName: 'Primary Adapter',
        rxBytesPerSec,
        txBytesPerSec,
        totalRxBytes: parsed.rxBytes,
        totalTxBytes: parsed.txBytes,
      };
    } catch {
      return (
        this.lastSnapshot?.network ?? {
          interfaceName: 'Primary Adapter',
          rxBytesPerSec: 0,
          txBytesPerSec: 0,
          totalRxBytes: 0,
          totalTxBytes: 0,
        }
      );
    }
  }

  public async getSnapshot(): Promise<SystemMetricsSnapshot> {
    const currentCpu = readCpuTotals();
    let cpuPercent = 0;
    if (this.prevCpu) {
      const totalDelta = currentCpu.total - this.prevCpu.total;
      const idleDelta = currentCpu.idle - this.prevCpu.idle;
      if (totalDelta > 0) {
        const raw = ((totalDelta - idleDelta) / totalDelta) * 100;
        cpuPercent = Math.min(100, Math.max(0, Math.round(raw * 10) / 10));
      }
    }
    this.prevCpu = currentCpu;

    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = Math.max(0, totalMem - freeMem);
    const memoryPercent =
      totalMem > 0 ? Math.round((usedMem / totalMem) * 1000) / 10 : 0;

    const network = await this.sampleNetwork();
    const snapshot: SystemMetricsSnapshot = {
      cpuPercent,
      memoryUsedBytes: usedMem,
      memoryTotalBytes: totalMem,
      memoryPercent,
      uptimeSeconds: Math.floor(os.uptime()),
      network,
      timestamp: new Date().toISOString(),
    };
    this.lastSnapshot = snapshot;
    return snapshot;
  }
}
