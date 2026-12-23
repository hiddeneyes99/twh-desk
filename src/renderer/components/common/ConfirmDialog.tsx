import { createPortal } from 'react-dom';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  if (!open) return null;

  return createPortal(
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      className="fixed inset-0 z-[95] overflow-y-auto flex bg-surface/80 backdrop-blur-sm p-3 sm:p-4"
    >
      <div className="animate-modal-enter m-auto w-full max-w-sm max-h-[calc(100vh-2rem)] overflow-y-auto rounded-lg border border-outline bg-surface-container p-gutter-xl shadow-2xl shadow-error/10 flex flex-col gap-gutter-md">
        <div className="flex items-center gap-2 text-error">
          <span className="material-symbols-outlined text-xl" aria-hidden="true">
            warning
          </span>
          <h3
            id="confirm-title"
            data-design-text-token="title-lg"
            className="font-headline text-title-lg text-on-surface"
          >
            {title}
          </h3>
        </div>
        <p
          id="confirm-message"
          data-design-text-token="body-sm"
          className="font-body text-body-sm text-on-surface-variant"
        >
          {message}
        </p>
        <div className="flex items-center justify-end gap-gutter-sm pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="twh-btn twh-btn-secondary"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="twh-btn twh-btn-danger"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
