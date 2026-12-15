import { DEFAULT_SETTINGS } from '../../../shared/settings';
import type { AppRouteTarget } from '../../../shared/workspace';
import bannerDarkUrl from '../../assets/banner_mountain_ref.jpg';
import bannerLightUrl from '../../assets/banner_light_bloom.jpg';

interface DashboardRightRailProps {
  now: Date;
  userName?: string;
  timeFormat?: '12h' | '24h';
  focusSecondsRemaining: number;
  focusRunning: boolean;
  completedTasksCount: number;
  focusSessionsCompleted: number;
  showMotivationalBanner?: boolean;
  visibleCardIds: ReadonlySet<string>;
  onQuickAddTask: () => void;
  onQuickAddNote: () => void;
  onToggleFocus: () => void;
  onNavigateTarget: (target: AppRouteTarget) => void;
}

function formatFocusClock(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function DashboardRightRail({
  now,
  userName = DEFAULT_SETTINGS.general.userName,
  timeFormat = DEFAULT_SETTINGS.calendar.timeFormat,
  focusSecondsRemaining,
  focusRunning,
  completedTasksCount,
  focusSessionsCompleted,
  showMotivationalBanner = DEFAULT_SETTINGS.dashboard.showMotivationalBanner,
  visibleCardIds,
  onQuickAddTask,
  onQuickAddNote,
  onToggleFocus,
  onNavigateTarget,
}: DashboardRightRailProps) {
  const displayName = userName.trim() || DEFAULT_SETTINGS.general.userName;
  const hours24 = now.getHours();
  const period = timeFormat === '12h' ? (hours24 >= 12 ? 'PM' : 'AM') : '24H';
  const displayHours = timeFormat === '12h' ? hours24 % 12 || 12 : hours24;
  const clockDisplay = `${String(displayHours).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  const compactDate = now.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const majorGoalTarget = 3;
  const majorDone = Math.min(completedTasksCount, majorGoalTarget);
  const focusGoalTarget = 4;
  const focusDone = Math.min(focusSessionsCompleted, focusGoalTarget);
  const goalsPct = Math.round(
    ((majorDone / majorGoalTarget + focusDone / focusGoalTarget) / 2) * 100
  );

  return (
    <div className="col-span-12 lg:col-span-3 flex flex-col gap-gutter-lg">
      {/* Local Command Time */}
      <article
        data-component-id="card-elevated"
        data-component-type="card"
        data-component-variant="elevated"
        className="relative overflow-hidden rounded-lg border border-primary/40 border-t-secondary/60 bg-gradient-to-br from-primary-container/60 via-surface-container to-surface-container-low px-gutter-xl py-7 shadow-lg shadow-primary/15 flex flex-col items-center justify-center text-center"
      >
        <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-tertiary/30 bg-tertiary/10 px-2.5 py-0.5">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-tertiary" />
          <span
            data-design-text-token="label-sm"
            className="font-label text-label-sm text-tertiary"
          >
            Local Command Time
          </span>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="font-headline text-4xl font-extrabold tracking-tight text-on-surface tabular-nums leading-none">
            {clockDisplay}
          </span>
          <span
            data-design-text-token="title-lg"
            className="font-headline text-title-lg text-secondary"
          >
            {period}
          </span>
        </div>
        <div className="mt-2.5 flex items-center gap-1.5 text-on-surface-variant">
          <span
            className="material-symbols-outlined text-sm text-secondary"
            aria-hidden="true"
          >
            calendar_today
          </span>
          <span
            data-design-text-token="body-sm"
            className="font-body text-body-sm tabular-nums"
          >
            {compactDate}
          </span>
        </div>
      </article>

      {/* Quick Actions */}
      {visibleCardIds.has('quick_actions') && (
        <article
          data-component-id="card-elevated"
          data-component-type="card"
          data-component-variant="elevated"
          className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md"
        >
          <header className="flex items-center gap-gutter-sm">
            <span
              className="material-symbols-outlined text-lg text-secondary"
              aria-hidden="true"
            >
              widgets
            </span>
            <h3
              data-design-text-token="title-lg"
              className="font-headline text-title-lg text-on-surface"
            >
              Quick Actions
            </h3>
          </header>

          <div className="flex flex-col gap-gutter-sm">
            <button
              id="qa-add-task"
              type="button"
              onClick={onQuickAddTask}
              className="flex items-center gap-gutter-md rounded-md border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-left hover:border-secondary/40 hover:bg-surface-container-high transition-colors duration-state-change"
            >
              <span
                className="material-symbols-outlined text-lg text-secondary"
                aria-hidden="true"
              >
                add_circle
              </span>
              <span
                data-design-text-token="label-lg"
                className="font-label text-label-lg text-on-surface"
              >
                Add Task
              </span>
            </button>

            <button
              id="qa-add-note"
              type="button"
              onClick={onQuickAddNote}
              className="flex items-center gap-gutter-md rounded-md border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-left hover:border-secondary/40 hover:bg-surface-container-high transition-colors duration-state-change"
            >
              <span
                className="material-symbols-outlined text-lg text-secondary"
                aria-hidden="true"
              >
                note_add
              </span>
              <span
                data-design-text-token="label-lg"
                className="font-label text-label-lg text-on-surface"
              >
                Add Note
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTarget({ route: 'calendar' })}
              className="flex items-center gap-gutter-md rounded-md border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-left hover:border-secondary/40 hover:bg-surface-container-high transition-colors duration-state-change"
            >
              <span
                className="material-symbols-outlined text-lg text-secondary"
                aria-hidden="true"
              >
                calendar_month
              </span>
              <span
                data-design-text-token="label-lg"
                className="font-label text-label-lg text-on-surface"
              >
                Open Calendar
              </span>
            </button>

            <button
              id="qa-focus-mode"
              type="button"
              onClick={onToggleFocus}
              className="flex items-center justify-between rounded-md border border-primary/40 bg-primary-container/70 px-3.5 py-2.5 text-left hover:bg-primary-container transition-colors duration-state-change"
            >
              <span className="flex items-center gap-gutter-md">
                <span
                  className="material-symbols-outlined text-lg text-secondary"
                  aria-hidden="true"
                >
                  {focusRunning ? 'pause' : 'play_arrow'}
                </span>
                <span
                  data-design-text-token="label-lg"
                  className="font-label text-label-lg text-on-surface"
                >
                  Focus Mode
                </span>
              </span>
              <span
                data-design-text-token="mono-sm"
                className="font-mono text-mono-sm text-secondary tabular-nums"
              >
                {formatFocusClock(focusSecondsRemaining)}
              </span>
            </button>
          </div>
        </article>
      )}

      {/* Today's Goals */}
      {visibleCardIds.has('daily_stats') && (
        <article
          data-component-id="card-elevated"
          data-component-type="card"
          data-component-variant="elevated"
          className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md"
        >
          <header className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-gutter-sm">
              <span
                className="material-symbols-outlined text-lg text-error"
                aria-hidden="true"
              >
                adjust
              </span>
              <h3
                data-design-text-token="title-lg"
                className="font-headline text-title-lg text-on-surface"
              >
                Today&apos;s Goals
              </h3>
            </div>
            <span
              data-design-text-token="mono-sm"
              className="font-mono text-mono-sm text-success tabular-nums"
            >
              {goalsPct}%
            </span>
          </header>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span
                data-design-text-token="body-sm"
                className="font-body text-body-sm text-on-surface-variant"
              >
                Complete {majorGoalTarget} major tasks
              </span>
              <span
                data-design-text-token="mono-sm"
                className="font-mono text-mono-sm text-on-surface-variant tabular-nums"
              >
                {majorDone} / {majorGoalTarget}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-highest">
              <div
                className="h-full rounded-full bg-success transition-all duration-surface-enter"
                style={{ width: `${(majorDone / majorGoalTarget) * 100}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5 pt-1 border-t border-outline-variant">
            <div className="flex items-center justify-between">
              <span
                data-design-text-token="body-sm"
                className="font-body text-body-sm text-on-surface-variant"
              >
                Deep focus sessions
              </span>
              <span
                data-design-text-token="mono-sm"
                className="font-mono text-mono-sm text-on-surface-variant tabular-nums"
              >
                {focusDone} / {focusGoalTarget}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-highest">
              <div
                className="h-full rounded-full bg-tertiary transition-all duration-surface-enter"
                style={{ width: `${(focusDone / focusGoalTarget) * 100}%` }}
              />
            </div>
          </div>
        </article>
      )}

      {/* Keep Going */}
      {showMotivationalBanner && (
        <article
          data-component-id="card-elevated"
          data-component-type="card"
          data-component-variant="elevated"
          className="twh-keep-going-card flex-1 relative overflow-hidden rounded-lg border border-primary/35 bg-surface-container p-gutter-xl shadow-md shadow-primary/15 flex flex-col items-center justify-center text-center"
        >
          <img
            id="keep-going-img"
            src={bannerDarkUrl}
            alt=""
            aria-hidden="true"
            className="theme-img-keep-dark pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
          <img
            src={bannerLightUrl}
            alt=""
            aria-hidden="true"
            className="theme-img-keep-light pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-surface-container via-surface-container/60 to-primary-container/40" />

          <div className="relative z-10 flex flex-col items-center gap-1.5">
            <span
              className="material-symbols-outlined text-3xl text-warning"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              emoji_events
            </span>
            <h4
              data-design-text-token="title-lg"
              className="font-headline text-title-lg text-on-surface"
            >
              You&apos;re doing great!
            </h4>
            <p
              data-design-text-token="body-sm"
              className="font-body text-body-sm text-secondary"
            >
              Keep going, {displayName}!
            </p>
            <span
              data-design-text-token="label-sm"
              className="mt-1 inline-flex items-center rounded-full border border-warning/30 bg-warning/15 px-2.5 py-0.5 font-label text-label-sm text-warning tabular-nums"
            >
              {completedTasksCount > 0 || focusSessionsCompleted > 0
                ? `${completedTasksCount} Done · ${focusSessionsCompleted} Focus Today`
                : 'Ready to Build Momentum'}
            </span>
          </div>
        </article>
      )}
    </div>
  );
}
