import {
  DEFAULT_COVER_SETTINGS,
  type ProjectCoverSettings,
} from '../../../shared/projects';
import {
  PROJECT_COVER_PRESETS,
  isCustomCoverImage,
} from './project-utils';

interface ProjectCoverBannerProps {
  coverImage: string;
  coverSettings?: ProjectCoverSettings;
  className?: string;
}

export function ProjectCoverBanner({
  coverImage,
  coverSettings = DEFAULT_COVER_SETTINGS,
  className = 'h-32',
}: ProjectCoverBannerProps) {
  const preset = PROJECT_COVER_PRESETS.find((p) => p.id === coverImage);
  const custom = !preset && isCustomCoverImage(coverImage);
  const scrimAlpha = Math.max(0, Math.min(85, coverSettings.overlay)) / 100;

  return (
    <div className={`relative w-full overflow-hidden ${className}`}>
      {custom ? (
        <img
          src={coverImage}
          alt=""
          className="h-full w-full object-cover transition-transform duration-150"
          style={{
            objectPosition: `50% ${coverSettings.posY}%`,
            transform: `scale(${coverSettings.zoom / 100})`,
            transformOrigin: `50% ${coverSettings.posY}%`,
          }}
        />
      ) : (
        <div
          className="h-full w-full"
          style={{
            backgroundImage:
              preset?.gradient ?? PROJECT_COVER_PRESETS[0].gradient,
          }}
        />
      )}
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(to top, rgba(8, 13, 27, ${Math.min(
            0.9,
            scrimAlpha + 0.25
          )}) 0%, rgba(8, 13, 27, ${scrimAlpha}) 100%)`,
        }}
      />
    </div>
  );
}
