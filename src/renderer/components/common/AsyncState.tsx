interface LoadingSkeletonProps {
  rows?: number;
  label?: string;
}

export function LoadingSkeleton({
  rows = 4,
  label = 'Loading local workspace data...',
}: LoadingSkeletonProps) {
  return (
    <div
      role="status"
      aria-label={label}
      className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-3"
    >
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="flex items-center justify-between gap-4 rounded-md border border-outline-variant/60 bg-surface-container-low px-4 py-3"
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="skeleton-bar h-4 w-4 rounded-full bg-surface-container-highest shrink-0" />
            <div className="skeleton-bar h-3.5 rounded bg-surface-container-highest flex-1 max-w-md" />
          </div>
          <div className="skeleton-bar h-5 w-16 rounded-full bg-surface-container-highest shrink-0" />
        </div>
      ))}
    </div>
  );
}

interface ErrorBannerProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorBanner({ message, onRetry }: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-error/40 bg-error/15 p-gutter-lg flex items-center justify-between gap-3 text-error"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="material-symbols-outlined text-lg shrink-0" aria-hidden="true">
          error
        </span>
        <span className="font-body text-body-sm">{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="twh-btn twh-btn-danger h-8 px-3 shrink-0"
        >
          Retry
        </button>
      )}
    </div>
  );
}

interface EmptyStateProps {
  icon: string;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="rounded-lg border border-outline-variant bg-surface-container p-10 flex flex-col items-center justify-center text-center gap-3">
      <span
        className="material-symbols-outlined text-4xl text-secondary"
        aria-hidden="true"
      >
        {icon}
      </span>
      <h3 className="font-headline text-title-lg text-on-surface">{title}</h3>
      <p className="font-body text-body-sm text-on-surface-variant max-w-md">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="twh-btn twh-btn-primary mt-1"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            add
          </span>
          <span>{actionLabel}</span>
        </button>
      )}
    </div>
  );
}
