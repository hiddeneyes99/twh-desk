import type { IpcMain } from 'electron';
import type {
  CalendarRange,
  CreateCalendarEventInput,
  UpdateCalendarEventInput,
} from '../../shared/calendar';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { CalendarRepository } from '../db/repositories/calendar-repository';
import type { EntityBus } from '../events/entity-bus';

export interface CalendarIpcDeps {
  ipcMain: IpcMain;
  getCalendarRepo: () => CalendarRepository;
  entityBus: EntityBus;
}

export function registerCalendarIpc({
  ipcMain,
  getCalendarRepo,
  entityBus,
}: CalendarIpcDeps): void {
  ipcMain.handle(
    IPC_CHANNELS.CALENDAR_LIST_EVENTS,
    (_e, range?: CalendarRange) => getCalendarRepo().listEvents(range)
  );

  ipcMain.handle(
    IPC_CHANNELS.CALENDAR_LIST_UNIFIED,
    (_e, range?: CalendarRange) => getCalendarRepo().listUnified(range)
  );

  ipcMain.handle(IPC_CHANNELS.CALENDAR_GET_DAILY_STATS, (_e, date: string) =>
    getCalendarRepo().getDailyCompletionStats(date)
  );

  ipcMain.handle(
    IPC_CHANNELS.CALENDAR_CREATE_EVENT,
    async (_e, input: CreateCalendarEventInput) => {
      const created = await getCalendarRepo().createEvent(input);
      entityBus.emitChange('calendar', 'created', created.id);
      return created;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.CALENDAR_UPDATE_EVENT,
    async (_e, id: string, input: UpdateCalendarEventInput) => {
      const updated = await getCalendarRepo().updateEvent(id, input);
      entityBus.emitChange('calendar', 'updated', updated.id);
      return updated;
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.CALENDAR_DELETE_EVENT,
    async (_e, id: string) => {
      const deleted = await getCalendarRepo().deleteEvent(id);
      if (deleted) {
        entityBus.emitChange('calendar', 'deleted', id);
      }
      return deleted;
    }
  );
}
