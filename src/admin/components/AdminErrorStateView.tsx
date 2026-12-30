import { clearInMemorySession } from '../../user/api/authApi';
import type { ScreenErrorInfo } from '../../user/components/workspace/workspaceUtils';

interface AdminErrorStateViewProps {
  error: ScreenErrorInfo;
  onRetry?: () => void;
  onBack?: () => void;
  backLabel?: string;
}

export function handleAdminSessionReauth(): void {
  clearInMemorySession();
  try {
    window.localStorage.removeItem('ai-hub-role-session-v1');
  } catch {
    // Ignore storage errors
  }
  window.location.assign('/login');
}

export function AdminErrorStateView({
  error,
  onRetry,
  onBack,
  backLabel = 'Go back',
}: AdminErrorStateViewProps) {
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
      className="rounded-[0.75rem] bg-surface border border-breached-border p-6 sm:p-8 flex flex-col items-start gap-4 shadow-[var(--token-shadow-card)]"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={`w-10 h-10 rounded-[0.625rem] inline-flex items-center justify-center shrink-0 ${
            is403 || is401
              ? 'bg-breached-bg text-breached-ink border border-breached-border'
              : 'bg-surface-subtle text-breached-ink border border-line'
          }`}
        >
          <span className="material-symbols-outlined text-[1.25rem]">{icon}</span>
        </span>
        <div className="flex flex-col gap-1 min-w-0">
          <h2 className="font-headline text-[1.0625rem] font-bold text-ink">{heading}</h2>
          <p className="font-body text-[0.875rem] text-ink-muted text-pretty break-words">
            {error.message}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
        {is401 ? (
          <button
            type="button"
            onClick={handleAdminSessionReauth}
            className="!h-11 !min-h-[2.75rem] !min-w-0 px-4 rounded-[0.75rem] bg-brand hover:bg-brand-hover text-brand-on text-[0.9375rem] font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            Log in again
          </button>
        ) : (
          onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="!h-11 !min-h-[2.75rem] !min-w-0 px-4 rounded-[0.75rem] bg-brand hover:bg-brand-hover text-brand-on text-[0.9375rem] font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              Try again
            </button>
          )
        )}
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="!h-11 !min-h-[2.75rem] !min-w-0 px-4 rounded-[0.75rem] border border-line bg-surface hover:bg-surface-hover text-ink text-[0.9375rem] font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            {backLabel}
          </button>
        )}
      </div>
    </section>
  );
}
