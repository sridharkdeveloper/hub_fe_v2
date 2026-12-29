import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AuthApiError, requestResetCode, resetPassword } from '../api/authApi';
import {
  getPasswordStrength,
  validateConfirmPassword,
  validateEmailFormat,
  validateNewPassword,
  validateResetCode,
} from '../utils/validation';
import { Button } from './ui/Button';
import { Input, PasswordInput } from './ui/FormControls';
import { ResponsiveForm } from './ui/ResponsiveForm';

interface ResetPasswordStepProps {
  email: string;
  initialResendAfterSeconds: number;
  initialBanner?: string | null;
  onMissingEmail: () => void;
  onChangeEmail: () => void;
  onSuccess: (email: string) => void;
}

export function ResetPasswordStep({
  email,
  initialResendAfterSeconds,
  initialBanner = null,
  onMissingEmail,
  onChangeEmail,
  onSuccess,
}: ResetPasswordStepProps) {
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [emailError, setEmailError] = useState('');
  const [codeError, setCodeError] = useState('');
  const [newPasswordError, setNewPasswordError] = useState('');
  const [confirmPasswordError, setConfirmPasswordError] = useState('');

  const [statusFeedback, setStatusFeedback] = useState<{ text: string; isError?: boolean } | null>(
    initialBanner ? { text: initialBanner } : null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [resendSecondsLeft, setResendSecondsLeft] = useState(
    initialResendAfterSeconds > 0 ? initialResendAfterSeconds : 0,
  );

  const codeInputRef = useRef<HTMLInputElement>(null);
  const newPasswordInputRef = useRef<HTMLInputElement>(null);
  const confirmPasswordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!email.trim()) {
      onMissingEmail();
    }
  }, [email, onMissingEmail]);

  useEffect(() => {
    if (resendSecondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setResendSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendSecondsLeft]);

  if (!email.trim()) {
    return null;
  }

  const isBusy = isSubmitting || isResending;
  const passwordStrength = getPasswordStrength(newPassword);

  const handleResend = async () => {
    if (isBusy || resendSecondsLeft > 0) return;

    setEmailError('');
    setStatusFeedback(null);
    setIsResending(true);

    try {
      const data = await requestResetCode(email);
      setResendSecondsLeft(data.resendAfterSeconds);
      setStatusFeedback({ text: 'If this email is registered, a code has been sent.' });
      codeInputRef.current?.focus();
    } catch (err) {
      if (err instanceof AuthApiError) {
        if (err.code === 'VALIDATION_ERROR' && err.details?.length) {
          const emailDetail = err.details.find((d) => d.field === 'email');
          if (emailDetail) {
            setEmailError(emailDetail.message);
          } else {
            setStatusFeedback({ text: err.details[0]?.message || err.message, isError: true });
          }
        } else {
          setStatusFeedback({ text: err.message, isError: true });
        }
      } else {
        setStatusFeedback({ text: 'Something went wrong. Please try again.', isError: true });
      }
    } finally {
      setIsResending(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isBusy) return;

    const trimmedCode = code.trim();
    let hasError = false;
    let firstInvalid: 'code' | 'newPassword' | 'confirmPassword' | null = null;

    setEmailError('');
    setStatusFeedback(null);

    const emailValidationError = validateEmailFormat(email);
    if (emailValidationError) {
      setEmailError(emailValidationError);
      hasError = true;
    }

    const codeValidationError = validateResetCode(trimmedCode);
    if (codeValidationError) {
      setCodeError(codeValidationError);
      hasError = true;
      firstInvalid = 'code';
    } else {
      setCodeError('');
    }

    const passwordValidationError = validateNewPassword(newPassword);
    if (passwordValidationError) {
      setNewPasswordError(passwordValidationError);
      hasError = true;
      if (!firstInvalid) firstInvalid = 'newPassword';
    } else {
      setNewPasswordError('');
    }

    const confirmValidationError = validateConfirmPassword(newPassword, confirmPassword);
    if (confirmValidationError) {
      setConfirmPasswordError(confirmValidationError);
      hasError = true;
      if (!firstInvalid) firstInvalid = 'confirmPassword';
    } else {
      setConfirmPasswordError('');
    }

    if (hasError) {
      if (firstInvalid === 'code') codeInputRef.current?.focus();
      else if (firstInvalid === 'newPassword') newPasswordInputRef.current?.focus();
      else if (firstInvalid === 'confirmPassword') confirmPasswordInputRef.current?.focus();
      return;
    }

    setIsSubmitting(true);

    try {
      await resetPassword(email, trimmedCode, newPassword);
      onSuccess(email);
    } catch (err) {
      if (err instanceof AuthApiError) {
        if (err.code === 'VALIDATION_ERROR' && err.details?.length) {
          let focused = false;
          for (const detail of err.details) {
            if (detail.field === 'email') {
              setEmailError(detail.message);
            } else if (detail.field === 'code') {
              setCodeError(detail.message);
              if (!focused) {
                codeInputRef.current?.focus();
                focused = true;
              }
            } else if (detail.field === 'newPassword') {
              setNewPasswordError(detail.message);
              if (!focused) {
                newPasswordInputRef.current?.focus();
                focused = true;
              }
            } else {
              setStatusFeedback({ text: detail.message, isError: true });
            }
          }
        } else {
          setStatusFeedback({ text: err.message, isError: true });
        }
      } else {
        setStatusFeedback({ text: 'Something went wrong. Please try again.', isError: true });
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
    <div
      id="reset-password-step"
      className="desktop-auth-step auth-reset-view flex flex-col gap-4 sm:gap-0 min-w-0"
    >
      <header className="flex flex-col gap-1.5 sm:gap-0">
        <h2 className="desktop-auth-title font-headline text-[1.375rem] leading-[1.75rem] font-bold tracking-[-0.02em] text-light-on-surface text-balance">
          Reset password
        </h2>
        <p className="desktop-auth-subtitle font-body text-[0.9375rem] leading-[1.45] text-light-on-surface-variant text-pretty">
          Enter the 6-digit code and choose your new password.
        </p>
      </header>

      <ResponsiveForm onSubmit={handleSubmit} columns={1} noValidate>
        <div className="auth-field-group flex flex-col min-w-0">
          <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-[var(--auth-control-radius,0.75rem)] border border-light-outline-variant bg-light-surface-container-low min-w-0">
            <div className="min-w-0 flex items-center gap-2">
              <span className="font-body text-[0.8125rem] font-medium text-light-on-surface-variant shrink-0">
                Email:
              </span>
              <span
                id="reset-email-readonly"
                className="font-body text-[0.9375rem] font-semibold text-light-on-surface truncate"
                title={email}
              >
                {email}
              </span>
            </div>
            <Button variant="link" onClick={onChangeEmail} disabled={isBusy}>
              Change email
            </Button>
          </div>
          {emailError && (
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
              <span>{emailError}</span>
            </span>
          )}
        </div>

        <Input
          ref={codeInputRef}
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          label="Verification code"
          placeholder="Enter 6-digit code"
          value={code}
          error={codeError}
          disabled={isBusy}
          required
          rightLabelAction={
            <Button
              variant="link"
              onClick={handleResend}
              disabled={isBusy || resendSecondsLeft > 0}
            >
              {resendLabel}
            </Button>
          }
          onChange={(e) => {
            setCode(e.target.value);
            setCodeError('');
            setStatusFeedback(null);
          }}
        />

        <PasswordInput
          ref={newPasswordInputRef}
          id="reset-new-password"
          name="newPassword"
          label="New password"
          autoComplete="new-password"
          placeholder="Create a strong password"
          value={newPassword}
          error={newPasswordError}
          disabled={isBusy}
          required
          onChange={(e) => {
            setNewPassword(e.target.value);
            setNewPasswordError('');
            setStatusFeedback(null);
          }}
          belowContent={
            <div className="auth-strength-block flex flex-col gap-1.5 pt-0.5 sm:pt-0 sm:gap-0">
              <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
                <span
                  className={`h-1 rounded-full transition-colors duration-state-change ${
                    passwordStrength.score >= 1
                      ? passwordStrength.barColor
                      : 'bg-light-surface-container-high'
                  }`}
                />
                <span
                  className={`h-1 rounded-full transition-colors duration-state-change ${
                    passwordStrength.score >= 2
                      ? passwordStrength.barColor
                      : 'bg-light-surface-container-high'
                  }`}
                />
                <span
                  className={`h-1 rounded-full transition-colors duration-state-change ${
                    passwordStrength.score >= 3
                      ? passwordStrength.barColor
                      : 'bg-light-surface-container-high'
                  }`}
                />
              </div>
              <span
                id="reset-password-strength-hint"
                className="auth-strength-hint font-body text-[0.8125rem] text-light-on-surface-variant"
              >
                {passwordStrength.hint}
              </span>
            </div>
          }
        />

        <PasswordInput
          ref={confirmPasswordInputRef}
          id="reset-confirm-password"
          name="confirmPassword"
          label="Confirm password"
          autoComplete="new-password"
          placeholder="Re-enter your new password"
          value={confirmPassword}
          error={confirmPasswordError}
          disabled={isBusy}
          required
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            setConfirmPasswordError('');
            setStatusFeedback(null);
          }}
        />

        {statusFeedback && (
          <div
            role={statusFeedback.isError ? 'alert' : 'status'}
            aria-live="polite"
            className={`auth-status-banner rounded-[0.5rem] sm:rounded-[0.75rem] px-3.5 py-2.5 font-body text-[0.875rem] break-words inline-flex items-center gap-2 ${
              statusFeedback.isError
                ? 'bg-light-error/10 border border-light-error/30 text-light-error'
                : 'bg-[var(--success-bg)] border border-[var(--success-border)] text-[var(--success-text)]'
            }`}
          >
            <span
              aria-hidden="true"
              className="hidden sm:inline-block material-symbols-outlined text-[1rem] shrink-0"
            >
              {statusFeedback.isError ? 'error' : 'check_circle'}
            </span>
            <span>{statusFeedback.text}</span>
          </div>
        )}

        <Button type="submit" fullWidth disabled={isBusy} className="mt-1 sm:mt-0">
          <span>{isSubmitting ? 'Resetting password...' : 'Reset password'}</span>
        </Button>
      </ResponsiveForm>
    </div>
  );
}
