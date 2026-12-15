import { BrowserWindow, type IpcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { FocusTimerAction, FocusTimerState } from '../../shared/widgets';
import type {
  CreateInboxItemInput,
  CreateTimeEntryInput,
  TimeEntriesFilter,
} from '../../shared/workspace';
import type { SettingsRepository } from '../db/repositories/settings-repository';
import type { WorkspaceToolsRepository } from '../db/repositories/workspace-tools-repository';
import type { EntityBus } from '../events/entity-bus';
import type { NotificationService } from '../services/notification-service';

export interface WorkspaceToolsIpcDeps {
  ipcMain: IpcMain;
  getWorkspaceRepo: () => WorkspaceToolsRepository;
  getSettingsRepo?: () => SettingsRepository;
  getNotificationService?: () => NotificationService;
  entityBus: EntityBus;
  broadcastFocusTick?: (state: FocusTimerState) => void;
}

function defaultBroadcastFocusTick(state: FocusTimerState): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (win.isDestroyed() || win.webContents.isDestroyed()) continue;
    win.webContents.send(IPC_CHANNELS.FOCUS_TICK, state);
  }
}

export function registerWorkspaceToolsIpc({
  ipcMain,
  getWorkspaceRepo,
  getSettingsRepo,
  getNotificationService,
  entityBus,
  broadcastFocusTick = defaultBroadcastFocusTick,
}: WorkspaceToolsIpcDeps): { dispose: () => void } {
  let focusState: FocusTimerState = {
    status: 'idle',
    remainingSeconds: 25 * 60,
    durationSeconds: 25 * 60,
    completedSessions: 0,
    activeTaskId: null,
    activeTaskTitle: null,
    updatedAt: new Date().toISOString(),
  };

  let tickHandle: ReturnType<typeof setInterval> | null = null;
  let sessionStartedAt: string | null = null;

  const stopTimerInterval = (): void => {
    if (tickHandle) {
      clearInterval(tickHandle);
      tickHandle = null;
    }
  };

  const snapshotState = (): FocusTimerState => ({ ...focusState });

  const emitFocusTick = (): void => {
    broadcastFocusTick(snapshotState());
  };

  const completeFocusSession = async (): Promise<FocusTimerState> => {
    stopTimerInterval();
    const elapsedSeconds = Math.max(
      60,
      focusState.durationSeconds - focusState.remainingSeconds
    );
    const durationMinutes = Math.max(1, Math.round(elapsedSeconds / 60));
    const nowIso = new Date().toISOString();

    try {
      const entry = await getWorkspaceRepo().createTimeEntry({
        taskId: focusState.activeTaskId,
        label: focusState.activeTaskTitle
          ? `Focus: ${focusState.activeTaskTitle}`
          : 'Focus Session',
        startedAt: sessionStartedAt ?? undefined,
        endedAt: nowIso,
        durationMinutes,
        isFocusSession: true,
      });
      entityBus.emitChange('time_entries', 'created', entry.id);
      if (entry.taskId) {
        entityBus.emitChange('tasks', 'updated', entry.taskId);
      }
    } catch {
      // Do not break timer reset if DB logging fails transiently
    }

    if (getNotificationService && getSettingsRepo) {
      try {
        const settings = await getSettingsRepo().getAll();
        if (
          settings.notifications.nativeNotificationsEnabled &&
          settings.notifications.focusCompleteAlert
        ) {
          getNotificationService().notify({
            title: 'Focus Session Complete',
            body: focusState.activeTaskTitle
              ? `Logged ${durationMinutes}m on "${focusState.activeTaskTitle}".`
              : `Logged ${durationMinutes}m focus session.`,
            silent: !settings.notifications.soundEnabled,
            target: { route: 'time-tracker' },
          });
        }
      } catch {
        // Ignore notification errors
      }
    }

    sessionStartedAt = null;
    focusState = {
      ...focusState,
      status: 'idle',
      remainingSeconds: focusState.durationSeconds,
      completedSessions: focusState.completedSessions + 1,
      updatedAt: nowIso,
    };
    emitFocusTick();
    entityBus.emitChange('focus_state', 'completed');
    return snapshotState();
  };

  const startTimerInterval = (): void => {
    stopTimerInterval();
    tickHandle = setInterval(() => {
      if (focusState.status !== 'running') {
        stopTimerInterval();
        return;
      }
      if (focusState.remainingSeconds <= 1) {
        focusState = {
          ...focusState,
          remainingSeconds: 0,
          updatedAt: new Date().toISOString(),
        };
        void completeFocusSession();
        return;
      }
      focusState = {
        ...focusState,
        remainingSeconds: focusState.remainingSeconds - 1,
        updatedAt: new Date().toISOString(),
      };
      emitFocusTick();
    }, 1000);
    tickHandle.unref?.();
  };

  // =========================================================================
  // Inbox IPC
  // =========================================================================

  ipcMain.handle(IPC_CHANNELS.INBOX_LIST, () =>
    getWorkspaceRepo().listInboxItems()
  );

  ipcMain.handle(
    IPC_CHANNELS.INBOX_CREATE,
    async (_e, input: CreateInboxItemInput) => {
      const created = await getWorkspaceRepo().createInboxItem(input);
      entityBus.emitChange('inbox', 'created', created.id);
      return created;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.INBOX_CONVERT,
    async (
      _e,
      id: string,
      target: 'task' | 'note',
      projectId?: string | null
    ) => {
      const result = await getWorkspaceRepo().convertInboxItem(
        id,
        target,
        projectId
      );
      entityBus.emitChange('inbox', 'updated', result.inboxItem.id);
      entityBus.emitChange(
        target === 'task' ? 'tasks' : 'notes',
        'created',
        result.createdId
      );
      if (projectId) {
        entityBus.emitChange('projects', 'updated', projectId);
      }
      return result;
    }
  );

  ipcMain.handle(IPC_CHANNELS.INBOX_ARCHIVE, async (_e, id: string) => {
    const archived = await getWorkspaceRepo().archiveInboxItem(id);
    entityBus.emitChange('inbox', 'updated', archived.id);
    return archived;
  });

  // =========================================================================
  // Time Tracker & Insights IPC
  // =========================================================================

  ipcMain.handle(
    IPC_CHANNELS.TIME_ENTRIES_LIST,
    (_e, filter?: TimeEntriesFilter) =>
      getWorkspaceRepo().listTimeEntries(filter)
  );

  ipcMain.handle(
    IPC_CHANNELS.TIME_ENTRIES_CREATE,
    async (_e, input: CreateTimeEntryInput) => {
      const created = await getWorkspaceRepo().createTimeEntry(input);
      entityBus.emitChange('time_entries', 'created', created.id);
      if (created.taskId) {
        entityBus.emitChange('tasks', 'updated', created.taskId);
      }
      if (created.projectId) {
        entityBus.emitChange('projects', 'updated', created.projectId);
      }
      return created;
    }
  );

  ipcMain.handle(IPC_CHANNELS.TIME_ENTRIES_DELETE, async (_e, id: string) => {
    const deleted = await getWorkspaceRepo().deleteTimeEntry(id);
    if (deleted) {
      entityBus.emitChange('time_entries', 'deleted', id);
      entityBus.emitChange('tasks', 'synced');
    }
    return deleted;
  });

  ipcMain.handle(IPC_CHANNELS.INSIGHTS_GET_SUMMARY, (_e, days: number) =>
    getWorkspaceRepo().getInsightsSummary(days)
  );

  // =========================================================================
  // Focus Timer Controller IPC
  // =========================================================================

  ipcMain.handle(IPC_CHANNELS.FOCUS_GET_STATE, async () => {
    if (focusState.status === 'idle' && getSettingsRepo) {
      try {
        const settings = await getSettingsRepo().getAll();
        const configuredSecs =
          Math.max(1, settings.dashboard.focusDurationMinutes) * 60;
        if (focusState.durationSeconds !== configuredSecs) {
          focusState = {
            ...focusState,
            durationSeconds: configuredSecs,
            remainingSeconds: configuredSecs,
          };
        }
      } catch {
        // Keep current duration on error
      }
    }
    return snapshotState();
  });

  ipcMain.handle(
    IPC_CHANNELS.FOCUS_CONTROL,
    async (
      _e,
      action: FocusTimerAction,
      payload?: {
        taskId?: string | null;
        taskTitle?: string | null;
        durationMinutes?: number;
      }
    ) => {
      const nowIso = new Date().toISOString();

      if (action === 'start') {
        let nextDurationSecs = focusState.durationSeconds;
        if (payload?.durationMinutes && payload.durationMinutes > 0) {
          nextDurationSecs = Math.round(payload.durationMinutes) * 60;
        } else if (focusState.status === 'idle' && getSettingsRepo) {
          try {
            const settings = await getSettingsRepo().getAll();
            nextDurationSecs =
              Math.max(1, settings.dashboard.focusDurationMinutes) * 60;
          } catch {
            // Keep existing duration
          }
        }

        const resetRemaining =
          focusState.status === 'idle' ||
          (payload?.durationMinutes &&
            Math.round(payload.durationMinutes) * 60 !==
              focusState.durationSeconds);

        if (!sessionStartedAt || focusState.status === 'idle') {
          sessionStartedAt = nowIso;
        }

        focusState = {
          ...focusState,
          status: 'running',
          durationSeconds: nextDurationSecs,
          remainingSeconds: resetRemaining
            ? nextDurationSecs
            : focusState.remainingSeconds,
          activeTaskId:
            payload?.taskId !== undefined
              ? payload.taskId
              : focusState.activeTaskId,
          activeTaskTitle:
            payload?.taskTitle !== undefined
              ? payload.taskTitle
              : focusState.activeTaskTitle,
          updatedAt: nowIso,
        };
        startTimerInterval();
        emitFocusTick();
        entityBus.emitChange('focus_state', 'updated');
        return snapshotState();
      }

      if (action === 'pause') {
        stopTimerInterval();
        focusState = {
          ...focusState,
          status: focusState.status === 'running' ? 'paused' : focusState.status,
          updatedAt: nowIso,
        };
        emitFocusTick();
        entityBus.emitChange('focus_state', 'updated');
        return snapshotState();
      }

      if (action === 'reset') {
        stopTimerInterval();
        sessionStartedAt = null;
        const nextDurationSecs =
          payload?.durationMinutes && payload.durationMinutes > 0
            ? Math.round(payload.durationMinutes) * 60
            : focusState.durationSeconds;
        focusState = {
          ...focusState,
          status: 'idle',
          durationSeconds: nextDurationSecs,
          remainingSeconds: nextDurationSecs,
          activeTaskId:
            payload?.taskId !== undefined
              ? payload.taskId
              : focusState.activeTaskId,
          activeTaskTitle:
            payload?.taskTitle !== undefined
              ? payload.taskTitle
              : focusState.activeTaskTitle,
          updatedAt: nowIso,
        };
        emitFocusTick();
        entityBus.emitChange('focus_state', 'updated');
        return snapshotState();
      }

      if (action === 'complete') {
        return completeFocusSession();
      }

      return snapshotState();
    }
  );

  return {
    dispose: stopTimerInterval,
  };
}
