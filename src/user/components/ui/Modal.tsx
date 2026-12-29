import { useEffect, type ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  wide?: boolean;
  children: ReactNode;
}

/**
 * Shared Modal / Dialog:
 * - Mobile (0-639px): full-screen (100dvh) sheet
 * - Tablet & Desktop (640px+): centered overlay dialog with max-width
 */
export function Modal({ open, onClose, title, wide = false, children }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-heading"
      className="app-modal-backdrop fixed inset-0 z-50 w-full h-[100dvh] bg-light-surface overflow-y-auto p-4 sm:p-6 lg:p-[clamp(1rem,2.5vh,2rem)] sm:flex sm:items-center sm:justify-center lg:flex-col lg:items-stretch lg:justify-start sm:bg-ash-night/50 sm:backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={`w-full min-h-full sm:min-h-0 ${
          wide ? 'sm:max-w-[56rem]' : 'sm:max-w-[var(--container-modal-max)]'
        } sm:max-h-[90dvh] sm:overflow-y-auto lg:max-h-none lg:overflow-visible lg:mx-auto lg:my-auto bg-light-surface sm:rounded-md sm:border sm:border-light-outline-variant/70 sm:shadow-xl sm:p-6 lg:p-[clamp(1.25rem,2.4vh,1.75rem)] flex flex-col gap-5 min-w-0`}
      >
        <header className="flex items-center justify-between gap-3 pb-2 border-b border-light-outline-variant/50 sm:border-b-0 sm:pb-0">
          <h2 id="modal-heading" className="font-headline text-headline-md text-light-on-surface">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-[2.75rem] min-h-[2.75rem] inline-flex items-center justify-center rounded-[0.5rem] border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low shrink-0"
          >
            <span className="material-symbols-outlined text-[1.25rem]">close</span>
          </button>
        </header>

        {children}
      </div>
    </div>
  );
}
