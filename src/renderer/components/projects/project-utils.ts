import type { CSSProperties } from 'react';
import {
  DEFAULT_COVER_SETTINGS,
  type ProjectCoverSettings,
  type ProjectPriority,
  type ProjectRecord,
  type ProjectStatus,
} from '../../../shared/projects';
import type { TaskRecord } from '../../../shared/tasks';
import { isTaskOverdue } from '../tasks/task-utils';
import type { DropdownOption } from '../common/CustomDropdown';

export const PROJECT_STATUS_OPTIONS: readonly DropdownOption<ProjectStatus>[] = [
  { value: 'active', label: 'Active', dot: '#34D399', icon: 'bolt' },
  { value: 'planned', label: 'Planned', dot: '#38BDF8', icon: 'event_note' },
  { value: 'on_hold', label: 'On Hold', dot: '#FBBF24', icon: 'pause_circle' },
  { value: 'completed', label: 'Completed', dot: '#A78BFA', icon: 'check_circle' },
  { value: 'archived', label: 'Archived', dot: '#929BB0', icon: 'archive' },
];

export const PROJECT_PRIORITY_OPTIONS: readonly DropdownOption<ProjectPriority>[] = [
  { value: 'urgent', label: 'Urgent', dot: '#F87171', icon: 'error' },
  { value: 'high', label: 'High', dot: '#FB923C', icon: 'keyboard_double_arrow_up' },
  { value: 'medium', label: 'Medium', dot: '#FBBF24', icon: 'drag_handle' },
  { value: 'low', label: 'Low', dot: '#34D399', icon: 'keyboard_double_arrow_down' },
  { value: 'none', label: 'None', dot: '#929BB0', icon: 'remove' },
];

export interface CoverPreset {
  id: string;
  label: string;
  gradient: string;
}

export const PROJECT_COVER_PRESETS: readonly CoverPreset[] = [
  {
    id: 'preset:cyber-indigo',
    label: 'Cyber Indigo',
    gradient: 'linear-gradient(135deg, #1E1348 0%, #7545F5 58%, #36C5F0 100%)',
  },
  {
    id: 'preset:ocean-pulse',
    label: 'Ocean Pulse',
    gradient: 'linear-gradient(135deg, #0B253A 0%, #0284C7 55%, #38BDF8 100%)',
  },
  {
    id: 'preset:emerald-grid',
    label: 'Emerald Grid',
    gradient: 'linear-gradient(135deg, #06281E 0%, #059669 58%, #34D399 100%)',
  },
  {
    id: 'preset:amber-sunset',
    label: 'Amber Sunset',
    gradient: 'linear-gradient(135deg, #3B1D0A 0%, #D97706 58%, #FBBF24 100%)',
  },
  {
    id: 'preset:rose-nebula',
    label: 'Rose Nebula',
    gradient: 'linear-gradient(135deg, #351127 0%, #DB2777 58%, #F472B6 100%)',
  },
];

export const PROJECT_EMOJI_PRESETS: readonly string[] = [
  '🚀',
  '🛰️',
  '⚡',
  '🛡️',
  '🧠',
  '🎯',
  '📦',
  '🔬',
  '💎',
  '🌐',
  '🛠️',
  '📊',
];

export const PROJECT_ICON_PRESETS: readonly string[] = [
  'folder_special',
  'security',
  'rocket_launch',
  'terminal',
  'palette',
  'hub',
  'bolt',
  'layers',
  'analytics',
  'deployed_code',
];

export function getProjectCode(project: ProjectRecord): string {
  return `PRJ-${project.id.slice(0, 4).toUpperCase()}`;
}

export function getProjectStatusLabel(status: ProjectStatus): string {
  return (
    PROJECT_STATUS_OPTIONS.find((s) => s.value === status)?.label ?? 'Active'
  );
}

export function getProjectStatusBadgeClasses(status: ProjectStatus): string {
  switch (status) {
    case 'active':
      return 'border-success/40 bg-success/15 text-success';
    case 'planned':
      return 'border-secondary/40 bg-secondary/15 text-secondary';
    case 'on_hold':
      return 'border-warning/40 bg-warning/15 text-warning';
    case 'completed':
      return 'border-primary/40 bg-primary/15 text-tertiary';
    case 'archived':
      return 'border-outline-variant bg-surface-container-low text-on-surface-variant';
  }
}

