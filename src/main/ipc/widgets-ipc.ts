import type { IpcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc';
import type {
  SaveWidgetStylePresetInput,
  UpdateWidgetInput,
  WidgetType,
} from '../../shared/widgets';
import type { WidgetRepository } from '../db/repositories/widget-repository';
import type { EntityBus } from '../events/entity-bus';
import type { SystemMetricsService } from '../services/system-metrics-service';
import type { WidgetWindowManager } from '../services/widget-window-manager';

export interface WidgetsIpcDeps {
  ipcMain: IpcMain;
  getWidgetRepo: () => WidgetRepository;
  getWidgetWindowManager: () => WidgetWindowManager;
  getSystemMetricsService: () => SystemMetricsService;
  entityBus: EntityBus;
  onGlobalVisibilityChanged?: (visible: boolean) => Promise<void> | void;
}

export function registerWidgetsIpc({
  ipcMain,
  getWidgetRepo,
  getWidgetWindowManager,
  getSystemMetricsService,
  entityBus,
  onGlobalVisibilityChanged,
}: WidgetsIpcDeps): void {
  ipcMain.handle(
    IPC_CHANNELS.WIDGETS_LIST_INSTANCES,
    (_e, presetId?: string) => getWidgetRepo().listInstances(presetId)
  );

  ipcMain.handle(
    IPC_CHANNELS.WIDGETS_SPAWN,
    async (_e, widgetType: WidgetType) => {
      const created = await getWidgetRepo().spawnWidget(widgetType);
      await getWidgetWindowManager().syncWidget(created.id);
      entityBus.emitChange('widgets', 'created', created.id);
      return created;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.WIDGETS_UPDATE,
    async (_e, id: string, patch: UpdateWidgetInput) => {
      const updated = await getWidgetRepo().updateWidget(id, patch);
      await getWidgetWindowManager().syncWidget(updated.id);
      entityBus.emitChange('widgets', 'updated', updated.id);
      return updated;
    }
  );

  ipcMain.handle(IPC_CHANNELS.WIDGETS_DELETE, async (_e, id: string) => {
    const deleted = await getWidgetRepo().deleteWidget(id);
    if (deleted) {
      getWidgetWindowManager().closeWidgetWindow(id);
      entityBus.emitChange('widgets', 'deleted', id);
    }
    return deleted;
  });

  ipcMain.handle(
    IPC_CHANNELS.WIDGETS_TOGGLE_ALL,
    async (_e, visible?: boolean) => {
      const nextVisible = await getWidgetWindowManager().setGlobalVisible(
        visible
      );
      await onGlobalVisibilityChanged?.(nextVisible);
      entityBus.emitChange('widgets', 'synced');
      return nextVisible;
    }
  );

  ipcMain.handle(IPC_CHANNELS.WIDGETS_LIST_STYLE_PRESETS, () =>
    getWidgetRepo().listStylePresets()
  );

  ipcMain.handle(
    IPC_CHANNELS.WIDGETS_SAVE_STYLE_PRESET,
    async (_e, input: SaveWidgetStylePresetInput) => {
      const saved = await getWidgetRepo().saveStylePreset(input);
      entityBus.emitChange('widgets', 'updated', saved.id);
      return saved;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.WIDGETS_APPLY_STYLE_TO_ALL,
    async (_e, stylePresetId: string) => {
      await getWidgetRepo().applyStylePresetToAll(stylePresetId);
      await getWidgetWindowManager().syncAllWindows();
      entityBus.emitChange('widgets', 'updated');
    }
  );

  ipcMain.handle(IPC_CHANNELS.WIDGETS_LIST_LAYOUT_PRESETS, () =>
    getWidgetRepo().listLayoutPresets()
  );

  ipcMain.handle(
    IPC_CHANNELS.WIDGETS_SAVE_LAYOUT_PRESET,
    async (_e, name: string) => {
      const saved = await getWidgetRepo().saveLayoutPreset(name);
      entityBus.emitChange('widgets', 'created', saved.id);
      return saved;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.WIDGETS_APPLY_LAYOUT_PRESET,
    async (_e, presetId: string) => {
      const instances = await getWidgetRepo().applyLayoutPreset(presetId);
      await getWidgetWindowManager().syncAllWindows();
      entityBus.emitChange('widgets', 'synced', presetId);
      return instances;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.WIDGETS_DELETE_LAYOUT_PRESET,
    async (_e, presetId: string) => {
      const deleted = await getWidgetRepo().deleteLayoutPreset(presetId);
      if (deleted) {
        await getWidgetWindowManager().syncAllWindows();
        entityBus.emitChange('widgets', 'deleted', presetId);
      }
      return deleted;
    }
  );

  ipcMain.handle(IPC_CHANNELS.WIDGETS_GET_SYSTEM_METRICS, () =>
    getSystemMetricsService().getSnapshot()
  );

  ipcMain.handle(
    IPC_CHANNELS.WIDGETS_SUBSCRIBE_METRICS,
    (event, enabled: boolean) => {
      getSystemMetricsService().subscribeWebContents(event.sender, enabled);
    }
  );
}
