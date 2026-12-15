export interface ToastItem {
  id: string;
  message: string;
  tone?: 'success' | 'info' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastStackProps {
  toasts: readonly ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      id="toast-container"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2"
    >
      {toasts.map((toast) => {
        const icon =
          toast.tone === 'error'
            ? 'error'
            : toast.tone === 'info'
            ? 'info'
            : 'check_circle';
        const color =
          toast.tone === 'error'
            ? 'text-error border-error/40'
            : toast.tone === 'info'
            ? 'text-tertiary border-tertiary/40'
            : 'text-success border-success/40';

        return (
          <div
            key={toast.id}
            className={`animate-toast-enter flex items-center gap-2.5 rounded-lg border bg-surface-container px-3.5 py-2.5 shadow-xl shadow-primary/15 ${color}`}
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              {icon}
            </span>
            <span className="font-body text-body-sm text-on-surface">
              {toast.message}
            </span>
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={() => {
                  toast.onAction?.();
                  onDismiss(toast.id);
                }}
                className="ml-1 rounded border border-outline bg-surface-container-high px-2 py-0.5 font-label text-label-sm text-secondary hover:text-on-surface"
              >
                {toast.actionLabel}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
