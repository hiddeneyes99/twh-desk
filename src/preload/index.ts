import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type {
  CalendarEventRecord,
  CalendarRange,
  CalendarUnifiedItem,
  CreateCalendarEventInput,
  DailyCompletionStats,
  UpdateCalendarEventInput,
} from '../shared/calendar';
import type {
  ExplorerEntry,
  ExplorerLocation,
  FilePreviewTextResult,
  FileRecord,
  UploadWorkspaceFilesResult,
} from '../shared/explorer';
import type { AppInfo, DatabaseHealthSummary, TwhDeskApi } from '../shared/ipc';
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
} from '../shared/notes';
import type {
  CreateEntityLinkInput,
  CreateMilestoneInput,
  CreateProjectInput,
  EntityLinkRecord,
  EntityType,
  LinkRole,
  MilestoneRecord,
  ProjectRecord,
  UpdateMilestoneInput,
  UpdateProjectInput,
} from '../shared/projects';
import type {
  BackupInfo,
  IntegrityCheckResult,
  MigrationResult,
  SettingsSectionKey,
  SettingsState,
  StorageStatus,
  StorageUsageReport,
  WorkspaceExportResult,
} from '../shared/settings';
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
} from '../shared/tasks';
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
} from '../shared/widgets';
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
} from '../shared/workspace';

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: IpcRendererEvent, payload: T) => {
    cb(payload);
  };
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

