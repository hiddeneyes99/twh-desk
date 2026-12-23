import type {
  AppSettings,
  DesktopWidgetInstance,
  StorageBackupItem,
  StorageStatsSummary,
} from './settings';
import type {
  CalendarEventRecord,
  CreateCalendarEventInput,
  UpdateCalendarEventInput,
} from './calendar';
import type {
  CreateReminderInput,
  ReminderRecord,
  ReminderTargetType,
  UpdateReminderInput,
} from './reminders';
import type {
  CompleteTaskResult,
  CreateSubtaskInput,
  CreateTaskInput,
  SubtaskRecord,
  TaskRecord,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from './tasks';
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
} from './projects';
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
} from './notes';
import type {
  CreateWorkspaceFolderInput,
  CreateWorkspaceTextFileInput,
  ExplorerSnapshot,
  ImportWorkspaceFilesInput,
  UpdateWorkspaceFileInput,
  UpdateWorkspaceFolderInput,
  WorkspaceFileRecord,
  WorkspaceFolderRecord,
} from './explorer';

export const IPC_CHANNELS = {
  APP_GET_INFO: 'app:get-info',
  APP_NAV_COMMAND: 'app:nav-command',
  APP_CHECK_UPDATES: 'app:check-updates',
  APP_APPLY_UPDATE: 'app:apply-update',
  APP_UNINSTALL: 'app:uninstall',
  SETTINGS_UPDATED: 'settings:updated',
  DB_GET_HEALTH: 'db:get-health',
  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_TOGGLE_MAXIMIZE: 'window:toggle-maximize',
  WINDOW_CLOSE: 'window:close',
  WINDOW_IS_MAXIMIZED: 'window:is-maximized',
  TASKS_LIST: 'tasks:list',
  TASKS_GET: 'tasks:get',
  TASKS_CREATE: 'tasks:create',
  TASKS_UPDATE: 'tasks:update',
  TASKS_COMPLETE: 'tasks:complete',
  TASKS_REOPEN: 'tasks:reopen',
  TASKS_DELETE: 'tasks:delete',
  SUBTASKS_CREATE: 'subtasks:create',
  SUBTASKS_TOGGLE: 'subtasks:toggle',
  SUBTASKS_UPDATE: 'subtasks:update',
  SUBTASKS_DELETE: 'subtasks:delete',
  PROJECTS_LIST: 'projects:list',
  PROJECTS_GET: 'projects:get',
  PROJECTS_CREATE: 'projects:create',
  PROJECTS_UPDATE: 'projects:update',
  PROJECTS_DELETE: 'projects:delete',
  PROJECTS_PICK_IMAGE: 'projects:pick-image',
  PROJECTS_SAVE_CROPPED_IMAGE: 'projects:save-cropped-image',
  PROJECTS_LOAD_IMAGE_DATA: 'projects:load-image-data',
  MILESTONES_CREATE: 'milestones:create',
  MILESTONES_TOGGLE: 'milestones:toggle',
  MILESTONES_UPDATE: 'milestones:update',
  MILESTONES_DELETE: 'milestones:delete',
  RESOURCES_CREATE: 'resources:create',
  RESOURCES_DELETE: 'resources:delete',
  RESOURCES_PICK_FILE: 'resources:pick-file',
  RESOURCES_OPEN_PATH: 'resources:open-path',
  PROJECT_NOTES_CREATE: 'project-notes:create',
  PROJECT_NOTES_UPDATE: 'project-notes:update',
  PROJECT_NOTES_DELETE: 'project-notes:delete',
  NOTES_LIST: 'notes:list',
  NOTES_GET: 'notes:get',
  NOTES_CREATE: 'notes:create',
  NOTES_UPDATE: 'notes:update',
  NOTES_DELETE: 'notes:delete',
  NOTE_FOLDERS_LIST: 'note-folders:list',
  NOTE_FOLDERS_CREATE: 'note-folders:create',
  NOTE_FOLDERS_UPDATE: 'note-folders:update',
  NOTE_FOLDERS_DELETE: 'note-folders:delete',
  NOTE_ATTACHMENTS_PICK: 'note-attachments:pick',
  NOTE_ATTACHMENTS_CREATE: 'note-attachments:create',
  NOTE_ATTACHMENTS_DELETE: 'note-attachments:delete',
  NOTES_EXPORT: 'notes:export',
  EXPLORER_LIST: 'explorer:list',
  EXPLORER_CREATE_FOLDER: 'explorer:create-folder',
  EXPLORER_UPDATE_FOLDER: 'explorer:update-folder',
  EXPLORER_DELETE_FOLDER: 'explorer:delete-folder',
  EXPLORER_IMPORT_FILES: 'explorer:import-files',
  EXPLORER_CREATE_TEXT_FILE: 'explorer:create-text-file',
  EXPLORER_UPDATE_FILE: 'explorer:update-file',
  EXPLORER_DELETE_FILE: 'explorer:delete-file',
  EXPLORER_REVEAL_FILE: 'explorer:reveal-file',
  EXPLORER_READ_TEXT: 'explorer:read-text',
  EXPLORER_WRITE_TEXT: 'explorer:write-text',
  CALENDAR_LIST: 'calendar:list',
  CALENDAR_CREATE: 'calendar:create',
  CALENDAR_UPDATE: 'calendar:update',
  CALENDAR_DELETE: 'calendar:delete',
  REMINDERS_LIST: 'reminders:list',
  REMINDERS_LIST_BY_TARGET: 'reminders:list-by-target',
  REMINDERS_CREATE: 'reminders:create',
  REMINDERS_UPDATE: 'reminders:update',
  REMINDERS_DELETE: 'reminders:delete',
  REMINDERS_RECORD_FIRED: 'reminders:record-fired',
  SETTINGS_GET: 'settings:get',
  SETTINGS_SAVE: 'settings:save',
  SETTINGS_RESET: 'settings:reset',
  STORAGE_GET_STATS: 'storage:get-stats',
  STORAGE_CREATE_BACKUP: 'storage:create-backup',
  STORAGE_LIST_BACKUPS: 'storage:list-backups',
  STORAGE_RESTORE_BACKUP: 'storage:restore-backup',
  STORAGE_VERIFY_INTEGRITY: 'storage:verify-integrity',
  STORAGE_CLEAR_CACHE: 'storage:clear-cache',
  STORAGE_OPEN_DATA_FOLDER: 'storage:open-data-folder',
  STORAGE_PICK_DIRECTORY: 'storage:pick-directory',
  STORAGE_EXPORT_JSON: 'storage:export-json',
  STORAGE_IMPORT_JSON: 'storage:import-json',
  STORAGE_CLEAR_ALL_DATA: 'storage:clear-all-data',
  APP_DATA_CHANGED: 'app:data-changed',
  PRIVACY_SET_PIN: 'privacy:set-pin',
  PRIVACY_VERIFY_PIN: 'privacy:verify-pin',
  PRIVACY_CLEAR_PIN: 'privacy:clear-pin',
  NOTIFICATIONS_TEST: 'notifications:test',
  NOTIFICATIONS_SEND: 'notifications:send',
  WIDGETS_SYNC: 'widgets:sync',
  WIDGETS_CLOSE_ONE: 'widgets:close-one',
  WIDGETS_RESIZE_ONE: 'widgets:resize-one',
  WIDGETS_MOVE_ONE: 'widgets:move-one',
  WIDGETS_GET_TELEMETRY: 'widgets:get-telemetry',
  WIDGET_UPDATED: 'widget:updated',
  WIDGET_QUICK_NOTE_TRIGGER: 'widget:quick-note-trigger',
} as const;

