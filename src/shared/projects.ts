export type ProjectStatus =
  | 'active'
  | 'planned'
  | 'on_hold'
  | 'completed'
  | 'archived';

export type ProjectPriority = 'urgent' | 'high' | 'medium' | 'low' | 'none';

export type ProjectIconType = 'emoji' | 'icon' | 'image';

export type ProjectResourceType = 'file' | 'url';

export interface ProjectMilestoneRecord {
  id: string;
  projectId: string;
  title: string;
  description: string;
  targetDate: string | null;
  isCompleted: boolean;
  completedAt: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectResourceRecord {
  id: string;
  projectId: string;
  title: string;
  resourceType: ProjectResourceType;
  pathOrUrl: string;
  createdAt: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  priority: ProjectPriority;
  startDate: string | null;
  targetDate: string | null;
  iconType: ProjectIconType;
  iconValue: string;
  coverImage: string;
  accentColor: string;
  createdAt: string;
  updatedAt: string;
  milestones: ProjectMilestoneRecord[];
  resources: ProjectResourceRecord[];
}

export interface CreateProjectInput {
  name: string;
  description?: string;
  status?: ProjectStatus;
  priority?: ProjectPriority;
  startDate?: string | null;
  targetDate?: string | null;
  iconType?: ProjectIconType;
  iconValue?: string;
  coverImage?: string;
  accentColor?: string;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string;
  status?: ProjectStatus;
  priority?: ProjectPriority;
  startDate?: string | null;
  targetDate?: string | null;
  iconType?: ProjectIconType;
  iconValue?: string;
  coverImage?: string;
  accentColor?: string;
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
  isCompleted?: boolean;
}

export interface CreateResourceInput {
  projectId: string;
  title: string;
  resourceType: ProjectResourceType;
  pathOrUrl: string;
}
