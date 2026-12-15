import type { NoteExportFormat } from './notes';
import type { ProjectProgressMode } from './projects';
import type { TaskPriority } from './tasks';
import type { WidgetZMode } from './widgets';
import type { AppRouteId } from './workspace';

export type StorageDirectoryName =
  | 'Database'
  | 'Attachments'
  | 'Project Files'
  | 'Notes Assets'
  | 'Widget Assets'
  | 'Backups'
  | 'Cache'
  | 'Exports';

export interface GeneralSettings {
  userName: string;
  startWithWindows: boolean;
  closeToTray: boolean;
  launchMinimized: boolean;
  defaultRoute: AppRouteId;
  confirmBeforeDelete: boolean;
}

export interface AppearanceSettings {
  theme: 'dark' | 'light';
  sidebarCollapsed: boolean;
  compactDensity: boolean;
  animationsEnabled: boolean;
  accentColor: string;
}

export interface DashboardSettings {
  visibleCards: string[];
  cardOrder: string[];
  focusDurationMinutes: number;
  showMotivationalBanner: boolean;
}

export interface TasksSettings {
  defaultView: 'list' | 'board' | 'calendar';
  defaultPriority: TaskPriority;
  defaultCategory: string;
  showCompletedInAllTasks: boolean;
  autoSortBy: 'manual' | 'priority' | 'dueDate' | 'scheduledDate' | 'updatedAt';
  confirmTaskDelete: boolean;
}

export interface ProjectsSettings {
  defaultView: 'grid' | 'board' | 'list';
  defaultProgressMode: ProjectProgressMode;
  showArchivedProjects: boolean;
}

export interface NotesFilesSettings {
  defaultEditorMode: 'wysiwyg' | 'markdown';
  autosaveDebounceMs: number;
  spellcheck: boolean;
  defaultExportFormat: NoteExportFormat;
  showHiddenFileExtensions: boolean;
}

export interface CalendarSettings {
  weekStartsOn: 'monday' | 'sunday';
  defaultView: 'month' | 'week' | 'day' | 'agenda';
  timeFormat: '12h' | '24h';
  showClock3D: boolean;
  showCompletedTasksOnCalendar: boolean;
}

export interface NotificationsSettings {
  nativeNotificationsEnabled: boolean;
  soundEnabled: boolean;
  dueReminderLeadMinutes: number;
  notifyOverdueOnLaunch: boolean;
  focusCompleteAlert: boolean;
}

export interface WidgetsSettings {
  globalWidgetsVisible: boolean;
  defaultOpacity: number;
  defaultZMode: WidgetZMode;
  snapToGrid: boolean;
  metricsPollingIntervalMs: number;
}

export interface DataStorageSettings {
  autoBackupEnabled: boolean;
  autoBackupIntervalHours: number;
  maxBackupCount: number;
  compressExports: boolean;
}

export interface PrivacySecuritySettings {
  lockExternalLinks: boolean;
  telemetryEnabled: false;
  redactSensitivePreviews: boolean;
  clearCacheOnExit: boolean;
}

export interface IntegrationsSettings {
  calendarIcsExportIncludeCompleted: boolean;
  defaultExportDirectory: string;
  jsonImportConflictStrategy: 'skip' | 'overwrite';
}

export interface AboutUpdatesSettings {
  releaseChannel: 'stable' | 'beta';
  checkOfflineNoticeDismissed: boolean;
}

export interface SettingsState {
  general: GeneralSettings;
  appearance: AppearanceSettings;
  dashboard: DashboardSettings;
  tasks: TasksSettings;
  projects: ProjectsSettings;
  notesFiles: NotesFilesSettings;
  calendar: CalendarSettings;
  notifications: NotificationsSettings;
  widgets: WidgetsSettings;
  dataStorage: DataStorageSettings;
  privacySecurity: PrivacySecuritySettings;
  integrations: IntegrationsSettings;
  aboutUpdates: AboutUpdatesSettings;
}

