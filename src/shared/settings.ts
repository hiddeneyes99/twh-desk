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

export type WidgetSize = 'S' | 'M' | 'L' | 'W';

export interface DesktopWidgetInstance {
  id: string;
  type: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  size: WidgetSize;
  style: string;
  opacity: number;
  bgColor: string;
  accent: string;
  radius: number;
  shadow: string;
  font: 'sans' | 'display' | 'mono' | 'serif' | 'rounded';
  fontSize: 'Compact' | 'Standard' | 'Large';
  anim: 'Off' | 'Subtle' | 'Full';
  onTop: boolean;
  lock: boolean;
  extra: boolean;
  showDigitalTime?: boolean;
  showDate?: boolean;
  dialMode?: 'glass' | 'solid';
  dialColor1?: string;
  dialColor2?: string;
  useGradient?: boolean;
  pinnedToDesktop?: boolean;
}

export interface DashboardImagePreset {
  id: string;
  name: string;
  src: string;
  preset?: boolean;
}

export interface NotificationHistoryItem {
  id: string;
  title: string;
  time: string;
  kind: string;
}

export interface IntegrationServiceItem {
  id: string;
  name: string;
  desc: string;
  available: boolean;
  connected: boolean;
  status: string;
  sync?: string;
}

export interface AppSettings {
  general: {
    startWithWindows: boolean;
    minimizeToTray: boolean;
    closeBehaviour: 'Minimize to Tray' | 'Exit Application';
    launchMinimized: boolean;
    defaultPage:
      | 'Dashboard'
      | 'My Tasks'
      | 'Projects'
      | 'Notes'
      | 'File Explorer'
      | 'Calendar';
    confirmDelete: boolean;
    language: 'English (US)' | 'English (UK)' | 'Hindi' | 'German' | 'Japanese';
    dateFormat: 'DD MMM YYYY' | 'YYYY-MM-DD' | 'MM/DD/YYYY';
    timeFormat: '12-hour' | '24-hour';
    timezone: string;
    interfaceScale: number;
    fontSize: 'Compact' | 'Default' | 'Large';
    reduceAnimations: boolean;
    enhancedContrast: boolean;
  };
  appearance: {
    theme: 'dark' | 'light' | 'system';
    accentKey: 'purple' | 'blue' | 'cyan' | 'green' | 'custom';
    customColor: string;
    fontSize: 'Compact' | 'Default' | 'Large';
    interfaceScale: number;
    density: 'Comfortable' | 'Compact';
    sidebarStyle: 'Default Navy' | 'Elevated Glass' | 'Minimal';
    cardStyle: 'Bordered' | 'Elevated' | 'Glassmorphic';
    borderRadius: number;
    animationIntensity: 'Off' | 'Subtle' | 'Standard';
    backgroundStyle: 'Solid Navy' | 'Night Peaks Glow' | 'Subtle Grid';
  };
  dashboard: {
    layout: 'Command Grid' | 'Focus Split' | 'Compact Overview';
    greeting: string;
    userName?: string;
    greetingTitle?: 'None' | 'Boss' | 'Sir' | 'Chief' | 'Captain';
    greetingMode?: 'Auto Time-of-Day' | 'Welcome Back' | 'Custom';
    subtitleTagline?: string;
    showGreetingIcon?: boolean;
    showSummary: boolean;
    showUpcoming: boolean;
    showProjects: boolean;
    showNotes: boolean;
    sectionOrder: string[];
    showBanner: boolean;
    bannerImage: string;
    bannerHeight: 'Compact' | 'Medium' | 'Tall';
    bannerOpacity: number;
    bannerPresets: DashboardImagePreset[];
    showSectionImages: boolean;
    activeSectionImage: string;
    sectionImages: DashboardImagePreset[];
  };
  tasks: {
    defaultView: 'List' | 'Board' | 'Calendar';
    defaultSort:
      | 'Priority (Urgent First)'
      | 'Due Date'
      | 'Title (A–Z)'
      | 'Created Date';
    defaultPriority: 'urgent' | 'high' | 'medium' | 'low' | 'none';
    defaultStatus: 'todo' | 'in_progress' | 'review';
    completionBehaviour:
      | 'Mark Done & Keep Visible'
      | 'Move to Completed Section'
      | 'Archive After 24 Hours';
    hideCompleted: boolean;
    completedDisplay: 'Strikethrough' | 'Dimmed Text' | 'Collapsed Group';
    recurringPref: 'Create Next on Completion' | 'Create on Fixed Schedule';
    overdueHighlight: boolean;
    reminderDefault:
      | '5 min before'
      | '15 min before'
      | '30 min before'
      | '1 hour before';
    defaultDurationMinutes: number;
  };
  projects: {
    defaultView: 'Grid' | 'List' | 'Board';
    defaultSort: 'Progress' | 'Deadline' | 'Name (A–Z)' | 'Priority';
    cardAppearance: 'Detailed' | 'Compact';
    defaultPriority: 'low' | 'medium' | 'high' | 'critical';
    progressCalc:
      | 'By Completed Tasks'
      | 'By Weighted Milestones'
      | 'Manual Percentage';
    completionConfirm: boolean;
    archiveBehaviour: 'Manual Archive Only' | 'Auto-archive after 30 days';
    coverVisibility: boolean;
    iconAppearance: 'Filled' | 'Outlined';
  };
  notes: {
    notesView: 'Grid' | 'List';
    defaultTemplate:
      | 'Blank Note'
      | 'Meeting Minutes'
      | 'Architecture Spec'
      | 'Daily Log';
    autoSave: boolean;
    autoSaveInterval: '10 seconds' | '30 seconds' | '60 seconds';
    exportFormat: 'Markdown (.md)' | 'HTML (.html)' | 'PDF (.pdf)';
    monospaceCode: boolean;
    spellcheck: boolean;
    wordCountVisible: boolean;
    explorerDefaultView: 'grid' | 'list' | 'details';
    explorerSort: 'Name (A–Z)' | 'Last Modified' | 'Size' | 'Type';
    filePreview: 'Side Inspector' | 'Quick Modal';
    defaultFolder: 'Home' | 'All Files' | 'Linked Projects';
    showItemCounts: boolean;
    showProjectBadges: boolean;
    trashRetention: '7 days' | '14 days' | '30 days' | 'Keep Forever';
    storageLocation: string;
    attachmentPreview: boolean;
    fileOrg: 'Organize by Project' | 'Organize by Month' | 'Flat Vault';
    dragDropDefaultMode: 'link' | 'copy';
  };
  calendar: {
    defaultView: 'month' | 'week' | 'day' | 'agenda';
    firstDay: 'Sunday' | 'Monday';
    timezone: string;
    workingDays: string[];
    workStart: string;
    workEnd: string;
    defaultEventDuration: '30 min' | '60 min' | '90 min' | '120 min';
    showCompleted: boolean;
    showMilestones: boolean;
    taskColor: 'Cyan (#36C5F0)' | 'Purple (#7545F5)' | 'By Priority';
    eventColor: 'Purple (#7545F5)' | 'Electric Blue (#3B82F6)' | 'By Project';
    showWeekNumbers: boolean;
    clockDisplay: '3D Analog + Digital' | 'Digital Only' | 'Compact Header';
  };
  notifications: {
    enabled: boolean;
    taskDeadlines: boolean;
    upcomingEvents: boolean;
    projectDeadlines: boolean;
    milestones: boolean;
    reminderMinutesBefore: number;
    sound: 'Subtle Pulse' | 'Chime' | 'Silent';
    quietHours: boolean;
    quietStart: string;
    quietEnd: string;
    desktopStyle: 'Windows Native Toast' | 'In-App Banner Only';
    history: NotificationHistoryItem[];
  };
  widgets: {
    tab: 'gallery' | 'presets' | 'desktop' | 'behaviour';
    favorites: string[];
    recentlyUsed: string[];
    cardPrefs: Record<string, { style: string; size: WidgetSize }>;
    global: {
      transparency: number;
      backgroundStyle:
        | 'Frosted Glass'
        | 'Solid Dark Navy'
        | 'Translucent Midnight';
      bgColor: string;
      accentColor: string;
      borderRadius: number;
      shadowIntensity: 'None' | 'Subtle Glow' | 'Deep Glow';
      defaultSize: WidgetSize;
      alwaysOnTop: boolean;
      widgetsEnabled?: boolean;
      lockPositions: boolean;
      startWithWindows: boolean;
      allDesktops: boolean;
      hideInFullscreen: boolean;
    };
    activeLayoutName: string;
    savedLayouts: Record<string, DesktopWidgetInstance[]>;
  };
  storage: {
    autoBackup: boolean;
    backupFreq: 'Daily' | 'Weekly' | 'On Application Exit';
    cacheClearedAt: string | null;
  };
  privacy: {
    localOnlyMode: boolean;
    pinConfigured: boolean;
    appLockEnabled: boolean;
    autoLock: 'Never' | '5 minutes' | '15 minutes' | '30 minutes';
    hideSensitive: boolean;
    localTelemetry: boolean;
    crashReportsEnabled: boolean;
    recentActivityCount: number;
  };
  integrations: {
    windowsExplorerShell: boolean;
    youtubeWidgetsEnabled: boolean;
    services: IntegrationServiceItem[];
  };
}

