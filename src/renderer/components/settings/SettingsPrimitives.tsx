import type { ReactNode } from 'react';
import bannerAuroraUrl from '../../assets/banner_aurora_nebula.jpg';
import bannerCyberUrl from '../../assets/banner_cyber_peaks.jpg';
import bannerLightUrl from '../../assets/banner_light_bloom.jpg';
import bannerMountainUrl from '../../assets/banner_mountain_ref.jpg';

export function SettingGroup({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-outline-variant bg-surface-container p-5 flex flex-col gap-3.5">
      <div className="border-b border-outline-variant pb-3">
        <h2 className="font-headline text-headline-md text-on-surface">
          {title}
        </h2>
        {subtitle && (
          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
            {subtitle}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2.5">{children}</div>
    </div>
  );
}

export function SettingRow({
  title,
  description,
  highlighted = false,
  children,
}: {
  title: string;
  description: string;
  highlighted?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-outline-variant bg-surface-container-low/70 px-4 py-3.5 transition-colors ${
        highlighted ? 'ring-1 ring-secondary/60 bg-primary-container/20' : ''
      }`}
    >
      <div className="flex flex-col gap-0.5 max-w-xl min-w-0">
        <span className="font-title text-title-md text-on-surface">
          {title}
        </span>
        <span className="font-body text-body-sm text-on-surface-variant">
          {description}
        </span>
      </div>
      <div className="shrink-0 flex items-center gap-2.5">{children}</div>
    </div>
  );
}

export function ToggleSwitch({
  checked,
  disabled = false,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-colors disabled:opacity-45 disabled:pointer-events-none ${
        checked
          ? 'border-secondary/60 bg-primary'
          : 'border-outline bg-surface-container-highest'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

export function SliderControl({
  value,
  min,
  max,
  step = 1,
  unit = '',
  disabled = false,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  onChange: (next: number) => void;
  label: string;
}) {
  return (
    <div className="flex items-center gap-3 w-56">
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="twh-slider flex-1 disabled:opacity-45"
      />
      <span className="font-mono text-mono-sm text-secondary w-11 text-right tabular-nums">
        {value}
        {unit}
      </span>
    </div>
  );
}

export function resolveBannerImageUrl(src: string): string | null {
  switch (src) {
    case 'preset:night-peaks-glow':
      return bannerMountainUrl;
    case 'preset:cyber-horizon':
      return bannerCyberUrl;
    case 'preset:aurora-ridge':
      return bannerAuroraUrl;
    case 'preset:light-bloom':
      return bannerLightUrl;
    default:
      if (
        src.startsWith('data:') ||
        src.startsWith('http') ||
        src.startsWith('twh-media://')
      ) {
        return src;
      }
      return null;
  }
}

export function getBannerBackgroundStyle(src: string): string {
  switch (src) {
    case 'preset:night-peaks-glow':
      return 'linear-gradient(135deg, #1b1038 0%, #0d1b3e 48%, #0c3b5e 100%)';
    case 'preset:cyber-horizon':
      return 'linear-gradient(135deg, #090d1f 0%, #24174d 50%, #7545f5 100%)';
    case 'preset:aurora-ridge':
      return 'linear-gradient(135deg, #081c2b 0%, #114b5f 55%, #34d399 100%)';
    case 'preset:midnight-slate':
      return 'linear-gradient(135deg, #090d1a 0%, #17223b 60%, #2c3957 100%)';
    case 'preset:light-bloom':
      return 'linear-gradient(135deg, #4f46e5 0%, #7545f5 50%, #36c5f0 100%)';
    case 'preset:cyber-guardian':
      return 'radial-gradient(circle at 30% 30%, #7545f5 0%, #24174d 55%, #080d1b 100%)';
    case 'preset:twh-shield':
      return 'radial-gradient(circle at 70% 30%, #36c5f0 0%, #17223b 55%, #080d1b 100%)';
    default:
      return '';
  }
}
