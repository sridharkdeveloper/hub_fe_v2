import type { FormHTMLAttributes, ReactNode } from 'react';

interface ResponsiveFormProps extends FormHTMLAttributes<HTMLFormElement> {
  columns?: 1 | 2;
  children: ReactNode;
}

/**
 * Shared ResponsiveForm:
 * - Single column on mobile & tablet
 * - Supports 1 or 2 columns on desktop (1024px+)
 */
export function ResponsiveForm({
  columns = 1,
  className = '',
  children,
  ...props
}: ResponsiveFormProps) {
  const layoutClasses =
    columns === 2
      ? 'grid grid-cols-1 lg:grid-cols-[repeat(2,minmax(0,1fr))] gap-4 lg:gap-[clamp(0.75rem,1.4vh,1rem)] min-w-0'
      : 'desktop-auth-form flex flex-col gap-4 sm:gap-0 min-w-0';

  return (
    <form className={`${layoutClasses} ${className}`.trim()} {...props}>
      {children}
    </form>
  );
}
