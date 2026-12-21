import bannerDarkUrl from '../../assets/banner_mountain_ref.jpg';
import bannerLightUrl from '../../assets/banner_light_bloom.jpg';
import { useAppSettings } from '../../contexts/SettingsContext';
import { translateLabel } from '../../utils/i18n';
import {
  formatDateBySetting,
  formatTimeBySetting,
  getZonedDate,
} from '../../utils/regional-format';
import {
  getBannerBackgroundStyle,
  resolveBannerImageUrl,
} from '../settings/SettingsPrimitives';

interface GreetingBannerProps {
  now: Date;
}

function getGreetingMeta(hour: number): {
  key: 'Good Morning' | 'Good Afternoon' | 'Good Evening' | 'Good Night';
  icon: string;
  autoTagline: string;
} {
  if (hour >= 5 && hour < 12) {
    return {
      key: 'Good Morning',
      icon: 'wb_sunny',
      autoTagline: 'Fresh morning, clean slate. Let’s build momentum.',
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      key: 'Good Afternoon',
      icon: 'light_mode',
      autoTagline: 'Stay focused. Make it count.',
    };
  }
  if (hour >= 17 && hour < 21) {
    return {
      key: 'Good Evening',
      icon: 'wb_twilight',
      autoTagline: 'Wrap up key priorities cleanly.',
    };
  }
  return {
    key: 'Good Night',
    icon: 'bedtime',
    autoTagline: 'Deep night focus — keep it calm and sharp.',
  };
}

export function GreetingBanner({ now }: GreetingBannerProps) {
  const { settings, isLight } = useAppSettings();
  const { dashboard, general } = settings;
  const zonedNow = getZonedDate(now, general.timezone);
  const meta = getGreetingMeta(zonedNow.getHours());
  const timeGreeting = translateLabel(meta.key, general.language);
  const name = (dashboard.userName ?? 'Afsar').trim();
  const title =
    dashboard.greetingTitle && dashboard.greetingTitle !== 'None'
      ? dashboard.greetingTitle
      : '';
  const addressedName = [title, name].filter(Boolean).join(' ');
  const mode = dashboard.greetingMode ?? 'Auto Time-of-Day';
  const showIcon = dashboard.showGreetingIcon ?? true;
  const tagline = (dashboard.subtitleTagline ?? '').trim() || meta.autoTagline;

  let prefixText = timeGreeting;
  let highlightName = addressedName ? `${addressedName}!` : '';

  if (mode === 'Welcome Back') {
    prefixText = translateLabel('Welcome back', general.language);
  } else if (mode === 'Custom' && dashboard.greeting?.trim()) {
    const raw = dashboard.greeting
      .replace(/\{name\}/gi, addressedName || name || 'there')
      .replace(/\{time\}/gi, timeGreeting);
    prefixText = raw;
    highlightName = '';
  }

  const fullDate = formatDateBySetting(zonedNow, general.dateFormat, {
    withWeekday: true,
  });
  const shortTime = formatTimeBySetting(zonedNow, general.timeFormat);
  const heightCls =
    dashboard.bannerHeight === 'Compact'
      ? 'py-4 px-gutter-xl'
      : dashboard.bannerHeight === 'Tall'
      ? 'py-10 px-gutter-xl'
      : 'p-gutter-xl';
  const resolvedBannerImg = resolveBannerImageUrl(dashboard.bannerImage ?? '');
  const isPresetGradient =
    !resolvedBannerImg && dashboard.bannerImage?.startsWith('preset:');
  const customBannerStyle = isPresetGradient
    ? getBannerBackgroundStyle(dashboard.bannerImage)
    : '';
  const customImgSrc = resolvedBannerImg;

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
            {prefixText}
            {highlightName && (
              <>
                , <span className="text-secondary">{highlightName}</span>
              </>
            )}{' '}
            {showIcon && (
              <span
                className="material-symbols-outlined text-warning align-middle"
                aria-hidden="true"
              >
                {meta.icon}
              </span>
            )}
          </h1>
          <p
            data-design-text-token="body-md"
            className="font-body text-body-md text-on-surface-variant"
          >
            {tagline}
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