export interface AppInfo {
  name: string;
  version: string;
  platform: string;
  arch: string;
  electronVersion: string;
  nodeVersion: string;
  chromiumVersion: string;
}

export interface DatabaseHealthSummary {
  ok: boolean;
  dialect: 'sqlite' | 'postgres' | 'mysql';
  journalMode: string;
  foreignKeys: boolean;
  integrityOk: boolean;
  schemaVersion: number;
  dataRoot: string;
}

export interface SystemTelemetrySnapshot {
  cpuPercent: number;
  cpuCores: number;
  ramUsedGb: number;
  ramTotalGb: number;
  ramPercent: number;
  uptimeSeconds: number;
  hostname: string;
  diskUsedGb?: number;
  diskTotalGb?: number;
  diskPercent?: number;
  diskMount?: string;
}

export interface TwhDeskApi {
  getAppInfo: () => Promise<AppInfo>;
  onNavCommand: (callback: (direction: 'back' | 'forward') => void) => () => void;
  getDatabaseHealth: () => Promise<DatabaseHealthSummary>;
  minimizeWindow: () => Promise<void>;
  toggleMaximizeWindow: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  isWindowMaximized: () => Promise<boolean>;
  listTasks: () => Promise<TaskRecord[]>;
  getTask: (id: string) => Promise<TaskRecord | null>;
  createTask: (input: CreateTaskInput) => Promise<TaskRecord>;
  updateTask: (id: string, input: UpdateTaskInput) => Promise<TaskRecord>;
  completeTask: (id: string) => Promise<CompleteTaskResult>;
  reopenTask: (id: string) => Promise<TaskRecord>;
  deleteTask: (id: string) => Promise<boolean>;
  createSubtask: (input: CreateSubtaskInput) => Promise<SubtaskRecord>;
  toggleSubtask: (id: string) => Promise<SubtaskRecord>;
  updateSubtask: (id: string, input: UpdateSubtaskInput) => Promise<SubtaskRecord>;
  deleteSubtask: (id: string) => Promise<boolean>;
  listProjects: () => Promise<ProjectRecord[]>;
  getProject: (id: string) => Promise<ProjectRecord | null>;
  createProject: (input: CreateProjectInput) => Promise<ProjectRecord>;
  updateProject: (id: string, input: UpdateProjectInput) => Promise<ProjectRecord>;
  deleteProject: (id: string) => Promise<boolean>;
  pickProjectImage: () => Promise<string | null>;
  saveCroppedProjectImage: (dataUrl: string) => Promise<string>;
  loadImageForCrop: (imageSrc: string) => Promise<string>;
  createMilestone: (input: CreateMilestoneInput) => Promise<ProjectMilestoneRecord>;
  toggleMilestone: (id: string) => Promise<ProjectMilestoneRecord>;
  updateMilestone: (
    id: string,
    input: UpdateMilestoneInput
  ) => Promise<ProjectMilestoneRecord>;
  deleteMilestone: (id: string) => Promise<boolean>;
  createResource: (input: CreateResourceInput) => Promise<ProjectResourceRecord>;
  deleteResource: (id: string) => Promise<boolean>;
  pickResourceFile: () => Promise<{ title: string; pathOrUrl: string } | null>;
  openResourcePath: (pathOrUrl: string) => Promise<void>;
  createProjectNote: (input: CreateProjectNoteInput) => Promise<ProjectNoteRecord>;
  updateProjectNote: (
    id: string,
    input: UpdateProjectNoteInput
  ) => Promise<ProjectNoteRecord>;
  deleteProjectNote: (id: string) => Promise<boolean>;
  listNotes: () => Promise<NoteRecord[]>;
  getNote: (id: string) => Promise<NoteRecord | null>;
  createNote: (input: CreateNoteInput) => Promise<NoteRecord>;
  updateNote: (id: string, input: UpdateNoteInput) => Promise<NoteRecord>;
  deleteNote: (id: string) => Promise<boolean>;
  listNoteFolders: () => Promise<NoteFolderRecord[]>;
  createNoteFolder: (input: CreateNoteFolderInput) => Promise<NoteFolderRecord>;
  updateNoteFolder: (
    id: string,
    input: UpdateNoteFolderInput
  ) => Promise<NoteFolderRecord>;
  deleteNoteFolder: (id: string) => Promise<boolean>;
  pickNoteAttachment: () => Promise<{
    title: string;
    filePath: string;
    mimeType: string;
    sizeBytes: number;
  } | null>;
  createNoteAttachment: (
    input: CreateNoteAttachmentInput
  ) => Promise<NoteAttachmentRecord>;
  deleteNoteAttachment: (id: string) => Promise<boolean>;
  exportNote: (input: {
    title: string;
    content: string;
    htmlBody: string;
    format: NoteExportFormat;
  }) => Promise<string | null>;
  listExplorer: () => Promise<ExplorerSnapshot>;
  createWorkspaceFolder: (
    input: CreateWorkspaceFolderInput
  ) => Promise<WorkspaceFolderRecord>;
  updateWorkspaceFolder: (
    id: string,
    input: UpdateWorkspaceFolderInput
  ) => Promise<WorkspaceFolderRecord>;
  deleteWorkspaceFolder: (id: string) => Promise<boolean>;
  importWorkspaceFiles: (
    input: ImportWorkspaceFilesInput
  ) => Promise<WorkspaceFileRecord[]>;
  createWorkspaceTextFile: (
    input: CreateWorkspaceTextFileInput
  ) => Promise<WorkspaceFileRecord>;
  updateWorkspaceFile: (
    id: string,
    input: UpdateWorkspaceFileInput
  ) => Promise<WorkspaceFileRecord>;
  deleteWorkspaceFile: (id: string) => Promise<boolean>;
  revealInWindowsExplorer: (filePath: string) => Promise<void>;
  readWorkspaceTextPreview: (filePath: string) => Promise<string>;
  writeWorkspaceTextFile: (filePath: string, content: string) => Promise<void>;
  getPathForDroppedFile: (file: File) => string;
  listCalendarEvents: () => Promise<CalendarEventRecord[]>;
  createCalendarEvent: (
    input: CreateCalendarEventInput
  ) => Promise<CalendarEventRecord>;
  updateCalendarEvent: (
    id: string,
    input: UpdateCalendarEventInput
  ) => Promise<CalendarEventRecord>;
  deleteCalendarEvent: (id: string) => Promise<boolean>;
  listReminders: () => Promise<ReminderRecord[]>;
  listRemindersByTarget: (
    targetType: ReminderTargetType,
    targetId: string
  ) => Promise<ReminderRecord[]>;
  createReminder: (input: CreateReminderInput) => Promise<ReminderRecord>;
  updateReminder: (
    id: string,
    input: UpdateReminderInput
  ) => Promise<ReminderRecord>;
  deleteReminder: (id: string) => Promise<boolean>;
  recordReminderFired: (id: string) => Promise<ReminderRecord>;
  getSettings: () => Promise<AppSettings>;
  saveSettings: (next: AppSettings) => Promise<AppSettings>;
  resetSettings: () => Promise<AppSettings>;
  getStorageStats: () => Promise<StorageStatsSummary>;
  createDatabaseBackup: () => Promise<string>;
  listDatabaseBackups: () => Promise<StorageBackupItem[]>;
  restoreDatabaseBackup: (filePath: string) => Promise<{ ok: boolean; message: string }>;
  verifyDatabaseIntegrity: () => Promise<{ ok: boolean; message: string }>;
  clearAppCache: () => Promise<{ ok: boolean; freedBytes: number }>;
  openDataFolder: () => Promise<void>;
  pickStorageDirectory: () => Promise<string | null>;
  exportWorkspaceJson: () => Promise<string | null>;
  importWorkspaceJson: () => Promise<{ ok: boolean; message: string } | null>;
  clearAllWorkspaceData: () => Promise<{ ok: boolean; message: string }>;
  onDataChanged: (callback: () => void) => () => void;
  onSettingsUpdated: (callback: (settings: AppSettings) => void) => () => void;
  checkForUpdates: () => Promise<{
    currentVersion: string;
    latestVersion: string | null;
    hasUpdate: boolean;
    releaseUrl: string | null;
    notes: string | null;
    error?: string;
  }>;
  installUpdateFromFile: () => Promise<{ ok: boolean; message: string }>;
  uninstallApp: () => Promise<{ ok: boolean; message: string }>;
  setAppPin: (pin: string) => Promise<boolean>;
  verifyAppPin: (pin: string) => Promise<boolean>;
  clearAppPin: () => Promise<boolean>;
  sendTestNotification: () => Promise<{ delivered: boolean; reason?: string }>;
  sendNotification: (payload: {
    title: string;
    body: string;
  }) => Promise<{ delivered: boolean; reason?: string }>;
  syncDesktopWidgets: (
    widgets: DesktopWidgetInstance[],
    enabled: boolean,
    globalAlwaysOnTop?: boolean
  ) => Promise<number>;
  closeDesktopWidget: (id: string) => Promise<void>;
  resizeDesktopWidget: (
    id: string,
    width: number,
    height: number,
    dx?: number,
    dy?: number
  ) => Promise<{ width: number; height: number; x: number; y: number } | null>;
  moveDesktopWidget: (
    id: string,
    dx: number,
    dy: number,
    commit?: boolean
  ) => void;
  getSystemTelemetry: () => Promise<SystemTelemetrySnapshot>;
  onWidgetUpdated: (
    callback: (inst: DesktopWidgetInstance) => void
  ) => () => void;
  onQuickNoteTrigger: (callback: () => void) => () => void;
}
