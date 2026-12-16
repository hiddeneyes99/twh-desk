import { useId, useState } from 'react';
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
  filePath?: string;
  projectIconType?: ProjectIconType;
  projectIconValue?: string;
  isCompleted?: boolean;
  showThumbnail?: boolean;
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

function Folder3DSvg({
  variant,
  className,
}: {
  variant: 'folder' | 'project' | 'projects-root';
  className: string;
}) {
  const uid = useId().replace(/:/g, '');
  const backGrad =
    variant === 'projects-root'
      ? ['#5B21B6', '#3B0764']
      : variant === 'project'
      ? ['#6D28D9', '#2E1065']
      : ['#7C3AED', '#4C1D95'];
  const frontGrad =
    variant === 'projects-root'
      ? ['#C084FC', '#7C3AED', '#4F46E5']
      : variant === 'project'
      ? ['#A78BFA', '#6D28D9', '#0EA5E9']
      : ['#DDD6FE', '#8B5CF6', '#5B21B6'];

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={`${className} drop-shadow-[0_6px_12px_rgba(117,69,245,0.35)]`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-back`} x1="8" y1="10" x2="56" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={backGrad[0]} />
          <stop offset="100%" stopColor={backGrad[1]} />
        </linearGradient>
        <linearGradient id={`${uid}-front`} x1="8" y1="20" x2="58" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={frontGrad[0]} />
          <stop offset="55%" stopColor={frontGrad[1]} />
          <stop offset="100%" stopColor={frontGrad[2]} />
        </linearGradient>
        <linearGradient id={`${uid}-paper`} x1="16" y1="14" x2="48" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5F3FF" />
          <stop offset="100%" stopColor="#C4B5FD" />
        </linearGradient>
      </defs>
      {/* Back Folder Shell + Tab */}
      <path
        d="M6 16C6 12.6863 8.68629 10 12 10H24.5C26.4 10 28.15 10.9 29.25 12.4L31.5 15.5H52C55.3137 15.5 58 18.1863 58 21.5V46C58 49.3137 55.3137 52 52 52H12C8.68629 52 6 49.3137 6 46V16Z"
        fill={`url(#${uid}-back)`}
      />
      {/* Tucked 3D Sheet */}
      <rect x="13" y="17" width="38" height="14" rx="3" fill={`url(#${uid}-paper)`} opacity="0.92" />
      {/* Front 3D Glossy Flap */}
      <path
        d="M5 24C5 20.6863 7.68629 18 11 18H23.2C24.7 18 26.15 18.55 27.25 19.55L30.2 22.2H53C56.3137 22.2 59 24.8863 59 28.2V48C59 51.3137 56.3137 54 53 54H11C7.68629 54 5 51.3137 5 48V24Z"
        fill={`url(#${uid}-front)`}
      />
      {/* Specular Top Rim Highlight */}
      <path
        d="M11 18.6H23.2C24.55 18.6 25.85 19.1 26.85 20L29.8 22.7H53C55.9 22.7 58.3 25.05 58.4 27.95"
        stroke="white"
        strokeOpacity="0.55"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      {variant === 'projects-root' && (
        <path
          d="M32 30.5L34.3 35.15L39.4 35.9L35.7 39.5L36.57 44.6L32 42.2L27.43 44.6L28.3 39.5L24.6 35.9L29.7 35.15L32 30.5Z"
          fill="white"
          fillOpacity="0.92"
        />
      )}
      {variant === 'project' && (
        <rect
          x="24"
          y="33"
          width="16"
          height="10"
          rx="3"
          fill="white"
          fillOpacity="0.26"
          stroke="white"
          strokeOpacity="0.6"
          strokeWidth="1.2"
        />
      )}
    </svg>
  );
}

function Document3DSvg({
  variant,
  className,
}: {
  variant: 'task' | 'subtask' | 'note' | 'code' | 'file' | 'video' | 'image';
  className: string;
}) {
  const uid = useId().replace(/:/g, '');
  const palette: Record<
    typeof variant,
    { top: string; bot: string; accent: string }
  > = {
    task: { top: '#C4B5FD', bot: '#6D28D9', accent: '#38BDF8' },
    subtask: { top: '#A5F3FC', bot: '#7C3AED', accent: '#FFFFFF' },
    note: { top: '#FDE68A', bot: '#8B5CF6', accent: '#FFFFFF' },
    code: { top: '#DDD6FE', bot: '#4F46E5', accent: '#22D3EE' },
    video: { top: '#F0ABFC', bot: '#7E22CE', accent: '#38BDF8' },
    image: { top: '#A7F3D0', bot: '#6D28D9', accent: '#FFFFFF' },
    file: { top: '#E9D5FF', bot: '#5B21B6', accent: '#C4B5FD' },
  };
  const { top, bot, accent } = palette[variant];

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={`${className} drop-shadow-[0_6px_12px_rgba(117,69,245,0.3)]`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-doc`} x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={top} />
          <stop offset="100%" stopColor={bot} />
        </linearGradient>
      </defs>
      {/* 3D Back Shadow Plate */}
      <rect x="14" y="10" width="38" height="46" rx="7" fill="#3B0764" opacity="0.45" />
      {/* Main Glossy Body */}
      <path
        d="M12 13C12 9.68629 14.6863 7 18 7H38L52 21V49C52 52.3137 49.3137 55 46 55H18C14.6863 55 12 52.3137 12 49V13Z"
        fill={`url(#${uid}-doc)`}
      />
      {/* Folded Corner */}
      <path d="M38 7L52 21H42C39.7909 21 38 19.2091 38 17V7Z" fill="white" fillOpacity="0.42" />
      {/* Specular Edge */}
      <path
        d="M18 7.6H37.7L51.4 21.3V49"
        stroke="white"
        strokeOpacity="0.45"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      {/* Center Glyph */}
      {variant === 'video' && (
        <path d="M27 27.5L40 35L27 42.5V27.5Z" fill={accent} />
      )}
      {variant === 'image' && (
        <>
          <circle cx="24" cy="27" r="3.2" fill={accent} />
          <path d="M19 43L27 33L33 39L38 34L45 43H19Z" fill={accent} fillOpacity="0.92" />
        </>
      )}
      {variant === 'code' && (
        <path
          d="M25 30L19.5 35L25 40M39 30L44.5 35L39 40M34 28L30 42"
          stroke={accent}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {variant === 'task' && (
        <path
          d="M22 35.5L28.5 42L42 28.5"
          stroke={accent}
          strokeWidth="3.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {variant === 'subtask' && (
        <path
          d="M23 26V37H40M35 32L40 37L35 42"
          stroke={accent}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {(variant === 'note' || variant === 'file') && (
        <>
          <rect x="20" y="28" width="24" height="3.2" rx="1.6" fill={accent} fillOpacity="0.9" />
          <rect x="20" y="35" width="18" height="3.2" rx="1.6" fill={accent} fillOpacity="0.75" />
          <rect x="20" y="42" width="13" height="3.2" rx="1.6" fill={accent} fillOpacity="0.6" />
        </>
      )}
    </svg>
  );
}

export function ExplorerItemIcon({
  kind,
  extension = '',
  filePath,
  projectIconType,
  projectIconValue,
  isCompleted = false,
  showThumbnail = false,
  size = 'md',
}: ExplorerItemIconProps) {
  const [thumbError, setThumbError] = useState(false);

  const dim =
    size === 'sm'
      ? 'h-8 w-8'
      : size === 'lg'
      ? 'h-16 w-16'
      : size === 'xl'
      ? 'h-20 w-20'
      : 'h-12 w-12';

  const ext = extension.toLowerCase();
  const isVideo = kind === 'file' && isVideoExtension(ext);
  const isImage = kind === 'file' && isImageExtension(ext);

  // Live Photo & Video Thumbnails (in Grid / Large cards)
  if (showThumbnail && filePath && !thumbError && (isImage || isVideo)) {
    const streamUrl = `twh-file://local?path=${encodeURIComponent(filePath)}`;
    return (
      <div className="relative h-24 w-full overflow-hidden rounded-lg border border-outline-variant/80 bg-black/50 flex items-center justify-center">
        {isImage ? (
          <img
            src={streamUrl}
            alt=""
            loading="lazy"
            onError={() => setThumbError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <>
            <video
              src={`${streamUrl}#t=0.5`}
              preload="metadata"
              muted
              playsInline
              onError={() => setThumbError(true)}
              className="h-full w-full object-cover"
            />
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary/90 text-white shadow-lg">
                <span className="material-symbols-outlined text-xl">
                  play_arrow
                </span>
              </span>
            </span>
          </>
        )}
      </div>
    );
  }

  if (kind === 'project' && projectIconType === 'image' && projectIconValue) {
    return (
      <div
        className={`${dim} relative shrink-0 overflow-hidden rounded-xl border border-primary/40 shadow-md shadow-primary/20`}
      >
        <img src={projectIconValue} alt="" className="h-full w-full object-cover" />
      </div>
    );
  }

  if (kind === 'projects-root' || kind === 'project' || kind === 'folder') {
    return (
      <div className={`${dim} relative shrink-0 flex items-center justify-center`}>
        <Folder3DSvg variant={kind} className="h-full w-full" />
        {kind === 'project' && projectIconType === 'emoji' && projectIconValue && (
          <span
            className={`absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full bg-surface-container/95 border border-outline-variant shadow ${
              size === 'sm' ? 'h-4 w-4 text-[10px]' : 'h-6 w-6 text-xs'
            }`}
          >
            {projectIconValue}
          </span>
        )}
      </div>
    );
  }

  const docVariant: 'task' | 'subtask' | 'note' | 'code' | 'file' | 'video' | 'image' =
    kind === 'task'
      ? 'task'
      : kind === 'subtask'
      ? 'subtask'
      : kind === 'note'
      ? 'note'
      : isVideo
      ? 'video'
      : isImage
      ? 'image'
      : isTextExtension(ext)
      ? 'code'
      : 'file';

  return (
    <div className={`${dim} relative shrink-0 flex items-center justify-center`}>
      <Document3DSvg variant={docVariant} className="h-full w-full" />
      {(kind === 'task' || kind === 'subtask') && isCompleted && (
        <span className="absolute bottom-0 right-0 inline-flex h-4 w-4 items-center justify-center rounded-full bg-success text-on-success shadow">
          <span className="material-symbols-outlined text-[11px]">check</span>
        </span>
      )}
    </div>
  );
}
