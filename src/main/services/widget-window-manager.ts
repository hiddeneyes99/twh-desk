import { BrowserWindow, screen, type Rectangle } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc';
import type {
  FocusTimerState,
  WidgetInstanceRecord,
  WidgetZMode,
} from '../../shared/widgets';
import {
  WIDGET_DEFAULTS,
  type WidgetRepository,
} from '../db/repositories/widget-repository';
import type { EntityBus } from '../events/entity-bus';
import type { SystemMetricsService } from './system-metrics-service';

export interface WidgetWindowManagerOptions {
  widgetRepo: WidgetRepository;
  entityBus: EntityBus;
  systemMetricsService?: SystemMetricsService;
  getPreloadPath: () => string;
  getWidgetHtmlPath: () => string;
  getDevServerUrl: () => string | undefined;
  initialGlobalVisible?: boolean;
}

interface ManagedWidgetEntry {
  widgetId: string;
  widgetType: WidgetInstanceRecord['widgetType'];
  win: BrowserWindow;
  isLocked: boolean;
  applyingBounds: boolean;
  boundsTimer: NodeJS.Timeout | null;
  unregisterEntityBus: () => void;
  unregisterMetrics: (() => void) | null;
}

const BOUNDS_DEBOUNCE_MS = 250;

function intersectionArea(a: Rectangle, b: Rectangle): number {
  const xOverlap = Math.max(
    0,
    Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  );
  const yOverlap = Math.max(
    0,
    Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  );
  return xOverlap * yOverlap;
}

export function clampBoundsToDisplays(
  bounds: Rectangle,
  minWidth: number,
  minHeight: number
): Rectangle {
  const displays = screen.getAllDisplays();
  if (displays.length === 0) {
    return {
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: Math.max(minWidth, Math.round(bounds.width)),
      height: Math.max(minHeight, Math.round(bounds.height)),
    };
  }

  let bestDisplay = screen.getPrimaryDisplay();
  let maxOverlap = 0;
  for (const display of displays) {
    const area = intersectionArea(bounds, display.workArea);
    if (area > maxOverlap) {
      maxOverlap = area;
      bestDisplay = display;
    }
  }

  const work = bestDisplay.workArea;
  const width = Math.min(
    work.width,
    Math.max(minWidth, Math.round(bounds.width))
  );
  const height = Math.min(
    work.height,
    Math.max(minHeight, Math.round(bounds.height))
  );

  // If widget has less than 48x36 visible on any display, clamp cleanly onto target workArea
  const minVisibleArea = 48 * 36;
  let x = Math.round(bounds.x);
  let y = Math.round(bounds.y);

  if (maxOverlap < minVisibleArea) {
    x = Math.min(Math.max(x, work.x), work.x + Math.max(0, work.width - width));
    y = Math.min(
      Math.max(y, work.y),
      work.y + Math.max(0, work.height - height)
    );
  } else {
    // Keep at least 48px horizontal and 36px vertical handle inside workArea
    x = Math.min(
      Math.max(x, work.x - width + 48),
      work.x + work.width - 48
    );
    y = Math.min(
      Math.max(y, work.y),
      work.y + work.height - 36
    );
  }

  return { x, y, width, height };
}

function applyZMode(win: BrowserWindow, zMode: WidgetZMode): void {
  if (win.isDestroyed()) return;
  if (zMode === 'always_on_top') {
    win.setAlwaysOnTop(true, 'floating');
  } else {
    // Standard window layering for 'desktop' and 'normal' (no Win32 WorkerW hooking)
    win.setAlwaysOnTop(false);
  }
}

export class WidgetWindowManager {
  private readonly options: WidgetWindowManagerOptions;
  private readonly windows = new Map<string, ManagedWidgetEntry>();
  private globalVisible: boolean;
  private isDisposing = false;

  constructor(options: WidgetWindowManagerOptions) {
    this.options = options;
    this.globalVisible = options.initialGlobalVisible ?? true;
  }

  public isGlobalVisible(): boolean {
    return this.globalVisible;
  }

  public async setGlobalVisible(visible?: boolean): Promise<boolean> {
    this.globalVisible = visible !== undefined ? visible : !this.globalVisible;
    await this.syncAllWindows();
    return this.globalVisible;
  }

