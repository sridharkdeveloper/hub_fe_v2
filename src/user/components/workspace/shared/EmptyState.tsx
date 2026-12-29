import { Button } from '../../ui/Button';

interface EmptyStateProps {
  icon: string;
  accentColor?: string;
  title: string;
  description: string;
  actionLabel?: string;
  actionIcon?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  secondaryActionIcon?: string;
  onSecondaryAction?: () => void;
}

export function EmptyState({
  icon,
  accentColor = 'var(--tone-teal)',
  title,
  description,
  actionLabel,
  actionIcon,
  onAction,
  secondaryActionLabel,
  secondaryActionIcon,
  onSecondaryAction,
}: EmptyStateProps) {
  return (
    <div className="rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-card)] p-8 sm:p-12 text-center flex flex-col items-center gap-3">
      <span
        aria-hidden="true"
        className="w-14 h-14 rounded-[1rem] border inline-flex items-center justify-center mb-1"
        style={{
          backgroundColor: `color-mix(in srgb, ${accentColor} 16%, transparent)`,
          borderColor: `color-mix(in srgb, ${accentColor} 34%, transparent)`,
          color: accentColor,
        }}
      >
        <span className="material-symbols-outlined text-[1.75rem]">{icon}</span>
      </span>

      <h2 className="font-headline text-[1.125rem] leading-[1.3] font-bold text-[var(--text)]">
        {title}
      </h2>

      <p className="font-body text-[0.9375rem] leading-[1.5] text-[var(--text-muted)] max-w-md text-pretty">
        {description}
      </p>

      {(actionLabel && onAction) || (secondaryActionLabel && onSecondaryAction) ? (
        <div className="mt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          {actionLabel && onAction && (
            <Button
              onClick={onAction}
              className="!h-11 !min-h-[2.75rem] px-5 rounded-[0.75rem] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on)] font-semibold shadow-[var(--shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone-teal)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)]"
            >
              {actionIcon && (
                <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem]">
                  {actionIcon}
                </span>
              )}
              <span>{actionLabel}</span>
            </Button>
          )}

          {secondaryActionLabel && onSecondaryAction && (
            <Button
              variant="outline"
              onClick={onSecondaryAction}
              className="!h-11 !min-h-[2.75rem] px-5 rounded-[0.75rem] bg-[var(--surface)] text-[var(--text)] border-[var(--border)] shadow-[var(--shadow-card)] hover:bg-[var(--surface-hover)] hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone-teal)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)]"
            >
              {secondaryActionIcon && (
                <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem] text-[var(--text-muted)]">
                  {secondaryActionIcon}
                </span>
              )}
              <span>{secondaryActionLabel}</span>
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}
