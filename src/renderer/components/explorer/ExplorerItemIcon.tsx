import type { ProjectIconType } from '../../../shared/projects';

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
  size?: 'sm' | 'md' | 'lg';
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
      : 'h-11 w-11 rounded-xl';
  const iconSz =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-3xl' : 'text-xl';

  if (kind === 'projects-root') {
    return (
      <div
        className={`${dim} relative shrink-0 inline-flex items-center justify-center bg-gradient-to-br from-[#7545F5] to-[#36C5F0] text-white shadow-lg shadow-primary/30 border border-white/20`}
      >
        <span className={`material-symbols-outlined ${iconSz}`} aria-hidden="true">
          folder_special
        </span>
      </div>
    );
  }

  if (kind === 'project') {
    return (
      <div
        className={`${dim} relative shrink-0 inline-flex items-center justify-center bg-gradient-to-br from-[#24174D] via-[#4C28B8] to-[#0EA5E9] text-white shadow-lg shadow-primary/25 border border-secondary/40`}
      >
        {/* 3D folder tab highlight */}
        <span className="pointer-events-none absolute -top-1 left-2 h-1.5 w-4 rounded-t bg-secondary/80" />
        {projectIconType === 'image' && projectIconValue ? (
          <img
            src={projectIconValue}
            alt=""
            className="h-full w-full rounded-[inherit] object-cover"
          />
        ) : projectIconType === 'emoji' && projectIconValue ? (
          <span className={size === 'lg' ? 'text-2xl' : 'text-lg'}>
            {projectIconValue}
          </span>
        ) : (
          <span className={`material-symbols-outlined ${iconSz}`} aria-hidden="true">
            {projectIconValue || 'deployed_code'}
          </span>
        )}
      </div>
    );
  }

  if (kind === 'folder') {
    return (
      <div
        className={`${dim} relative shrink-0 inline-flex items-center justify-center bg-gradient-to-br from-[#1E3A5F] to-[#0284C7] text-[#E0F2FE] shadow-md border border-secondary/35`}
      >
        <span className="pointer-events-none absolute -top-1 left-2 h-1.5 w-4 rounded-t bg-[#38BDF8]/80" />
        <span className={`material-symbols-outlined ${iconSz}`} aria-hidden="true">
          folder
        </span>
      </div>
    );
  }

  if (kind === 'task') {
    return (
      <div
        className={`${dim} shrink-0 inline-flex items-center justify-center border shadow-sm ${
          isCompleted
            ? 'border-success/50 bg-success/20 text-success'
            : 'border-primary/45 bg-primary/20 text-tertiary'
        }`}
      >
        <span className={`material-symbols-outlined ${iconSz}`} aria-hidden="true">
          {isCompleted ? 'task_alt' : 'checklist'}
        </span>
      </div>
    );
  }

  if (kind === 'subtask') {
    return (
      <div
        className={`${dim} shrink-0 inline-flex items-center justify-center border ${
          isCompleted
            ? 'border-success/40 bg-success/15 text-success'
            : 'border-secondary/40 bg-secondary/15 text-secondary'
        }`}
      >
        <span className={`material-symbols-outlined ${iconSz}`} aria-hidden="true">
          subdirectory_arrow_right
        </span>
      </div>
    );
  }

  if (kind === 'note') {
    return (
      <div
        className={`${dim} shrink-0 inline-flex items-center justify-center border border-warning/40 bg-gradient-to-br from-amber-500/20 to-orange-500/10 text-warning shadow-sm`}
      >
        <span className={`material-symbols-outlined ${iconSz}`} aria-hidden="true">
          description
        </span>
      </div>
    );
  }

  // File icons by extension
  const ext = extension.toLowerCase();
  if (isVideoExtension(ext)) {
    return (
      <div
        className={`${dim} shrink-0 inline-flex items-center justify-center border border-rose-400/45 bg-gradient-to-br from-rose-500/25 to-purple-600/20 text-rose-300 shadow-md`}
      >
        <span className={`material-symbols-outlined ${iconSz}`} aria-hidden="true">
          movie
        </span>
      </div>
    );
  }

  if (isImageExtension(ext)) {
    return (
      <div
        className={`${dim} shrink-0 inline-flex items-center justify-center border border-emerald-400/45 bg-gradient-to-br from-emerald-500/20 to-cyan-500/15 text-emerald-300 shadow-sm`}
      >
        <span className={`material-symbols-outlined ${iconSz}`} aria-hidden="true">
          image
        </span>
      </div>
    );
  }

  if (isTextExtension(ext)) {
    return (
      <div
        className={`${dim} shrink-0 inline-flex items-center justify-center border border-secondary/40 bg-secondary/15 text-secondary shadow-sm`}
      >
        <span className={`material-symbols-outlined ${iconSz}`} aria-hidden="true">
          code
        </span>
      </div>
    );
  }

  return (
    <div
      className={`${dim} shrink-0 inline-flex items-center justify-center border border-outline bg-surface-container-high text-on-surface-variant`}
    >
      <span className={`material-symbols-outlined ${iconSz}`} aria-hidden="true">
        draft
      </span>
    </div>
  );
}
