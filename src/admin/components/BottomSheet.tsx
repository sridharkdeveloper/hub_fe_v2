import React, { useEffect } from 'react';

interface BottomSheetProps {
  isOpen: boolean;
  titleId: string;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  children: React.ReactNode;
  footer: React.ReactNode;
  disableEscape?: boolean;
  noValidate?: boolean;
}

export function BottomSheet({
  isOpen,
  titleId,
  title,
  subtitle,
  maxWidthClass = 'lg:max-w-lg',
  onClose,
  onSubmit,
  children,
  footer,
  disableEscape = false,
  noValidate = false,
}: BottomSheetProps) {
  useEffect(() => {
    if (!isOpen || disableEscape) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, disableEscape, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 bg-backdrop backdrop-blur-sm flex items-end lg:items-center justify-center p-0 lg:p-4"
      onClick={onClose}
    >
      <div
        className={`pm-modal-surface rounded-t-2xl lg:rounded-xl w-full ${maxWidthClass} flex flex-col max-lg:h-[100dvh] max-lg:max-h-[100dvh] max-lg:border-x-0 max-lg:border-b-0 max-lg:animate-sheet-up lg:block lg:p-6 lg:space-y-5 lg:max-h-[90vh] lg:overflow-y-auto`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky mobile header / standard desktop header */}
        <div className="shrink-0 sticky top-0 z-10 bg-surface flex items-center justify-between gap-3 px-4 py-3.5 pt-[calc(0.875rem+env(safe-area-inset-top))] border-b border-line lg:static lg:p-0 lg:pt-0 lg:border-b-0">
          <div className="min-w-0">
            <h2 id={titleId} className="font-headline text-headline-md text-ink truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="font-body text-body-sm text-ink-muted truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-11 h-11 lg:w-auto lg:h-auto lg:p-1.5 rounded-lg flex items-center justify-center text-ink-muted hover:bg-surface-subtle hover:text-ink transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-headline-md">close</span>
          </button>
        </div>

        <form
          onSubmit={onSubmit}
          noValidate={noValidate}
          className="flex-1 min-h-0 flex flex-col lg:block lg:space-y-4"
        >
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 lg:overflow-visible lg:p-0">
            {children}
          </div>

          <div className="shrink-0 sticky bottom-0 z-10 bg-surface px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] border-t border-line flex items-center justify-end gap-3 lg:static lg:p-0 lg:pb-0 lg:border-t-0 lg:pt-2">
            {footer}
          </div>
        </form>
      </div>
    </div>
  );
}
