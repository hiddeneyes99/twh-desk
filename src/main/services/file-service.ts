import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { dialog, shell, type BrowserWindow } from 'electron';
import type {
  FilePreviewTextResult,
  FileRecord,
  UploadWorkspaceFilesResult,
} from '../../shared/explorer';
import type { EntityType, LinkRole } from '../../shared/projects';
import type { DatabaseAdapter } from '../db/adapter';
import type { FileRepository } from '../db/repositories/file-repository';
import { getStorageDirectoryPath } from '../storage/storage-paths';

const MIME_BY_EXT: Record<string, string> = {
  // Images
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
  // Documents
  '.pdf': 'application/pdf',
  '.md': 'text/markdown',
  '.markdown': 'text/markdown',
  '.txt': 'text/plain',
  '.log': 'text/plain',
  '.csv': 'text/csv',
  '.tsv': 'text/tab-separated-values',
  // Code & Config
  '.json': 'application/json',
  '.jsonc': 'application/json',
  '.xml': 'application/xml',
  '.yaml': 'text/yaml',
  '.yml': 'text/yaml',
  '.toml': 'text/toml',
  '.ini': 'text/plain',
  '.env': 'text/plain',
  '.html': 'text/html',
  '.htm': 'text/html',
  '.css': 'text/css',
  '.scss': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.cjs': 'text/javascript',
  '.jsx': 'text/jsx',
  '.ts': 'text/typescript',
  '.tsx': 'text/tsx',
  '.py': 'text/x-python',
  '.rs': 'text/x-rust',
  '.go': 'text/x-go',
  '.java': 'text/x-java',
  '.c': 'text/x-c',
  '.cpp': 'text/x-c++',
  '.h': 'text/x-c',
  '.hpp': 'text/x-c++',
  '.cs': 'text/x-csharp',
  '.sql': 'application/sql',
  '.sh': 'text/x-shellscript',
  '.ps1': 'text/x-powershell',
  '.bat': 'text/plain',
  // Audio
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.flac': 'audio/flac',
  '.aac': 'audio/aac',
  // Video
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  // Archives & Office
  '.zip': 'application/zip',
  '.7z': 'application/x-7z-compressed',
  '.tar': 'application/x-tar',
  '.gz': 'application/gzip',
  '.docx':
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx':
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx':
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

const MAX_PREVIEW_BYTES = 512 * 1024; // 512 KB

export function detectMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_BY_EXT[ext] ?? 'application/octet-stream';
}

function sanitizeFileName(rawName: string): string {
  const base = path.basename(rawName).trim();
  const sanitized = base.replace(/[^a-zA-Z0-9._-]/g, '_');
  return sanitized || 'attachment';
}

function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', (err) => reject(err));
  });
}

export function isTextPreviewMime(mimeType: string): boolean {
  if (mimeType.startsWith('text/')) return true;
  return (
    mimeType === 'application/json' ||
    mimeType === 'application/xml' ||
    mimeType === 'application/sql' ||
    mimeType === 'image/svg+xml'
  );
}

export interface TargetLinkInput {
  entityType: EntityType;
  entityId: string;
  linkRole?: LinkRole;
}

export interface FileServiceDeps {
  db: DatabaseAdapter;
  fileRepo: FileRepository;
  getDataRoot: () => string;
}

export class FileService {
  private readonly db: DatabaseAdapter;
  private readonly fileRepo: FileRepository;
  private readonly getDataRoot: () => string;

  constructor(deps: FileServiceDeps) {
    this.db = deps.db;
    this.fileRepo = deps.fileRepo;
    this.getDataRoot = deps.getDataRoot;
  }

