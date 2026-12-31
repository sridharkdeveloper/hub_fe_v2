import { useEffect } from 'react';

interface ConfirmDialogModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  zIndexClass?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialogModal({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  zIndexClass = 'z-[55]',
  onConfirm,
  onCancel,
}: ConfirmDialogModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirmDialogTitle"
      className={`fixed inset-0 ${zIndexClass} bg-backdrop backdrop-blur-sm flex items-center justify-center p-4`}
      onClick={onCancel}
    >
      <div
        className="pm-modal-surface rounded-xl w-full max-w-md p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-breached-bg border border-breached-border text-breached-ink flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-headline-md">warning</span>
          </div>
          <div className="space-y-1 min-w-0">
            <h2 id="confirmDialogTitle" className="font-headline text-headline-md text-ink">
              {title}
            </h2>
            <p className="font-body text-body-md text-ink-muted">{message}</p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-md transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 rounded-lg bg-danger-solid hover:bg-danger-solid-hover text-danger-on font-label text-label-md font-semibold transition-colors"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ErrorDialogModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  onClose: () => void;
}

export function ErrorDialogModal({
  isOpen,
  title,
  message,
  onClose,
}: ErrorDialogModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="errorDialogTitle"
      className="fixed inset-0 z-[60] bg-backdrop backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="pm-modal-surface rounded-xl border-breached-border w-full max-w-md p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-breached-bg border border-breached-border text-breached-ink flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-headline-md">error</span>
          </div>
          <div className="space-y-1 min-w-0">
            <h2 id="errorDialogTitle" className="font-headline text-headline-md text-ink">
              {title}
            </h2>
            <p className="font-body text-body-md text-ink-muted">{message}</p>
          </div>
        </div>

        <div className="flex items-center justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-md font-semibold transition-colors"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
