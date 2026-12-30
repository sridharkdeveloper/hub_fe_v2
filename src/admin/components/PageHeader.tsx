import { ReactNode } from 'react';

interface PageHeaderProps {
  icon: string;
  title: string;
  subtitle: ReactNode;
  children?: ReactNode;
}

/** Same banner as the employee app: tinted panel, gradient icon tile, actions on the right. */
export function PageHeader({ icon, title, subtitle, children }: PageHeaderProps) {
  return (
    <header className="page-header-panel relative shrink-0 overflow-hidden rounded-[0.875rem] sm:rounded-[1rem] border border-line shadow-[var(--token-shadow-card)] px-3.5 py-3 sm:px-4 sm:py-3.5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5 sm:gap-3 min-w-0">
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
          <h1 className="font-display text-[1.1875rem] sm:text-[1.375rem] leading-[1.2] font-extrabold tracking-[-0.02em] text-ink text-balance">
            {title}
          </h1>
          <p className="font-body text-[0.8125rem] sm:text-[0.875rem] leading-[1.35] sm:leading-[1.4] text-ink-muted text-pretty">
            {subtitle}
          </p>
        </div>
      </div>
      {children && (
        <div className="page-header-actions relative z-10 flex flex-wrap items-center gap-2 shrink-0 [&>.relative]:w-full sm:[&>.relative]:w-auto [&>button]:flex-1 sm:[&>button]:flex-none">
          {children}
        </div>
      )}
    </header>
  );
}
