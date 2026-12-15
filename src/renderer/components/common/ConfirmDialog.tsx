import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelBtnRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onCancel, open]);

  if (!open) return null;

  const isDanger = variant === 'danger';

  return createPortal(
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-surface/80 backdrop-blur-sm p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) {
          onCancel();
        }
      }}
    >
      <div
        className={`animate-modal-enter w-full max-w-sm rounded-lg border border-outline bg-surface-container p-gutter-xl shadow-2xl flex flex-col gap-gutter-md ${
          isDanger ? 'shadow-error/10' : 'shadow-primary/20'
        }`}
      >
        <div
          className={`flex items-center gap-2 ${
            isDanger ? 'text-error' : 'text-secondary'
          }`}
        >
          <span className="material-symbols-outlined text-xl" aria-hidden="true">
            {isDanger ? 'warning' : 'help'}
          </span>
          <h3 id={titleId} className="font-headline text-title-lg text-on-surface">
            {title}
          </h3>
        </div>

        <p className="font-body text-body-sm text-on-surface-variant leading-relaxed">
          {message}
        </p>

        <div className="flex items-center justify-end gap-gutter-sm pt-2">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="twh-btn twh-btn-secondary"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`twh-btn ${
              isDanger ? 'twh-btn-danger' : 'twh-btn-primary'
            }`}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
