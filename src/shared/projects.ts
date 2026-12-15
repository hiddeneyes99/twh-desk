export type ProjectStatus =
  | 'active'
  | 'planned'
  | 'on_hold'
  | 'completed'
  | 'archived';

export type ProjectPriority = 'urgent' | 'high' | 'medium' | 'low' | 'none';

export type ProjectIconType = 'emoji' | 'icon' | 'image';

export type ProjectResourceType = 'file' | 'url';

export interface ProjectCoverSettings {
  posY: number; // 0..100 vertical focal point %
  zoom: number; // 100..160 scale %
  overlay: number; // 0..80 dark scrim opacity %
}

export const DEFAULT_COVER_SETTINGS: ProjectCoverSettings = {
  posY: 50,
  zoom: 100,
  overlay: 35,
};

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

export interface ProjectNoteRecord {
  id: string;
  projectId: string;
  title: string;
  content: string;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  description: string;
  brief: string;
  tags: string[];
  status: ProjectStatus;
  priority: ProjectPriority;
  startDate: string | null;
  targetDate: string | null;
  iconType: ProjectIconType;
  iconValue: string;
  coverImage: string;
  coverSettings: ProjectCoverSettings;
  isPinned: boolean;
  accentColor: string;
  createdAt: string;
  updatedAt: string;
  milestones: ProjectMilestoneRecord[];
  resources: ProjectResourceRecord[];
  notes: ProjectNoteRecord[];
}

export interface CreateProjectInput {
  name: string;
  description?: string;
  brief?: string;
  tags?: string[];
  status?: ProjectStatus;
  priority?: ProjectPriority;
  startDate?: string | null;
  targetDate?: string | null;
  iconType?: ProjectIconType;
  iconValue?: string;
  coverImage?: string;
  coverSettings?: ProjectCoverSettings;
  isPinned?: boolean;
  accentColor?: string;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string;
  brief?: string;
  tags?: string[];
  status?: ProjectStatus;
  priority?: ProjectPriority;
  startDate?: string | null;
  targetDate?: string | null;
  iconType?: ProjectIconType;
  iconValue?: string;
  coverImage?: string;
  coverSettings?: ProjectCoverSettings;
  isPinned?: boolean;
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

export interface CreateProjectNoteInput {
  projectId: string;
  title: string;
  content?: string;
  isPinned?: boolean;
}

export interface UpdateProjectNoteInput {
  title?: string;
  content?: string;
  isPinned?: boolean;
}
