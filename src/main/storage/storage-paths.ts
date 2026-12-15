import fs from 'node:fs';
import path from 'node:path';
import type {
  StorageDirectoryName,
  StorageDirectoryUsage,
  StorageUsageReport,
} from '../../shared/settings';

export const CANONICAL_STORAGE_SUBDIRS: readonly StorageDirectoryName[] = [
  'Database',
  'Attachments',
  'Project Files',
  'Notes Assets',
  'Widget Assets',
  'Backups',
  'Cache',
  'Exports',
] as const;

export function getStorageDirectoryPath(
  dataRoot: string,
  dirName: StorageDirectoryName
): string {
  return path.join(path.resolve(dataRoot), dirName);
}

export function ensureStorageDirectories(
  dataRoot: string
): Record<StorageDirectoryName, string> {
  const resolvedRoot = path.resolve(dataRoot);
  fs.mkdirSync(resolvedRoot, { recursive: true });

  const paths = {} as Record<StorageDirectoryName, string>;
  for (const name of CANONICAL_STORAGE_SUBDIRS) {
    const dirPath = path.join(resolvedRoot, name);
    fs.mkdirSync(dirPath, { recursive: true });
    paths[name] = dirPath;
  }
  return paths;
}

function measureDirectoryRecursive(dirPath: string): {
  fileCount: number;
  sizeBytes: number;
} {
  if (!fs.existsSync(dirPath)) {
    return { fileCount: 0, sizeBytes: 0 };
  }

  let fileCount = 0;
  let sizeBytes = 0;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      const nested = measureDirectoryRecursive(fullPath);
      fileCount += nested.fileCount;
      sizeBytes += nested.sizeBytes;
    } else if (entry.isFile()) {
      try {
        const stats = fs.statSync(fullPath);
        fileCount += 1;
        sizeBytes += stats.size;
      } catch {
        // Ignore transient locked or unlinked files
      }
    }
  }
  return { fileCount, sizeBytes };
}

export function inspectStorageDirectories(
  dataRoot: string,
  isCustomLocation = false
): StorageUsageReport {
  const resolvedRoot = path.resolve(dataRoot);
  const directories: StorageDirectoryUsage[] = CANONICAL_STORAGE_SUBDIRS.map(
    (name) => {
      const dirPath = path.join(resolvedRoot, name);
      const { fileCount, sizeBytes } = measureDirectoryRecursive(dirPath);
      return {
        name,
        path: dirPath,
        fileCount,
        sizeBytes,
      };
    }
  );

  const totalFiles = directories.reduce((sum, d) => sum + d.fileCount, 0);
  const totalSizeBytes = directories.reduce((sum, d) => sum + d.sizeBytes, 0);

  return {
    dataRoot: resolvedRoot,
    isCustomLocation,
    totalSizeBytes,
    totalFiles,
    directories,
  };
}
