import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { AuthApiError, resendOtp, verifyOtp } from '../api/authApi';
import { validateResetCode } from '../utils/validation';
import { Button } from './ui/Button';
import { ResponsiveForm } from './ui/ResponsiveForm';

interface ConfirmRegistrationStepProps {
  targetEmail: string;
  initialResendAfterSeconds?: number;
  initialBanner?: string | null;
  initialBannerIsError?: boolean;
  onMissingEmail: () => void;
  onConfirmSuccess: () => void;
  onBackToRegister: () => void;
}

export function ConfirmRegistrationStep({
  targetEmail,
  initialResendAfterSeconds = 0,
  initialBanner = null,
  initialBannerIsError = false,
  onMissingEmail,
  onConfirmSuccess,
  onBackToRegister,
}: ConfirmRegistrationStepProps) {
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [codeError, setCodeError] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(
    initialBanner ? { text: initialBanner, isError: initialBannerIsError } : null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [resendSecondsLeft, setResendSecondsLeft] = useState(
    initialResendAfterSeconds > 0 ? initialResendAfterSeconds : 0,
  );

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (!targetEmail.trim()) {
      onMissingEmail();
      return;
    }
    inputRefs.current[0]?.focus();
  }, [targetEmail, onMissingEmail]);

  useEffect(() => {
    if (resendSecondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setResendSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendSecondsLeft]);

  if (!targetEmail.trim()) {
    return null;
  }

  const code = digits.join('');
  const isComplete = code.length === 6;
  const isBusy = isSubmitting || isResending;

  const handleChange = (index: number, rawValue: string) => {
    const cleaned = rawValue.replace(/[^0-9]/g, '').slice(-1);
    const next = [...digits];
    next[index] = cleaned;
    setDigits(next);
    setCodeError('');
    setFeedback(null);

    if (cleaned && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/[^0-9]/g, '');
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < 6; i++) {
      next[i] = pasted[i] ?? '';
    }
    setDigits(next);
    setCodeError('');
    setFeedback(null);
    const nextFocusIdx = Math.min(pasted.length, 5);
    inputRefs.current[nextFocusIdx]?.focus();
  };

  const handleResend = async () => {
    if (isBusy || resendSecondsLeft > 0) return;

    setCodeError('');
    setFeedback(null);
    setIsResending(true);

    try {
      const data = await resendOtp(targetEmail);
      setDigits(['', '', '', '', '', '']);
      setResendSecondsLeft(data.resendAfterSeconds);
      setFeedback({
        text: data.message || `A new 6-digit verification code has been sent to ${targetEmail}.`,
      });
      inputRefs.current[0]?.focus();
    } catch (err) {
      if (err instanceof AuthApiError) {
        if (err.code === 'VALIDATION_ERROR' && err.details?.length) {
          setFeedback({ text: err.details[0]?.message || err.message, isError: true });
        } else {
          setFeedback({ text: err.message, isError: true });
        }
      } else {
        setFeedback({ text: 'Something went wrong. Please try again.', isError: true });
      }
    } finally {
      setIsResending(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isBusy) return;

    const codeValidationError = validateResetCode(code);
    if (codeValidationError) {
      setCodeError(codeValidationError);
      return;
    }

    setCodeError('');
    setFeedback(null);
    setIsSubmitting(true);

    try {
      await verifyOtp(targetEmail, code);
      onConfirmSuccess();
    } catch (err) {
      if (err instanceof AuthApiError) {
        if (err.code === 'VALIDATION_ERROR' && err.details?.length) {
          const codeDetail = err.details.find((d) => d.field === 'code');
          if (codeDetail) {
            setCodeError(codeDetail.message);
          } else {
            setFeedback({ text: err.details[0]?.message || err.message, isError: true });
          }
        } else {
          setFeedback({ text: err.message, isError: true });
        }
      } else {
        setFeedback({ text: 'Something went wrong. Please try again.', isError: true });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const resendLabel = isResending
    ? 'Sending...'
    : resendSecondsLeft > 0
      ? `Resend code (${resendSecondsLeft}s)`
      : 'Resend code';

  return (
    <div id="confirm-step" className="desktop-auth-step flex flex-col gap-4 sm:gap-0 min-w-0">
      <header className="flex flex-col gap-1.5 sm:gap-0">
        <h2 className="desktop-auth-title font-headline text-[1.375rem] leading-[1.75rem] font-bold tracking-[-0.02em] text-light-on-surface text-balance">
          Confirm your registration
        </h2>
        <p className="desktop-auth-subtitle font-body text-[0.9375rem] leading-[1.45] text-light-on-surface-variant text-pretty break-words">
          Enter the 6-digit verification code sent to {targetEmail}
        </p>
      </header>

      <ResponsiveForm onSubmit={handleSubmit} columns={1} noValidate>
        <div className="auth-otp-group flex flex-col gap-2 sm:gap-0">
          <div className="auth-field-label-row auth-otp-label-row flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
            <label
              htmlFor="otp-1"
              className="font-body text-[0.875rem] sm:text-[0.9375rem] font-medium sm:font-semibold text-light-on-surface"
            >
              Verification code
            </label>
            <Button
              variant="link"
              onClick={handleResend}
              disabled={isBusy || resendSecondsLeft > 0}
            >
              {resendLabel}
            </Button>
          </div>

          <div
            className="auth-otp-boxes grid grid-cols-6 gap-1.5"
            role="group"
            aria-label="6-digit verification code"
          >
            {digits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  inputRefs.current[idx] = el;
                }}
                id={`otp-${idx + 1}`}
                type="text"
                inputMode="numeric"
                maxLength={1}
                autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                aria-label={`Digit ${idx + 1}`}
                value={digit}
                disabled={isBusy}
                onChange={(e) => handleChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                onPaste={handlePaste}
                className={`otp-box w-full min-w-0 min-h-[2.75rem] h-12 text-center rounded-md sm:rounded-[0.75rem] border bg-light-surface text-light-on-surface font-headline text-[1.125rem] font-bold tabular-nums transition-[border-color,box-shadow] duration-state-change ease-[var(--ease-state-change)] sm:hover:border-light-outline focus:outline-none focus:border-cyan-primary focus:ring-4 focus:ring-cyan-primary/20 ${
                  codeError ? 'border-light-error' : 'border-light-outline-variant'
                }`}
              />
            ))}
          </div>

          <span className="auth-otp-hint font-body text-[0.8125rem] text-light-on-surface-variant">
            Check your inbox or spam folder for a 6-digit code
          </span>

          {codeError && (
            <span
              role="alert"
              className="auth-field-error font-body text-[0.8125rem] sm:text-[0.875rem] text-light-error inline-flex items-center gap-1.5"
            >
              <span
                aria-hidden="true"
                className="hidden sm:inline-block material-symbols-outlined text-[1rem] shrink-0"
              >
                error
              </span>
              <span>{codeError}</span>
            </span>
          )}
        </div>

        {feedback && (
          <div
            role={feedback.isError ? 'alert' : 'status'}
            aria-live="polite"
            className={`auth-status-banner rounded-[0.5rem] sm:rounded-[0.75rem] px-3.5 py-2.5 font-body text-[0.875rem] break-words inline-flex items-center gap-2 ${
              feedback.isError
                ? 'bg-light-error/10 border border-light-error/30 text-light-error'
                : 'bg-[var(--success-bg)] border border-[var(--success-border)] text-[var(--success-text)]'
            }`}
          >
            <span
              aria-hidden="true"
              className="hidden sm:inline-block material-symbols-outlined text-[1rem] shrink-0"
            >
              {feedback.isError ? 'error' : 'check_circle'}
            </span>
            <span>{feedback.text}</span>
          </div>
        )}

        <Button type="submit" fullWidth disabled={!isComplete || isBusy} className="mt-1 sm:mt-0">
          <span>{isSubmitting ? 'Confirming...' : 'Confirm Registration'}</span>
        </Button>
      </ResponsiveForm>

      <footer className="desktop-auth-footer pt-1 sm:pt-0 flex items-center justify-center">
        <Button variant="link" onClick={onBackToRegister} disabled={isBusy}>
          Back to register
        </Button>
      </footer>
    </div>
  );
}
