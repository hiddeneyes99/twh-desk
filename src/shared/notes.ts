export type FolderKind = 'workspace' | 'notes' | 'files';

export interface FolderRecord {
  id: string;
  parentId: string | null;
  name: string;
  kind: FolderKind;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFolderInput {
  parentId?: string | null;
  name: string;
  kind?: FolderKind;
}

export interface NoteRecord {
  id: string;
  folderId: string | null;
  title: string;
  contentMarkdown: string;
  contentJson: string | null;
  isPinned: boolean;
  isFavorite: boolean;
  templateId: string | null;
  tags: string[];
  linkedProjectIds: string[];
  linkedTaskIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateNoteInput {
  folderId?: string | null;
  title: string;
  contentMarkdown?: string;
  contentJson?: string | null;
  isPinned?: boolean;
  isFavorite?: boolean;
  templateId?: string | null;
  tags?: string[];
  linkedProjectIds?: string[];
  linkedTaskIds?: string[];
}

export interface UpdateNoteInput {
  folderId?: string | null;
  title?: string;
  contentMarkdown?: string;
  contentJson?: string | null;
  isPinned?: boolean;
  isFavorite?: boolean;
  tags?: string[];
}

export interface NotesListFilter {
  folderId?: string | null;
  isPinned?: boolean;
  isFavorite?: boolean;
  tag?: string;
  search?: string;
}

export interface NoteTemplateRecord {
  id: string;
  name: string;
  description: string;
  contentMarkdown: string;
  isBuiltin: boolean;
  createdAt: string;
}

export interface CreateNoteTemplateInput {
  name: string;
  description?: string;
  contentMarkdown: string;
}

export interface NoteSearchHit {
  noteId: string;
  title: string;
  snippet: string;
  folderId: string | null;
  updatedAt: string;
  rank: number;
}

export type NoteExportFormat = 'md' | 'txt' | 'html' | 'pdf';

export interface NoteExportResult {
  cancelled?: boolean;
  filePath?: string;
  format: NoteExportFormat;
}