  public resolveSafePhysicalPath(storagePath: string): string {
    const dataRoot = path.resolve(this.getDataRoot());
    const resolved = path.resolve(dataRoot, storagePath);
    const rel = path.relative(dataRoot, resolved);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new Error('Blocked unsafe file storage path.');
    }
    return resolved;
  }

  public async uploadFilesFromPaths(
    sourcePaths: readonly string[],
    folderId: string | null,
    targetLink?: TargetLinkInput
  ): Promise<FileRecord[]> {
    const dataRoot = path.resolve(this.getDataRoot());
    const attachmentsDir = getStorageDirectoryPath(dataRoot, 'Attachments');
    fs.mkdirSync(attachmentsDir, { recursive: true });

    const uploaded: FileRecord[] = [];

    for (const sourcePath of sourcePaths) {
      const resolvedSource = path.resolve(sourcePath);
      const stats = fs.statSync(resolvedSource);
      if (!stats.isFile()) {
        throw new Error(`"${sourcePath}" is not a readable file.`);
      }

      const id = crypto.randomUUID();
      const displayName = path.basename(resolvedSource);
      const safeName = sanitizeFileName(displayName);
      const diskFileName = `${id}-${safeName}`;
      const destPath = path.join(attachmentsDir, diskFileName);
      const relativeStoragePath = `Attachments/${diskFileName}`;

      fs.copyFileSync(resolvedSource, destPath);
      const sha256 = await computeFileSha256(destPath);
      const mimeType = detectMimeType(displayName);

      const record = await this.fileRepo.create({
        id,
        folderId,
        displayName,
        storagePath: relativeStoragePath,
        originalPath: resolvedSource,
        mimeType,
        sizeBytes: stats.size,
        sha256,
      });

      if (targetLink && targetLink.entityId) {
        const linkId = crypto.randomUUID();
        const now = new Date().toISOString();
        await this.db.execute(
          `
            INSERT OR IGNORE INTO entity_links (
              id, source_type, source_id, target_type, target_id, link_role, created_at
            ) VALUES (?, ?, ?, 'file', ?, ?, ?);
          `,
          [
            linkId,
            targetLink.entityType,
            targetLink.entityId,
            record.id,
            targetLink.linkRole ?? 'attachment',
            now,
          ]
        );
      }

      uploaded.push(record);
    }

    return uploaded;
  }

  public async uploadWithDialog(
    parentWindow: BrowserWindow | null,
    folderId: string | null,
    targetLink?: TargetLinkInput
  ): Promise<UploadWorkspaceFilesResult> {
    const options: Electron.OpenDialogOptions = {
      title: 'Upload Files to Workspace',
      properties: ['openFile', 'multiSelections'],
    };

    const result = parentWindow
      ? await dialog.showOpenDialog(parentWindow, options)
      : await dialog.showOpenDialog(options);

    if (result.canceled || result.filePaths.length === 0) {
      return { cancelled: true, files: [] };
    }

    const files = await this.uploadFilesFromPaths(
      result.filePaths,
      folderId,
      targetLink
    );
    return { cancelled: false, files };
  }

  public async readPreviewText(
    fileId: string,
    maxBytes = MAX_PREVIEW_BYTES
  ): Promise<FilePreviewTextResult> {
    const file = await this.fileRepo.getById(fileId);
    if (!file) {
      throw new Error(`File "${fileId}" not found.`);
    }

    const fullPath = this.resolveSafePhysicalPath(file.storagePath);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Physical file missing on disk: ${file.displayName}`);
    }

    const stats = fs.statSync(fullPath);
    const bytesToRead = Math.min(stats.size, maxBytes);
    const buffer = Buffer.alloc(bytesToRead);

    if (bytesToRead > 0) {
      const fd = fs.openSync(fullPath, 'r');
      try {
        let offset = 0;
        while (offset < bytesToRead) {
          const read = fs.readSync(
            fd,
            buffer,
            offset,
            bytesToRead - offset,
            offset
          );
          if (read <= 0) break;
          offset += read;
        }
      } finally {
        fs.closeSync(fd);
      }
    }

    if (!isTextPreviewMime(file.mimeType) && buffer.includes(0)) {
      throw new Error(
        `"${file.displayName}" appears to be a binary file and cannot be previewed as text.`
      );
    }

    return {
      fileId: file.id,
      displayName: file.displayName,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes || stats.size,
      content: buffer.toString('utf8'),
      truncated: stats.size > maxBytes,
    };
  }

  public async openFileInOs(fileId: string): Promise<boolean> {
    const file = await this.fileRepo.getById(fileId);
    if (!file) {
      throw new Error(`File "${fileId}" not found.`);
    }
    const fullPath = this.resolveSafePhysicalPath(file.storagePath);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Physical file missing on disk: ${file.displayName}`);
    }
    const errorMessage = await shell.openPath(fullPath);
    if (errorMessage) {
      throw new Error(errorMessage);
    }
    return true;
  }

  public async revealFileInExplorer(fileId: string): Promise<boolean> {
    const file = await this.fileRepo.getById(fileId);
    if (!file) {
      throw new Error(`File "${fileId}" not found.`);
    }
    const fullPath = this.resolveSafePhysicalPath(file.storagePath);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Physical file missing on disk: ${file.displayName}`);
    }
    shell.showItemInFolder(fullPath);
    return true;
  }

  public async deleteFile(fileId: string): Promise<boolean> {
    const existing = await this.fileRepo.getById(fileId);
    if (!existing) {
      return false;
    }

    const deleted = await this.fileRepo.delete(fileId);
    if (!deleted) {
      return false;
    }

    const remainingRefs = await this.fileRepo.countByStoragePath(
      existing.storagePath
    );
    if (remainingRefs === 0) {
      try {
        const fullPath = this.resolveSafePhysicalPath(existing.storagePath);
        if (fs.existsSync(fullPath)) {
          fs.rmSync(fullPath, { force: true });
        }
      } catch {
        // DB deletion already succeeded; ignore transient filesystem unlock failures
      }
    }

    return true;
  }
}
