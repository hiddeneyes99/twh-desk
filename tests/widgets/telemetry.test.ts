import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  SystemTelemetrySampler,
  type TelemetryDeps,
} from '../../src/main/widgets/telemetry';

function makeCpu(
  times: Partial<os.CpuInfo['times']>
): os.CpuInfo {
  return {
    model: 'Test CPU',
    speed: 3600,
    times: {
      user: 0,
      nice: 0,
      sys: 0,
      idle: 0,
      irq: 0,
      ...times,
    },
  };
}

describe('SystemTelemetrySampler (M1 Zero-Subprocess Telemetry)', () => {
  it('samples real Node os/fs telemetry with valid bounded metrics', () => {
    const sampler = new SystemTelemetrySampler();
    const snap = sampler.sample();

    expect(Number.isInteger(snap.cpuPercent)).toBe(true);
    expect(snap.cpuPercent).toBeGreaterThanOrEqual(0);
    expect(snap.cpuPercent).toBeLessThanOrEqual(100);

    expect(snap.cpuCores).toBeGreaterThanOrEqual(1);
    expect(Number.isInteger(snap.cpuCores)).toBe(true);

    expect(Number.isInteger(snap.ramPercent)).toBe(true);
    expect(snap.ramPercent).toBeGreaterThanOrEqual(0);
    expect(snap.ramPercent).toBeLessThanOrEqual(100);
    expect(snap.ramTotalGb).toBeGreaterThan(0);
    expect(snap.ramUsedGb).toBeGreaterThanOrEqual(0);
    expect(snap.ramUsedGb).toBeLessThanOrEqual(snap.ramTotalGb);

    expect(snap.uptimeSeconds).toBeGreaterThanOrEqual(0);
    expect(Number.isInteger(snap.uptimeSeconds)).toBe(true);
    expect(snap.hostname.length).toBeGreaterThan(0);

    if (snap.diskPercent !== undefined) {
      expect(snap.diskPercent).toBeGreaterThanOrEqual(0);
      expect(snap.diskPercent).toBeLessThanOrEqual(100);
      expect(snap.diskTotalGb).toBeGreaterThan(0);
      expect(snap.diskUsedGb).toBeGreaterThanOrEqual(0);
      expect(snap.diskUsedGb!).toBeLessThanOrEqual(snap.diskTotalGb!);
      expect(snap.diskMount).toBeTruthy();
    }
  });

  describe('CPU delta calculation & stability', () => {
    it.each([
      {
        name: '100% idle delta -> 0%',
        t0: [makeCpu({ user: 100, idle: 900 }), makeCpu({ sys: 50, idle: 950 })],
        t1: [makeCpu({ user: 100, idle: 1400 }), makeCpu({ sys: 50, idle: 1450 })],
        expectedCpu: 0,
      },
      {
        name: '100% busy delta -> 100%',
        t0: [makeCpu({ user: 100, idle: 900 })],
        t1: [makeCpu({ user: 600, idle: 900 })],
        expectedCpu: 100,
      },
      {
        name: 'mixed multi-core busy vs idle -> 75%',
        t0: [makeCpu({ user: 100, idle: 100 }), makeCpu({ user: 100, idle: 100 })],
        // Core 0: +100 busy, +0 idle (total +100); Core 1: +50 busy, +50 idle (total +100)
        // Combined: totalDelta = 200, idleDelta = 50 -> (1 - 50/200) * 100 = 75%
        t1: [makeCpu({ user: 200, idle: 100 }), makeCpu({ user: 150, idle: 150 })],
        expectedCpu: 75,
      },
    ])('$name', ({ t0, t1, expectedCpu }) => {
      let call = 0;
      const sampler = new SystemTelemetrySampler({
        cpus: () => (call++ === 0 ? t0 : t1),
        totalmem: () => 16 * 1024 ** 3,
        freemem: () => 8 * 1024 ** 3,
        uptime: () => 120,
        hostname: () => 'workstation',
        statfsSync: null,
      });

      const snap = sampler.sample();
      expect(snap.cpuPercent).toBe(expectedCpu);
      expect(snap.cpuCores).toBe(t1.length);
    });

    it('preserves lastCpuPercent when totalDelta === 0 instead of returning a hardcoded fallback', () => {
      const snapshots = [
        [makeCpu({ user: 100, idle: 100 })], // constructor baseline
        [makeCpu({ user: 175, idle: 125 })], // sample 1: busy=75, total=100 -> 75%
        [makeCpu({ user: 175, idle: 125 })], // sample 2: totalDelta=0 -> preserves 75%
        [makeCpu({ user: 175, idle: 225 })], // sample 3: busy=0, total=100 -> 0%
        [makeCpu({ user: 175, idle: 225 })], // sample 4: totalDelta=0 -> preserves 0%
      ];
      let idx = 0;
      const sampler = new SystemTelemetrySampler({
        cpus: () => snapshots[Math.min(idx++, snapshots.length - 1)],
        totalmem: () => 8 * 1024 ** 3,
        freemem: () => 4 * 1024 ** 3,
        uptime: () => 60,
        hostname: () => 'desk-node',
        statfsSync: null,
      });

      expect(sampler.sample().cpuPercent).toBe(75);
      expect(sampler.sample().cpuPercent).toBe(75);
      expect(sampler.sample().cpuPercent).toBe(0);
      expect(sampler.sample().cpuPercent).toBe(0);
    });

    it('falls back to cpuCores >= 1 when cpus() returns an empty list', () => {
      const sampler = new SystemTelemetrySampler({
        cpus: () => [],
        totalmem: () => 8 * 1024 ** 3,
        freemem: () => 4 * 1024 ** 3,
        uptime: () => 10,
        hostname: () => 'empty-cpu-host',
        statfsSync: null,
      });

      const snap = sampler.sample();
      expect(snap.cpuCores).toBe(1);
      expect(snap.cpuPercent).toBe(0);
    });
  });

  describe('RAM, uptime, and hostname edge cases', () => {
    const GIB = 1024 ** 3;

    it.each([
      {
        name: 'guards totalmem === 0 without NaN or division by zero',
        totalmem: 0,
        freemem: 0,
        uptime: 0,
        hostname: '',
        expected: {
          ramUsedGb: 0,
          ramTotalGb: 0,
          ramPercent: 0,
          uptimeSeconds: 0,
          hostname: 'localhost',
        },
      },
      {
        name: 'clamps freemem > totalmem to 0 used and 0%',
        totalmem: 16 * GIB,
        freemem: 20 * GIB,
        uptime: -42,
        hostname: 'my-rig',
        expected: {
          ramUsedGb: 0,
          ramTotalGb: 16,
          ramPercent: 0,
          uptimeSeconds: 0,
          hostname: 'my-rig',
        },
      },
      {
        name: 'rounds GB values to 1 decimal place and clamps ramPercent 0..100',
        totalmem: 16 * GIB,
        freemem: 5.24 * GIB, // used = 10.76 GiB -> 10.8, 67.25% -> 67%
        uptime: 3661.9,
        hostname: 'twh-box',
        expected: {
          ramUsedGb: 10.8,
          ramTotalGb: 16,
          ramPercent: 67,
          uptimeSeconds: 3661,
          hostname: 'twh-box',
        },
      },
      {
        name: 'handles NaN uptime and negative freemem safely',
        totalmem: 8 * GIB,
        freemem: -1 * GIB,
        uptime: Number.NaN,
        hostname: 'host-nan',
        expected: {
          ramUsedGb: 8,
          ramTotalGb: 8,
          ramPercent: 100,
          uptimeSeconds: 0,
          hostname: 'host-nan',
        },
      },
    ])('$name', ({ totalmem, freemem, uptime, hostname, expected }) => {
      const sampler = new SystemTelemetrySampler({
        cpus: () => [makeCpu({ idle: 100 })],
        totalmem: () => totalmem,
        freemem: () => freemem,
        uptime: () => uptime,
        hostname: () => hostname,
        statfsSync: null,
      });

      const snap = sampler.sample();
      expect(snap.ramUsedGb).toBe(expected.ramUsedGb);
      expect(snap.ramTotalGb).toBe(expected.ramTotalGb);
      expect(snap.ramPercent).toBe(expected.ramPercent);
      expect(snap.uptimeSeconds).toBe(expected.uptimeSeconds);
      expect(snap.hostname).toBe(expected.hostname);
    });

    it.each([
      {
        name: 'freemem returning NaN never emits NaN',
        totalmem: 16 * GIB,
        freemem: Number.NaN,
        expectedTotalGb: 16,
      },
      {
        name: 'totalmem returning Infinity never emits NaN or Infinity',
        totalmem: Number.POSITIVE_INFINITY,
        freemem: 8 * GIB,
        expectedTotalGb: 0,
      },
      {
        name: 'totalmem Infinity + freemem NaN never emits NaN or Infinity',
        totalmem: Number.POSITIVE_INFINITY,
        freemem: Number.NaN,
        expectedTotalGb: 0,
      },
    ])('$name', ({ totalmem, freemem, expectedTotalGb }) => {
      const sampler = new SystemTelemetrySampler({
        cpus: () => [makeCpu({ idle: 100 })],
        totalmem: () => totalmem,
        freemem: () => freemem,
        uptime: () => 100,
        hostname: () => 'nonfinite-ram',
        statfsSync: null,
      });

      const snap = sampler.sample();
      expect(Number.isFinite(snap.ramTotalGb)).toBe(true);
      expect(Number.isFinite(snap.ramUsedGb)).toBe(true);
      expect(Number.isFinite(snap.ramPercent)).toBe(true);
      expect(snap.ramTotalGb).toBe(expectedTotalGb);
      expect(snap.ramUsedGb).toBe(0);
      expect(snap.ramPercent).toBe(0);
    });
  });

  describe('Disk telemetry (statfsSync, 30s TTL caching, and graceful fallback)', () => {
    const GIB = 1024 ** 3;

    function baseDeps(overrides: Partial<TelemetryDeps> = {}): TelemetryDeps {
      return {
        cpus: () => [makeCpu({ idle: 100 })],
        totalmem: () => 16 * GIB,
        freemem: () => 8 * GIB,
        uptime: () => 1000,
        hostname: () => 'disk-host',
        homedir: () => 'C:\\Users\\twh',
        cwd: () => 'C:\\',
        ...overrides,
      };
    }

    it('computes disk usage and caches statfsSync for 30_000ms before refreshing', () => {
      let currentTime = 100_000;
      const statfsSync = vi
        .fn()
        .mockReturnValueOnce({
          bsize: 4096,
          blocks: (500 * GIB) / 4096,
          bfree: (150 * GIB) / 4096,
        })
        .mockReturnValueOnce({
          bsize: 4096,
          blocks: (500 * GIB) / 4096,
          bfree: (100 * GIB) / 4096,
        });

      const sampler = new SystemTelemetrySampler(
        baseDeps({
          statfsSync,
          now: () => currentTime,
        })
      );

      // First sample triggers statfsSync
      const first = sampler.sample();
      expect(statfsSync).toHaveBeenCalledTimes(1);
      expect(first.diskTotalGb).toBe(500);
      expect(first.diskUsedGb).toBe(350);
      expect(first.diskPercent).toBe(70);
      expect(first.diskMount).toBe('C:');

      // Within 30s TTL (29_999ms later) -> served from cache, no extra syscall
      currentTime += 29_999;
      const cached = sampler.sample();
      expect(statfsSync).toHaveBeenCalledTimes(1);
      expect(cached.diskUsedGb).toBe(350);
      expect(cached.diskPercent).toBe(70);

      // Exactly at TTL expiry (30_000ms after first read) -> refreshes
      currentTime += 1;
      const refreshed = sampler.sample();
      expect(statfsSync).toHaveBeenCalledTimes(2);
      expect(refreshed.diskTotalGb).toBe(500);
      expect(refreshed.diskUsedGb).toBe(400);
      expect(refreshed.diskPercent).toBe(80);
    });

    it('returns undefined disk fields gracefully when statfsSync throws or is absent', () => {
      let currentTime = 50_000;
      const throwingStatfs = vi.fn(() => {
        throw new Error('EPERM: disk unavailable');
      });

      const throwingSampler = new SystemTelemetrySampler(
        baseDeps({
          statfsSync: throwingStatfs,
          now: () => currentTime,
        })
      );

      const errSnap = throwingSampler.sample();
      expect(errSnap.diskUsedGb).toBeUndefined();
      expect(errSnap.diskTotalGb).toBeUndefined();
      expect(errSnap.diskPercent).toBeUndefined();
      expect(errSnap.diskMount).toBeUndefined();
      expect(throwingStatfs).toHaveBeenCalledTimes(1);

      // Failure is also cached within 30s TTL
      currentTime += 10_000;
      throwingSampler.sample();
      expect(throwingStatfs).toHaveBeenCalledTimes(1);

      // Absent statfsSync (null) also omits disk fields cleanly
      const noDiskSampler = new SystemTelemetrySampler(
        baseDeps({ statfsSync: null })
      );
      const noDiskSnap = noDiskSampler.sample();
      expect(noDiskSnap.diskUsedGb).toBeUndefined();
      expect(noDiskSnap.diskTotalGb).toBeUndefined();
      expect(noDiskSnap.diskPercent).toBeUndefined();
      expect(noDiskSnap.diskMount).toBeUndefined();
    });

    it('handles invalid statfsSync metrics and clamps bfree > blocks', () => {
      const invalidSampler = new SystemTelemetrySampler(
        baseDeps({
          statfsSync: () => ({ bsize: 0, blocks: 100, bfree: 50 }),
        })
      );
      expect(invalidSampler.sample().diskPercent).toBeUndefined();

      const clampedSampler = new SystemTelemetrySampler(
        baseDeps({
          homedir: () => '/home/twh',
          statfsSync: () => ({ bsize: 4096, blocks: 1000, bfree: 1200 }),
        })
      );
      const clamped = clampedSampler.sample();
      expect(clamped.diskUsedGb).toBe(0);
      expect(clamped.diskPercent).toBe(0);
      expect(clamped.diskMount).toBe('/');
    });

    it('gracefully omits disk fields when huge 1e200 bsize/blocks overflow to Infinity', () => {
      const overflowSampler = new SystemTelemetrySampler(
        baseDeps({
          statfsSync: () => ({ bsize: 1e200, blocks: 1e200, bfree: 1e150 }),
        })
      );

      const snap = overflowSampler.sample();
      expect(snap.diskUsedGb).toBeUndefined();
      expect(snap.diskTotalGb).toBeUndefined();
      expect(snap.diskPercent).toBeUndefined();
      expect(snap.diskMount).toBeUndefined();
    });
  });

  describe('Static zero-subprocess compliance', () => {
    it.each([
      'src/main/widgets/telemetry.ts',
      'src/main/widgets/widget-manager.ts',
    ])('%s does not import or invoke child_process', (relPath) => {
      const fullPath = path.resolve(__dirname, '../..', relPath);
      const source = fs.readFileSync(fullPath, 'utf8');

      expect(source).not.toMatch(/child_process/);
      expect(source).not.toMatch(/\b(exec|execSync|execFile|execFileSync|spawn|spawnSync|fork)\s*\(/);
    });
  });
});
