import type { BrowserWindow } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc';
import type {
  EntityChangedAction,
  EntityChangedEvent,
  EntityDomain,
} from '../../shared/workspace';

export class EntityBus {
  private readonly windows = new Set<BrowserWindow>();

  public registerWindow(win: BrowserWindow): () => void {
    this.windows.add(win);
    const cleanup = () => {
      this.windows.delete(win);
    };
    win.once('closed', cleanup);
    return cleanup;
  }

  public unregisterWindow(win: BrowserWindow): void {
    this.windows.delete(win);
  }

  public emitChange(
    domain: EntityDomain,
    action: EntityChangedAction,
    entityId?: string
  ): void {
    this.emitEvent({
      domain,
      action,
      entityId,
      timestamp: new Date().toISOString(),
    });
  }

  public emitEvent(event: EntityChangedEvent): void {
    for (const win of this.windows) {
      if (win.isDestroyed() || win.webContents.isDestroyed()) {
        this.windows.delete(win);
        continue;
      }
      win.webContents.send(IPC_CHANNELS.ENTITY_CHANGED, event);
    }
  }
}

export const entityBus = new EntityBus();
