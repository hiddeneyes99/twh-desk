import type { TaskPriority } from './tasks';

export interface FileRecord {
  id: string;
  folderId: string | null;
  displayName: string;
  storagePath: string;
  assetUrl: string;
  originalPath: string | null;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
  updatedAt: string;
}

export type ExplorerLocation =
  | 'root'
  | 'projects'
  | 'notes'
  | 'tasks'
  | 'attachments'
  | `folder:${string}`
  | `project:${string}`;

export type ExplorerEntryKind =
  | 'virtual_root'
  | 'folder'
  | 'project_folder'
  | 'task'
  | 'subtask'
  | 'note'
  | 'milestone'
  | 'file';

export interface ExplorerEntry {
  kind: ExplorerEntryKind;
  id: string;
  name: string;
  subtitle: string;
  modifiedAt: string;
  sizeBytes: number | null;
  status?: string;
  priority?: TaskPriority;
  projectId?: string | null;
  projectName?: string | null;
  mimeType?: string;
  assetUrl?: string;
  targetLocation?: ExplorerLocation;
}

export interface UploadWorkspaceFilesResult {
  cancelled: boolean;
  files: FileRecord[];
}

export interface FilePreviewTextResult {
  fileId: string;
  displayName: string;
  mimeType: string;
  sizeBytes: number;
  content: string;
  truncated: boolean;
}
