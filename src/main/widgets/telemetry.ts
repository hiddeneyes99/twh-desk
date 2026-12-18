import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { SystemTelemetrySnapshot } from '../../shared/ipc';

export interface TelemetryStatFsResult {
  bsize: number;
  blocks: number;
  bfree: number;
}

export interface TelemetryDeps {
  cpus?: () => os.CpuInfo[];
  totalmem?: () => number;
  freemem?: () => number;
  uptime?: () => number;
  hostname?: () => string;
  homedir?: () => string;
  cwd?: () => string;
  statfsSync?: ((targetPath: string) => TelemetryStatFsResult) | null;
  now?: () => number;
  diskCacheTtlMs?: number;
}

interface DiskTelemetry {
  diskUsedGb: number;
  diskTotalGb: number;
  diskPercent: number;
  diskMount: string;
}

const BYTES_PER_GB = 1024 ** 3;
const DEFAULT_DISK_CACHE_TTL_MS = 30_000;

function resolveDiskLocation(homedir: string, cwd: string): {
  diskRoot: string;
  diskMount: string;
} {
  const basePath = homedir || cwd || '/';
  const parsedRoot = path.parse(basePath).root || basePath || '/';
  const stripped = parsedRoot.replace(/[\\/]+$/, '');
  return {
    diskRoot: parsedRoot,
    diskMount: stripped || '/',
  };
}

export class SystemTelemetrySampler {
  private readonly cpus: () => os.CpuInfo[];
  private readonly totalmem: () => number;
  private readonly freemem: () => number;
  private readonly uptime: () => number;
  private readonly hostname: () => string;
  private readonly statfsSync?: (targetPath: string) => TelemetryStatFsResult;
  private readonly now: () => number;
  private readonly diskCacheTtlMs: number;
  private readonly diskRoot: string;
  private readonly diskMount: string;

  private lastCpuTimes: os.CpuInfo['times'][];
  private lastCpuPercent = 0;
  private diskCache: { expiresAt: number; data?: DiskTelemetry } = {
    expiresAt: Number.NEGATIVE_INFINITY,
  };

  constructor(deps: TelemetryDeps = {}) {
    this.cpus = deps.cpus ?? os.cpus;
    this.totalmem = deps.totalmem ?? os.totalmem;
    this.freemem = deps.freemem ?? os.freemem;
    this.uptime = deps.uptime ?? os.uptime;
    this.hostname = deps.hostname ?? os.hostname;
    this.statfsSync =
      deps.statfsSync === null
        ? undefined
        : (deps.statfsSync ??
          (typeof fs.statfsSync === 'function'
            ? (targetPath: string) => fs.statfsSync(targetPath)
            : undefined));
    this.now = deps.now ?? Date.now;
    this.diskCacheTtlMs = deps.diskCacheTtlMs ?? DEFAULT_DISK_CACHE_TTL_MS;

    const homedir = (deps.homedir ?? os.homedir)();
    const cwd = (deps.cwd ?? process.cwd)();
    const location = resolveDiskLocation(homedir, cwd);
    this.diskRoot = location.diskRoot;
    this.diskMount = location.diskMount;

    this.lastCpuTimes = this.cpus().map((cpu) => ({ ...cpu.times }));
  }

