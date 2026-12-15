import { useEffect } from 'react';

export type ToastVariant = 'success' | 'info' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  message: string;
  variant?: ToastVariant;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

interface ToastStackProps {
  toasts: readonly ToastItem[];
  onDismiss: (id: string) => void;
}

const VARIANT_META: Record<
  ToastVariant,
  { icon: string; borderClass: string; iconClass: string }
> = {
  success: {
    icon: 'check_circle',
    borderClass: 'border-success/40',
    iconClass: 'text-success',
  },
  info: {
    icon: 'info',
    borderClass: 'border-tertiary/40',
    iconClass: 'text-tertiary',
  },
  warning: {
    icon: 'warning',
    borderClass: 'border-warning/40',
    iconClass: 'text-warning',
  },
  error: {
    icon: 'error',
    borderClass: 'border-error/40',
    iconClass: 'text-error',
  },
};

function ToastRow({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const variant = toast.variant ?? 'info';
  const meta = VARIANT_META[variant];
  const duration = toast.durationMs ?? 4500;

  useEffect(() => {
    if (duration <= 0) return;
    const timer = window.setTimeout(() => {
      onDismiss(toast.id);
    }, duration);
    return () => window.clearTimeout(timer);
  }, [duration, onDismiss, toast.id]);

  return (
    <div
      role="status"
      className={`animate-toast-enter flex items-center gap-3 rounded-lg border bg-surface-container px-4 py-3 shadow-xl ${meta.borderClass}`}
    >
      <span
        className={`material-symbols-outlined text-lg shrink-0 ${meta.iconClass}`}
        style={
          variant === 'success'
            ? { fontVariationSettings: "'FILL' 1" }
            : undefined
        }
        aria-hidden="true"
      >
        {meta.icon}
      </span>

      <span className="font-body text-body-sm text-on-surface flex-1">
        {toast.message}
      </span>

      {toast.actionLabel && toast.onAction && (
        <button
          type="button"
          onClick={() => {
            toast.onAction?.();
            onDismiss(toast.id);
          }}
          className="twh-btn twh-btn-secondary h-7 px-2.5 text-label-sm text-secondary"
        >
          {toast.actionLabel}
        </button>
      )}

      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss notification"
        className="inline-flex h-6 w-6 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
      >
        <span className="material-symbols-outlined text-sm" aria-hidden="true">
          close
        </span>
      </button>
    </div>
  );
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-[90] flex flex-col gap-2 max-w-md"
    >
      {toasts.map((toast) => (
        <ToastRow key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