  public getOpenWidgetIds(): string[] {
    return Array.from(this.windows.keys());
  }

  public async syncAllWindows(): Promise<void> {
    if (this.isDisposing) return;

    const instances = await this.options.widgetRepo.listInstances();
    const desiredMap = new Map<string, WidgetInstanceRecord>();

    if (this.globalVisible) {
      for (const inst of instances) {
        if (inst.isVisible) {
          desiredMap.set(inst.id, inst);
        }
      }
    }

    // Close windows that are no longer active, visible, or were deleted
    for (const [widgetId] of this.windows) {
      if (!desiredMap.has(widgetId)) {
        this.closeWidgetWindow(widgetId);
      }
    }

    // Open or reconcile remaining visible windows
    for (const inst of desiredMap.values()) {
      const existing = this.windows.get(inst.id);
      if (existing) {
        this.reconcileWindow(existing, inst);
      } else {
        this.spawnWidgetWindow(inst);
      }
    }

    this.updateMetricsRefCount();
  }

  public async syncWidget(widgetId: string): Promise<void> {
    if (this.isDisposing) return;
    const activePreset = await this.options.widgetRepo.getActiveLayoutPreset();
    const inst = await this.options.widgetRepo.getInstance(widgetId);

    const shouldBeOpen =
      Boolean(inst) &&
      this.globalVisible &&
      inst!.isVisible &&
      inst!.presetId === activePreset.id;

    if (!shouldBeOpen || !inst) {
      this.closeWidgetWindow(widgetId);
      this.updateMetricsRefCount();
      return;
    }

    const existing = this.windows.get(widgetId);
    if (existing) {
      this.reconcileWindow(existing, inst);
    } else {
      this.spawnWidgetWindow(inst);
    }
    this.updateMetricsRefCount();
  }

  public closeWidgetWindow(widgetId: string): void {
    const entry = this.windows.get(widgetId);
    if (!entry) return;
    if (entry.boundsTimer) {
      clearTimeout(entry.boundsTimer);
      entry.boundsTimer = null;
    }
    entry.unregisterEntityBus();
    entry.unregisterMetrics?.();
    this.windows.delete(widgetId);
    if (!entry.win.isDestroyed()) {
      entry.win.close();
    }
    this.updateMetricsRefCount();
  }

  public closeAll(): void {
    this.isDisposing = true;
    for (const widgetId of Array.from(this.windows.keys())) {
      this.closeWidgetWindow(widgetId);
    }
  }

  public broadcastFocusTick(state: FocusTimerState): void {
    for (const entry of this.windows.values()) {
      if (entry.win.isDestroyed() || entry.win.webContents.isDestroyed()) {
        continue;
      }
      entry.win.webContents.send(IPC_CHANNELS.FOCUS_TICK, state);
    }
  }

  private updateMetricsRefCount(): void {
    if (!this.options.systemMetricsService) return;
    let monitorCount = 0;
    for (const entry of this.windows.values()) {
      if (
        !entry.win.isDestroyed() &&
        (entry.widgetType === 'system_monitor' ||
          entry.widgetType === 'network_monitor')
      ) {
        monitorCount += 1;
      }
    }
    this.options.systemMetricsService.setWidgetMonitorCount(monitorCount);
  }

