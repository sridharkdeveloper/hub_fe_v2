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
    <section className="page-header-panel relative overflow-hidden rounded-[1.125rem] sm:rounded-[1.25rem] border border-[var(--border)] shadow-[var(--shadow-card)] p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5 sm:gap-4 min-w-0">
      {/* Decorative dot pattern strictly on the right, never behind text */}
      <div
        aria-hidden="true"
        className="page-header-dots hidden sm:block pointer-events-none absolute inset-y-0 right-0 w-[32%] max-w-[20rem]"
      />

      <div className="relative z-10 flex items-start sm:items-center gap-3 sm:gap-4 min-w-0 max-w-2xl">
        <span
          aria-hidden="true"
          className="page-header-icon-tile w-11 h-11 sm:w-12 sm:h-12 rounded-[0.875rem] inline-flex items-center justify-center shrink-0"
        >
          <span className="material-symbols-outlined text-[1.375rem] sm:text-[1.5rem]">{icon}</span>
        </span>

        <div className="flex flex-col gap-0.5 sm:gap-1 min-w-0">
          <h1 className="font-display text-[1.375rem] sm:text-[1.75rem] leading-[1.2] font-extrabold tracking-[-0.02em] text-[var(--text)] text-balance">
            {title}
          </h1>
          <p className="font-body text-[0.84375rem] sm:text-[0.9375rem] leading-[1.4] sm:leading-[1.45] text-[var(--text-muted)] text-pretty">
            {subtitle}
          </p>
        </div>
      </div>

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
                ? '!h-11 !min-h-[2.75rem] px-3 sm:px-4 rounded-[0.75rem] text-[0.875rem] sm:text-[0.9375rem] whitespace-nowrap bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on)] font-semibold shadow-[var(--shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)]'
                : '!h-11 !min-h-[2.75rem] px-3 sm:px-4 rounded-[0.75rem] text-[0.875rem] sm:text-[0.9375rem] whitespace-nowrap bg-[var(--surface)] text-[var(--text)] border-[var(--border)] shadow-[var(--shadow-card)] hover:bg-[var(--surface-hover)] hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)]'
            }
          >
            <span
              aria-hidden="true"
              className={`material-symbols-outlined text-[1.0625rem] sm:text-[1.125rem] shrink-0 ${
                action.variant === 'outline' ? 'text-[var(--text-muted)]' : ''
              }`}
            >
              {action.icon}
            </span>
            <span className="truncate">{action.label}</span>
          </Button>
        ))}
      </div>
    </section>
  );
}
