export type SettingsCategoryId =
  | 'general'
  | 'appearance'
  | 'dashboard'
  | 'tasks'
  | 'projects'
  | 'notes'
  | 'calendar'
  | 'notifications'
  | 'widgets'
  | 'storage'
  | 'privacy'
  | 'integrations'
  | 'about';

export interface AppSettings {
  general: {
    startWithWindows: boolean;
    minimizeToTray: boolean;
    closeBehaviour: 'Minimize to Tray' | 'Exit Application';
    defaultPage: 'Dashboard' | 'My Tasks' | 'Projects' | 'Notes' | 'File Explorer' | 'Calendar';
    confirmDelete: boolean;
    dateFormat: 'DD MMM YYYY' | 'YYYY-MM-DD' | 'MM/DD/YYYY';
    timeFormat: '12-hour' | '24-hour';
    reduceAnimations: boolean;
  };
  appearance: {
    theme: 'dark' | 'light';
    accentKey: 'purple' | 'blue' | 'cyan' | 'green';
    density: 'Comfortable' | 'Compact';
    borderRadius: number;
  };
  dashboard: {
    greeting: string;
    showSummary: boolean;
    showUpcoming: boolean;
    showProjects: boolean;
    showNotes: boolean;
    showBanner: boolean;
  };
  tasks: {
    defaultView: 'List' | 'Board' | 'Calendar';
    defaultPriority: 'urgent' | 'high' | 'medium' | 'low' | 'none';
    hideCompleted: boolean;
    overdueHighlight: boolean;
    defaultDurationMinutes: number;
  };
  projects: {
    defaultView: 'Grid' | 'List' | 'Board';
    progressCalc: 'By Completed Tasks' | 'By Milestones';
    coverVisibility: boolean;
  };
  notes: {
    autoSave: boolean;
    exportFormat: 'Markdown (.md)' | 'HTML (.html)' | 'PDF (.pdf)';
    wordCountVisible: boolean;
    explorerDefaultView: 'grid' | 'list' | 'details';
    dragDropDefaultMode: 'link' | 'copy';
  };
  calendar: {
    defaultView: 'month' | 'week' | 'day' | 'agenda';
    firstDay: 'Sunday' | 'Monday';
    showCompleted: boolean;
    showMilestones: boolean;
    clockDisplay: '3D Analog + Digital' | 'Digital Only';
  };
  notifications: {
    enabled: boolean;
    taskDeadlines: boolean;
    upcomingEvents: boolean;
    milestones: boolean;
    reminderMinutesBefore: number;
    quietHours: boolean;
    quietStart: string;
    quietEnd: string;
  };
  privacy: {
    localOnlyMode: boolean;
    telemetryEnabled: boolean;
    crashReportsEnabled: boolean;
  };
  integrations: {
    windowsExplorerShell: boolean;
    youtubeWidgetsEnabled: boolean;
  };
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  general: {
    startWithWindows: false,
    minimizeToTray: true,
    closeBehaviour: 'Minimize to Tray',
    defaultPage: 'Dashboard',
    confirmDelete: true,
    dateFormat: 'DD MMM YYYY',
    timeFormat: '12-hour',
    reduceAnimations: false,
  },
  appearance: {
    theme: 'dark',
    accentKey: 'purple',
    density: 'Comfortable',
    borderRadius: 12,
  },
  dashboard: {
    greeting: 'Good morning',
    showSummary: true,
    showUpcoming: true,
    showProjects: true,
    showNotes: true,
    showBanner: true,
  },
  tasks: {
    defaultView: 'List',
    defaultPriority: 'medium',
    hideCompleted: false,
    overdueHighlight: true,
    defaultDurationMinutes: 45,
  },
  projects: {
    defaultView: 'Grid',
    progressCalc: 'By Completed Tasks',
    coverVisibility: true,
  },
  notes: {
    autoSave: true,
    exportFormat: 'Markdown (.md)',
    wordCountVisible: true,
    explorerDefaultView: 'grid',
    dragDropDefaultMode: 'link',
  },
  calendar: {
    defaultView: 'month',
    firstDay: 'Sunday',
    showCompleted: true,
    showMilestones: true,
    clockDisplay: '3D Analog + Digital',
  },
  notifications: {
    enabled: true,
    taskDeadlines: true,
    upcomingEvents: true,
    milestones: true,
    reminderMinutesBefore: 15,
    quietHours: false,
    quietStart: '22:00',
    quietEnd: '07:00',
  },
  privacy: {
    localOnlyMode: true,
    telemetryEnabled: false,
    crashReportsEnabled: false,
  },
  integrations: {
    windowsExplorerShell: true,
    youtubeWidgetsEnabled: false,
  },
};

export interface StorageStatsSummary {
  dataRoot: string;
  databaseFile: string;
  databaseBytes: number;
  backupsDir: string;
  backupsCount: number;
  schemaVersion: number;
  journalMode: string;
  integrityOk: boolean;
}
