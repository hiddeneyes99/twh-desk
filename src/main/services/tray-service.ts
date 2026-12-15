import fs from 'node:fs';
import { Menu, Tray, nativeImage, type BrowserWindow } from 'electron';

export interface TrayServiceOptions {
  iconPath: string;
  getMainWindow: () => BrowserWindow | null;
  onShowMainWindow: () => void;
  onHideMainWindow?: () => void;
  onToggleWidgets: () => void;
  onQuickAddTask: () => void;
  onQuit: () => void;
}

export class TrayService {
  private readonly options: TrayServiceOptions;
  private tray: Tray | null = null;

  constructor(options: TrayServiceOptions) {
    this.options = options;
  }

  public init(): Tray {
    if (this.tray && !this.tray.isDestroyed()) {
      return this.tray;
    }

    let icon = fs.existsSync(this.options.iconPath)
      ? nativeImage.createFromPath(this.options.iconPath)
      : nativeImage.createEmpty();

    if (!icon.isEmpty()) {
      icon = icon.resize({ width: 16, height: 16 });
    }

    const tray = new Tray(icon);
    tray.setToolTip('TWH Desk — Command Center');

    tray.on('double-click', () => {
      this.options.onShowMainWindow();
    });

    tray.on('click', () => {
      this.rebuildMenu();
    });

    this.tray = tray;
    this.rebuildMenu();
    return tray;
  }

  public rebuildMenu(): void {
    if (!this.tray || this.tray.isDestroyed()) return;
    const win = this.options.getMainWindow();
    const isVisible = Boolean(win && !win.isDestroyed() && win.isVisible() && !win.isMinimized());

    const menu = Menu.buildFromTemplate([
      {
        label: isVisible ? 'Hide TWH Desk' : 'Open TWH Desk',
        click: () => {
          const current = this.options.getMainWindow();
          if (current && !current.isDestroyed() && current.isVisible() && !current.isMinimized()) {
            if (this.options.onHideMainWindow) {
              this.options.onHideMainWindow();
            } else {
              current.hide();
            }
          } else {
            this.options.onShowMainWindow();
          }
          this.rebuildMenu();
        },
      },
      {
        label: 'Toggle Desktop Widgets',
        click: () => {
          this.options.onToggleWidgets();
        },
      },
      {
        label: 'Quick Add Task',
        click: () => {
          this.options.onShowMainWindow();
          this.options.onQuickAddTask();
        },
      },
      { type: 'separator' },
      {
        label: 'Quit TWH Desk',
        click: () => {
          this.options.onQuit();
        },
      },
    ]);

    this.tray.setContextMenu(menu);
  }

  public destroy(): void {
    if (this.tray && !this.tray.isDestroyed()) {
      this.tray.destroy();
    }
    this.tray = null;
  }
}
