export interface NoteFolderRecord {
  id: string;
  parentId: string | null;
  name: string;
  icon: string;
  createdAt: string;
  updatedAt: string;
}

export interface NoteAttachmentRecord {
  id: string;
  noteId: string;
  title: string;
  filePath: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface NoteRecord {
  id: string;
  folderId: string | null;
  projectId: string | null;
  taskId: string | null;
  title: string;
  content: string;
  tags: string[];
  isPinned: boolean;
  isFavorite: boolean;
  templateId: string | null;
  createdAt: string;
  updatedAt: string;
  attachments: NoteAttachmentRecord[];
}

export interface CreateNoteFolderInput {
  name: string;
  parentId?: string | null;
  icon?: string;
}

export interface UpdateNoteFolderInput {
  name?: string;
  parentId?: string | null;
  icon?: string;
}

export interface CreateNoteInput {
  title: string;
  content?: string;
  folderId?: string | null;
  projectId?: string | null;
  taskId?: string | null;
  tags?: string[];
  isPinned?: boolean;
  isFavorite?: boolean;
  templateId?: string | null;
}

export interface UpdateNoteInput {
  title?: string;
  content?: string;
  folderId?: string | null;
  projectId?: string | null;
  taskId?: string | null;
  tags?: string[];
  isPinned?: boolean;
  isFavorite?: boolean;
}

export interface CreateNoteAttachmentInput {
  noteId: string;
  title: string;
  filePath: string;
  mimeType?: string;
  sizeBytes?: number;
}

export type NoteExportFormat = 'md' | 'txt' | 'html' | 'pdf';
