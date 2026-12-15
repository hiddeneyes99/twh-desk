import type {
  AppRouteId,
  AppRouteTarget,
  PrimaryRouteId,
  ToolRouteId,
} from '../../shared/workspace';

export type { AppRouteId, AppRouteTarget, PrimaryRouteId, ToolRouteId };

export interface NavRouteConfig {
  id: AppRouteId;
  label: string;
  icon: string;
  shortcut: string;
  summary: string;
  group: 'primary' | 'tools';
}

export const APP_ROUTES: readonly NavRouteConfig[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: 'dashboard',
    shortcut: 'Ctrl+1',
    summary:
      'Your command center overview for daily focus, tasks, deadlines, and active projects.',
    group: 'primary',
  },
  {
    id: 'tasks',
    label: 'My Tasks',
    icon: 'check_circle',
    shortcut: 'Ctrl+2',
    summary:
      'Task management with List, Board, and Calendar views, subtasks, and recurrence.',
    group: 'primary',
  },
  {
    id: 'projects',
    label: 'Projects',
    icon: 'folder_open',
    shortcut: 'Ctrl+3',
    summary:
      'Project workspaces, progress tracking, milestones, and linked resources.',
    group: 'primary',
  },
  {
    id: 'notes',
    label: 'Notes',
    icon: 'description',
    shortcut: 'Ctrl+4',
    summary:
      'Rich text and Markdown editor with folders, tags, code blocks, and exports.',
    group: 'primary',
  },
  {
    id: 'explorer',
    label: 'File Explorer',
    icon: 'folder_copy',
    shortcut: 'Ctrl+5',
    summary:
      'Unified Windows-style browser with live Project Folders and file previews.',
    group: 'primary',
  },
  {
    id: 'calendar',
    label: 'Calendar',
    icon: 'calendar_today',
    shortcut: 'Ctrl+6',
    summary:
      'Month, Week, Day, and Agenda views with scheduled tasks, deadlines, and clocks.',
    group: 'primary',
  },
  {
    id: 'widgets',
    label: 'Desktop Widgets',
    icon: 'widgets',
    shortcut: 'Ctrl+7',
    summary:
      'Windows desktop overlay widgets, gallery, style presets, and layout presets.',
    group: 'primary',
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: 'settings',
    shortcut: 'Ctrl+8',
    summary:
      'Application preferences, storage location management, backups, and security.',
    group: 'primary',
  },
] as const;

export const TOOL_ROUTES: readonly NavRouteConfig[] = [
  {
    id: 'inbox',
    label: 'Inbox',
    icon: 'inbox',
    shortcut: 'Ctrl+9',
    summary:
      'Quick capture triage inbox — convert ideas into tasks or notes, or archive them.',
    group: 'tools',
  },
  {
    id: 'time-tracker',
    label: 'Time Tracker',
    icon: 'timer',
    shortcut: 'Ctrl+0',
    summary:
      'Manual time logging and Focus Mode session history rolled up into tasks and projects.',
    group: 'tools',
  },
  {
    id: 'insights',
    label: 'Insights',
    icon: 'insights',
    shortcut: 'Ctrl+Shift+I',
    summary:
      'Local productivity analytics across task velocity, focus minutes, and tags.',
    group: 'tools',
  },
] as const;

export const ALL_APP_ROUTES: readonly NavRouteConfig[] = [
  ...APP_ROUTES,
  ...TOOL_ROUTES,
] as const;

export function getRouteById(id: AppRouteId): NavRouteConfig {
  return ALL_APP_ROUTES.find((route) => route.id === id) ?? APP_ROUTES[0];
}
