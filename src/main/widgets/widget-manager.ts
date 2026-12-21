import { BrowserWindow, screen } from 'electron';
import path from 'node:path';
import type { SystemTelemetrySnapshot } from '../../shared/ipc';
import type { DesktopWidgetInstance, WidgetSize } from '../../shared/settings';
import { SystemTelemetrySampler } from './telemetry';

export type { SystemTelemetrySnapshot } from '../../shared/ipc';

const SIZE_MAP: Record<WidgetSize, { width: number; height: number }> = {
  S: { width: 250, height: 185 },
  M: { width: 320, height: 235 },
  L: { width: 410, height: 300 },
  W: { width: 490, height: 205 },
};

const CLOCK3D_SIZE_MAP: Record<WidgetSize, { width: number; height: number }> = {
  S: { width: 290, height: 155 },
  M: { width: 360, height: 190 },
  L: { width: 440, height: 230 },
  W: { width: 500, height: 205 },
};

function getWidgetDimensions(inst: DesktopWidgetInstance): {
  width: number;
  height: number;
} {
  if (
    typeof inst.width === 'number' &&
    typeof inst.height === 'number' &&
    inst.width >= 160 &&
    inst.height >= 110
  ) {
    return {
      width: Math.min(900, Math.round(inst.width)),
      height: Math.min(750, Math.round(inst.height)),
    };
  }
  if (inst.type === 'clock3d' || inst.type === 'neonclock') {
    return CLOCK3D_SIZE_MAP[inst.size] ?? CLOCK3D_SIZE_MAP.M;
  }
  return SIZE_MAP[inst.size] ?? SIZE_MAP.M;
}

export class DesktopWidgetManager {
  private readonly windows = new Map<string, BrowserWindow>();
  private readonly windowTypes = new Map<string, string>();
  private readonly telemetrySampler = new SystemTelemetrySampler();

  constructor(
    private readonly options: {
      devServerUrl?: string;
      preloadPath: string;
      distHtmlPath: string;
      onWidgetPositionChanged?: (id: string, x: number, y: number) => void;
    }
  ) {}

  public syncWidgets(
    widgets: DesktopWidgetInstance[],
    enabled: boolean,
    globalAlwaysOnTop = false
  ): number {
    if (!enabled) {
      this.closeAll();
      return 0;
    }

    const wantedIds = new Set(widgets.map((w) => w.id));
    for (const [id, win] of this.windows.entries()) {
      if (!wantedIds.has(id)) {
        if (!win.isDestroyed()) win.close();
        this.windows.delete(id);
      }
    }

    const workArea = screen.getPrimaryDisplay().workArea;

    widgets.forEach((inst, idx) => {
      const dims = getWidgetDimensions(inst);
      const existing = this.windows.get(inst.id);

      if (existing && !existing.isDestroyed()) {
        existing.setAlwaysOnTop(Boolean(inst.onTop || globalAlwaysOnTop));
        existing.setMovable(!inst.lock);
        existing.setResizable(!inst.lock);
        existing.setSize(dims.width, dims.height);
        existing.webContents.send('widget:updated', inst);
        return;
      }

      // Compute clean screen coordinates (clamp inside primary workArea)
      const rawX =
        inst.x >= 40
          ? workArea.x + inst.x
          : workArea.x + workArea.width - dims.width - 36 - (idx % 3) * 28;
      const rawY =
        inst.y >= 40
          ? workArea.y + inst.y
          : workArea.y + 42 + (idx % 4) * 56;
      const clampedX = Math.max(
        workArea.x,
        Math.min(workArea.x + workArea.width - dims.width, Math.round(rawX))
      );
      const clampedY = Math.max(
        workArea.y,
        Math.min(workArea.y + workArea.height - dims.height, Math.round(rawY))
      );

      const win = new BrowserWindow({
        width: dims.width,
        height: dims.height,
        x: clampedX,
        y: clampedY,
        frame: false,
        transparent: true,
        resizable: !inst.lock,
        movable: !inst.lock,
        skipTaskbar: true,
        hasShadow: false,
        alwaysOnTop: Boolean(inst.onTop || globalAlwaysOnTop),
        backgroundColor: '#00000000',
        show: false,
        webPreferences: {
          preload: this.options.preloadPath,
          contextIsolation: true,
          sandbox: true,
          nodeIntegration: false,
          webSecurity: true,
          allowRunningInsecureContent: false,
          spellcheck: false,
        },
      });

      const revealWidget = () => {
        if (win.isDestroyed()) return;
        const keepOnTop = Boolean(inst.onTop || globalAlwaysOnTop);
        if (!win.isVisible()) {
          win.showInactive();
        }
        // Temporarily raise above the main TWH Desk window on launch so Windows DWM
        // composites it in front, then restore configured alwaysOnTop state.
        win.setAlwaysOnTop(true);
        win.moveTop();
        if (!keepOnTop) {
          setTimeout(() => {
            if (!win.isDestroyed()) {
              win.setAlwaysOnTop(false);
            }
          }, 250);
        }
      };

      win.webContents.once('did-finish-load', () => {
        if (!win.isDestroyed()) {
          win.webContents.send('widget:updated', inst);
          revealWidget();
        }
      });

      win.once('ready-to-show', revealWidget);

      let moveTimer: NodeJS.Timeout | null = null;
      win.on('moved', () => {
        if (moveTimer) clearTimeout(moveTimer);
        moveTimer = setTimeout(() => {
          if (win.isDestroyed()) return;
          const [wx, wy] = win.getPosition();
          this.options.onWidgetPositionChanged?.(
            inst.id,
            Math.max(0, wx - workArea.x),
            Math.max(0, wy - workArea.y)
          );
        }, 300);
      });

      win.on('closed', () => {
        if (moveTimer) clearTimeout(moveTimer);
        this.windows.delete(inst.id);
        this.windowTypes.delete(inst.id);
      });

      const query = `?widgetId=${encodeURIComponent(inst.id)}`;
      if (this.options.devServerUrl) {
        void win.loadURL(`${this.options.devServerUrl}${query}`);
      } else {
        void win.loadFile(this.options.distHtmlPath, {
          search: `widgetId=${encodeURIComponent(inst.id)}`,
        });
      }

      this.windows.set(inst.id, win);
      this.windowTypes.set(inst.id, inst.type);
    });

    return this.windows.size;
  }

