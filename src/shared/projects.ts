import type { TaskPriority } from './tasks';

export type ProjectStatus = 'active' | 'planned' | 'on_hold' | 'completed' | 'archived';
export type ProjectIconType = 'emoji' | 'preset' | 'custom';
export type ProjectProgressMode = 'tasks' | 'milestones' | 'manual';
export type MilestoneStatus = 'open' | 'completed';

export type EntityType =
  | 'project'
  | 'task'
  | 'subtask'
  | 'note'
  | 'file'
  | 'calendar_event';

export type LinkRole = 'related' | 'reference' | 'attachment';

export interface MilestoneRecord {
  id: string;
  projectId: string;
  title: string;
  description: string;
  targetDate: string | null;
  status: MilestoneStatus;
  completedAt: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  priority: TaskPriority;
  iconType: ProjectIconType;
  iconValue: string;
  coverImagePath: string | null;
  progressMode: ProjectProgressMode;
  manualProgress: number;
  startDate: string | null;
  targetDate: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  totalTasks: number;
  completedTasks: number;
  totalMilestones: number;
  completedMilestones: number;
  progressPercent: number;
  linkedNotesCount: number;
  linkedFilesCount: number;
  milestones: MilestoneRecord[];
}

export interface CreateProjectInput {
  name: string;
  description?: string;
  status?: ProjectStatus;
  priority?: TaskPriority;
  iconType?: ProjectIconType;
  iconValue?: string;
  coverImagePath?: string | null;
  progressMode?: ProjectProgressMode;
  manualProgress?: number;
  startDate?: string | null;
  targetDate?: string | null;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string;
  status?: ProjectStatus;
  priority?: TaskPriority;
  iconType?: ProjectIconType;
  iconValue?: string;
  coverImagePath?: string | null;
  progressMode?: ProjectProgressMode;
  manualProgress?: number;
  startDate?: string | null;
  targetDate?: string | null;
}

export interface CreateMilestoneInput {
  projectId: string;
  title: string;
  description?: string;
  targetDate?: string | null;
}

export interface UpdateMilestoneInput {
  title?: string;
  description?: string;
  targetDate?: string | null;
  status?: MilestoneStatus;
  sortOrder?: number;
}

export interface EntityLinkRecord {
  id: string;
  sourceType: EntityType;
  sourceId: string;
  targetType: EntityType;
  targetId: string;
  linkRole: LinkRole;
  createdAt: string;
  sourceTitle?: string;
  targetTitle?: string;
}

export interface CreateEntityLinkInput {
  sourceType: EntityType;
  sourceId: string;
  targetType: EntityType;
  targetId: string;
  linkRole?: LinkRole;
}
