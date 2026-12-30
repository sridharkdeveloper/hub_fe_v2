import { Button } from '../../ui/Button';

export interface PageHeaderAction {
  label: string;
  icon: string;
  onClick: () => void;
  variant: 'primary' | 'outline';
}

interface PageHeaderProps {
  icon: string;
  title: string;
  subtitle: string;
  actions: readonly PageHeaderAction[];
}

export function PageHeader({ icon, title, subtitle, actions }: PageHeaderProps) {
  const isMultiAction = actions.length > 1;

  return (
    <section className="page-header-panel relative overflow-hidden rounded-[0.875rem] sm:rounded-[1rem] border border-[var(--border)] shadow-[var(--shadow-card)] px-3.5 py-3 sm:px-4 sm:py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 min-w-0">
      {/* Decorative dot pattern strictly on the right, never behind text */}
      <div
        aria-hidden="true"
        className="page-header-dots hidden sm:block pointer-events-none absolute inset-y-0 right-0 w-[30%] max-w-[18rem]"
      />

      <div className="relative z-10 flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0 max-w-2xl">
        <span
          aria-hidden="true"
          className="page-header-icon-tile w-9 h-9 sm:w-10 sm:h-10 rounded-[0.6875rem] inline-flex items-center justify-center shrink-0"
        >
          <span className="material-symbols-outlined text-[1.1875rem] sm:text-[1.25rem]">{icon}</span>
        </span>

        <div className="flex flex-col gap-0.5 min-w-0">
          <h1 className="font-display text-[1.1875rem] sm:text-[1.375rem] leading-[1.2] font-extrabold tracking-[-0.02em] text-[var(--text)] text-balance">
            {title}
          </h1>
          <p className="font-body text-[0.8125rem] sm:text-[0.875rem] leading-[1.35] sm:leading-[1.4] text-[var(--text-muted)] text-pretty">
            {subtitle}
          </p>
        </div>
      </div>

      {actions.length > 0 && (
        <div
          className={`relative z-10 gap-2 shrink-0 ${
            isMultiAction
              ? 'grid grid-cols-2 sm:flex sm:flex-row sm:items-center'
              : 'flex flex-col sm:flex-row items-stretch sm:items-center'
          }`}
        >
          {actions.map((action) => (
            <Button
              key={action.label}
              variant={action.variant}
              onClick={action.onClick}
              className={
                action.variant === 'primary'
                  ? '!h-10 !min-h-[2.5rem] px-3 sm:px-3.5 rounded-[0.625rem] text-[0.8125rem] sm:text-[0.875rem] whitespace-nowrap bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on)] font-semibold shadow-[var(--shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)]'
                  : '!h-10 !min-h-[2.5rem] px-3 sm:px-3.5 rounded-[0.625rem] text-[0.8125rem] sm:text-[0.875rem] whitespace-nowrap bg-[var(--surface)] text-[var(--text)] border-[var(--border)] shadow-[var(--shadow-card)] hover:bg-[var(--surface-hover)] hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)]'
              }
            >
              <span
                aria-hidden="true"
                className={`material-symbols-outlined text-[1rem] sm:text-[1.0625rem] shrink-0 ${
                  action.variant === 'outline' ? 'text-[var(--text-muted)]' : ''
                }`}
              >
                {action.icon}
              </span>
              <span className="truncate">{action.label}</span>
            </Button>
          ))}
        </div>
      )}
    </section>
  );
}