// Keep channel literals inline because sandboxed preloads cannot require local modules.
const api: TwhDeskApi = {
  // App, Health & Window
  getAppInfo: (): Promise<AppInfo> => ipcRenderer.invoke('app:get-info'),
  getDatabaseHealth: (): Promise<DatabaseHealthSummary> =>
    ipcRenderer.invoke('db:get-health'),
  getStorageStatus: (): Promise<StorageStatus> =>
    ipcRenderer.invoke('app:get-storage-status'),
  minimizeWindow: (): Promise<void> => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: (): Promise<boolean> =>
    ipcRenderer.invoke('window:toggle-maximize'),
  closeWindow: (): Promise<void> => ipcRenderer.invoke('window:close'),
  isWindowMaximized: (): Promise<boolean> =>
    ipcRenderer.invoke('window:is-maximized'),
  openExternalUrl: (url: string): Promise<boolean> =>
    ipcRenderer.invoke('shell:open-external', url),

  // Storage Recovery, Usage & Lifecycle
  pickDirectory: (): Promise<string | null> =>
    ipcRenderer.invoke('storage:pick-directory'),
  retryStorageMount: (): Promise<StorageStatus> =>
    ipcRenderer.invoke('storage:retry-mount'),
  reinitializeWorkspace: (dataRoot: string): Promise<StorageStatus> =>
    ipcRenderer.invoke('storage:reinitialize-workspace', dataRoot),
  getStorageUsage: (): Promise<StorageUsageReport> =>
    ipcRenderer.invoke('storage:get-usage'),
  migrateDataLocation: (destPath: string): Promise<MigrationResult> =>
    ipcRenderer.invoke('storage:migrate-location', destPath),
  createBackup: (): Promise<BackupInfo> =>
    ipcRenderer.invoke('storage:create-backup'),
  listBackups: (): Promise<BackupInfo[]> =>
    ipcRenderer.invoke('storage:list-backups'),
  restoreBackup: (backupPath: string): Promise<StorageStatus> =>
    ipcRenderer.invoke('storage:restore-backup', backupPath),
  exportAllData: (): Promise<WorkspaceExportResult> =>
    ipcRenderer.invoke('storage:export-all'),
  importAllData: (): Promise<{
    cancelled?: boolean;
    importedCounts?: Record<string, number>;
  }> => ipcRenderer.invoke('storage:import-all'),
  runIntegrityCheck: (): Promise<IntegrityCheckResult> =>
    ipcRenderer.invoke('storage:integrity-check'),
  resetWorkspace: (confirmPhrase: string): Promise<boolean> =>
    ipcRenderer.invoke('storage:reset-workspace', confirmPhrase),

  // Tasks & Subtasks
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
  reorderTasks: (orderedIds: readonly string[]): Promise<void> =>
    ipcRenderer.invoke('tasks:reorder', orderedIds),
  bulkUpdateTasks: (
    ids: readonly string[],
    patch: BulkUpdateTasksPatch
  ): Promise<TaskRecord[]> => ipcRenderer.invoke('tasks:bulk-update', ids, patch),
  bulkDeleteTasks: (ids: readonly string[]): Promise<number> =>
    ipcRenderer.invoke('tasks:bulk-delete', ids),
  getSubtask: (id: string): Promise<SubtaskDetailsRecord | null> =>
    ipcRenderer.invoke('subtasks:get', id),
  createSubtask: (input: CreateSubtaskInput): Promise<SubtaskRecord> =>
    ipcRenderer.invoke('subtasks:create', input),
  toggleSubtask: (id: string): Promise<SubtaskRecord> =>
    ipcRenderer.invoke('subtasks:toggle', id),
  updateSubtask: (id: string, input: UpdateSubtaskInput): Promise<SubtaskRecord> =>
    ipcRenderer.invoke('subtasks:update', id, input),
  deleteSubtask: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('subtasks:delete', id),

  // Projects, Milestones & Links
  listProjects: (): Promise<ProjectRecord[]> => ipcRenderer.invoke('projects:list'),
  getProject: (id: string): Promise<ProjectRecord | null> =>
    ipcRenderer.invoke('projects:get', id),
  createProject: (input: CreateProjectInput): Promise<ProjectRecord> =>
    ipcRenderer.invoke('projects:create', input),
  updateProject: (id: string, input: UpdateProjectInput): Promise<ProjectRecord> =>
    ipcRenderer.invoke('projects:update', id, input),
  deleteProject: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('projects:delete', id),
  uploadProjectAsset: (
    projectId: string,
    kind: 'icon' | 'cover'
  ): Promise<ProjectRecord | null> =>
    ipcRenderer.invoke('projects:upload-asset', projectId, kind),
  createMilestone: (input: CreateMilestoneInput): Promise<MilestoneRecord> =>
    ipcRenderer.invoke('milestones:create', input),
  updateMilestone: (
    id: string,
    input: UpdateMilestoneInput
  ): Promise<MilestoneRecord> =>
    ipcRenderer.invoke('milestones:update', id, input),
  deleteMilestone: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('milestones:delete', id),
  listLinksFor: (
    entityType: EntityType,
    entityId: string
  ): Promise<EntityLinkRecord[]> =>
    ipcRenderer.invoke('links:list-for', entityType, entityId),
  createLink: (input: CreateEntityLinkInput): Promise<EntityLinkRecord> =>
    ipcRenderer.invoke('links:create', input),
  deleteLink: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('links:delete', id),

  // Folders, Notes & Templates
  listFolders: (kind?: FolderKind): Promise<FolderRecord[]> =>
    ipcRenderer.invoke('folders:list', kind),
  createFolder: (input: CreateFolderInput): Promise<FolderRecord> =>
    ipcRenderer.invoke('folders:create', input),
  renameFolder: (id: string, name: string): Promise<FolderRecord> =>
    ipcRenderer.invoke('folders:rename', id, name),
  deleteFolder: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('folders:delete', id),
  listNotes: (filter?: NotesListFilter): Promise<NoteRecord[]> =>
    ipcRenderer.invoke('notes:list', filter),
  getNote: (id: string): Promise<NoteRecord | null> =>
    ipcRenderer.invoke('notes:get', id),
  createNote: (input: CreateNoteInput): Promise<NoteRecord> =>
    ipcRenderer.invoke('notes:create', input),
  updateNote: (id: string, input: UpdateNoteInput): Promise<NoteRecord> =>
    ipcRenderer.invoke('notes:update', id, input),
  deleteNote: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('notes:delete', id),
  searchNotes: (query: string): Promise<NoteSearchHit[]> =>
    ipcRenderer.invoke('notes:search', query),
  listNoteTemplates: (): Promise<NoteTemplateRecord[]> =>
    ipcRenderer.invoke('notes:list-templates'),
  createNoteTemplate: (
    input: CreateNoteTemplateInput
  ): Promise<NoteTemplateRecord> =>
    ipcRenderer.invoke('notes:create-template', input),
  attachNoteFile: (
    noteId: string,
    payload?: { fileName?: string; mimeType?: string; bytesBase64?: string }
  ): Promise<FileRecord | null> =>
    ipcRenderer.invoke('notes:attach-file', noteId, payload),
  exportNote: (
    noteId: string,
    format: NoteExportFormat
  ): Promise<NoteExportResult> =>
    ipcRenderer.invoke('notes:export', noteId, format),

  // File Explorer & Previews
  listExplorerEntries: (location: ExplorerLocation): Promise<ExplorerEntry[]> =>
    ipcRenderer.invoke('explorer:list-entries', location),
  uploadWorkspaceFiles: (
    folderId: string | null,
    targetLink?: {
      entityType: EntityType;
      entityId: string;
      linkRole?: LinkRole;
    }
  ): Promise<UploadWorkspaceFilesResult> =>
    ipcRenderer.invoke('explorer:upload-files', folderId, targetLink),
  renameFile: (id: string, displayName: string): Promise<FileRecord> =>
    ipcRenderer.invoke('explorer:rename-file', id, displayName),
  deleteFile: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('explorer:delete-file', id),
  readFilePreviewText: (fileId: string): Promise<FilePreviewTextResult> =>
    ipcRenderer.invoke('explorer:read-preview-text', fileId),
  openFileInOs: (fileId: string): Promise<boolean> =>
    ipcRenderer.invoke('explorer:open-file-os', fileId),
  revealFileInExplorer: (fileId: string): Promise<boolean> =>
    ipcRenderer.invoke('explorer:reveal-file-os', fileId),

  // Calendar
  listCalendarEvents: (range?: CalendarRange): Promise<CalendarEventRecord[]> =>
    ipcRenderer.invoke('calendar:list-events', range),
  listCalendarUnified: (range?: CalendarRange): Promise<CalendarUnifiedItem[]> =>
    ipcRenderer.invoke('calendar:list-unified', range),
  getDailyCompletionStats: (date: string): Promise<DailyCompletionStats> =>
    ipcRenderer.invoke('calendar:get-daily-stats', date),
  createCalendarEvent: (
    input: CreateCalendarEventInput
  ): Promise<CalendarEventRecord> =>
    ipcRenderer.invoke('calendar:create-event', input),
  updateCalendarEvent: (
    id: string,
    input: UpdateCalendarEventInput
  ): Promise<CalendarEventRecord> =>
    ipcRenderer.invoke('calendar:update-event', id, input),
  deleteCalendarEvent: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('calendar:delete-event', id),

  // Settings & Native Notifications
  getAllSettings: (): Promise<SettingsState> =>
    ipcRenderer.invoke('settings:get-all'),
  updateSettingsSection: <K extends SettingsSectionKey>(
    section: K,
    patch: Partial<SettingsState[K]>
  ): Promise<SettingsState> =>
    ipcRenderer.invoke('settings:update-section', section, patch),
  resetSettings: (): Promise<SettingsState> =>
    ipcRenderer.invoke('settings:reset'),
  sendTestNotification: (): Promise<boolean> =>
    ipcRenderer.invoke('notifications:send-test'),

  // Global Search, Notifications & Focus
  globalSearch: (query: string): Promise<GlobalSearchResult> =>
    ipcRenderer.invoke('search:global', query),
  getNotifications: (): Promise<NotificationAlert[]> =>
    ipcRenderer.invoke('notifications:get'),
  getFocusState: (): Promise<FocusTimerState> =>
    ipcRenderer.invoke('focus:get-state'),
  controlFocusTimer: (
    action: FocusTimerAction,
    payload?: {
      taskId?: string | null;
      taskTitle?: string | null;
      durationMinutes?: number;
    }
  ): Promise<FocusTimerState> =>
    ipcRenderer.invoke('focus:control', action, payload),

  // Workspace Tools (Inbox, Time Tracker, Insights)
  listInboxItems: (): Promise<InboxItemRecord[]> =>
    ipcRenderer.invoke('inbox:list'),
  createInboxItem: (input: CreateInboxItemInput): Promise<InboxItemRecord> =>
    ipcRenderer.invoke('inbox:create', input),
  convertInboxItem: (
    id: string,
    target: 'task' | 'note',
    projectId?: string | null
  ): Promise<{ inboxItem: InboxItemRecord; createdId: string }> =>
    ipcRenderer.invoke('inbox:convert', id, target, projectId),
  archiveInboxItem: (id: string): Promise<InboxItemRecord> =>
    ipcRenderer.invoke('inbox:archive', id),
  listTimeEntries: (filter?: TimeEntriesFilter): Promise<TimeEntryRecord[]> =>
    ipcRenderer.invoke('time-entries:list', filter),
  createTimeEntry: (input: CreateTimeEntryInput): Promise<TimeEntryRecord> =>
    ipcRenderer.invoke('time-entries:create', input),
  deleteTimeEntry: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('time-entries:delete', id),
  getInsightsSummary: (days: number): Promise<InsightsSummary> =>
    ipcRenderer.invoke('insights:get-summary', days),

  // Desktop Widgets & System Metrics
  listWidgetInstances: (presetId?: string): Promise<WidgetInstanceRecord[]> =>
    ipcRenderer.invoke('widgets:list-instances', presetId),
  spawnWidget: (widgetType: WidgetType): Promise<WidgetInstanceRecord> =>
    ipcRenderer.invoke('widgets:spawn', widgetType),
  updateWidget: (
    id: string,
    patch: UpdateWidgetInput
  ): Promise<WidgetInstanceRecord> =>
    ipcRenderer.invoke('widgets:update', id, patch),
  deleteWidget: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('widgets:delete', id),
  toggleAllWidgets: (visible?: boolean): Promise<boolean> =>
    ipcRenderer.invoke('widgets:toggle-all', visible),
  listWidgetStylePresets: (): Promise<WidgetStylePreset[]> =>
    ipcRenderer.invoke('widgets:list-style-presets'),
  saveWidgetStylePreset: (
    input: SaveWidgetStylePresetInput
  ): Promise<WidgetStylePreset> =>
    ipcRenderer.invoke('widgets:save-style-preset', input),
  applyStylePresetToAll: (stylePresetId: string): Promise<void> =>
    ipcRenderer.invoke('widgets:apply-style-to-all', stylePresetId),
  listWidgetLayoutPresets: (): Promise<WidgetLayoutPreset[]> =>
    ipcRenderer.invoke('widgets:list-layout-presets'),
  saveWidgetLayoutPreset: (name: string): Promise<WidgetLayoutPreset> =>
    ipcRenderer.invoke('widgets:save-layout-preset', name),
  applyWidgetLayoutPreset: (
    presetId: string
  ): Promise<WidgetInstanceRecord[]> =>
    ipcRenderer.invoke('widgets:apply-layout-preset', presetId),
  deleteWidgetLayoutPreset: (presetId: string): Promise<boolean> =>
    ipcRenderer.invoke('widgets:delete-layout-preset', presetId),
  getSystemMetrics: (): Promise<SystemMetricsSnapshot> =>
    ipcRenderer.invoke('widgets:get-system-metrics'),
  subscribeSystemMetrics: (enabled: boolean): Promise<void> =>
    ipcRenderer.invoke('widgets:subscribe-metrics', enabled),

  // Event Subscriptions (Main -> Renderer)
  onEntityChanged: (cb: (event: EntityChangedEvent) => void): (() => void) =>
    subscribe<EntityChangedEvent>('entity:changed', cb),
  onFocusTick: (cb: (state: FocusTimerState) => void): (() => void) =>
    subscribe<FocusTimerState>('focus:tick', cb),
  onMetricsUpdate: (
    cb: (snapshot: SystemMetricsSnapshot) => void
  ): (() => void) => subscribe<SystemMetricsSnapshot>('metrics:update', cb),
  onNavigateRoute: (cb: (target: AppRouteTarget) => void): (() => void) =>
    subscribe<AppRouteTarget>('navigate:route', cb),
};

contextBridge.exposeInMainWorld('twhDesk', api);
