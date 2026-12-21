import { useState, type RefObject } from 'react';
import type { AppRouteId } from '../../navigation/routes';
import type {
  CaptureTab,
  PriorityLevel,
  QuickNoteItem,
  UpcomingItem,
} from './types';

interface DashboardMiddleStackProps {
  upcoming: UpcomingItem[];
  completedTasksCount: number;
  totalTasksCount: number;
  completionPercent: number;
  activeCaptureTab: CaptureTab;
  quickNote: QuickNoteItem | null;
  captureInputRef: RefObject<HTMLInputElement | null>;
  onChangeCaptureTab: (tab: CaptureTab) => void;
  onQuickCaptureSubmit: (tab: CaptureTab, text: string) => void;
  onNavigate: (route: AppRouteId) => void;
  showUpcoming?: boolean;
  showSummary?: boolean;
  showNotes?: boolean;
}

const RING_CIRCUMFERENCE = 251.2;

function getDotClass(priority: PriorityLevel): string {
  switch (priority) {
    case 'High':
      return 'bg-error';
    case 'Medium':
      return 'bg-warning';
    case 'Low':
      return 'bg-success';
  }
}

function getPriorityText(priority: PriorityLevel): string {
  return priority === 'High' ? 'High Priority' : priority;
}

export function DashboardMiddleStack({
  upcoming,
  completedTasksCount,
  totalTasksCount,
  completionPercent,
  activeCaptureTab,
  quickNote,
  captureInputRef,
  onChangeCaptureTab,
  onQuickCaptureSubmit,
  onNavigate,
  showUpcoming = true,
  showSummary = true,
  showNotes = true,
}: DashboardMiddleStackProps) {
  const [captureText, setCaptureText] = useState('');

  const dashOffset =
    RING_CIRCUMFERENCE - (RING_CIRCUMFERENCE * completionPercent) / 100;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = captureText.trim();
    if (!trimmed) return;
    onQuickCaptureSubmit(activeCaptureTab, trimmed);
    setCaptureText('');
  };

  return (
    <div className="col-span-12 md:col-span-5 flex flex-col gap-gutter-lg">
      {/* Upcoming */}
      {showUpcoming && (
      <article
        data-component-id="card-elevated"
        data-component-type="card"
        data-component-variant="elevated"
        className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md"
      >
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-gutter-sm">
            <span
              className="material-symbols-outlined text-lg text-success"
              aria-hidden="true"
            >
              event
            </span>
            <h3
              data-design-text-token="title-lg"
              className="font-headline text-title-lg text-on-surface"
            >
              Upcoming
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('calendar')}
            data-design-text-token="label-sm"
            className="font-label text-label-sm text-secondary hover:underline cursor-pointer"
          >
            View All
          </button>
        </header>

        <ul className="flex flex-col gap-gutter-sm">
          {upcoming.length === 0 ? (
            <li className="rounded-md border border-dashed border-outline-variant bg-surface-container-low/40 px-3 py-4 text-center font-body text-body-sm text-on-surface-variant">
              Nothing upcoming scheduled.
            </li>
          ) : (
            upcoming.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="w-full flex items-center gap-gutter-md rounded-md border border-outline-variant bg-surface-container-low p-2.5 text-left hover:border-outline hover:bg-surface-container-high transition-colors duration-state-change"
              >
                <div className="flex flex-col items-center justify-center rounded bg-surface-container-high px-2.5 py-1 text-center shrink-0">
                  <span
                    data-design-text-token="label-lg"
                    className="font-label text-label-lg text-on-surface tabular-nums leading-none"
                  >
                    {item.day}
                  </span>
                  <span
                    data-design-text-token="label-sm"
                    className="font-label text-label-sm text-on-surface-variant"
                  >
                    {item.month}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    data-design-text-token="title-md"
                    className="font-title text-title-md text-on-surface truncate"
                  >
                    {item.title}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-block h-2 w-2 rounded-full ${getDotClass(
                        item.priority
                      )}`}
                    />
                    <span
                      data-design-text-token="body-sm"
                      className="font-body text-body-sm text-on-surface-variant"
                    >
                      {getPriorityText(item.priority)}
                    </span>
                  </div>
                </div>
              </button>
            </li>
          ))
          )}
        </ul>
      </article>
      )}

      {/* Daily Progress (Centered Ring) */}
      {showSummary && (
      <article
        data-component-id="card-elevated"
        data-component-type="card"
        data-component-variant="elevated"
        className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-sm"
      >
        <div className="relative flex h-24 w-24 items-center justify-center">
          <svg
            className="h-24 w-24 -rotate-90"
            viewBox="0 0 100 100"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#36C5F0" />
                <stop offset="100%" stopColor="#7545F5" />
              </linearGradient>
            </defs>
            <circle
              id="progress-ring-track"
              cx="50"
              cy="50"
              r="40"
              stroke="#1E2C4A"
              strokeWidth="10"
              fill="none"
            />
            <circle
              id="progress-ring"
              cx="50"
              cy="50"
              r="40"
              stroke="url(#ringGrad)"
              strokeWidth="10"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <span
            id="progress-pct"
            data-design-text-token="headline-md"
            className="absolute font-headline text-headline-md text-on-surface tabular-nums"
          >
            {completionPercent}%
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className="material-symbols-outlined text-base text-tertiary"
            aria-hidden="true"
          >
            bar_chart
          </span>
          <h3
            data-design-text-token="title-md"
            className="font-headline text-title-md text-on-surface"
          >
            Daily Progress
          </h3>
        </div>
        <span
          id="progress-subtext"
          data-design-text-token="body-sm"
          className="font-body text-body-sm text-on-surface-variant tabular-nums"
        >
          {completedTasksCount} of {totalTasksCount} tasks done
        </span>
      </article>
      )}

      {/* Quick Capture + Quick Note */}
      {showNotes && (
      <article
        data-component-id="card-action"
        data-component-type="card"
        data-component-variant="action"
        className="flex-1 rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col justify-between gap-gutter-md"
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-gutter-sm">
              <span
                className="material-symbols-outlined text-lg text-warning"
                aria-hidden="true"
              >
                bolt
              </span>
              <h3
                data-design-text-token="title-lg"
                className="font-headline text-title-lg text-on-surface"
              >
                Quick Capture
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-md bg-surface-container-low p-1 border border-outline-variant">
            {(['Task', 'Note', 'Project'] as const).map((tab) => {
              const isSelected = activeCaptureTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  data-capture={tab}
                  onClick={() => onChangeCaptureTab(tab)}
                  className={`capture-tab flex-1 rounded py-1 text-center transition-colors duration-state-change ${
                    isSelected
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span
                    data-design-text-token="label-sm"
                    className="font-label text-label-sm"
                  >
                    {tab}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-gutter-sm">
            <input
              ref={captureInputRef}
              id="quick-capture-input"
              type="text"
              value={captureText}
              onChange={(e) => setCaptureText(e.target.value)}
              placeholder={`Capture a ${activeCaptureTab.toLowerCase()}...`}
              className="w-full min-w-0 rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <button
              id="quick-capture-add"
              data-component-id="button-primary"
              data-component-type="button"
              data-component-variant="primary"
              type="submit"
              className="inline-flex shrink-0 items-center justify-center rounded bg-primary px-3.5 py-2 text-on-primary shadow-sm shadow-primary/30 hover:bg-primary/90"
            >
              <span
                data-design-text-token="label-lg"
                className="font-label text-label-lg"
              >
                Add
              </span>
            </button>
          </div>
        </form>

        <div
          id="quick-notes-list"
          className="border-t border-outline-variant pt-gutter-md flex flex-col gap-1"
        >
          <div className="flex items-center justify-between">
            <span
              data-design-text-token="label-sm"
              className="font-label text-label-sm text-warning"
            >
              Quick Note
            </span>
            <span
              data-design-text-token="mono-sm"
              className="font-mono text-mono-sm text-on-surface-variant tabular-nums"
            >
              {quickNote ? quickNote.timeAgo : 'Empty'}
            </span>
          </div>
          <p
            data-design-text-token="body-sm"
            className="font-body text-body-sm text-on-surface-variant truncate"
          >
            {quickNote
              ? quickNote.text
              : 'No notes yet — capture one above or press Ctrl+Q.'}
          </p>
        </div>
      </article>
      )}
    </div>
  );
}
