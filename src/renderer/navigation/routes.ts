export type AppRouteId =
  | 'dashboard'
  | 'tasks'
  | 'projects'
  | 'notes'
  | 'explorer'
  | 'calendar'
  | 'widgets'
  | 'settings';

export interface NavRouteConfig {
  id: AppRouteId;
  label: string;
  icon: string;
  shortcut: string;
  summary: string;
}

export const APP_ROUTES: readonly NavRouteConfig[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: 'dashboard',
    shortcut: 'Ctrl+1',
    summary: 'Your command center overview for daily focus, tasks, deadlines, and active projects.',
  },
  {
    id: 'tasks',
    label: 'My Tasks',
    icon: 'check_circle',
    shortcut: 'Ctrl+2',
    summary: 'Task management with List, Board, and Calendar views, subtasks, and recurrence.',
  },
  {
    id: 'projects',
    label: 'Projects',
    icon: 'folder_open',
    shortcut: 'Ctrl+3',
    summary: 'Project workspaces, progress tracking, milestones, and linked resources.',
  },
  {
    id: 'notes',
    label: 'Notes',
    icon: 'description',
    shortcut: 'Ctrl+4',
    summary: 'Rich text and Markdown editor with folders, tags, code blocks, and exports.',
  },
  {
    id: 'explorer',
    label: 'File Explorer',
    icon: 'folder_copy',
    shortcut: 'Ctrl+5',
    summary: 'Unified Windows-style browser with live Project Folders and file previews.',
  },
  {
    id: 'calendar',
    label: 'Calendar',
    icon: 'calendar_today',
    shortcut: 'Ctrl+6',
    summary: 'Month, Week, Day, and Agenda views with scheduled tasks, deadlines, and clocks.',
  },
  {
    id: 'widgets',
    label: 'Desktop Widgets',
    icon: 'widgets',
    shortcut: 'Ctrl+7',
    summary: 'Windows desktop overlay widgets, gallery, style presets, and layout presets.',
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: 'settings',
    shortcut: 'Ctrl+8',
    summary: 'Application preferences, storage location management, backups, and security.',
  },
] as const;

export function getRouteById(id: AppRouteId): NavRouteConfig {
  return APP_ROUTES.find((route) => route.id === id) ?? APP_ROUTES[0];
}
