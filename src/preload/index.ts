import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type {
  AppInfo,
  DatabaseHealthSummary,
  SystemTelemetrySnapshot,
  TwhDeskApi,
} from '../shared/ipc';
import type {
  CompleteTaskResult,
  CreateSubtaskInput,
  CreateTaskInput,
  SubtaskRecord,
  TaskRecord,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from '../shared/tasks';
import type {
  CreateMilestoneInput,
  CreateProjectInput,
  CreateProjectNoteInput,
  CreateResourceInput,
  ProjectMilestoneRecord,
  ProjectNoteRecord,
  ProjectRecord,
  ProjectResourceRecord,
  UpdateMilestoneInput,
  UpdateProjectInput,
  UpdateProjectNoteInput,
} from '../shared/projects';
import type {
  CreateNoteAttachmentInput,
  CreateNoteFolderInput,
  CreateNoteInput,
  NoteAttachmentRecord,
  NoteExportFormat,
  NoteFolderRecord,
  NoteRecord,
  UpdateNoteFolderInput,
  UpdateNoteInput,
} from '../shared/notes';
import type {
  AppSettings,
  DesktopWidgetInstance,
  StorageBackupItem,
  StorageStatsSummary,
} from '../shared/settings';
import type {
  CreateReminderInput,
  ReminderRecord,
  ReminderTargetType,
  UpdateReminderInput,
} from '../shared/reminders';
import type {
  CalendarEventRecord,
  CreateCalendarEventInput,
  UpdateCalendarEventInput,
} from '../shared/calendar';
import type {
  CreateWorkspaceFolderInput,
  CreateWorkspaceTextFileInput,
  ExplorerSnapshot,
  ImportWorkspaceFilesInput,
  UpdateWorkspaceFileInput,
  UpdateWorkspaceFolderInput,
  WorkspaceFileRecord,
  WorkspaceFolderRecord,
} from '../shared/explorer';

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
  listProjects: (): Promise<ProjectRecord[]> =>
    ipcRenderer.invoke('projects:list'),
  getProject: (id: string): Promise<ProjectRecord | null> =>
    ipcRenderer.invoke('projects:get', id),
  createProject: (input: CreateProjectInput): Promise<ProjectRecord> =>
    ipcRenderer.invoke('projects:create', input),
  updateProject: (
    id: string,
    input: UpdateProjectInput
  ): Promise<ProjectRecord> => ipcRenderer.invoke('projects:update', id, input),
  deleteProject: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('projects:delete', id),
  pickProjectImage: (): Promise<string | null> =>
    ipcRenderer.invoke('projects:pick-image'),
  saveCroppedProjectImage: (dataUrl: string): Promise<string> =>
    ipcRenderer.invoke('projects:save-cropped-image', dataUrl),
  loadImageForCrop: (imageSrc: string): Promise<string> =>
    ipcRenderer.invoke('projects:load-image-data', imageSrc),
  createMilestone: (
    input: CreateMilestoneInput
  ): Promise<ProjectMilestoneRecord> =>
    ipcRenderer.invoke('milestones:create', input),
  toggleMilestone: (id: string): Promise<ProjectMilestoneRecord> =>
    ipcRenderer.invoke('milestones:toggle', id),
  updateMilestone: (
    id: string,
    input: UpdateMilestoneInput
  ): Promise<ProjectMilestoneRecord> =>
    ipcRenderer.invoke('milestones:update', id, input),
  deleteMilestone: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('milestones:delete', id),
  createResource: (
    input: CreateResourceInput
  ): Promise<ProjectResourceRecord> =>
    ipcRenderer.invoke('resources:create', input),
  deleteResource: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('resources:delete', id),
  pickResourceFile: (): Promise<{ title: string; pathOrUrl: string } | null> =>
    ipcRenderer.invoke('resources:pick-file'),
  openResourcePath: (pathOrUrl: string): Promise<void> =>
    ipcRenderer.invoke('resources:open-path', pathOrUrl),
  createProjectNote: (
    input: CreateProjectNoteInput
  ): Promise<ProjectNoteRecord> =>
    ipcRenderer.invoke('project-notes:create', input),
  updateProjectNote: (
    id: string,
    input: UpdateProjectNoteInput
  ): Promise<ProjectNoteRecord> =>
    ipcRenderer.invoke('project-notes:update', id, input),
  deleteProjectNote: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('project-notes:delete', id),
  listNotes: (): Promise<NoteRecord[]> => ipcRenderer.invoke('notes:list'),
  getNote: (id: string): Promise<NoteRecord | null> =>
    ipcRenderer.invoke('notes:get', id),
  createNote: (input: CreateNoteInput): Promise<NoteRecord> =>
    ipcRenderer.invoke('notes:create', input),
  updateNote: (id: string, input: UpdateNoteInput): Promise<NoteRecord> =>
    ipcRenderer.invoke('notes:update', id, input),
  deleteNote: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('notes:delete', id),
  listNoteFolders: (): Promise<NoteFolderRecord[]> =>
    ipcRenderer.invoke('note-folders:list'),
  createNoteFolder: (
    input: CreateNoteFolderInput
  ): Promise<NoteFolderRecord> => ipcRenderer.invoke('note-folders:create', input),
  updateNoteFolder: (
    id: string,
    input: UpdateNoteFolderInput
  ): Promise<NoteFolderRecord> =>
    ipcRenderer.invoke('note-folders:update', id, input),
  deleteNoteFolder: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('note-folders:delete', id),
  pickNoteAttachment: (): Promise<{
    title: string;
    filePath: string;
    mimeType: string;
    sizeBytes: number;
  } | null> => ipcRenderer.invoke('note-attachments:pick'),
  createNoteAttachment: (
    input: CreateNoteAttachmentInput
  ): Promise<NoteAttachmentRecord> =>
    ipcRenderer.invoke('note-attachments:create', input),
  deleteNoteAttachment: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('note-attachments:delete', id),
  exportNote: (input: {
    title: string;
    content: string;
    htmlBody: string;
    format: NoteExportFormat;
  }): Promise<string | null> => ipcRenderer.invoke('notes:export', input),
  listExplorer: (): Promise<ExplorerSnapshot> =>
    ipcRenderer.invoke('explorer:list'),
  createWorkspaceFolder: (
    input: CreateWorkspaceFolderInput
  ): Promise<WorkspaceFolderRecord> =>
    ipcRenderer.invoke('explorer:create-folder', input),
  updateWorkspaceFolder: (
    id: string,
    input: UpdateWorkspaceFolderInput
  ): Promise<WorkspaceFolderRecord> =>
    ipcRenderer.invoke('explorer:update-folder', id, input),
  deleteWorkspaceFolder: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('explorer:delete-folder', id),
  importWorkspaceFiles: (
    input: ImportWorkspaceFilesInput
  ): Promise<WorkspaceFileRecord[]> =>
    ipcRenderer.invoke('explorer:import-files', input),
  createWorkspaceTextFile: (
    input: CreateWorkspaceTextFileInput
  ): Promise<WorkspaceFileRecord> =>
    ipcRenderer.invoke('explorer:create-text-file', input),
  updateWorkspaceFile: (
    id: string,
    input: UpdateWorkspaceFileInput
  ): Promise<WorkspaceFileRecord> =>
    ipcRenderer.invoke('explorer:update-file', id, input),
  deleteWorkspaceFile: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('explorer:delete-file', id),
  revealInWindowsExplorer: (filePath: string): Promise<void> =>
    ipcRenderer.invoke('explorer:reveal-file', filePath),
  readWorkspaceTextPreview: (filePath: string): Promise<string> =>
    ipcRenderer.invoke('explorer:read-text', filePath),
  writeWorkspaceTextFile: (filePath: string, content: string): Promise<void> =>
    ipcRenderer.invoke('explorer:write-text', filePath, content),
  getPathForDroppedFile: (file: File): string => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },
  listCalendarEvents: (): Promise<CalendarEventRecord[]> =>
    ipcRenderer.invoke('calendar:list'),
  createCalendarEvent: (
    input: CreateCalendarEventInput
  ): Promise<CalendarEventRecord> => ipcRenderer.invoke('calendar:create', input),
  updateCalendarEvent: (
    id: string,
    input: UpdateCalendarEventInput
  ): Promise<CalendarEventRecord> =>
    ipcRenderer.invoke('calendar:update', id, input),
  deleteCalendarEvent: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('calendar:delete', id),
  listReminders: (): Promise<ReminderRecord[]> =>
    ipcRenderer.invoke('reminders:list'),
  listRemindersByTarget: (
    targetType: ReminderTargetType,
    targetId: string
  ): Promise<ReminderRecord[]> =>
    ipcRenderer.invoke('reminders:list-by-target', targetType, targetId),
  createReminder: (input: CreateReminderInput): Promise<ReminderRecord> =>
    ipcRenderer.invoke('reminders:create', input),
  updateReminder: (
    id: string,
    input: UpdateReminderInput
  ): Promise<ReminderRecord> =>
    ipcRenderer.invoke('reminders:update', id, input),
  deleteReminder: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('reminders:delete', id),
  recordReminderFired: (id: string): Promise<ReminderRecord> =>
    ipcRenderer.invoke('reminders:record-fired', id),
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
  saveSettings: (next: AppSettings): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:save', next),
  resetSettings: (): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:reset'),
  getStorageStats: (): Promise<StorageStatsSummary> =>
    ipcRenderer.invoke('storage:get-stats'),
  createDatabaseBackup: (): Promise<string> =>
    ipcRenderer.invoke('storage:create-backup'),
  listDatabaseBackups: (): Promise<StorageBackupItem[]> =>
    ipcRenderer.invoke('storage:list-backups'),
  restoreDatabaseBackup: (
    filePath: string
  ): Promise<{ ok: boolean; message: string }> =>
    ipcRenderer.invoke('storage:restore-backup', filePath),
  verifyDatabaseIntegrity: (): Promise<{ ok: boolean; message: string }> =>
    ipcRenderer.invoke('storage:verify-integrity'),
  clearAppCache: (): Promise<{ ok: boolean; freedBytes: number }> =>
    ipcRenderer.invoke('storage:clear-cache'),
  openDataFolder: (): Promise<void> =>
    ipcRenderer.invoke('storage:open-data-folder'),
  pickStorageDirectory: (): Promise<string | null> =>
    ipcRenderer.invoke('storage:pick-directory'),
  exportWorkspaceJson: (): Promise<string | null> =>
    ipcRenderer.invoke('storage:export-json'),
  importWorkspaceJson: (): Promise<{ ok: boolean; message: string } | null> =>
    ipcRenderer.invoke('storage:import-json'),
  clearAllWorkspaceData: (): Promise<{ ok: boolean; message: string }> =>
    ipcRenderer.invoke('storage:clear-all-data'),
  onDataChanged: (callback: () => void): (() => void) => {
    const listener = () => {
      callback();
    };
    ipcRenderer.on('app:data-changed', listener);
    return () => {
      ipcRenderer.removeListener('app:data-changed', listener);
    };
  },
  onSettingsUpdated: (callback: (settings: AppSettings) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, next: AppSettings) => {
      callback(next);
    };
    ipcRenderer.on('settings:updated', listener);
    return () => {
      ipcRenderer.removeListener('settings:updated', listener);
    };
  },
  checkForUpdates: () => ipcRenderer.invoke('app:check-updates'),
  installUpdateFromFile: () => ipcRenderer.invoke('app:apply-update'),
  uninstallApp: () => ipcRenderer.invoke('app:uninstall'),
  setAppPin: (pin: string): Promise<boolean> =>
    ipcRenderer.invoke('privacy:set-pin', pin),
  verifyAppPin: (pin: string): Promise<boolean> =>
    ipcRenderer.invoke('privacy:verify-pin', pin),
  clearAppPin: (): Promise<boolean> => ipcRenderer.invoke('privacy:clear-pin'),
  sendTestNotification: (): Promise<{ delivered: boolean; reason?: string }> =>
    ipcRenderer.invoke('notifications:test'),
  sendNotification: (payload: {
    title: string;
    body: string;
  }): Promise<{ delivered: boolean; reason?: string }> =>
    ipcRenderer.invoke('notifications:send', payload),
  syncDesktopWidgets: (
    widgets: DesktopWidgetInstance[],
    enabled: boolean,
    globalAlwaysOnTop = false
  ): Promise<number> =>
    ipcRenderer.invoke('widgets:sync', widgets, enabled, globalAlwaysOnTop),
  closeDesktopWidget: (id: string): Promise<void> =>
    ipcRenderer.invoke('widgets:close-one', id),
  resizeDesktopWidget: (
    id: string,
    width: number,
    height: number,
    dx = 0,
    dy = 0
  ): Promise<{ width: number; height: number; x: number; y: number } | null> =>
    ipcRenderer.invoke('widgets:resize-one', id, width, height, dx, dy),
  moveDesktopWidget: (
    id: string,
    dx: number,
    dy: number,
    commit = false
  ): void => {
    ipcRenderer.send('widgets:move-one', id, dx, dy, commit);
  },
  getSystemTelemetry: (): Promise<SystemTelemetrySnapshot> =>
    ipcRenderer.invoke('widgets:get-telemetry'),
  onWidgetUpdated: (
    callback: (inst: DesktopWidgetInstance) => void
  ): (() => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      inst: DesktopWidgetInstance
    ) => {
      callback(inst);
    };
    ipcRenderer.on('widget:updated', listener);
    return () => {
      ipcRenderer.removeListener('widget:updated', listener);
    };
  },
  onQuickNoteTrigger: (callback: () => void): (() => void) => {
    const listener = () => {
      callback();
    };
    ipcRenderer.on('widget:quick-note-trigger', listener);
    return () => {
      ipcRenderer.removeListener('widget:quick-note-trigger', listener);
    };
  },
};

contextBridge.exposeInMainWorld('twhDesk', api);
