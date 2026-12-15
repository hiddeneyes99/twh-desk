import path from 'node:path';
import { app, dialog, type BrowserWindow, type IpcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc';
import type {
  SettingsSectionKey,
  SettingsState,
  StorageStatus,
} from '../../shared/settings';
import type { SettingsRepository } from '../db/repositories/settings-repository';
import type { EntityBus } from '../events/entity-bus';
import type { NotificationService } from '../services/notification-service';
import type { StorageMigrationService } from '../services/storage-migration-service';

export interface StorageRecoveryIpcDeps {
  ipcMain: IpcMain;
  getMainWindow: () => BrowserWindow | null;
  getStorageStatus: () => StorageStatus;
  retryStorageMount: () => Promise<StorageStatus>;
  reinitializeWorkspace: (dataRoot: string) => Promise<StorageStatus>;
}

export function registerStorageRecoveryIpc({
  ipcMain,
  getMainWindow,
  getStorageStatus,
  retryStorageMount,
  reinitializeWorkspace,
}: StorageRecoveryIpcDeps): void {
  ipcMain.handle(IPC_CHANNELS.APP_GET_STORAGE_STATUS, () => getStorageStatus());

  ipcMain.handle(IPC_CHANNELS.STORAGE_PICK_DIRECTORY, async () => {
    const win = getMainWindow();
    const result = win
      ? await dialog.showOpenDialog(win, {
          title: 'Select TWH Desk Data Folder',
          properties: ['openDirectory', 'createDirectory'],
        })
      : await dialog.showOpenDialog({
          title: 'Select TWH Desk Data Folder',
          properties: ['openDirectory', 'createDirectory'],
        });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  ipcMain.handle(IPC_CHANNELS.STORAGE_RETRY_MOUNT, () => retryStorageMount());

  ipcMain.handle(
    IPC_CHANNELS.STORAGE_REINITIALIZE_WORKSPACE,
    (_e, dataRoot: string) => reinitializeWorkspace(dataRoot)
  );
}

export interface SettingsIpcDeps {
  ipcMain: IpcMain;
  getMainWindow: () => BrowserWindow | null;
  getSettingsRepo: () => SettingsRepository;
  getMigrationService: () => StorageMigrationService;
  getNotificationService: () => NotificationService;
  entityBus: EntityBus;
  applyLoginItemSetting?: (openAtLogin: boolean) => void;
}

function defaultApplyLoginItemSetting(openAtLogin: boolean): void {
  try {
    if (typeof app?.setLoginItemSettings === 'function') {
      app.setLoginItemSettings({ openAtLogin });
    }
  } catch {
    // Ignore unsupported platform/dev environment errors
  }
}

export function registerSettingsIpc({
  ipcMain,
  getMainWindow,
  getSettingsRepo,
  getMigrationService,
  getNotificationService,
  entityBus,
  applyLoginItemSetting = defaultApplyLoginItemSetting,
}: SettingsIpcDeps): void {
  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET_ALL, () =>
    getSettingsRepo().getAll()
  );

  ipcMain.handle(
    IPC_CHANNELS.SETTINGS_UPDATE_SECTION,
    async <K extends SettingsSectionKey>(
      _e: unknown,
      section: K,
      patch: Partial<SettingsState[K]>
    ) => {
      const updated = await getSettingsRepo().updateSection(section, patch);
      if (
        section === 'general' &&
        patch &&
        typeof patch === 'object' &&
        'startWithWindows' in patch
      ) {
        applyLoginItemSetting(Boolean(updated.general.startWithWindows));
      }
      entityBus.emitChange('settings', 'updated', section);
      return updated;
    }
  );

  ipcMain.handle(IPC_CHANNELS.SETTINGS_RESET, async () => {
    const reset = await getSettingsRepo().resetAll();
    applyLoginItemSetting(reset.general.startWithWindows);
    entityBus.emitChange('settings', 'synced');
    return reset;
  });

  ipcMain.handle(IPC_CHANNELS.STORAGE_GET_USAGE, () =>
    getMigrationService().getStorageUsage()
  );

  ipcMain.handle(
    IPC_CHANNELS.STORAGE_MIGRATE_LOCATION,
    (_e, destPath: string) =>
      getMigrationService().migrateDataLocation(destPath)
  );

  ipcMain.handle(IPC_CHANNELS.STORAGE_CREATE_BACKUP, () =>
    getMigrationService().createBackup()
  );

  ipcMain.handle(IPC_CHANNELS.STORAGE_LIST_BACKUPS, () =>
    getMigrationService().listBackups()
  );

  ipcMain.handle(
    IPC_CHANNELS.STORAGE_RESTORE_BACKUP,
    (_e, backupPath: string) =>
      getMigrationService().restoreBackup(backupPath)
  );

  ipcMain.handle(IPC_CHANNELS.STORAGE_EXPORT_ALL, async () => {
    const settings = await getSettingsRepo().getAll();
    const usage = getMigrationService().getStorageUsage();
    const baseDir =
      settings.integrations.defaultExportDirectory.trim() ||
      path.join(usage.dataRoot, 'Exports');
    const stamp = new Date().toISOString().slice(0, 10);
    const defaultPath = path.join(baseDir, `twh-desk-export-${stamp}.json`);
    const win = getMainWindow();
    const dialogOpts = {
      title: 'Export Workspace Data (JSON)',
      defaultPath,
      filters: [{ name: 'JSON Archive', extensions: ['json'] }],
    };
    const result = win
      ? await dialog.showSaveDialog(win, dialogOpts)
      : await dialog.showSaveDialog(dialogOpts);
    if (result.canceled || !result.filePath) {
      return { cancelled: true };
    }
    return getMigrationService().exportAllData(result.filePath);
  });

  ipcMain.handle(IPC_CHANNELS.STORAGE_IMPORT_ALL, async () => {
    const settings = await getSettingsRepo().getAll();
    const win = getMainWindow();
    const dialogOpts = {
      title: 'Import Workspace Data (JSON)',
      properties: ['openFile'] as ('openFile')[],
      filters: [{ name: 'JSON Archive', extensions: ['json'] }],
    };
    const result = win
      ? await dialog.showOpenDialog(win, dialogOpts)
      : await dialog.showOpenDialog(dialogOpts);
    if (result.canceled || result.filePaths.length === 0) {
      return { cancelled: true };
    }
    return getMigrationService().importAllData(
      result.filePaths[0],
      settings.integrations.jsonImportConflictStrategy
    );
  });

  ipcMain.handle(IPC_CHANNELS.STORAGE_INTEGRITY_CHECK, () =>
    getMigrationService().runIntegrityCheck()
  );

  ipcMain.handle(
    IPC_CHANNELS.STORAGE_RESET_WORKSPACE,
    (_e, confirmPhrase: string) =>
      getMigrationService().resetWorkspace(confirmPhrase)
  );

  ipcMain.handle(IPC_CHANNELS.NOTIFICATIONS_SEND_TEST, () =>
    getNotificationService().sendTestNotification()
  );

  ipcMain.handle(IPC_CHANNELS.NOTIFICATIONS_GET, () =>
    getNotificationService().getNotificationAlerts()
  );
}