  public triggerQuickNote(
    notesInst: DesktopWidgetInstance,
    allCurrentWidgets: DesktopWidgetInstance[],
    globalAlwaysOnTop = false
  ): void {
    for (const [id, type] of this.windowTypes.entries()) {
      if (type === 'notes') {
        const win = this.windows.get(id);
        if (win && !win.isDestroyed()) {
          win.show();
          win.focus();
          win.moveTop();
          win.webContents.send('widget:quick-note-trigger');
          return;
        }
      }
    }

    const nextList = allCurrentWidgets.some((w) => w.id === notesInst.id)
      ? allCurrentWidgets
      : [...allCurrentWidgets, notesInst];
    this.syncWidgets(nextList, true, globalAlwaysOnTop);

    const created = this.windows.get(notesInst.id);
    if (created && !created.isDestroyed()) {
      created.webContents.once('did-finish-load', () => {
        if (!created.isDestroyed()) {
          created.show();
          created.focus();
          created.moveTop();
          created.webContents.send('widget:quick-note-trigger');
        }
      });
    }
  }

  public closeOne(id: string): void {
    const win = this.windows.get(id);
    if (win && !win.isDestroyed()) {
      win.close();
    }
    this.windows.delete(id);
  }

  public resizeOne(
    id: string,
    width: number,
    height: number,
    dx = 0,
    dy = 0
  ): { width: number; height: number; x: number; y: number } | null {
    const win = this.windows.get(id);
    if (!win || win.isDestroyed()) return null;

    const workArea = screen.getPrimaryDisplay().workArea;
    const bounds = win.getBounds();
    const nextW = Math.max(160, Math.min(900, Math.round(width)));
    const nextH = Math.max(110, Math.min(750, Math.round(height)));
    const nextX = Math.max(
      workArea.x,
      Math.min(workArea.x + workArea.width - nextW, Math.round(bounds.x + dx))
    );
    const nextY = Math.max(
      workArea.y,
      Math.min(workArea.y + workArea.height - nextH, Math.round(bounds.y + dy))
    );

    win.setBounds({ x: nextX, y: nextY, width: nextW, height: nextH });
    return {
      width: nextW,
      height: nextH,
      x: Math.max(0, nextX - workArea.x),
      y: Math.max(0, nextY - workArea.y),
    };
  }

  public moveOne(
    id: string,
    dx: number,
    dy: number
  ): { x: number; y: number } | null {
    const win = this.windows.get(id);
    if (!win || win.isDestroyed()) return null;

    const workArea = screen.getPrimaryDisplay().workArea;
    const bounds = win.getBounds();
    const nextX = Math.max(
      workArea.x,
      Math.min(workArea.x + workArea.width - bounds.width, Math.round(bounds.x + dx))
    );
    const nextY = Math.max(
      workArea.y,
      Math.min(workArea.y + workArea.height - bounds.height, Math.round(bounds.y + dy))
    );
    if (dx !== 0 || dy !== 0) {
      win.setBounds({
        x: nextX,
        y: nextY,
        width: bounds.width,
        height: bounds.height,
      });
    }
    return {
      x: Math.max(0, nextX - workArea.x),
      y: Math.max(0, nextY - workArea.y),
    };
  }

  public closeAll(): void {
    for (const win of this.windows.values()) {
      if (!win.isDestroyed()) {
        win.close();
      }
    }
    this.windows.clear();
  }

  public getTelemetry(): SystemTelemetrySnapshot {
    return this.telemetrySampler.sample();
  }
}

export function resolvePreloadPath(): string {
  return path.join(__dirname, '..', '..', 'preload', 'index.js');
}
