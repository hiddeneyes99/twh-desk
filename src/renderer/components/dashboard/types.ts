import type { TaskPriority } from '../../../shared/tasks';
import type { AppRouteTarget } from '../../../shared/workspace';

export type PriorityLevel = 'Urgent' | 'High' | 'Medium' | 'Low' | 'None';

export type CaptureTab = 'Task' | 'Note' | 'Project';

export interface DashboardTask {
  id: string;
  title: string;
  priority: PriorityLevel;
  rawPriority: TaskPriority;
  completed: boolean;
}

export interface DashboardFocusTask {
  id: string;
  title: string;
  priority: PriorityLevel;
  subtitle: string;
}

export interface DashboardProject {
  id: string;
  name: string;
  progress: number;
  barVariant: 'purple' | 'cyan' | 'emerald';
}

export interface UpcomingItem {
  id: string;
  day: string;
  month: string;
  title: string;
  subtitle: string;
  priority: PriorityLevel;
  target: AppRouteTarget;
}

export interface QuickNoteItem {
  id: string;
  title: string;
  text: string;
  timeAgo: string;
}

export function getLocalIsoDate(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function mapTaskPriorityToLevel(priority?: TaskPriority): PriorityLevel {
  switch (priority) {
    case 'urgent':
      return 'Urgent';
    case 'high':
      return 'High';
    case 'medium':
      return 'Medium';
    case 'low':
      return 'Low';
    default:
      return 'None';
  }
}

export function formatRelativeTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return 'Recently';
  const diffSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSeconds < 60) return 'Just now';
  const diffMins = Math.floor(diffSeconds / 60);
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
