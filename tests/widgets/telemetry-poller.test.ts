import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startTelemetryPoller } from '../../src/renderer/components/widgets/telemetry-poller';

describe('startTelemetryPoller (M2 Low-Overhead Renderer Polling)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('fires immediate onTick when visible and polls every 5000ms', () => {
    const onTick = vi.fn();
    const stop = startTelemetryPoller({
      isHidden: () => false,
      onTick,
    });

    expect(onTick).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(4999);
    expect(onTick).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1);
    expect(onTick).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(5000);
    expect(onTick).toHaveBeenCalledTimes(3);

    vi.advanceTimersByTime(5000);
    expect(onTick).toHaveBeenCalledTimes(4);

    stop();
  });

  it('skips initial tick and all 5000ms intervals while hidden', () => {
    const onTick = vi.fn();
    const stop = startTelemetryPoller({
      isHidden: () => true,
      onTick,
    });

    expect(onTick).not.toHaveBeenCalled();

    vi.advanceTimersByTime(25_000);
    expect(onTick).not.toHaveBeenCalled();

    stop();
  });

  it('refreshes immediately on visibility restore and resumes 5000ms polling', () => {
    let hidden = true;
    let triggerVisibility: (() => void) | null = null;
    const onTick = vi.fn();

    const stop = startTelemetryPoller({
      isHidden: () => hidden,
      onTick,
      subscribeVisibility: (cb) => {
        triggerVisibility = cb;
        return () => {
          triggerVisibility = null;
        };
      },
    });

    // Hidden initially: no initial tick and no interval ticks
    expect(onTick).not.toHaveBeenCalled();
    vi.advanceTimersByTime(15_000);
    expect(onTick).not.toHaveBeenCalled();

    // Firing visibility event while still hidden must not tick
    triggerVisibility?.();
    expect(onTick).not.toHaveBeenCalled();

    // Transition to visible -> immediate refresh
    hidden = false;
    triggerVisibility?.();
    expect(onTick).toHaveBeenCalledTimes(1);

    // Subsequent 5000ms intervals resume ticking
    vi.advanceTimersByTime(5000);
    expect(onTick).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(5000);
    expect(onTick).toHaveBeenCalledTimes(3);

    // Re-hiding pauses polling again
    hidden = true;
    vi.advanceTimersByTime(10_000);
    expect(onTick).toHaveBeenCalledTimes(3);

    stop();
  });

  it('clears interval, unsubscribes visibility listener, and prevents ticks after stop()', () => {
    let hidden = false;
    let listener: (() => void) | null = null;
    const unsubscribe = vi.fn();
    const onTick = vi.fn();

    const stop = startTelemetryPoller({
      isHidden: () => hidden,
      onTick,
      subscribeVisibility: (cb) => {
        listener = cb;
        return unsubscribe;
      },
    });

    expect(onTick).toHaveBeenCalledTimes(1);

    stop();
    // Calling stop() a second time is a safe no-op
    stop();
    expect(unsubscribe).toHaveBeenCalledTimes(1);

    // Advancing timers after stop() must not invoke onTick
    vi.advanceTimersByTime(20_000);
    expect(onTick).toHaveBeenCalledTimes(1);

    // Even if a stale visibility listener reference is invoked after stop(), no tick fires
    hidden = false;
    listener?.();
    expect(onTick).toHaveBeenCalledTimes(1);
  });

  it.each([0, -100, Number.NaN])(
    'falls back safely to 5000ms polling when intervalMs is %s',
    (badInterval) => {
      const onTick = vi.fn();
      const stop = startTelemetryPoller({
        intervalMs: badInterval,
        isHidden: () => false,
        onTick,
      });

      expect(onTick).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(100);
      expect(onTick).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(4899);
      expect(onTick).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(1);
      expect(onTick).toHaveBeenCalledTimes(2);

      vi.advanceTimersByTime(5000);
      expect(onTick).toHaveBeenCalledTimes(3);

      stop();
    }
  );

  describe('DesktopWidgetHost integration & zero-rAF checks', () => {
    it('wires sysmon to 5000ms startTelemetryPoller with visibilitychange, clean frameless mode, and no requestAnimationFrame', () => {
      const hostPath = path.resolve(
        __dirname,
        '../../src/renderer/components/widgets/DesktopWidgetHost.tsx'
      );
      const sysmonPath = path.resolve(
        __dirname,
        '../../src/renderer/components/widgets/SysmonWidget.tsx'
      );

      const hostSource = fs.readFileSync(hostPath, 'utf8');
      const sysmonSource = fs.readFileSync(sysmonPath, 'utf8');

      expect(hostSource).toMatch(/startTelemetryPoller\s*\(/);
      expect(hostSource).toMatch(/intervalMs:\s*5000/);
      expect(hostSource).toMatch(/document\.hidden/);
      expect(hostSource).toMatch(/visibilitychange/);
      expect(hostSource).toMatch(
        /const\s+isCleanWidget\s*=[\s\S]*?inst\.type\s*===\s*'sysmon'/
      );
      expect(hostSource).not.toMatch(/requestAnimationFrame/);
      expect(sysmonSource).not.toMatch(/requestAnimationFrame/);
    });
  });
});
