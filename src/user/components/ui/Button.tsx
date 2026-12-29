import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'outline' | 'danger' | 'ghost' | 'link';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  fullWidth?: boolean;
  children: ReactNode;
}

export function Button({
  variant = 'primary',
  fullWidth = false,
  className = '',
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  const widthClass =
    variant === 'link'
      ? ''
      : fullWidth
        ? 'w-full'
        : 'w-full sm:w-auto';

  const variantClasses: Record<ButtonVariant, string> = {
    primary:
      'min-h-[2.75rem] sm:min-h-[3.25rem] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[0.5rem] sm:rounded-[0.75rem] bg-cyan-primary text-cyan-on-primary font-body text-[1rem] font-semibold shadow-sm transition-[transform,background-color,box-shadow] duration-button-lift ease-[var(--ease-button-lift)] hover:bg-cyan-primary-hover hover:-translate-y-px hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cyan-primary/25 active:translate-y-0 active:scale-[0.99] disabled:bg-light-surface-container-high disabled:text-light-on-surface-variant disabled:shadow-none disabled:pointer-events-none whitespace-nowrap shrink-0',
    outline:
      'min-h-[2.75rem] sm:min-h-[3rem] lg:min-h-[2.75rem] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[0.5rem] sm:rounded-[0.75rem] border border-light-outline-variant bg-light-surface text-light-on-surface font-body text-[1rem] font-medium sm:font-semibold transition-colors duration-state-change hover:bg-light-surface-container-low sm:hover:border-light-outline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cyan-primary/20 active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap shrink-0',
    danger:
      'min-h-[2.75rem] sm:min-h-[3rem] lg:min-h-[2.75rem] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-[0.5rem] sm:rounded-[0.75rem] border border-light-error/40 bg-light-surface text-light-error font-body text-[1rem] font-medium sm:font-semibold transition-colors duration-state-change hover:bg-light-error/10 hover:border-light-error focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-light-error/20 active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap shrink-0',
    ghost:
      'min-h-[2.75rem] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-[0.5rem] sm:rounded-[0.75rem] text-light-on-surface-variant font-body text-[1rem] font-medium transition-colors duration-state-change hover:bg-light-surface-container-low hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-primary/30 disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap shrink-0',
    link:
      'min-h-[2.75rem] sm:min-h-[2.25rem] inline-flex items-center font-body text-[1rem] sm:text-[0.9375rem] font-semibold text-cyan-link hover:text-cyan-link-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-primary/30 disabled:opacity-50 disabled:pointer-events-none rounded-sm whitespace-nowrap shrink-0',
  };

  const variantHookClass =
    variant === 'primary'
      ? 'auth-primary-btn'
      : variant === 'link'
        ? 'auth-link-btn'
        : '';

  return (
    <button
      type={type}
      className={`${widthClass} ${variantHookClass} ${variantClasses[variant]} ${className}`.trim()}
      {...props}
    >
      {variant === 'link' ? (
        <span className="link-slide-underline">{children}</span>
      ) : (
        children
      )}
    </button>
  );
}
