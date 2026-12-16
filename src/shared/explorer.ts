export type ExplorerStorageMode = 'copied' | 'linked';

export type ExplorerLocation =
  | { kind: 'root' }
  | { kind: 'projects-root' }
  | { kind: 'project'; projectId: string }
  | { kind: 'task'; taskId: string; projectId: string | null }
  | { kind: 'folder'; folderId: string };

export interface WorkspaceFolderRecord {
  id: string;
  parentId: string | null;
  projectId: string | null;
  name: string;
  icon: string;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceFileRecord {
  id: string;
  folderId: string | null;
  projectId: string | null;
  taskId: string | null;
  name: string;
  filePath: string;
  storageMode: ExplorerStorageMode;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExplorerSnapshot {
  folders: WorkspaceFolderRecord[];
  files: WorkspaceFileRecord[];
}

export interface CreateWorkspaceFolderInput {
  name: string;
  parentId?: string | null;
  projectId?: string | null;
  icon?: string;
  color?: string;
}

export interface UpdateWorkspaceFolderInput {
  name?: string;
  parentId?: string | null;
  icon?: string;
  color?: string;
}

export interface ImportWorkspaceFilesInput {
  mode: 'copy' | 'link';
  folderId?: string | null;
  projectId?: string | null;
  filePaths?: string[];
}

export interface CreateWorkspaceTextFileInput {
  name: string;
  content?: string;
  folderId?: string | null;
  projectId?: string | null;
}

export interface UpdateWorkspaceFileInput {
  name?: string;
  folderId?: string | null;
  projectId?: string | null;
  taskId?: string | null;
}
