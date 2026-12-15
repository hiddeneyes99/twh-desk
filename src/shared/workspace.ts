import type { ExplorerLocation } from './explorer';
import type { TaskPriority } from './tasks';

export type PrimaryRouteId =
  | 'dashboard'
  | 'tasks'
  | 'projects'
  | 'notes'
  | 'explorer'
  | 'calendar'
  | 'widgets'
  | 'settings';

export type ToolRouteId = 'inbox' | 'time-tracker' | 'insights';

export type AppRouteId = PrimaryRouteId | ToolRouteId;

export interface AppRouteTarget {
  route: AppRouteId;
  taskId?: string;
  subtaskId?: string;
  projectId?: string;
  noteId?: string;
  folderId?: string;
  explorerLocation?: ExplorerLocation;
}

export type EntityDomain =
  | 'tasks'
  | 'projects'
  | 'milestones'
  | 'notes'
  | 'folders'
  | 'files'
  | 'links'
  | 'calendar'
  | 'settings'
  | 'widgets'
  | 'inbox'
  | 'time_entries'
  | 'focus_state';

export type EntityChangedAction =
  | 'created'
  | 'updated'
  | 'deleted'
  | 'completed'
  | 'reopened'
  | 'synced';

export interface EntityChangedEvent {
  domain: EntityDomain;
  action: EntityChangedAction;
  entityId?: string;
  timestamp: string;
}

export type InboxItemSource = 'manual' | 'quick_capture' | 'system';
export type InboxItemStatus = 'inbox' | 'converted' | 'archived';

export interface InboxItemRecord {
  id: string;
  title: string;
  body: string;
  source: InboxItemSource;
  status: InboxItemStatus;
  convertedEntityType: string | null;
  convertedEntityId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateInboxItemInput {
  title: string;
  body?: string;
  source?: InboxItemSource;
}

export interface TimeEntryRecord {
  id: string;
  taskId: string | null;
  taskTitle?: string | null;
  projectId: string | null;
  projectName?: string | null;
  label: string;
  startedAt: string;
  endedAt: string | null;
  durationMinutes: number;
  isFocusSession: boolean;
  createdAt: string;
}

export interface TimeEntriesFilter {
  taskId?: string;
  projectId?: string;
  startAt?: string;
  endAt?: string;
}

export interface CreateTimeEntryInput {
  taskId?: string | null;
  projectId?: string | null;
  label?: string;
  startedAt?: string;
  endedAt?: string | null;
  durationMinutes: number;
  isFocusSession?: boolean;
}

export interface InsightsDailyVelocity {
  date: string;
  completedTasks: number;
  focusMinutes: number;
}

export interface InsightsProjectFocus {
  projectId: string | null;
  projectName: string;
  minutes: number;
}

export interface InsightsTagCount {
  tag: string;
  count: number;
}

export interface InsightsSummary {
  days: number;
  totalTasks: number;
  completedTasks: number;
  overdueTasks: number;
  totalFocusMinutes: number;
  totalNotes: number;
  totalProjects: number;
  completionVelocity: InsightsDailyVelocity[];
  focusByProject: InsightsProjectFocus[];
  statusBreakdown: Record<string, number>;
  priorityBreakdown: Record<TaskPriority, number>;
  topTags: InsightsTagCount[];
}

export type GlobalSearchHitKind =
  | 'task'
  | 'subtask'
  | 'project'
  | 'note'
  | 'file'
  | 'calendar_event';

export interface GlobalSearchHit {
  kind: GlobalSearchHitKind;
  id: string;
  title: string;
  subtitle: string;
  target: AppRouteTarget;
  badge?: string;
}

export interface GlobalSearchResult {
  query: string;
  tasks: GlobalSearchHit[];
  subtasks: GlobalSearchHit[];
  projects: GlobalSearchHit[];
  notes: GlobalSearchHit[];
  files: GlobalSearchHit[];
  events: GlobalSearchHit[];
}

export type NotificationAlertKind = 'overdue_task' | 'due_today_task' | 'upcoming_event';

export interface NotificationAlert {
  id: string;
  kind: NotificationAlertKind;
  title: string;
  subtitle: string;
  timestamp: string;
  target: AppRouteTarget;
}
