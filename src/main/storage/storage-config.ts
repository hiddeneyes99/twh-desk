import fs from 'node:fs';
import path from 'node:path';

export interface StorageConfig {
  dataRoot: string;
  databaseDir: string;
  databaseFile: string;
  isCustomLocation: boolean;
}

export class StorageDriveUnavailableError extends Error {
  public readonly configuredRoot: string;

  constructor(configuredRoot: string) {
    super(
      `Configured storage location is unavailable: "${configuredRoot}". Refusing to silently create an empty database.`
    );
    this.name = 'StorageDriveUnavailableError';
    this.configuredRoot = configuredRoot;
  }
}

interface BootstrapPointerFile {
  dataRoot?: string;
}

export function resolveStorageConfig(options: {
  userDataDir: string;
  overrideDataRoot?: string;
}): StorageConfig {
  const envOverride = process.env.TWH_DATA_DIR?.trim();
  const explicitRoot = options.overrideDataRoot?.trim() || envOverride;

  if (explicitRoot) {
    const resolved = path.resolve(explicitRoot);
    return buildConfig(resolved, true);
  }

  const pointerPath = path.join(options.userDataDir, 'storage-config.json');
  if (fs.existsSync(pointerPath)) {
    const raw = fs.readFileSync(pointerPath, 'utf8');
    const parsed = JSON.parse(raw) as BootstrapPointerFile;
    if (parsed.dataRoot && parsed.dataRoot.trim().length > 0) {
      const configuredRoot = path.resolve(parsed.dataRoot.trim());
      const rootDrive = path.parse(configuredRoot).root;
      if (rootDrive && !fs.existsSync(rootDrive)) {
        throw new StorageDriveUnavailableError(configuredRoot);
      }
      return buildConfig(configuredRoot, true);
    }
  }

  const defaultRoot = path.join(options.userDataDir, 'TWHDeskData');
  return buildConfig(defaultRoot, false);
}

export function writeStorageConfig(
  userDataDir: string,
  dataRoot: string
): StorageConfig {
  const resolvedRoot = path.resolve(dataRoot);
  fs.mkdirSync(userDataDir, { recursive: true });
  const pointerPath = path.join(userDataDir, 'storage-config.json');
  const tempPath = path.join(userDataDir, 'storage-config.json.tmp');

  fs.writeFileSync(
    tempPath,
    JSON.stringify({ dataRoot: resolvedRoot }, null, 2),
    'utf8'
  );
  fs.renameSync(tempPath, pointerPath);

  return buildConfig(resolvedRoot, true);
}

function buildConfig(dataRoot: string, isCustomLocation: boolean): StorageConfig {
  const databaseDir = path.join(dataRoot, 'Database');
  const databaseFile = path.join(databaseDir, 'twh-desk.db');
  return {
    dataRoot,
    databaseDir,
    databaseFile,
    isCustomLocation,
  };
}