  private spawnWidgetWindow(inst: WidgetInstanceRecord): void {
    const meta = WIDGET_DEFAULTS[inst.widgetType];
    const safeBounds = clampBoundsToDisplays(
      { x: inst.x, y: inst.y, width: inst.width, height: inst.height },
      meta.minWidth,
      meta.minHeight
    );

    const win = new BrowserWindow({
      x: safeBounds.x,
      y: safeBounds.y,
      width: safeBounds.width,
      height: safeBounds.height,
      minWidth: meta.minWidth,
      minHeight: meta.minHeight,
      transparent: true,
      frame: false,
      skipTaskbar: true,
      hasShadow: false,
      resizable: !inst.isLocked,
      movable: !inst.isLocked,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      show: false,
      backgroundColor: '#00000000',
      title: inst.title,
      webPreferences: {
        preload: this.options.getPreloadPath(),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
        backgroundThrottling: true,
      },
    });

    applyZMode(win, inst.zMode);

    const unregisterEntityBus = this.options.entityBus.registerWindow(win);
    const unregisterMetrics = this.options.systemMetricsService
      ? this.options.systemMetricsService.registerBroadcastWindow(win)
      : null;

    const entry: ManagedWidgetEntry = {
      widgetId: inst.id,
      widgetType: inst.widgetType,
      win,
      isLocked: inst.isLocked,
      applyingBounds: false,
      boundsTimer: null,
      unregisterEntityBus,
      unregisterMetrics,
    };
    this.windows.set(inst.id, entry);

    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    const devServerUrl = this.options.getDevServerUrl();
    win.webContents.on('will-navigate', (event, url) => {
      const allowed =
        (devServerUrl && url.startsWith(devServerUrl)) ||
        url.startsWith('file://');
      if (!allowed) {
        event.preventDefault();
      }
    });

    win.once('ready-to-show', () => {
      if (!win.isDestroyed()) {
        win.showInactive();
      }
    });

    const scheduleBoundsSave = () => {
      if (entry.applyingBounds || entry.isLocked || win.isDestroyed()) return;
      if (entry.boundsTimer) {
        clearTimeout(entry.boundsTimer);
      }
      entry.boundsTimer = setTimeout(() => {
        entry.boundsTimer = null;
        if (win.isDestroyed()) return;
        const current = win.getBounds();
        void this.options.widgetRepo
          .updateWidget(entry.widgetId, {
            x: current.x,
            y: current.y,
            width: current.width,
            height: current.height,
          })
          .then(() => {
            this.options.entityBus.emitChange(
              'widgets',
              'updated',
              entry.widgetId
            );
          })
          .catch(() => {
            // Ignore transient persistence errors if widget was deleted concurrently
          });
      }, BOUNDS_DEBOUNCE_MS);
    };

    win.on('move', scheduleBoundsSave);
    win.on('resize', scheduleBoundsSave);

    win.on('closed', () => {
      if (entry.boundsTimer) {
        clearTimeout(entry.boundsTimer);
        entry.boundsTimer = null;
      }
      entry.unregisterEntityBus();
      entry.unregisterMetrics?.();
      this.windows.delete(entry.widgetId);
      this.updateMetricsRefCount();
    });

    if (devServerUrl) {
      const base = devServerUrl.replace(/\/$/, '');
      void win.loadURL(
        `${base}/widget.html?widgetId=${encodeURIComponent(inst.id)}`
      );
    } else {
      void win.loadFile(this.options.getWidgetHtmlPath(), {
        query: { widgetId: inst.id },
      });
    }

    if (
      safeBounds.x !== inst.x ||
      safeBounds.y !== inst.y ||
      safeBounds.width !== inst.width ||
      safeBounds.height !== inst.height
    ) {
      void this.options.widgetRepo
        .updateWidget(inst.id, {
          x: safeBounds.x,
          y: safeBounds.y,
          width: safeBounds.width,
          height: safeBounds.height,
        })
        .catch(() => undefined);
    }
  }

  private reconcileWindow(
    entry: ManagedWidgetEntry,
    inst: WidgetInstanceRecord
  ): void {
    const { win } = entry;
    if (win.isDestroyed()) {
      this.windows.delete(inst.id);
      this.spawnWidgetWindow(inst);
      return;
    }

    entry.isLocked = inst.isLocked;
    win.setMovable(!inst.isLocked);
    win.setResizable(!inst.isLocked);
    applyZMode(win, inst.zMode);

    const meta = WIDGET_DEFAULTS[inst.widgetType];
    const desired = clampBoundsToDisplays(
      { x: inst.x, y: inst.y, width: inst.width, height: inst.height },
      meta.minWidth,
      meta.minHeight
    );
    const current = win.getBounds();
    if (
      current.x !== desired.x ||
      current.y !== desired.y ||
      current.width !== desired.width ||
      current.height !== desired.height
    ) {
      entry.applyingBounds = true;
      try {
        win.setBounds(desired);
      } finally {
        entry.applyingBounds = false;
      }
    }
  }
}
