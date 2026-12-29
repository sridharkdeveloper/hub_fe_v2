import { Button } from './ui/Button';

interface RegistrationSuccessStepProps {
  onGoToLogin: () => void;
}

export function RegistrationSuccessStep({ onGoToLogin }: RegistrationSuccessStepProps) {
  return (
    <div id="success-view" className="desktop-auth-step auth-success-view flex flex-col gap-0 items-center text-center min-w-0">
      <header className="flex flex-col gap-0 items-center text-center w-full">
        <div className="flex flex-col items-center gap-0">
          <div className="auth-success-icon success-badge-enter relative flex items-center justify-center w-24 h-24 sm:w-16 sm:h-16 rounded-full bg-cyan-primary text-cyan-on-primary shrink-0 shadow-[0_8px_24px_-4px_rgba(0,200,179,0.45)] sm:shadow-[0_6px_18px_-4px_rgba(0,200,179,0.45)]">
            <span aria-hidden="true" className="auth-success-ring sm:hidden pointer-events-none absolute -inset-2.5 rounded-full bg-cyan-primary/20" />
            <span aria-hidden="true" className="auth-success-ring sm:hidden pointer-events-none absolute -inset-5 rounded-full bg-cyan-primary/10" />
            <span aria-hidden="true" className="success-glow-pulse pointer-events-none absolute inset-0 rounded-full" />
            <svg className="w-11 h-11 sm:w-9 sm:h-9 relative z-10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                className="success-check-path"
                d="M5.5 12.5L10 17L18.5 7.5"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <h2 className="desktop-auth-title mt-6 sm:mt-0 font-headline text-[1.625rem] sm:text-[1.375rem] leading-[1.2] sm:leading-[1.75rem] font-bold tracking-[-0.025em] sm:tracking-[-0.02em] text-light-on-surface text-balance">
            Registration successful
          </h2>
        </div>
        <p className="desktop-auth-subtitle mt-3 sm:mt-0 font-body text-[1rem] sm:text-[0.9375rem] leading-[1.5] sm:leading-[1.45] text-light-on-surface-variant text-pretty max-w-[32ch] sm:max-w-none">
          Your AI Hub account is verified and ready. Log in below to start sharing project ideas.
        </p>
      </header>

      <Button fullWidth onClick={onGoToLogin}>
        <span>Click here to log in</span>
      </Button>
    </div>
  );
}
