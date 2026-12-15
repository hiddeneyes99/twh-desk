import { DEFAULT_SETTINGS } from '../../../shared/settings';
import bannerDarkUrl from '../../assets/banner_mountain_ref.jpg';
import bannerLightUrl from '../../assets/banner_light_bloom.jpg';

interface GreetingBannerProps {
  now: Date;
  userName?: string;
  timeFormat?: '12h' | '24h';
}

function getGreetingLabel(hour: number): string {
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function GreetingBanner({
  now,
  userName = DEFAULT_SETTINGS.general.userName,
  timeFormat = DEFAULT_SETTINGS.calendar.timeFormat,
}: GreetingBannerProps) {
  const greeting = getGreetingLabel(now.getHours());
  const displayName = userName.trim() || DEFAULT_SETTINGS.general.userName;
  const fullDate = now.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const shortTime = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: timeFormat === '12h',
  });

  return (
    <section
      aria-label="Greeting"
      className="relative overflow-hidden rounded-lg border border-outline-variant bg-surface-container p-gutter-xl shadow-md"
    >
      <img
        id="greeting-banner-img"
        src={bannerDarkUrl}
        alt="Mountain peaks landscape"
        className="theme-img-dark pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
      />
      <img
        src={bannerLightUrl}
        alt=""
        aria-hidden="true"
        className="theme-img-light pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-surface-container via-surface-container/70 to-transparent" />

      <div className="relative z-10 flex items-end justify-between gap-gutter-lg">
        <div className="flex flex-col gap-1">
          <h1
            data-design-text-token="display-md"
            className="font-headline text-display-md text-on-surface"
          >
            {greeting}, <span className="text-secondary">{displayName}!</span>{' '}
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
