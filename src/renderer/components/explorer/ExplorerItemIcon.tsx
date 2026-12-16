import type { ProjectIconType } from '../../../shared/projects';
import code3dIcon from '../../assets/explorer-icons/code-3d.jpg';
import file3dIcon from '../../assets/explorer-icons/file-3d.jpg';
import folder3dIcon from '../../assets/explorer-icons/folder-3d.jpg';
import image3dIcon from '../../assets/explorer-icons/image-3d.jpg';
import note3dIcon from '../../assets/explorer-icons/note-3d.jpg';
import project3dIcon from '../../assets/explorer-icons/project-3d.jpg';
import task3dIcon from '../../assets/explorer-icons/task-3d.jpg';
import video3dIcon from '../../assets/explorer-icons/video-3d.jpg';

export type ExplorerItemKind =
  | 'projects-root'
  | 'project'
  | 'folder'
  | 'task'
  | 'subtask'
  | 'note'
  | 'file';

interface ExplorerItemIconProps {
  kind: ExplorerItemKind;
  extension?: string;
  projectIconType?: ProjectIconType;
  projectIconValue?: string;
  isCompleted?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const VIDEO_EXTS = new Set(['.mp4', '.mkv', '.webm', '.mov', '.avi', '.m4v']);
const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif']);
const CODE_EXTS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.py',
  '.json',
  '.css',
  '.html',
  '.sql',
  '.md',
  '.txt',
  '.log',
  '.csv',
]);

export function isVideoExtension(ext: string): boolean {
  return VIDEO_EXTS.has(ext.toLowerCase());
}

export function isImageExtension(ext: string): boolean {
  return IMAGE_EXTS.has(ext.toLowerCase());
}

export function isTextExtension(ext: string): boolean {
  return CODE_EXTS.has(ext.toLowerCase());
}

function resolve3dAsset(kind: ExplorerItemKind, extension: string): string {
  if (kind === 'projects-root' || kind === 'project') return project3dIcon;
  if (kind === 'folder') return folder3dIcon;
  if (kind === 'task' || kind === 'subtask') return task3dIcon;
  if (kind === 'note') return note3dIcon;

  const ext = extension.toLowerCase();
  if (isVideoExtension(ext)) return video3dIcon;
  if (isImageExtension(ext)) return image3dIcon;
  if (isTextExtension(ext)) return code3dIcon;
  return file3dIcon;
}

export function ExplorerItemIcon({
  kind,
  extension = '',
  projectIconType,
  projectIconValue,
  isCompleted = false,
  size = 'md',
}: ExplorerItemIconProps) {
  const dim =
    size === 'sm'
      ? 'h-8 w-8 rounded-lg'
      : size === 'lg'
      ? 'h-14 w-14 rounded-2xl'
      : size === 'xl'
      ? 'h-16 w-16 rounded-2xl'
      : 'h-12 w-12 rounded-xl';

  if (kind === 'project' && projectIconType === 'image' && projectIconValue) {
    return (
      <div
        className={`${dim} relative shrink-0 overflow-hidden border border-primary/40 shadow-md shadow-primary/20`}
      >
        <img
          src={projectIconValue}
          alt=""
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  if (kind === 'project' && projectIconType === 'emoji' && projectIconValue) {
    return (
      <div
        className={`${dim} relative shrink-0 overflow-hidden border border-primary/40 shadow-md shadow-primary/20`}
      >
        <img
          src={project3dIcon}
          alt=""
          className="h-full w-full object-cover scale-110"
        />
        <span
          className={`absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-surface-container/90 border border-outline-variant ${
            size === 'sm' ? 'text-[11px] h-4 w-4' : 'text-xs'
          }`}
        >
          {projectIconValue}
        </span>
      </div>
    );
  }

  const assetSrc = resolve3dAsset(kind, extension);

  return (
    <div
      className={`${dim} relative shrink-0 overflow-hidden border border-primary/35 bg-[#101524] shadow-md shadow-primary/20`}
    >
      <img
        src={assetSrc}
        alt=""
        draggable={false}
        className="h-full w-full object-cover scale-110"
      />
      {(kind === 'task' || kind === 'subtask') && isCompleted && (
        <span className="absolute bottom-0.5 right-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-success text-on-success shadow">
          <span className="material-symbols-outlined text-[11px]">check</span>
        </span>
      )}
      {kind === 'subtask' && !isCompleted && (
        <span className="absolute bottom-0.5 right-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-secondary/90 text-surface shadow">
          <span className="material-symbols-outlined text-[11px]">
            subdirectory_arrow_right
          </span>
        </span>
      )}
    </div>
  );
}