export function isCustomCoverImage(coverImage: string): boolean {
  return (
    coverImage.startsWith('twh-media://') ||
    coverImage.startsWith('https://') ||
    coverImage.startsWith('http://')
  );
}

export function getProjectCoverStyle(
  coverImage: string,
  coverSettings: ProjectCoverSettings = DEFAULT_COVER_SETTINGS
): CSSProperties {
  const preset = PROJECT_COVER_PRESETS.find((p) => p.id === coverImage);
  if (preset) {
    return { backgroundImage: preset.gradient };
  }
  if (isCustomCoverImage(coverImage)) {
    return {
      backgroundImage: `url("${coverImage}")`,
      backgroundSize: `${coverSettings.zoom}%`,
      backgroundPosition: `50% ${coverSettings.posY}%`,
      backgroundRepeat: 'no-repeat',
    };
  }
  return { backgroundImage: PROJECT_COVER_PRESETS[0].gradient };
}

export type ProjectHealth = 'on_track' | 'at_risk' | 'completed' | 'on_hold';

export interface ProjectProgressStats {
  percent: number;
  completedTasks: number;
  totalTasks: number;
  completedSubtasks: number;
  totalSubtasks: number;
  overdueTasks: number;
  completedMilestones: number;
  totalMilestones: number;
  health: ProjectHealth;
}

export type ProjectProgressCalcMode =
  | 'By Completed Tasks'
  | 'By Weighted Milestones'
  | 'Manual Percentage';

export function computeProjectProgress(
  project: ProjectRecord,
  allTasks: readonly TaskRecord[],
  progressCalc: ProjectProgressCalcMode = 'By Completed Tasks'
): ProjectProgressStats {
  const linked = allTasks.filter((t) => t.projectId === project.id);
  const completedTasks = linked.filter((t) => t.status === 'completed').length;
  const totalTasks = linked.length;
  const overdueTasks = linked.filter((t) => isTaskOverdue(t)).length;

  let completedSubtasks = 0;
  let totalSubtasks = 0;
  for (const t of linked) {
    totalSubtasks += t.subtasks.length;
    completedSubtasks += t.subtasks.filter((s) => s.isCompleted).length;
  }

  const completedMilestones = project.milestones.filter((m) => m.isCompleted).length;
  const totalMilestones = project.milestones.length;

  let percent = 0;
  if (project.status === 'completed') {
    percent = 100;
  } else if (progressCalc === 'By Weighted Milestones') {
    if (totalMilestones > 0 && totalTasks > 0) {
      percent = Math.round(
        ((completedMilestones / totalMilestones) * 0.6 +
          (completedTasks / totalTasks) * 0.4) *
          100
      );
    } else if (totalMilestones > 0) {
      percent = Math.round((completedMilestones / totalMilestones) * 100);
    } else if (totalTasks > 0) {
      percent = Math.round((completedTasks / totalTasks) * 100);
    }
  } else if (progressCalc === 'Manual Percentage') {
    if (totalMilestones > 0) {
      percent = Math.round((completedMilestones / totalMilestones) * 100);
    } else if (totalTasks > 0) {
      percent = Math.round((completedTasks / totalTasks) * 100);
    }
  } else if (totalTasks > 0) {
    percent = Math.round((completedTasks / totalTasks) * 100);
  } else if (totalMilestones > 0) {
    percent = Math.round((completedMilestones / totalMilestones) * 100);
  }

  let health: ProjectHealth = 'on_track';
  if (project.status === 'completed') health = 'completed';
  else if (project.status === 'on_hold' || project.status === 'archived') {
    health = 'on_hold';
  } else if (overdueTasks > 0) {
    health = 'at_risk';
  }

  return {
    percent,
    completedTasks,
    totalTasks,
    completedSubtasks,
    totalSubtasks,
    overdueTasks,
    completedMilestones,
    totalMilestones,
    health,
  };
}
