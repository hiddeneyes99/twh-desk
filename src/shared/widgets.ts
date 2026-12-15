export type WidgetType =
  | 'analog_clock_3d'
  | 'digital_clock'
  | 'flip_clock'
  | 'mini_calendar'
  | 'todays_tasks'
  | 'upcoming_events'
  | 'focus_timer'
  | 'quick_notes'
  | 'project_progress'
  | 'daily_productivity'
  | 'system_monitor'
  | 'network_monitor';

export type WidgetZMode = 'always_on_top' | 'desktop' | 'normal';

export interface WidgetInstanceRecord {
  id: string;
  presetId: string;
  widgetType: WidgetType;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  zMode: WidgetZMode;
  isLocked: boolean;
  isVisible: boolean;
  stylePresetId: string | null;
  settingsJson: string;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateWidgetInput {
  title?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  opacity?: number;
  zMode?: WidgetZMode;
  isLocked?: boolean;
  isVisible?: boolean;
  stylePresetId?: string | null;
  settingsJson?: string;
}

export interface WidgetStyleConfig {
  surfaceColor: string;
  accentColor: string;
  textColor: string;
  borderRadius: number;
  blurEnabled: boolean;
  borderOpacity: number;
}

export interface WidgetStylePreset {
  id: string;
  name: string;
  config: WidgetStyleConfig;
  isBuiltin: boolean;
  createdAt: string;
}

export interface SaveWidgetStylePresetInput {
  id?: string;
  name: string;
  config: WidgetStyleConfig;
}

export interface WidgetLayoutPreset {
  id: string;
  name: string;
  isActive: boolean;
  isBuiltin: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NetworkMetricsSnapshot {
  interfaceName: string;
  rxBytesPerSec: number;
  txBytesPerSec: number;
  totalRxBytes: number;
  totalTxBytes: number;
}

export interface SystemMetricsSnapshot {
  cpuPercent: number;
  memoryUsedBytes: number;
  memoryTotalBytes: number;
  memoryPercent: number;
  uptimeSeconds: number;
  network: NetworkMetricsSnapshot;
  timestamp: string;
}

export type FocusTimerStatus = 'idle' | 'running' | 'paused';
export type FocusTimerAction = 'start' | 'pause' | 'reset' | 'complete';

export interface FocusTimerState {
  status: FocusTimerStatus;
  remainingSeconds: number;
  durationSeconds: number;
  completedSessions: number;
  activeTaskId: string | null;
  activeTaskTitle: string | null;
  updatedAt: string;
}
