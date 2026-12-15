import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BrowserWindow, WebContents } from 'electron';
import {
  parseNetstatEOutput,
  SystemMetricsService,
} from '../../src/main/services/system-metrics-service';
import { IPC_CHANNELS } from '../../src/shared/ipc';

function createMockWebContents(id: number): WebContents & EventEmitter & {
  send: ReturnType<typeof vi.fn>;
  isDestroyed: () => boolean;
  destroy: () => void;
} {
  const emitter = new EventEmitter();
  let destroyed = false;
  return Object.assign(emitter, {
    id,
    send: vi.fn(),
    isDestroyed: () => destroyed,
    destroy: () => {
      destroyed = true;
      emitter.emit('destroyed');
    },
  }) as unknown as WebContents & EventEmitter & {
    send: ReturnType<typeof vi.fn>;
    isDestroyed: () => boolean;
    destroy: () => void;
  };
}

function createMockBrowserWindow(id: number): {
  win: BrowserWindow;
  webContents: ReturnType<typeof createMockWebContents>;
  close: () => void;
} {
  const emitter = new EventEmitter();
  const webContents = createMockWebContents(id);
  let destroyed = false;
  const win = Object.assign(emitter, {
    webContents,
    isDestroyed: () => destroyed,
  }) as unknown as BrowserWindow;

  return {
    win,
    webContents,
    close: () => {
      destroyed = true;
      emitter.emit('closed');
    },
  };
}

describe('SystemMetricsService', () => {
  const activeServices: SystemMetricsService[] = [];

  afterEach(() => {
    while (activeServices.length > 0) {
      activeServices.pop()?.stop();
    }
    vi.useRealTimers();
  });

  function createService(pollIntervalMs = 2000): SystemMetricsService {
    const service = new SystemMetricsService(pollIntervalMs);
    activeServices.push(service);
    return service;
  }

  describe('parseNetstatEOutput', () => {
    it.each<{
      name: string;
      stdout: string;
      expected: { rxBytes: number; txBytes: number } | null;
    }>([
      {
        name: 'standard Windows English netstat -e output',
        stdout: [
          'Interface Statistics',
          '',
          '                           Received            Sent',
          '',
          'Bytes                    1234567890       987654321',
          'Unicast packets             1234567         1122334',
          'Non-unicast packets            4321            1234',
        ].join('\r\n'),
        expected: { rxBytes: 1234567890, txBytes: 987654321 },
      },
      {
        name: 'small byte counts on Bytes line',
        stdout: '   Bytes                         0              42   \n',
        expected: { rxBytes: 0, txBytes: 42 },
      },
      {
        name: 'localized Windows label fallback with 4+ digit counts',
        stdout: [
          'Statistiques de l interface',
          'Octets                   45001234       12004567',
        ].join('\n'),
        expected: { rxBytes: 45001234, txBytes: 12004567 },
      },
      {
        name: 'empty output',
        stdout: '',
        expected: null,
      },
      {
        name: 'malformed output without byte counters',
        stdout: 'Interface Statistics\nErrors 0 0\n',
        expected: null,
      },
    ])('parses $name', ({ stdout, expected }) => {
      expect(parseNetstatEOutput(stdout)).toEqual(expected);
    });
  });

  describe('Ref-counted sampling lifecycle', () => {
    it('starts idle and toggles polling with widget monitor count', () => {
      vi.useFakeTimers();
      const service = createService(1500);

      expect(service.getRefCount()).toBe(0);
      expect(service.isPolling()).toBe(false);

      service.setWidgetMonitorCount(-3);
      expect(service.getRefCount()).toBe(0);
      expect(service.isPolling()).toBe(false);

      service.setWidgetMonitorCount(2);
      expect(service.getRefCount()).toBe(2);
      expect(service.isPolling()).toBe(true);

      service.setWidgetMonitorCount(0);
      expect(service.getRefCount()).toBe(0);
      expect(service.isPolling()).toBe(false);
    });

    it('tracks webContents subscriptions, deduplicates IDs, and decrements on destroyed', () => {
      vi.useFakeTimers();
      const service = createService(2000);
      const wc1 = createMockWebContents(101);
      const wc2 = createMockWebContents(102);

      service.subscribeWebContents(wc1, true);
      service.subscribeWebContents(wc1, true);
      expect(service.getRefCount()).toBe(1);
      expect(service.isPolling()).toBe(true);

      service.subscribeWebContents(wc2, true);
      expect(service.getRefCount()).toBe(2);

      wc1.destroy();
      expect(service.getRefCount()).toBe(1);
      expect(service.isPolling()).toBe(true);

      service.subscribeWebContents(wc2, false);
      expect(service.getRefCount()).toBe(0);
      expect(service.isPolling()).toBe(false);
    });

    it('keeps polling until both widget monitors and webContents unsubscribe, then stops cleanly', () => {
      vi.useFakeTimers();
      const service = createService(2000);
      const wc = createMockWebContents(201);

      service.setWidgetMonitorCount(1);
      service.subscribeWebContents(wc, true);
      expect(service.getRefCount()).toBe(2);
      expect(service.isPolling()).toBe(true);

      service.setWidgetMonitorCount(0);
      expect(service.getRefCount()).toBe(1);
      expect(service.isPolling()).toBe(true);

      service.stop();
      expect(service.getRefCount()).toBe(0);
      expect(service.isPolling()).toBe(false);
    });

    it('broadcasts metrics snapshots to registered windows and removes closed windows', async () => {
      const service = createService(1000);
      const mockWin = createMockBrowserWindow(301);
      const unregister = service.registerBroadcastWindow(mockWin.win);

      service.setWidgetMonitorCount(1);
      await vi.waitFor(() => {
        expect(mockWin.webContents.send).toHaveBeenCalledWith(
          IPC_CHANNELS.METRICS_UPDATE,
          expect.objectContaining({
            cpuPercent: expect.any(Number),
            memoryTotalBytes: expect.any(Number),
            memoryUsedBytes: expect.any(Number),
            uptimeSeconds: expect.any(Number),
          })
        );
      });

      mockWin.close();
      unregister();
      service.stop();
      expect(service.isPolling()).toBe(false);
    });

    it('produces a valid SystemMetricsSnapshot from getSnapshot()', async () => {
      const service = createService();
      const snapshot = await service.getSnapshot();

      expect(snapshot.cpuPercent).toBeGreaterThanOrEqual(0);
      expect(snapshot.cpuPercent).toBeLessThanOrEqual(100);
      expect(snapshot.memoryTotalBytes).toBeGreaterThan(0);
      expect(snapshot.memoryUsedBytes).toBeGreaterThanOrEqual(0);
      expect(snapshot.memoryPercent).toBeGreaterThanOrEqual(0);
      expect(snapshot.memoryPercent).toBeLessThanOrEqual(100);
      expect(snapshot.uptimeSeconds).toBeGreaterThanOrEqual(0);
      expect(snapshot.network).toEqual(
        expect.objectContaining({
          rxBytesPerSec: expect.any(Number),
          txBytesPerSec: expect.any(Number),
          totalRxBytes: expect.any(Number),
          totalTxBytes: expect.any(Number),
        })
      );
      expect(Number.isNaN(Date.parse(snapshot.timestamp))).toBe(false);
    });
  });
});