  public sample(): SystemTelemetrySnapshot {
    const cpuList = this.cpus();
    const cpuCores = Math.max(1, cpuList.length);
    const currentTimes = cpuList.map((cpu) => ({ ...cpu.times }));

    let idleDelta = 0;
    let totalDelta = 0;
    for (let i = 0; i < currentTimes.length; i++) {
      const prev = this.lastCpuTimes[i] ?? currentTimes[i];
      const cur = currentTimes[i];
      const prevTotal =
        prev.user + prev.nice + prev.sys + prev.idle + prev.irq;
      const curTotal = cur.user + cur.nice + cur.sys + cur.idle + cur.irq;
      const coreIdleDelta = cur.idle - prev.idle;
      const coreTotalDelta = curTotal - prevTotal;
      if (Number.isFinite(coreIdleDelta) && coreIdleDelta > 0) {
        idleDelta += coreIdleDelta;
      }
      if (Number.isFinite(coreTotalDelta) && coreTotalDelta > 0) {
        totalDelta += coreTotalDelta;
      }
    }
    this.lastCpuTimes = currentTimes;

    const cpuPercent =
      Number.isFinite(totalDelta) &&
      Number.isFinite(idleDelta) &&
      totalDelta > 0
        ? Math.min(
            100,
            Math.max(0, Math.round((1 - idleDelta / totalDelta) * 100))
          )
        : this.lastCpuPercent;
    this.lastCpuPercent = cpuPercent;

    const rawTotalMem = this.totalmem();
    const rawFreeMem = this.freemem();
    const totalMem =
      Number.isFinite(rawTotalMem) && rawTotalMem > 0 ? rawTotalMem : 0;
    const freeMem = Number.isFinite(rawFreeMem)
      ? Math.max(0, rawFreeMem)
      : totalMem;
    const usedMem = Math.max(0, totalMem - freeMem);
    const ramTotalGb =
      totalMem > 0 ? Number((totalMem / BYTES_PER_GB).toFixed(1)) : 0;
    const ramUsedGb =
      totalMem > 0 ? Number((usedMem / BYTES_PER_GB).toFixed(1)) : 0;
    const ramPercent =
      totalMem > 0 && Number.isFinite(usedMem)
        ? Math.min(100, Math.max(0, Math.round((usedMem / totalMem) * 100)))
        : 0;

    const rawUptime = this.uptime();
    const uptimeSeconds = Number.isFinite(rawUptime)
      ? Math.max(0, Math.floor(rawUptime))
      : 0;
    const hostname = this.hostname() || 'localhost';

    const disk = this.sampleDisk();

    return {
      cpuPercent,
      cpuCores,
      ramUsedGb,
      ramTotalGb,
      ramPercent,
      uptimeSeconds,
      hostname,
      ...(disk ?? {}),
    };
  }

  private sampleDisk(): DiskTelemetry | undefined {
    const currentNow = this.now();
    if (currentNow < this.diskCache.expiresAt) {
      return this.diskCache.data;
    }

    if (!this.statfsSync) {
      this.diskCache = {
        expiresAt: currentNow + this.diskCacheTtlMs,
        data: undefined,
      };
      return undefined;
    }

    try {
      const stat = this.statfsSync(this.diskRoot);
      const bsize = Number(stat.bsize);
      const blocks = Number(stat.blocks);
      const bfree = Number(stat.bfree);

      if (
        !Number.isFinite(bsize) ||
        !Number.isFinite(blocks) ||
        !Number.isFinite(bfree) ||
        bsize <= 0 ||
        blocks <= 0
      ) {
        this.diskCache = {
          expiresAt: currentNow + this.diskCacheTtlMs,
          data: undefined,
        };
        return undefined;
      }

      const totalBytes = bsize * blocks;
      const rawFreeBytes = bsize * bfree;
      if (
        !Number.isFinite(totalBytes) ||
        totalBytes <= 0 ||
        !Number.isFinite(rawFreeBytes)
      ) {
        this.diskCache = {
          expiresAt: currentNow + this.diskCacheTtlMs,
          data: undefined,
        };
        return undefined;
      }

      const freeBytes = Math.max(0, Math.min(totalBytes, rawFreeBytes));
      const usedBytes = Math.max(0, totalBytes - freeBytes);
      if (!Number.isFinite(usedBytes)) {
        this.diskCache = {
          expiresAt: currentNow + this.diskCacheTtlMs,
          data: undefined,
        };
        return undefined;
      }

      const data: DiskTelemetry = {
        diskUsedGb: Number((usedBytes / BYTES_PER_GB).toFixed(1)),
        diskTotalGb: Number((totalBytes / BYTES_PER_GB).toFixed(1)),
        diskPercent: Math.min(
          100,
          Math.max(0, Math.round((usedBytes / totalBytes) * 100))
        ),
        diskMount: this.diskMount,
      };
      this.diskCache = {
        expiresAt: currentNow + this.diskCacheTtlMs,
        data,
      };
      return data;
    } catch {
      this.diskCache = {
        expiresAt: currentNow + this.diskCacheTtlMs,
        data: undefined,
      };
      return undefined;
    }
  }
}
