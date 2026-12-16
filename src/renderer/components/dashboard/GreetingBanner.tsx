import bannerDarkUrl from '../../assets/banner_mountain_ref.jpg';
import bannerLightUrl from '../../assets/banner_light_bloom.jpg';
import { useAppSettings } from '../../contexts/SettingsContext';
import { getBannerBackgroundStyle } from '../settings/SettingsPrimitives';

interface GreetingBannerProps {
  now: Date;
}

function getGreetingLabel(hour: number): string {
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function formatBannerDate(
  d: Date,
  dateFormat: 'DD MMM YYYY' | 'YYYY-MM-DD' | 'MM/DD/YYYY'
): string {
  if (dateFormat === 'YYYY-MM-DD') {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  if (dateFormat === 'MM/DD/YYYY') {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${m}/${day}/${y}`;
  }
  return d.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function GreetingBanner({ now }: GreetingBannerProps) {
  const { settings, isLight } = useAppSettings();
  const { dashboard, general } = settings;
  const greeting = getGreetingLabel(now.getHours());
  const fullDate = formatBannerDate(now, general.dateFormat);
  const shortTime = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: general.timeFormat !== '24-hour',
  });
  const heightCls =
    dashboard.bannerHeight === 'Compact'
      ? 'py-4 px-gutter-xl'
      : dashboard.bannerHeight === 'Tall'
      ? 'py-10 px-gutter-xl'
      : 'p-gutter-xl';
  const isPresetGradient = dashboard.bannerImage?.startsWith('preset:');
  const customBannerStyle = isPresetGradient
    ? getBannerBackgroundStyle(dashboard.bannerImage)
    : '';
  const customImgSrc =
    !isPresetGradient &&
    dashboard.bannerImage &&
    (dashboard.bannerImage.startsWith('data:') ||
      dashboard.bannerImage.startsWith('http') ||
      dashboard.bannerImage.startsWith('twh-media://'))
      ? dashboard.bannerImage
      : null;

  return (
    <section
      aria-label="Greeting"
      className={`relative overflow-hidden rounded-lg border border-outline-variant bg-surface-container ${heightCls} shadow-md`}
    >
      {customImgSrc ? (
        <img
          id="greeting-banner-img"
          src={customImgSrc}
          alt="Dashboard banner"
          style={{ opacity: dashboard.bannerOpacity / 100 }}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />
      ) : customBannerStyle ? (
        <div
          style={{
            background: customBannerStyle,
            opacity: dashboard.bannerOpacity / 100,
          }}
          className="pointer-events-none absolute inset-0"
        />
      ) : (
        <>
          <img
            id="greeting-banner-img"
            src={bannerDarkUrl}
            alt="Mountain peaks landscape"
            style={!isLight ? { opacity: dashboard.bannerOpacity / 100 } : undefined}
            className="theme-img-dark pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
          />
          <img
            src={bannerLightUrl}
            alt=""
            aria-hidden="true"
            style={isLight ? { opacity: dashboard.bannerOpacity / 100 } : undefined}
            className="theme-img-light pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
          />
        </>
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-surface-container via-surface-container/70 to-transparent" />

      <div className="relative z-10 flex items-end justify-between gap-gutter-lg">
        <div className="flex flex-col gap-1">
          <h1
            data-design-text-token="display-md"
            className="font-headline text-display-md text-on-surface"
          >
            {dashboard.greeting?.trim() ? (
              dashboard.greeting
            ) : (
              <>
                {greeting}, <span className="text-secondary">Afsar!</span>{' '}
              </>
            )}
            <span
              className="material-symbols-outlined text-warning align-middle"
              aria-hidden="true"
            >
              waving_hand
            </span>
          </h1>
          <p
            data-design-text-token="body-md"
            className="font-body text-body-md text-on-surface-variant"
          >
            Stay focused. Make it count.
          </p>
          <div className="mt-2 flex items-center gap-gutter-sm text-on-surface-variant">
            <span
              className="material-symbols-outlined text-base text-secondary"
              aria-hidden="true"
            >
              calendar_today
            </span>
            <span
              data-design-text-token="body-sm"
              className="font-body text-body-sm tabular-nums"
            >
              {fullDate}
            </span>
            <span className="text-outline">|</span>
            <span
              data-design-text-token="mono-sm"
              className="font-mono text-mono-sm text-tertiary tabular-nums"
            >
              {shortTime}
            </span>
          </div>
        </div>

        <div className="hidden lg:flex flex-col items-end justify-center text-right self-center">
          <p
            data-design-text-token="title-lg"
            className="font-headline text-title-lg text-on-surface leading-snug"
          >
            “Small steps
            <br />
            lead to big changes.”
          </p>
          <span
            data-design-text-token="body-sm"
            className="mt-2 font-body text-body-sm text-on-surface-variant"
          >
            — TWH Desk
          </span>
        </div>
      </div>
    </section>
  );
}
