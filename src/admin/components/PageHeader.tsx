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
    <header className="page-header-panel relative shrink-0 overflow-hidden rounded-[1.125rem] sm:rounded-[1.25rem] border border-line shadow-[var(--token-shadow-card)] p-4 sm:p-6 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3.5 sm:gap-4 min-w-0">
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
          <h1 className="font-display text-[1.375rem] sm:text-[1.75rem] leading-[1.2] font-extrabold tracking-[-0.02em] text-ink text-balance">
            {title}
          </h1>
          <p className="font-body text-[0.84375rem] sm:text-[0.9375rem] leading-[1.4] sm:leading-[1.45] text-ink-muted text-pretty">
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
