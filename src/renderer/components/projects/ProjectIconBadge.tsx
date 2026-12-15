import type { ProjectIconType } from '../../../shared/projects';

interface ProjectIconBadgeProps {
  iconType: ProjectIconType;
  iconValue: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-8 w-8 text-base rounded-lg',
  md: 'h-11 w-11 text-xl rounded-xl',
  lg: 'h-16 w-16 text-3xl rounded-2xl',
};

export function ProjectIconBadge({
  iconType,
  iconValue,
  name,
  size = 'md',
}: ProjectIconBadgeProps) {
  const cls = SIZE_CLASSES[size];

  if (iconType === 'image' && iconValue) {
    return (
      <div
        className={`${cls} shrink-0 overflow-hidden border border-outline bg-surface-container shadow-md`}
      >
        <img
          src={iconValue}
          alt={name}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  if (iconType === 'emoji' && iconValue) {
    return (
      <div
        className={`${cls} shrink-0 inline-flex items-center justify-center border border-outline bg-surface-container shadow-md select-none`}
      >
        <span>{iconValue}</span>
      </div>
    );
  }

  return (
    <div
      className={`${cls} shrink-0 inline-flex items-center justify-center border border-primary/40 bg-primary/20 text-tertiary shadow-md`}
    >
      <span className="material-symbols-outlined" aria-hidden="true">
        {iconValue || 'folder_special'}
      </span>
    </div>
  );
}
