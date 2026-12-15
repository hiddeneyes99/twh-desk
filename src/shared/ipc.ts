import type {
  CalendarEventRecord,
  CalendarRange,
  CalendarUnifiedItem,
  CreateCalendarEventInput,
  DailyCompletionStats,
  UpdateCalendarEventInput,
} from './calendar';
import type {
  ExplorerEntry,
  ExplorerLocation,
  FilePreviewTextResult,
  FileRecord,
  UploadWorkspaceFilesResult,
} from './explorer';
import type {
  CreateFolderInput,
  CreateNoteInput,
  CreateNoteTemplateInput,
  FolderKind,
  FolderRecord,
  NoteExportFormat,
  NoteExportResult,
  NoteRecord,
  NoteSearchHit,
  NotesListFilter,
  NoteTemplateRecord,
  UpdateNoteInput,
} from './notes';
import type {
  CreateEntityLinkInput,
  CreateMilestoneInput,
  CreateProjectInput,
  EntityLinkRecord,
  EntityType,
  MilestoneRecord,
  ProjectRecord,
  UpdateMilestoneInput,
  UpdateProjectInput,
} from './projects';
import type {
  BackupInfo,
  IntegrityCheckResult,
  MigrationResult,
  SettingsSectionKey,
  SettingsState,
  StorageStatus,
  StorageUsageReport,
  WorkspaceExportResult,
} from './settings';
import type {
  BulkUpdateTasksPatch,
  CompleteTaskResult,
  CreateSubtaskInput,
  CreateTaskInput,
  SubtaskDetailsRecord,
  SubtaskRecord,
  TaskRecord,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from './tasks';
import type {
  FocusTimerAction,
  FocusTimerState,
  SaveWidgetStylePresetInput,
  SystemMetricsSnapshot,
  UpdateWidgetInput,
  WidgetInstanceRecord,
  WidgetLayoutPreset,
  WidgetStylePreset,
  WidgetType,
} from './widgets';
import type {
  AppRouteTarget,
  CreateInboxItemInput,
  CreateTimeEntryInput,
  EntityChangedEvent,
  GlobalSearchResult,
  InboxItemRecord,
  InsightsSummary,
  NotificationAlert,
  TimeEntriesFilter,
  TimeEntryRecord,
} from './workspace';

export const IPC_CHANNELS = {
  // App & Window
  APP_GET_INFO: 'app:get-info',
  APP_GET_STORAGE_STATUS: 'app:get-storage-status',
  DB_GET_HEALTH: 'db:get-health',
  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_TOGGLE_MAXIMIZE: 'window:toggle-maximize',
  WINDOW_CLOSE: 'window:close',
  WINDOW_IS_MAXIMIZED: 'window:is-maximized',
  SHELL_OPEN_EXTERNAL: 'shell:open-external',

  // Storage Recovery & Migration
  STORAGE_PICK_DIRECTORY: 'storage:pick-directory',
  STORAGE_RETRY_MOUNT: 'storage:retry-mount',
  STORAGE_REINITIALIZE_WORKSPACE: 'storage:reinitialize-workspace',
  STORAGE_GET_USAGE: 'storage:get-usage',
  STORAGE_MIGRATE_LOCATION: 'storage:migrate-location',
  STORAGE_CREATE_BACKUP: 'storage:create-backup',
  STORAGE_LIST_BACKUPS: 'storage:list-backups',
  STORAGE_RESTORE_BACKUP: 'storage:restore-backup',
  STORAGE_EXPORT_ALL: 'storage:export-all',
  STORAGE_IMPORT_ALL: 'storage:import-all',
  STORAGE_INTEGRITY_CHECK: 'storage:integrity-check',
  STORAGE_RESET_WORKSPACE: 'storage:reset-workspace',

  // Tasks & Subtasks
  TASKS_LIST: 'tasks:list',
  TASKS_GET: 'tasks:get',
  TASKS_CREATE: 'tasks:create',
  TASKS_UPDATE: 'tasks:update',
  TASKS_COMPLETE: 'tasks:complete',
  TASKS_REOPEN: 'tasks:reopen',
  TASKS_DELETE: 'tasks:delete',
  TASKS_REORDER: 'tasks:reorder',
  TASKS_BULK_UPDATE: 'tasks:bulk-update',
  TASKS_BULK_DELETE: 'tasks:bulk-delete',
  SUBTASKS_GET: 'subtasks:get',
  SUBTASKS_CREATE: 'subtasks:create',
  SUBTASKS_TOGGLE: 'subtasks:toggle',
  SUBTASKS_UPDATE: 'subtasks:update',
  SUBTASKS_DELETE: 'subtasks:delete',

  // Projects, Milestones & Entity Links
  PROJECTS_LIST: 'projects:list',
  PROJECTS_GET: 'projects:get',
  PROJECTS_CREATE: 'projects:create',
  PROJECTS_UPDATE: 'projects:update',
  PROJECTS_DELETE: 'projects:delete',
  PROJECTS_UPLOAD_ASSET: 'projects:upload-asset',
  MILESTONES_CREATE: 'milestones:create',
  MILESTONES_UPDATE: 'milestones:update',
  MILESTONES_DELETE: 'milestones:delete',
  LINKS_LIST_FOR: 'links:list-for',
  LINKS_CREATE: 'links:create',
  LINKS_DELETE: 'links:delete',

  // Folders, Notes & Templates
  FOLDERS_LIST: 'folders:list',
  FOLDERS_CREATE: 'folders:create',
  FOLDERS_RENAME: 'folders:rename',
  FOLDERS_DELETE: 'folders:delete',
  NOTES_LIST: 'notes:list',
  NOTES_GET: 'notes:get',
  NOTES_CREATE: 'notes:create',
  NOTES_UPDATE: 'notes:update',
  NOTES_DELETE: 'notes:delete',
  NOTES_SEARCH: 'notes:search',
  NOTES_LIST_TEMPLATES: 'notes:list-templates',
  NOTES_CREATE_TEMPLATE: 'notes:create-template',
  NOTES_ATTACH_FILE: 'notes:attach-file',
  NOTES_EXPORT: 'notes:export',

  // File Explorer & Previews
  EXPLORER_LIST_ENTRIES: 'explorer:list-entries',
  EXPLORER_UPLOAD_FILES: 'explorer:upload-files',
  EXPLORER_RENAME_FILE: 'explorer:rename-file',
  EXPLORER_DELETE_FILE: 'explorer:delete-file',
  EXPLORER_READ_PREVIEW_TEXT: 'explorer:read-preview-text',
  EXPLORER_OPEN_FILE_OS: 'explorer:open-file-os',
  EXPLORER_REVEAL_FILE_OS: 'explorer:reveal-file-os',

  // Calendar
  CALENDAR_LIST_EVENTS: 'calendar:list-events',
  CALENDAR_LIST_UNIFIED: 'calendar:list-unified',
  CALENDAR_GET_DAILY_STATS: 'calendar:get-daily-stats',
  CALENDAR_CREATE_EVENT: 'calendar:create-event',
  CALENDAR_UPDATE_EVENT: 'calendar:update-event',
  CALENDAR_DELETE_EVENT: 'calendar:delete-event',

  // Settings & Notifications
  SETTINGS_GET_ALL: 'settings:get-all',
  SETTINGS_UPDATE_SECTION: 'settings:update-section',
  SETTINGS_RESET: 'settings:reset',
  NOTIFICATIONS_SEND_TEST: 'notifications:send-test',

  // Global Search, Notifications & Focus
  SEARCH_GLOBAL: 'search:global',
  NOTIFICATIONS_GET: 'notifications:get',
  FOCUS_GET_STATE: 'focus:get-state',
  FOCUS_CONTROL: 'focus:control',

  // Workspace Tools (Inbox, Time Tracker, Insights)
  INBOX_LIST: 'inbox:list',
  INBOX_CREATE: 'inbox:create',
  INBOX_CONVERT: 'inbox:convert',
  INBOX_ARCHIVE: 'inbox:archive',
  TIME_ENTRIES_LIST: 'time-entries:list',
  TIME_ENTRIES_CREATE: 'time-entries:create',
  TIME_ENTRIES_DELETE: 'time-entries:delete',
  INSIGHTS_GET_SUMMARY: 'insights:get-summary',

  // Desktop Widgets & System Metrics
  WIDGETS_LIST_INSTANCES: 'widgets:list-instances',
  WIDGETS_SPAWN: 'widgets:spawn',
  WIDGETS_UPDATE: 'widgets:update',
  WIDGETS_DELETE: 'widgets:delete',
  WIDGETS_TOGGLE_ALL: 'widgets:toggle-all',
  WIDGETS_LIST_STYLE_PRESETS: 'widgets:list-style-presets',
  WIDGETS_SAVE_STYLE_PRESET: 'widgets:save-style-preset',
  WIDGETS_APPLY_STYLE_TO_ALL: 'widgets:apply-style-to-all',
  WIDGETS_LIST_LAYOUT_PRESETS: 'widgets:list-layout-presets',
  WIDGETS_SAVE_LAYOUT_PRESET: 'widgets:save-layout-preset',
  WIDGETS_APPLY_LAYOUT_PRESET: 'widgets:apply-layout-preset',
  WIDGETS_DELETE_LAYOUT_PRESET: 'widgets:delete-layout-preset',
  WIDGETS_GET_SYSTEM_METRICS: 'widgets:get-system-metrics',
  WIDGETS_SUBSCRIBE_METRICS: 'widgets:subscribe-metrics',

  // Main -> Renderer Broadcast Events
  ENTITY_CHANGED: 'entity:changed',
  FOCUS_TICK: 'focus:tick',
  METRICS_UPDATE: 'metrics:update',
  NAVIGATE_ROUTE: 'navigate:route',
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

export interface TwhDeskApi {
  // App, Health & Window
  getAppInfo: () => Promise<AppInfo>;
  getDatabaseHealth: () => Promise<DatabaseHealthSummary>;
  getStorageStatus: () => Promise<StorageStatus>;
  minimizeWindow: () => Promise<void>;
  toggleMaximizeWindow: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  isWindowMaximized: () => Promise<boolean>;
  openExternalUrl: (url: string) => Promise<boolean>;

  // Storage Recovery, Usage & Lifecycle
  pickDirectory: () => Promise<string | null>;
  retryStorageMount: () => Promise<StorageStatus>;
  reinitializeWorkspace: (dataRoot: string) => Promise<StorageStatus>;
  getStorageUsage: () => Promise<StorageUsageReport>;
  migrateDataLocation: (destPath: string) => Promise<MigrationResult>;
  createBackup: () => Promise<BackupInfo>;
  listBackups: () => Promise<BackupInfo[]>;
  restoreBackup: (backupPath: string) => Promise<StorageStatus>;
  exportAllData: () => Promise<WorkspaceExportResult>;
  importAllData: () => Promise<{ cancelled?: boolean; importedCounts?: Record<string, number> }>;
  runIntegrityCheck: () => Promise<IntegrityCheckResult>;
  resetWorkspace: (confirmPhrase: string) => Promise<boolean>;

  // Tasks & Subtasks
  listTasks: () => Promise<TaskRecord[]>;
  getTask: (id: string) => Promise<TaskRecord | null>;
  createTask: (input: CreateTaskInput) => Promise<TaskRecord>;
  updateTask: (id: string, input: UpdateTaskInput) => Promise<TaskRecord>;
  completeTask: (id: string) => Promise<CompleteTaskResult>;
  reopenTask: (id: string) => Promise<TaskRecord>;
  deleteTask: (id: string) => Promise<boolean>;
  reorderTasks: (orderedIds: readonly string[]) => Promise<void>;
  bulkUpdateTasks: (ids: readonly string[], patch: BulkUpdateTasksPatch) => Promise<TaskRecord[]>;
  bulkDeleteTasks: (ids: readonly string[]) => Promise<number>;
  getSubtask: (id: string) => Promise<SubtaskDetailsRecord | null>;
  createSubtask: (input: CreateSubtaskInput) => Promise<SubtaskRecord>;
  toggleSubtask: (id: string) => Promise<SubtaskRecord>;
  updateSubtask: (id: string, input: UpdateSubtaskInput) => Promise<SubtaskRecord>;
  deleteSubtask: (id: string) => Promise<boolean>;

  // Projects, Milestones & Links
  listProjects: () => Promise<ProjectRecord[]>;
  getProject: (id: string) => Promise<ProjectRecord | null>;
  createProject: (input: CreateProjectInput) => Promise<ProjectRecord>;
  updateProject: (id: string, input: UpdateProjectInput) => Promise<ProjectRecord>;
  deleteProject: (id: string) => Promise<boolean>;
  uploadProjectAsset: (projectId: string, kind: 'icon' | 'cover') => Promise<ProjectRecord | null>;
  createMilestone: (input: CreateMilestoneInput) => Promise<MilestoneRecord>;
  updateMilestone: (id: string, input: UpdateMilestoneInput) => Promise<MilestoneRecord>;
  deleteMilestone: (id: string) => Promise<boolean>;
  listLinksFor: (entityType: EntityType, entityId: string) => Promise<EntityLinkRecord[]>;
  createLink: (input: CreateEntityLinkInput) => Promise<EntityLinkRecord>;
  deleteLink: (id: string) => Promise<boolean>;

  // Folders, Notes & Templates
  listFolders: (kind?: FolderKind) => Promise<FolderRecord[]>;
  createFolder: (input: CreateFolderInput) => Promise<FolderRecord>;
  renameFolder: (id: string, name: string) => Promise<FolderRecord>;
  deleteFolder: (id: string) => Promise<boolean>;
  listNotes: (filter?: NotesListFilter) => Promise<NoteRecord[]>;
  getNote: (id: string) => Promise<NoteRecord | null>;
  createNote: (input: CreateNoteInput) => Promise<NoteRecord>;
  updateNote: (id: string, input: UpdateNoteInput) => Promise<NoteRecord>;
  deleteNote: (id: string) => Promise<boolean>;
  searchNotes: (query: string) => Promise<NoteSearchHit[]>;
  listNoteTemplates: () => Promise<NoteTemplateRecord[]>;
  createNoteTemplate: (input: CreateNoteTemplateInput) => Promise<NoteTemplateRecord>;
  attachNoteFile: (noteId: string, payload?: { fileName?: string; mimeType?: string; bytesBase64?: string }) => Promise<FileRecord | null>;
  exportNote: (noteId: string, format: NoteExportFormat) => Promise<NoteExportResult>;

  // File Explorer & Previews
  listExplorerEntries: (location: ExplorerLocation) => Promise<ExplorerEntry[]>;
  uploadWorkspaceFiles: (
    folderId: string | null,
    targetLink?: { entityType: EntityType; entityId: string; linkRole?: 'related' | 'reference' | 'attachment' }
  ) => Promise<UploadWorkspaceFilesResult>;
  renameFile: (id: string, displayName: string) => Promise<FileRecord>;
  deleteFile: (id: string) => Promise<boolean>;
  readFilePreviewText: (fileId: string) => Promise<FilePreviewTextResult>;
  openFileInOs: (fileId: string) => Promise<boolean>;
  revealFileInExplorer: (fileId: string) => Promise<boolean>;

  // Calendar
  listCalendarEvents: (range?: CalendarRange) => Promise<CalendarEventRecord[]>;
  listCalendarUnified: (range?: CalendarRange) => Promise<CalendarUnifiedItem[]>;
  getDailyCompletionStats: (date: string) => Promise<DailyCompletionStats>;
  createCalendarEvent: (input: CreateCalendarEventInput) => Promise<CalendarEventRecord>;
  updateCalendarEvent: (id: string, input: UpdateCalendarEventInput) => Promise<CalendarEventRecord>;
  deleteCalendarEvent: (id: string) => Promise<boolean>;

  // Settings & Native Notifications
  getAllSettings: () => Promise<SettingsState>;
  updateSettingsSection: <K extends SettingsSectionKey>(
    section: K,
    patch: Partial<SettingsState[K]>
  ) => Promise<SettingsState>;
  resetSettings: () => Promise<SettingsState>;
  sendTestNotification: () => Promise<boolean>;

  // Global Search, Notifications & Focus
  globalSearch: (query: string) => Promise<GlobalSearchResult>;
  getNotifications: () => Promise<NotificationAlert[]>;
  getFocusState: () => Promise<FocusTimerState>;
  controlFocusTimer: (
    action: FocusTimerAction,
    payload?: { taskId?: string | null; taskTitle?: string | null; durationMinutes?: number }
  ) => Promise<FocusTimerState>;

  // Workspace Tools (Inbox, Time Tracker, Insights)
  listInboxItems: () => Promise<InboxItemRecord[]>;
  createInboxItem: (input: CreateInboxItemInput) => Promise<InboxItemRecord>;
  convertInboxItem: (
    id: string,
    target: 'task' | 'note',
    projectId?: string | null
  ) => Promise<{ inboxItem: InboxItemRecord; createdId: string }>;
  archiveInboxItem: (id: string) => Promise<InboxItemRecord>;
  listTimeEntries: (filter?: TimeEntriesFilter) => Promise<TimeEntryRecord[]>;
  createTimeEntry: (input: CreateTimeEntryInput) => Promise<TimeEntryRecord>;
  deleteTimeEntry: (id: string) => Promise<boolean>;
  getInsightsSummary: (days: number) => Promise<InsightsSummary>;

  // Desktop Widgets & System Metrics
  listWidgetInstances: (presetId?: string) => Promise<WidgetInstanceRecord[]>;
  spawnWidget: (widgetType: WidgetType) => Promise<WidgetInstanceRecord>;
  updateWidget: (id: string, patch: UpdateWidgetInput) => Promise<WidgetInstanceRecord>;
  deleteWidget: (id: string) => Promise<boolean>;
  toggleAllWidgets: (visible?: boolean) => Promise<boolean>;
  listWidgetStylePresets: () => Promise<WidgetStylePreset[]>;
  saveWidgetStylePreset: (input: SaveWidgetStylePresetInput) => Promise<WidgetStylePreset>;
  applyStylePresetToAll: (stylePresetId: string) => Promise<void>;
  listWidgetLayoutPresets: () => Promise<WidgetLayoutPreset[]>;
  saveWidgetLayoutPreset: (name: string) => Promise<WidgetLayoutPreset>;
  applyWidgetLayoutPreset: (presetId: string) => Promise<WidgetInstanceRecord[]>;
  deleteWidgetLayoutPreset: (presetId: string) => Promise<boolean>;
  getSystemMetrics: () => Promise<SystemMetricsSnapshot>;
  subscribeSystemMetrics: (enabled: boolean) => Promise<void>;

  // Event Subscriptions (Main -> Renderer)
  onEntityChanged: (cb: (event: EntityChangedEvent) => void) => () => void;
  onFocusTick: (cb: (state: FocusTimerState) => void) => () => void;
  onMetricsUpdate: (cb: (snapshot: SystemMetricsSnapshot) => void) => () => void;
  onNavigateRoute: (cb: (target: AppRouteTarget) => void) => () => void;
}
