import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AuthApiError, requestResetCode } from '../api/authApi';
import { validateEmailFormat } from '../utils/validation';
import { Button } from './ui/Button';
import { Input } from './ui/FormControls';
import { ResponsiveForm } from './ui/ResponsiveForm';

interface ForgotPasswordStepProps {
  initialEmail?: string;
  onSuccess: (payload: { email: string; resendAfterSeconds: number }) => void;
  onBackToLogin: () => void;
}

export function ForgotPasswordStep({
  initialEmail = '',
  onSuccess,
  onBackToLogin,
}: ForgotPasswordStepProps) {
  const [email, setEmail] = useState(initialEmail);
  const [emailError, setEmailError] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const emailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialEmail) {
      setEmail(initialEmail);
    }
  }, [initialEmail]);

  const handleEmailBlur = () => {
    if (!email.trim()) return;
    const err = validateEmailFormat(email);
    if (err) {
      setEmailError(err);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedEmail = email.trim();
    setStatusError(null);

    const validationError = validateEmailFormat(trimmedEmail);
    if (validationError) {
      setEmailError(validationError);
      emailInputRef.current?.focus();
      return;
    }

    setEmailError('');
    setIsSubmitting(true);

    try {
      const data = await requestResetCode(trimmedEmail);
      onSuccess({
        email: trimmedEmail,
        resendAfterSeconds: data.resendAfterSeconds,
      });
    } catch (err) {
      if (err instanceof AuthApiError) {
        if (err.code === 'VALIDATION_ERROR' && err.details?.length) {
          const emailDetail = err.details.find((d) => d.field === 'email');
          if (emailDetail) {
            setEmailError(emailDetail.message);
            emailInputRef.current?.focus();
          } else {
            setStatusError(err.details[0]?.message || err.message);
          }
        } else {
          setStatusError(err.message);
        }
      } else {
        setStatusError('Something went wrong. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      id="forgot-password-step"
      className="desktop-auth-step auth-forgot-view flex flex-col gap-4 sm:gap-0 min-w-0"
    >
      <header className="flex flex-col gap-1.5 sm:gap-0">
        <h2 className="desktop-auth-title font-headline text-[1.375rem] leading-[1.75rem] font-bold tracking-[-0.02em] text-light-on-surface text-balance">
          Forgot your password?
        </h2>
        <p className="desktop-auth-subtitle font-body text-[0.9375rem] leading-[1.45] text-light-on-surface-variant text-pretty">
          Enter your email address and we will send you a 6-digit verification code.
        </p>
      </header>

      <ResponsiveForm onSubmit={handleSubmit} columns={1} noValidate>
        <Input
          ref={emailInputRef}
          name="email"
          type="email"
          autoComplete="email"
          label="Email"
          error={emailError}
          value={email}
          disabled={isSubmitting}
          onChange={(e) => {
            setEmail(e.target.value);
            setEmailError('');
            setStatusError(null);
          }}
          onBlur={handleEmailBlur}
          placeholder="name@liminalityglobal.com"
          required
        />

        {statusError && (
          <div
            role="alert"
            aria-live="polite"
            className="auth-status-banner rounded-[0.5rem] sm:rounded-[0.75rem] px-3.5 py-2.5 bg-light-error/10 border border-light-error/30 text-light-error font-body text-[0.875rem] break-words inline-flex items-center gap-2"
          >
            <span
              aria-hidden="true"
              className="hidden sm:inline-block material-symbols-outlined text-[1rem] shrink-0"
            >
              error
            </span>
            <span>{statusError}</span>
          </div>
        )}

        <Button type="submit" fullWidth disabled={isSubmitting} className="mt-1 sm:mt-0">
          <span>{isSubmitting ? 'Sending code...' : 'Send reset code'}</span>
        </Button>
      </ResponsiveForm>

      <footer className="desktop-auth-footer pt-1 sm:pt-0 flex items-center justify-center gap-2 flex-wrap">
        <span className="font-body text-[0.9375rem] text-light-on-surface-variant">
          Remembered your password?
        </span>
        <Button variant="link" onClick={onBackToLogin} disabled={isSubmitting}>
          Back to log in
        </Button>
      </footer>
    </div>
  );
}