export type SettingsSectionKey = keyof SettingsState;

export const DEFAULT_SETTINGS: SettingsState = {
  general: {
    userName: 'Afsar',
    startWithWindows: false,
    closeToTray: true,
    launchMinimized: false,
    defaultRoute: 'dashboard',
    confirmBeforeDelete: true,
  },
  appearance: {
    theme: 'dark',
    sidebarCollapsed: false,
    compactDensity: false,
    animationsEnabled: true,
    accentColor: '#7545F5',
  },
  dashboard: {
    visibleCards: [
      'greeting',
      'todays_tasks',
      'projects_overview',
      'upcoming',
      'progress_summary',
      'quick_capture',
      'quick_notes',
      'focus_mode',
      'daily_stats',
      'quick_actions',
    ],
    cardOrder: [
      'greeting',
      'todays_tasks',
      'projects_overview',
      'upcoming',
      'progress_summary',
      'quick_capture',
      'quick_notes',
      'focus_mode',
      'daily_stats',
      'quick_actions',
    ],
    focusDurationMinutes: 25,
    showMotivationalBanner: true,
  },
  tasks: {
    defaultView: 'list',
    defaultPriority: 'medium',
    defaultCategory: 'My Day',
    showCompletedInAllTasks: true,
    autoSortBy: 'manual',
    confirmTaskDelete: true,
  },
  projects: {
    defaultView: 'grid',
    defaultProgressMode: 'tasks',
    showArchivedProjects: false,
  },
  notesFiles: {
    defaultEditorMode: 'wysiwyg',
    autosaveDebounceMs: 500,
    spellcheck: true,
    defaultExportFormat: 'md',
    showHiddenFileExtensions: true,
  },
  calendar: {
    weekStartsOn: 'monday',
    defaultView: 'month',
    timeFormat: '24h',
    showClock3D: true,
    showCompletedTasksOnCalendar: true,
  },
  notifications: {
    nativeNotificationsEnabled: true,
    soundEnabled: true,
    dueReminderLeadMinutes: 30,
    notifyOverdueOnLaunch: true,
    focusCompleteAlert: true,
  },
  widgets: {
    globalWidgetsVisible: true,
    defaultOpacity: 0.94,
    defaultZMode: 'always_on_top',
    snapToGrid: true,
    metricsPollingIntervalMs: 2000,
  },
  dataStorage: {
    autoBackupEnabled: true,
    autoBackupIntervalHours: 24,
    maxBackupCount: 10,
    compressExports: false,
  },
  privacySecurity: {
    lockExternalLinks: true,
    telemetryEnabled: false,
    redactSensitivePreviews: false,
    clearCacheOnExit: false,
  },
  integrations: {
    calendarIcsExportIncludeCompleted: false,
    defaultExportDirectory: '',
    jsonImportConflictStrategy: 'skip',
  },
  aboutUpdates: {
    releaseChannel: 'beta',
    checkOfflineNoticeDismissed: false,
  },
};

export interface StorageDirectoryUsage {
  name: StorageDirectoryName;
  path: string;
  fileCount: number;
  sizeBytes: number;
}

export interface StorageUsageReport {
  dataRoot: string;
  isCustomLocation: boolean;
  totalSizeBytes: number;
  totalFiles: number;
  directories: StorageDirectoryUsage[];
}

export interface StorageStatus {
  ok: boolean;
  dataRoot: string;
  isCustomLocation: boolean;
  configuredRoot?: string;
  error?: string;
}

export interface MigrationResult {
  ok: boolean;
  previousRoot: string;
  newRoot: string;
  copiedFiles: number;
  integrityOk: boolean;
  message: string;
}

export interface BackupInfo {
  fileName: string;
  filePath: string;
  sizeBytes: number;
  createdAt: string;
}

export interface IntegrityCheckResult {
  ok: boolean;
  messages: string[];
}

export interface WorkspaceExportResult {
  cancelled?: boolean;
  filePath?: string;
  exportedCounts?: Record<string, number>;
}
