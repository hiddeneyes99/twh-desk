export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'blocked' | 'completed';
export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low' | 'none';
export type RecurrenceRule = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';

export interface SubtaskRecord {
  id: string;
  taskId: string;
  title: string;
  description: string;
  isCompleted: boolean;
  completedAt: string | null;
  dueDate: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskRecord {
  id: string;
  projectId: string | null;
  milestoneId: string | null;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  category: string;
  dueDate: string | null;
  startDate: string | null;
  scheduledDate: string | null;
  estimatedMinutes: number | null;
  actualMinutes: number;
  recurrenceRule: RecurrenceRule;
  sortOrder: number;
  reminder: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  tags: string[];
  subtasks: SubtaskRecord[];
}

export interface SubtaskDetailsRecord {
  subtask: SubtaskRecord;
  parentTask: Pick<TaskRecord, 'id' | 'title' | 'projectId' | 'status' | 'priority'>;
}

export interface CreateTaskInput {
  title: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  category?: string;
  dueDate?: string | null;
  startDate?: string | null;
  scheduledDate?: string | null;
  estimatedMinutes?: number | null;
  actualMinutes?: number;
  recurrenceRule?: RecurrenceRule;
  sortOrder?: number;
  reminder?: string;
  projectId?: string | null;
  milestoneId?: string | null;
  tags?: string[];
}

export interface UpdateTaskInput {
  title?: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  category?: string;
  dueDate?: string | null;
  startDate?: string | null;
  scheduledDate?: string | null;
  estimatedMinutes?: number | null;
  actualMinutes?: number;
  recurrenceRule?: RecurrenceRule;
  sortOrder?: number;
  reminder?: string;
  projectId?: string | null;
  milestoneId?: string | null;
  tags?: string[];
}

export interface BulkUpdateTasksPatch {
  status?: TaskStatus;
  priority?: TaskPriority;
  projectId?: string | null;
  category?: string;
}

export interface CreateSubtaskInput {
  taskId: string;
  title: string;
  description?: string;
  dueDate?: string | null;
}

export interface UpdateSubtaskInput {
  title?: string;
  description?: string;
  isCompleted?: boolean;
  dueDate?: string | null;
}

export interface CompleteTaskResult {
  completedTask: TaskRecord;
  nextOccurrence: TaskRecord | null;
}
