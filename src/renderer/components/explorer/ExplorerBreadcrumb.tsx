import type { ExplorerLocation } from '../../../shared/explorer';

export interface BreadcrumbSegment {
  label: string;
  location: ExplorerLocation;
  icon: string;
}

interface ExplorerBreadcrumbProps {
  segments: readonly BreadcrumbSegment[];
  canGoBack: boolean;
  canGoForward: boolean;
  canGoUp: boolean;
  loading?: boolean;
  onBack: () => void;
  onForward: () => void;
  onUp: () => void;
  onRefresh: () => void;
  onNavigateLocation: (location: ExplorerLocation) => void;
}

export function ExplorerBreadcrumb({
  segments,
  canGoBack,
  canGoForward,
  canGoUp,
  loading = false,
  onBack,
  onForward,
  onUp,
  onRefresh,
  onNavigateLocation,
}: ExplorerBreadcrumbProps) {
  return (
    <div className="flex items-center gap-2 min-w-0 flex-1">
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onBack}
          disabled={!canGoBack}
          aria-label="Back"
          data-tooltip="Back (Alt+Left)"
          className="twh-btn-icon h-8 w-8"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            arrow_back
          </span>
        </button>
        <button
          type="button"
          onClick={onForward}
          disabled={!canGoForward}
          aria-label="Forward"
          data-tooltip="Forward (Alt+Right)"
          className="twh-btn-icon h-8 w-8"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            arrow_forward
          </span>
        </button>
        <button
          type="button"
          onClick={onUp}
          disabled={!canGoUp}
          aria-label="Up one level"
          data-tooltip="Up (Alt+Up)"
          className="twh-btn-icon h-8 w-8"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            arrow_upward
          </span>
        </button>
      </div>

      <nav
        aria-label="Explorer Breadcrumb"
        className="flex items-center gap-1 min-w-0 flex-1 h-8 rounded-md border border-outline-variant bg-surface-container-low px-2.5 overflow-x-auto"
      >
        {segments.map((segment, index) => {
          const isLast = index === segments.length - 1;
          return (
            <div
              key={`${segment.location}-${index}`}
              className="flex items-center gap-1 shrink-0"
            >
              {index > 0 && (
                <span
                  className="material-symbols-outlined text-sm text-on-surface-variant"
                  aria-hidden="true"
                >
                  chevron_right
                </span>
              )}
              <button
                type="button"
                onClick={() => onNavigateLocation(segment.location)}
                className={`inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 font-body text-body-sm transition-colors duration-state-change ${
                  isLast
                    ? 'font-semibold text-on-surface bg-surface-container-high'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-sm ${
                    isLast ? 'text-secondary' : 'text-on-surface-variant'
                  }`}
                  aria-hidden="true"
                >
                  {segment.icon}
                </span>
                <span className="truncate max-w-[180px]">{segment.label}</span>
              </button>
            </div>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={onRefresh}
        aria-label="Refresh Explorer"
        data-tooltip="Refresh"
        className="twh-btn-icon h-8 w-8 shrink-0"
      >
        <span
          className={`material-symbols-outlined text-base ${
            loading ? 'animate-spin text-tertiary' : ''
          }`}
          aria-hidden="true"
        >
          refresh
        </span>
      </button>
    </div>
  );
}
