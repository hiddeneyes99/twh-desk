import type {
  CompleteTaskResult,
  CreateSubtaskInput,
  CreateTaskInput,
  SubtaskRecord,
  TaskRecord,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from './tasks';
import type {
  CreateMilestoneInput,
  CreateProjectInput,
  CreateProjectNoteInput,
  CreateResourceInput,
  ProjectMilestoneRecord,
  ProjectNoteRecord,
  ProjectRecord,
  ProjectResourceRecord,
  UpdateMilestoneInput,
  UpdateProjectInput,
  UpdateProjectNoteInput,
} from './projects';

export const IPC_CHANNELS = {
  APP_GET_INFO: 'app:get-info',
  APP_NAV_COMMAND: 'app:nav-command',
  DB_GET_HEALTH: 'db:get-health',
  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_TOGGLE_MAXIMIZE: 'window:toggle-maximize',
  WINDOW_CLOSE: 'window:close',
  WINDOW_IS_MAXIMIZED: 'window:is-maximized',
  TASKS_LIST: 'tasks:list',
  TASKS_GET: 'tasks:get',
  TASKS_CREATE: 'tasks:create',
  TASKS_UPDATE: 'tasks:update',
  TASKS_COMPLETE: 'tasks:complete',
  TASKS_REOPEN: 'tasks:reopen',
  TASKS_DELETE: 'tasks:delete',
  SUBTASKS_CREATE: 'subtasks:create',
  SUBTASKS_TOGGLE: 'subtasks:toggle',
  SUBTASKS_UPDATE: 'subtasks:update',
  SUBTASKS_DELETE: 'subtasks:delete',
  PROJECTS_LIST: 'projects:list',
  PROJECTS_GET: 'projects:get',
  PROJECTS_CREATE: 'projects:create',
  PROJECTS_UPDATE: 'projects:update',
  PROJECTS_DELETE: 'projects:delete',
  PROJECTS_PICK_IMAGE: 'projects:pick-image',
  PROJECTS_SAVE_CROPPED_IMAGE: 'projects:save-cropped-image',
  PROJECTS_LOAD_IMAGE_DATA: 'projects:load-image-data',
  MILESTONES_CREATE: 'milestones:create',
  MILESTONES_TOGGLE: 'milestones:toggle',
  MILESTONES_UPDATE: 'milestones:update',
  MILESTONES_DELETE: 'milestones:delete',
  RESOURCES_CREATE: 'resources:create',
  RESOURCES_DELETE: 'resources:delete',
  RESOURCES_PICK_FILE: 'resources:pick-file',
  RESOURCES_OPEN_PATH: 'resources:open-path',
  PROJECT_NOTES_CREATE: 'project-notes:create',
  PROJECT_NOTES_UPDATE: 'project-notes:update',
  PROJECT_NOTES_DELETE: 'project-notes:delete',
} as const;

export interface AppInfo {
  name: string;
  version: string;
  platform: string;
  arch: string;
  electronVersion: string;
  nodeVersion: string;
  chromiumVersion: string;
}

export interface DatabaseHealthSummary {
  ok: boolean;
  dialect: 'sqlite' | 'postgres' | 'mysql';
  journalMode: string;
  foreignKeys: boolean;
  integrityOk: boolean;
  schemaVersion: number;
  dataRoot: string;
}

export interface TwhDeskApi {
  getAppInfo: () => Promise<AppInfo>;
  onNavCommand: (callback: (direction: 'back' | 'forward') => void) => () => void;
  getDatabaseHealth: () => Promise<DatabaseHealthSummary>;
  minimizeWindow: () => Promise<void>;
  toggleMaximizeWindow: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  isWindowMaximized: () => Promise<boolean>;
  listTasks: () => Promise<TaskRecord[]>;
  getTask: (id: string) => Promise<TaskRecord | null>;
  createTask: (input: CreateTaskInput) => Promise<TaskRecord>;
  updateTask: (id: string, input: UpdateTaskInput) => Promise<TaskRecord>;
  completeTask: (id: string) => Promise<CompleteTaskResult>;
  reopenTask: (id: string) => Promise<TaskRecord>;
  deleteTask: (id: string) => Promise<boolean>;
  createSubtask: (input: CreateSubtaskInput) => Promise<SubtaskRecord>;
  toggleSubtask: (id: string) => Promise<SubtaskRecord>;
  updateSubtask: (id: string, input: UpdateSubtaskInput) => Promise<SubtaskRecord>;
  deleteSubtask: (id: string) => Promise<boolean>;
  listProjects: () => Promise<ProjectRecord[]>;
  getProject: (id: string) => Promise<ProjectRecord | null>;
  createProject: (input: CreateProjectInput) => Promise<ProjectRecord>;
  updateProject: (id: string, input: UpdateProjectInput) => Promise<ProjectRecord>;
  deleteProject: (id: string) => Promise<boolean>;
  pickProjectImage: () => Promise<string | null>;
  saveCroppedProjectImage: (dataUrl: string) => Promise<string>;
  loadImageForCrop: (imageSrc: string) => Promise<string>;
  createMilestone: (input: CreateMilestoneInput) => Promise<ProjectMilestoneRecord>;
  toggleMilestone: (id: string) => Promise<ProjectMilestoneRecord>;
  updateMilestone: (
    id: string,
    input: UpdateMilestoneInput
  ) => Promise<ProjectMilestoneRecord>;
  deleteMilestone: (id: string) => Promise<boolean>;
  createResource: (input: CreateResourceInput) => Promise<ProjectResourceRecord>;
  deleteResource: (id: string) => Promise<boolean>;
  pickResourceFile: () => Promise<{ title: string; pathOrUrl: string } | null>;
  openResourcePath: (pathOrUrl: string) => Promise<void>;
  createProjectNote: (input: CreateProjectNoteInput) => Promise<ProjectNoteRecord>;
  updateProjectNote: (
    id: string,
    input: UpdateProjectNoteInput
  ) => Promise<ProjectNoteRecord>;
  deleteProjectNote: (id: string) => Promise<boolean>;
}
