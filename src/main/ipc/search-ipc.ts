import type { IpcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { SearchRepository } from '../db/repositories/search-repository';

export interface SearchIpcDeps {
  ipcMain: IpcMain;
  getSearchRepo: () => SearchRepository;
}

export function registerSearchIpc({
  ipcMain,
  getSearchRepo,
}: SearchIpcDeps): void {
  ipcMain.handle(IPC_CHANNELS.SEARCH_GLOBAL, (_e, query: string) =>
    getSearchRepo().globalSearch(typeof query === 'string' ? query : '')
  );
}
