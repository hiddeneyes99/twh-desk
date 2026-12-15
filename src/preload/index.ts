import { contextBridge, ipcRenderer } from 'electron';
import type { AppInfo, DatabaseHealthSummary, TwhDeskApi } from '../shared/ipc';
import type {
  CompleteTaskResult,
  CreateSubtaskInput,
  CreateTaskInput,
  SubtaskRecord,
  TaskRecord,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from '../shared/tasks';

// Keep channel literals inline because sandboxed preloads cannot require local modules.
const api: TwhDeskApi = {
  getAppInfo: (): Promise<AppInfo> => ipcRenderer.invoke('app:get-info'),
  onNavCommand: (callback: (direction: 'back' | 'forward') => void): (() => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      direction: 'back' | 'forward'
    ) => {
      callback(direction);
    };
    ipcRenderer.on('app:nav-command', listener);
    return () => {
      ipcRenderer.removeListener('app:nav-command', listener);
    };
  },
  getDatabaseHealth: (): Promise<DatabaseHealthSummary> =>
    ipcRenderer.invoke('db:get-health'),
  minimizeWindow: (): Promise<void> => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: (): Promise<boolean> =>
    ipcRenderer.invoke('window:toggle-maximize'),
  closeWindow: (): Promise<void> => ipcRenderer.invoke('window:close'),
  isWindowMaximized: (): Promise<boolean> =>
    ipcRenderer.invoke('window:is-maximized'),
  listTasks: (): Promise<TaskRecord[]> => ipcRenderer.invoke('tasks:list'),
  getTask: (id: string): Promise<TaskRecord | null> =>
    ipcRenderer.invoke('tasks:get', id),
  createTask: (input: CreateTaskInput): Promise<TaskRecord> =>
    ipcRenderer.invoke('tasks:create', input),
  updateTask: (id: string, input: UpdateTaskInput): Promise<TaskRecord> =>
    ipcRenderer.invoke('tasks:update', id, input),
  completeTask: (id: string): Promise<CompleteTaskResult> =>
    ipcRenderer.invoke('tasks:complete', id),
  reopenTask: (id: string): Promise<TaskRecord> =>
    ipcRenderer.invoke('tasks:reopen', id),
  deleteTask: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('tasks:delete', id),
  createSubtask: (input: CreateSubtaskInput): Promise<SubtaskRecord> =>
    ipcRenderer.invoke('subtasks:create', input),
  toggleSubtask: (id: string): Promise<SubtaskRecord> =>
    ipcRenderer.invoke('subtasks:toggle', id),
  updateSubtask: (id: string, input: UpdateSubtaskInput): Promise<SubtaskRecord> =>
    ipcRenderer.invoke('subtasks:update', id, input),
  deleteSubtask: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('subtasks:delete', id),
};

contextBridge.exposeInMainWorld('twhDesk', api);
