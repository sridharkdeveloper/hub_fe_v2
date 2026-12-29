import { Button } from '../ui/Button';
import { handleSessionReauth, type ScreenErrorInfo } from './workspaceUtils';

interface LoadingStateViewProps {
  label?: string;
  rows?: number;
}

export function LoadingStateView({ label = 'Loading workspace...', rows = 3 }: LoadingStateViewProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="flex flex-col gap-4"
    >
      <div className="rounded-[0.75rem] bg-light-surface border border-light-outline-variant/60 p-5 animate-pulse flex flex-col gap-3">
        <div className="h-5 w-48 bg-light-surface-container rounded" />
        <div className="h-4 w-80 max-w-full bg-light-surface-container-low rounded" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: rows }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-[0.75rem] bg-light-surface border border-light-outline-variant/60 p-4 animate-pulse flex flex-col gap-3"
          >
            <div className="h-3.5 w-28 bg-light-surface-container rounded" />
            <div className="h-5 w-3/4 bg-light-surface-container rounded" />
            <div className="h-4 w-full bg-light-surface-container-low rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}

interface EmptyStateViewProps {
  icon?: string;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyStateView({
  icon = 'inbox',
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateViewProps) {
  return (
    <div className="rounded-[0.75rem] bg-light-surface border border-light-outline-variant/70 p-6 sm:p-10 text-center flex flex-col items-center gap-3">
      <span
        aria-hidden="true"
        className="w-11 h-11 rounded-[0.75rem] bg-light-surface-container-low border border-light-outline-variant/50 inline-flex items-center justify-center text-light-on-surface-variant"
      >
        <span className="material-symbols-outlined text-[1.375rem]">{icon}</span>
      </span>
      <p className="font-headline text-title-md text-light-on-surface">{title}</p>
      <p className="text-body-md text-light-on-surface-variant max-w-md text-pretty">
        {description}
      </p>
      {actionLabel && onAction && (
        <Button onClick={onAction} className="mt-1">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

interface ErrorStateViewProps {
  error: ScreenErrorInfo;
  onRetry?: () => void;
  onBack?: () => void;
  backLabel?: string;
}

export function ErrorStateView({
  error,
  onRetry,
  onBack,
  backLabel = 'Go back',
}: ErrorStateViewProps) {
  const is401 = error.kind === 'unauthorized';
  const is403 = error.kind === 'forbidden';

  const icon = is401 ? 'lock_clock' : is403 ? 'gpp_maybe' : 'error_outline';
  const heading = is401
    ? 'Session expired (401)'
    : is403
      ? 'Access restricted (403)'
      : 'Unable to load screen';

  return (
    <section
      role="alert"
      className="rounded-[0.75rem] bg-light-surface border border-light-error/35 p-6 sm:p-8 flex flex-col items-start gap-4"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={`w-10 h-10 rounded-[0.625rem] inline-flex items-center justify-center shrink-0 ${
            is403 || is401
              ? 'bg-light-error-container/50 text-light-error'
              : 'bg-light-surface-container-low text-light-error'
          }`}
        >
          <span className="material-symbols-outlined text-[1.25rem]">{icon}</span>
        </span>
        <div className="flex flex-col gap-1 min-w-0">
          <h2 className="font-headline text-title-md text-light-on-surface">{heading}</h2>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
            {error.message}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
        {is401 ? (
          <Button onClick={handleSessionReauth}>Log in again</Button>
        ) : (
          onRetry && <Button onClick={onRetry}>Try again</Button>
        )}
        {onBack && (
          <Button variant="outline" onClick={onBack}>
            {backLabel}
          </Button>
        )}
      </div>
    </section>
  );
}