export const DEFAULT_WIDGET_LAYOUTS: Record<string, DesktopWidgetInstance[]> = {
  'TWH Cyber Desk': [
    {
      id: 'w-clock3d',
      type: 'clock3d',
      x: 28,
      y: 28,
      size: 'M',
      style: 'Neon Glass',
      opacity: 92,
      bgColor: '#0C1224',
      accent: '#7545F5',
      radius: 16,
      shadow: 'Deep Glow',
      font: 'sans',
      fontSize: 'Standard',
      anim: 'Full',
      onTop: false,
      lock: false,
      extra: false,
    },
    {
      id: 'w-sysmon',
      type: 'briefing',
      x: 310,
      y: 28,
      size: 'M',
      style: 'Aurora',
      opacity: 92,
      bgColor: '#0B1120',
      accent: '#36C5F0',
      radius: 14,
      shadow: 'Subtle Glow',
      font: 'mono',
      fontSize: 'Standard',
      anim: 'Subtle',
      onTop: false,
      lock: false,
      extra: true,
    },
    {
      id: 'w-tasks',
      type: 'tasks',
      x: 590,
      y: 28,
      size: 'M',
      style: 'Frosted Glass',
      opacity: 90,
      bgColor: '#0C1224',
      accent: '#7545F5',
      radius: 16,
      shadow: 'Subtle Glow',
      font: 'sans',
      fontSize: 'Standard',
      anim: 'Subtle',
      onTop: false,
      lock: false,
      extra: true,
    },
  ],
  'Deep Work': [
    {
      id: 'w-briefing-dw',
      type: 'briefing',
      x: 32,
      y: 32,
      size: 'M',
      style: 'Focus Strip',
      opacity: 92,
      bgColor: '#0C1224',
      accent: '#7545F5',
      radius: 18,
      shadow: 'Deep Glow',
      font: 'display',
      fontSize: 'Standard',
      anim: 'Full',
      onTop: true,
      lock: false,
      extra: true,
    },
    {
      id: 'w-minical',
      type: 'agenda',
      x: 310,
      y: 32,
      size: 'M',
      style: 'Frosted Glass',
      opacity: 90,
      bgColor: '#0C1224',
      accent: '#36C5F0',
      radius: 16,
      shadow: 'Subtle Glow',
      font: 'sans',
      fontSize: 'Standard',
      anim: 'Subtle',
      onTop: false,
      lock: false,
      extra: false,
    },
    {
      id: 'w-tasks2',
      type: 'tasks',
      x: 590,
      y: 32,
      size: 'M',
      style: 'Minimal',
      opacity: 90,
      bgColor: '#0C1224',
      accent: '#3B82F6',
      radius: 14,
      shadow: 'Subtle Glow',
      font: 'sans',
      fontSize: 'Standard',
      anim: 'Subtle',
      onTop: false,
      lock: false,
      extra: true,
    },
  ],
  'Creator Workspace': [
    {
      id: 'w-pipe',
      type: 'project',
      x: 28,
      y: 32,
      size: 'M',
      style: 'Neon Glass',
      opacity: 92,
      bgColor: '#0C1224',
      accent: '#7545F5',
      radius: 16,
      shadow: 'Subtle Glow',
      font: 'sans',
      fontSize: 'Standard',
      anim: 'Subtle',
      onTop: false,
      lock: false,
      extra: true,
    },
    {
      id: 'w-notes',
      type: 'notes',
      x: 320,
      y: 32,
      size: 'M',
      style: 'Frosted Glass',
      opacity: 90,
      bgColor: '#0C1224',
      accent: '#3B82F6',
      radius: 16,
      shadow: 'Subtle Glow',
      font: 'sans',
      fontSize: 'Standard',
      anim: 'Subtle',
      onTop: false,
      lock: false,
      extra: true,
    },
    {
      id: 'w-sched',
      type: 'agenda',
      x: 600,
      y: 32,
      size: 'M',
      style: 'Aurora',
      opacity: 90,
      bgColor: '#0C1224',
      accent: '#36C5F0',
      radius: 16,
      shadow: 'Subtle Glow',
      font: 'sans',
      fontSize: 'Standard',
      anim: 'Subtle',
      onTop: false,
      lock: false,
      extra: false,
    },
  ],
  'Developer Desk': [
    {
      id: 'w-sysmon-dev',
      type: 'sysmon',
      x: 28,
      y: 32,
      size: 'M',
      style: 'Terminal',
      opacity: 92,
      bgColor: '#060C10',
      accent: '#34D399',
      radius: 12,
      shadow: 'Subtle Glow',
      font: 'mono',
      fontSize: 'Standard',
      anim: 'Subtle',
      onTop: false,
      lock: false,
      extra: true,
    },
    {
      id: 'w-gh-dev',
      type: 'github',
      x: 310,
      y: 32,
      size: 'M',
      style: 'Cyber HUD',
      opacity: 92,
      bgColor: '#080D1B',
      accent: '#36C5F0',
      radius: 12,
      shadow: 'Subtle Glow',
      font: 'mono',
      fontSize: 'Standard',
      anim: 'Subtle',
      onTop: false,
      lock: false,
      extra: false,
    },
    {
      id: 'w-proj-dev',
      type: 'project',
      x: 590,
      y: 32,
      size: 'M',
      style: 'Neon Glass',
      opacity: 90,
      bgColor: '#0C1224',
      accent: '#7545F5',
      radius: 14,
      shadow: 'Subtle Glow',
      font: 'sans',
      fontSize: 'Standard',
      anim: 'Subtle',
      onTop: false,
      lock: false,
      extra: true,
    },
  ],
  'Minimal Workspace': [
    {
      id: 'w-neon-min',
      type: 'neonclock',
      x: 28,
      y: 32,
      size: 'M',
      style: 'Minimal',
      opacity: 88,
      bgColor: '#0F1628',
      accent: '#A78BFA',
      radius: 14,
      shadow: 'None',
      font: 'sans',
      fontSize: 'Standard',
      anim: 'Off',
      onTop: false,
      lock: false,
      extra: false,
    },
    {
      id: 'w-cal-min',
      type: 'minical',
      x: 310,
      y: 32,
      size: 'M',
      style: 'Minimal',
      opacity: 88,
      bgColor: '#0F1628',
      accent: '#36C5F0',
      radius: 14,
      shadow: 'None',
      font: 'sans',
      fontSize: 'Standard',
      anim: 'Off',
      onTop: false,
      lock: false,
      extra: false,
    },
    {
      id: 'w-note-min',
      type: 'notes',
      x: 590,
      y: 32,
      size: 'M',
      style: 'Minimal',
      opacity: 88,
      bgColor: '#0F1628',
      accent: '#34D399',
      radius: 14,
      shadow: 'None',
      font: 'sans',
      fontSize: 'Standard',
      anim: 'Off',
      onTop: false,
      lock: false,
      extra: false,
    },
  ],
  'Productivity Center': [
    {
      id: 'w-rings-prod',
      type: 'rings',
      x: 28,
      y: 32,
      size: 'M',
      style: 'Aurora',
      opacity: 92,
      bgColor: '#0C1224',
      accent: '#7545F5',
      radius: 16,
      shadow: 'Subtle Glow',
      font: 'sans',
      fontSize: 'Standard',
      anim: 'Full',
      onTop: false,
      lock: false,
      extra: true,
    },
    {
      id: 'w-up-prod',
      type: 'upcoming',
      x: 310,
      y: 32,
      size: 'M',
      style: 'Frosted Glass',
      opacity: 90,
      bgColor: '#0C1224',
      accent: '#36C5F0',
      radius: 16,
      shadow: 'Subtle Glow',
      font: 'sans',
      fontSize: 'Standard',
      anim: 'Subtle',
      onTop: false,
      lock: false,
      extra: true,
    },
    {
      id: 'w-ag-prod',
      type: 'agenda',
      x: 590,
      y: 32,
      size: 'M',
      style: 'Neon Glass',
      opacity: 90,
      bgColor: '#0C1224',
      accent: '#7545F5',
      radius: 16,
      shadow: 'Subtle Glow',
      font: 'sans',
      fontSize: 'Standard',
      anim: 'Subtle',
      onTop: false,
      lock: false,
      extra: true,
    },
  ],
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  general: {
    startWithWindows: false,
    minimizeToTray: true,
    closeBehaviour: 'Minimize to Tray',
    launchMinimized: false,
    defaultPage: 'Dashboard',
    confirmDelete: true,
    language: 'English (US)',
    dateFormat: 'DD MMM YYYY',
    timeFormat: '12-hour',
    timezone: 'UTC+05:30 IST',
    interfaceScale: 100,
    fontSize: 'Default',
    reduceAnimations: false,
    enhancedContrast: false,
  },
  appearance: {
    theme: 'dark',
    accentKey: 'purple',
    customColor: '#7545F5',
    fontSize: 'Default',
    interfaceScale: 100,
    density: 'Comfortable',
    sidebarStyle: 'Default Navy',
    cardStyle: 'Bordered',
    borderRadius: 12,
    animationIntensity: 'Standard',
    backgroundStyle: 'Solid Navy',
  },
  dashboard: {
    layout: 'Command Grid',
    greeting: '',
    userName: 'Afsar',
    greetingTitle: 'None',
    greetingMode: 'Auto Time-of-Day',
    subtitleTagline: '',
    showGreetingIcon: true,
    showSummary: true,
    showUpcoming: true,
    showProjects: true,
    showNotes: true,
    sectionOrder: [
      'Today Summary Metrics',
      'Upcoming Tasks & Deadlines',
      'Active Projects Overview',
      'Recent Notes & Docs',
    ],
    showBanner: true,
    bannerImage: 'preset:night-peaks-glow',
    bannerHeight: 'Medium',
    bannerOpacity: 45,
    bannerPresets: [
      { id: 'bp1', name: 'Night Peaks Glow', src: 'preset:night-peaks-glow' },
      { id: 'bp2', name: 'Cyber Horizon', src: 'preset:cyber-horizon' },
      { id: 'bp3', name: 'Aurora Ridge', src: 'preset:aurora-ridge' },
      { id: 'bp4', name: 'Midnight Slate', src: 'preset:midnight-slate' },
      { id: 'bp5', name: 'Light Bloom', src: 'preset:light-bloom' },
    ],
    showSectionImages: true,
    activeSectionImage: 'preset:cyber-guardian',
    sectionImages: [
      { id: 'si1', name: 'Cyber Guardian', src: 'preset:cyber-guardian', preset: true },
      { id: 'si2', name: 'TWH Shield', src: 'preset:twh-shield', preset: true },
      { id: 'si3', name: 'Night Peaks', src: 'preset:night-peaks-glow', preset: true },
      { id: 'si4', name: 'Light Bloom', src: 'preset:light-bloom', preset: true },
    ],
  },
  tasks: {
    defaultView: 'List',
    defaultSort: 'Priority (Urgent First)',
    defaultPriority: 'medium',
    defaultStatus: 'todo',
    completionBehaviour: 'Move to Completed Section',
    hideCompleted: false,
    completedDisplay: 'Strikethrough',
    recurringPref: 'Create Next on Completion',
    overdueHighlight: true,
    reminderDefault: '15 min before',
    defaultDurationMinutes: 45,
  },
  projects: {
    defaultView: 'Grid',
    defaultSort: 'Progress',
    cardAppearance: 'Detailed',
    defaultPriority: 'medium',
    progressCalc: 'By Completed Tasks',
    completionConfirm: true,
    archiveBehaviour: 'Manual Archive Only',
    coverVisibility: true,
    iconAppearance: 'Filled',
  },
  notes: {
    notesView: 'Grid',
    defaultTemplate: 'Blank Note',
    autoSave: true,
    autoSaveInterval: '30 seconds',
    exportFormat: 'Markdown (.md)',
    monospaceCode: true,
    spellcheck: true,
    wordCountVisible: true,
    explorerDefaultView: 'grid',
    explorerSort: 'Name (A–Z)',
    filePreview: 'Side Inspector',
    defaultFolder: 'Home',
    showItemCounts: true,
    showProjectBadges: true,
    trashRetention: '30 days',
    storageLocation: '',
    attachmentPreview: true,
    fileOrg: 'Organize by Project',
    dragDropDefaultMode: 'link',
  },
  calendar: {
    defaultView: 'month',
    firstDay: 'Monday',
    timezone: 'UTC+05:30 IST',
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    workStart: '09:00',
    workEnd: '18:00',
    defaultEventDuration: '60 min',
    showCompleted: true,
    showMilestones: true,
    taskColor: 'Cyan (#36C5F0)',
    eventColor: 'Purple (#7545F5)',
    showWeekNumbers: true,
    clockDisplay: '3D Analog + Digital',
  },
  notifications: {
    enabled: true,
    taskDeadlines: true,
    upcomingEvents: true,
    projectDeadlines: true,
    milestones: true,
    reminderMinutesBefore: 15,
    sound: 'Subtle Pulse',
    quietHours: false,
    quietStart: '22:00',
    quietEnd: '07:00',
    desktopStyle: 'Windows Native Toast',
    history: [],
  },
  widgets: {
    tab: 'gallery',
    favorites: ['clock3d', 'tasks', 'briefing', 'sysmon', 'pipeline'],
    recentlyUsed: ['clock3d', 'tasks', 'briefing', 'minical', 'sysmon'],
    cardPrefs: {},
    global: {
      transparency: 88,
      backgroundStyle: 'Frosted Glass',
      bgColor: '#0C1224',
      accentColor: '#7545F5',
      borderRadius: 16,
      shadowIntensity: 'Subtle Glow',
      defaultSize: 'M',
      alwaysOnTop: false,
      widgetsEnabled: false,
      lockPositions: false,
      startWithWindows: false,
      allDesktops: true,
      hideInFullscreen: true,
    },
    activeLayoutName: 'TWH Cyber Desk',
    savedLayouts: DEFAULT_WIDGET_LAYOUTS,
  },
  storage: {
    autoBackup: false,
    backupFreq: 'Weekly',
    cacheClearedAt: null,
  },
  privacy: {
    localOnlyMode: true,
    pinConfigured: false,
    appLockEnabled: false,
    autoLock: 'Never',
    hideSensitive: false,
    localTelemetry: false,
    crashReportsEnabled: false,
    recentActivityCount: 0,
  },
  integrations: {
    windowsExplorerShell: true,
    youtubeWidgetsEnabled: false,
    services: [
      {
        id: 'win-explorer',
        name: 'Windows Explorer Shell',
        desc: 'Native Reveal in Explorer, file linking, and Windows default app launch.',
        available: true,
        connected: true,
        status: 'Active',
        sync: 'Real-time local',
      },
      {
        id: 'github',
        name: 'GitHub',
        desc: 'Stream repository commits, pull requests, and issue activity to widgets.',
        available: true,
        connected: false,
        status: 'Not Connected',
      },
      {
        id: 'youtube',
        name: 'YouTube Studio',
        desc: 'Channel analytics, watch hours, and creator upload schedule widgets.',
        available: true,
        connected: false,
        status: 'Not Connected',
      },
      {
        id: 'gcal',
        name: 'Google Calendar Sync',
        desc: 'Two-way local cache sync with Google Calendar events.',
        available: false,
        connected: false,
        status: 'Planned',
      },
      {
        id: 'notion',
        name: 'Notion Importer',
        desc: 'Bulk import Markdown databases and nested pages into TWH Notes.',
        available: false,
        connected: false,
        status: 'Planned',
      },
    ],
  },
};

export interface StorageBackupItem {
  name: string;
  filePath: string;
  sizeBytes: number;
  createdAt: string;
}

export interface StorageStatsSummary {
  dataRoot: string;
  databaseFile: string;
  databaseBytes: number;
  attachmentsBytes: number;
  attachmentsCount: number;
  backupsDir: string;
  backupsCount: number;
  backupsBytes: number;
  cacheBytes: number;
  schemaVersion: number;
  journalMode: string;
  integrityOk: boolean;
}
