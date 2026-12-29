import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AuthApiError, loginUser, registerUser, type AuthUser } from '../api/authApi';
import {
  getPasswordStrength,
  validateEmail,
  validateEmailFormat,
  validateLoginPassword,
  validateRegistrationPassword,
  validateUsername,
} from '../utils/validation';
import { Button } from './ui/Button';
import { Input, PasswordInput } from './ui/FormControls';
import { ResponsiveForm } from './ui/ResponsiveForm';

export type AuthMode = 'register' | 'login';

interface AuthFormStepProps {
  mode: AuthMode;
  initialEmail?: string;
  initialBanner?: string | null;
  onModeChange: (nextMode: AuthMode, email?: string) => void;
  onRegisterSuccess: (payload: { email: string; resendAfterSeconds: number }) => void;
  onLoginSuccess: (user: AuthUser) => void;
  onEmailNotVerified: (email: string) => void;
  onForgotPassword: (email: string) => void;
}

export function AuthFormStep({
  mode,
  initialEmail = '',
  initialBanner = null,
  onModeChange,
  onRegisterSuccess,
  onLoginSuccess,
  onEmailNotVerified,
  onForgotPassword,
}: AuthFormStepProps) {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');

  const [usernameError, setUsernameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [statusFeedback, setStatusFeedback] = useState<{
    text: string;
    isError?: boolean;
    offerLogin?: boolean;
  } | null>(initialBanner ? { text: initialBanner } : null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const usernameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialEmail) {
      setEmail(initialEmail);
    }
  }, [initialEmail]);

  useEffect(() => {
    if (initialBanner) {
      setStatusFeedback({ text: initialBanner });
    }
  }, [initialBanner]);

  const strength = getPasswordStrength(password);
  const isExistingAccountError =
    mode === 'register' &&
    Boolean(
      statusFeedback?.isError &&
        (statusFeedback.offerLogin ||
          statusFeedback.text.toLowerCase().includes('account with this email already exists')),
    );

  const handleSwitchMode = () => {
    if (isSubmitting) return;
    setUsernameError('');
    setEmailError('');
    setPasswordError('');
    setStatusFeedback(null);
    onModeChange(mode === 'register' ? 'login' : 'register');
  };

  const handleGoToLoginFromExistingUser = () => {
    if (isSubmitting) return;
    setUsernameError('');
    setEmailError('');
    setPasswordError('');
    setPassword('');
    setStatusFeedback(null);
    onModeChange('login', email.trim());
    requestAnimationFrame(() => {
      passwordInputRef.current?.focus();
    });
  };

  const handleUsernameBlur = () => {
    if (!username.trim()) return;
    const err = validateUsername(username);
    if (err) {
      setUsernameError(err);
    }
  };

  const handleEmailBlur = () => {
    if (!email.trim()) return;
    const err = mode === 'register' ? validateEmail(email) : validateEmailFormat(email);
    if (err) {
      setEmailError(err);
    }
  };

  const handleForgotPassword = () => {
    if (isSubmitting) return;
    setEmailError('');
    setPasswordError('');
    setStatusFeedback(null);
    onForgotPassword(email.trim());
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();
    let hasError = false;
    let firstInvalid: 'username' | 'email' | 'password' | null = null;

    setStatusFeedback(null);

    if (mode === 'register') {
      const usernameValidationError = validateUsername(trimmedUsername);
      if (usernameValidationError) {
        setUsernameError(usernameValidationError);
        hasError = true;
        firstInvalid = 'username';
      } else {
        setUsernameError('');
      }
    }

    const emailValidationError =
      mode === 'register' ? validateEmail(trimmedEmail) : validateEmailFormat(trimmedEmail);
    if (emailValidationError) {
      setEmailError(emailValidationError);
      hasError = true;
      if (!firstInvalid) firstInvalid = 'email';
    } else {
      setEmailError('');
    }

    const passErr =
      mode === 'register'
        ? validateRegistrationPassword(password)
        : validateLoginPassword(password);
    if (passErr) {
      setPasswordError(passErr);
      hasError = true;
      if (!firstInvalid) firstInvalid = 'password';
    } else {
      setPasswordError('');
    }

    if (hasError) {
      if (firstInvalid === 'username') usernameInputRef.current?.focus();
      else if (firstInvalid === 'email') emailInputRef.current?.focus();
      else passwordInputRef.current?.focus();
      return;
    }

    setIsSubmitting(true);

    try {
      if (mode === 'register') {
        const data = await registerUser(trimmedUsername, trimmedEmail, password);
        onRegisterSuccess({
          email: trimmedEmail,
          resendAfterSeconds: data.resendAfterSeconds,
        });
        return;
      }

      const session = await loginUser(trimmedEmail, password);
      onLoginSuccess(session.user);
    } catch (err) {
      if (err instanceof AuthApiError) {
        if (mode === 'login' && err.code === 'EMAIL_NOT_VERIFIED') {
          onEmailNotVerified(trimmedEmail);
          return;
        }

        if (err.code === 'VALIDATION_ERROR' && err.details?.length) {
          let focused = false;
          for (const detail of err.details) {
            if (detail.field === 'userName') {
              setUsernameError(detail.message);
              if (!focused) {
                usernameInputRef.current?.focus();
                focused = true;
              }
            } else if (detail.field === 'email') {
              setEmailError(detail.message);
              if (!focused) {
                emailInputRef.current?.focus();
                focused = true;
              }
            } else if (detail.field === 'password') {
              setPasswordError(detail.message);
              if (!focused) {
                passwordInputRef.current?.focus();
                focused = true;
              }
            } else {
              setStatusFeedback({ text: detail.message, isError: true });
            }
          }
          return;
        }

        if (
          mode === 'register' &&
          (err.status === 409 ||
            err.code === 'EMAIL_ALREADY_EXISTS' ||
            err.code === 'EMAIL_ALREADY_REGISTERED' ||
            err.code === 'USER_ALREADY_EXISTS' ||
            err.message.toLowerCase().includes('account with this email already exists'))
        ) {
          const baseMessage = err.message.trim().replace(/\.$/, '');
          setStatusFeedback({
            text: `${baseMessage}. Would you like to log in instead?`,
            isError: true,
            offerLogin: true,
          });
          return;
        }

        setStatusFeedback({ text: err.message, isError: true });
      } else {
        setStatusFeedback({ text: 'Something went wrong. Please try again.', isError: true });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      id="auth-step"
      className={`desktop-auth-step ${mode === 'register' ? 'auth-register-view ' : 'auth-login-view '}flex flex-col gap-4 sm:gap-0 min-w-0`}
    >
      <header className="flex flex-col gap-1.5 sm:gap-0">
        <h2 className="desktop-auth-title font-headline text-[1.375rem] leading-[1.75rem] font-bold tracking-[-0.02em] text-light-on-surface text-balance">
          {mode === 'login' ? 'Welcome back to AI Hub' : 'Create your AI Hub account'}
        </h2>
        <p className="desktop-auth-subtitle font-body text-[0.9375rem] leading-[1.45] text-light-on-surface-variant text-pretty">
          {mode === 'login'
            ? 'Log in with your company email and password'
            : 'Register with your company credentials to start sharing ideas'}
        </p>
      </header>

      <ResponsiveForm onSubmit={handleSubmit} columns={1} noValidate>
        {/* Username field (Registration only) */}
        {mode === 'register' && (
          <Input
            ref={usernameInputRef}
            name="username"
            type="text"
            autoComplete="username"
            label="Username"
            error={usernameError}
            value={username}
            disabled={isSubmitting}
            onChange={(e) => {
              setUsername(e.target.value);
              setUsernameError('');
              setStatusFeedback(null);
            }}
            onBlur={handleUsernameBlur}
            placeholder="e.g., alex.morgan"
            required
          />
        )}

        <Input
          ref={emailInputRef}
          name="email"
          type="email"
          autoComplete="email"
          label="Company email"
          hint={mode === 'register' ? 'Use @liminalityglobal.com or @powersonic.net' : undefined}
          error={emailError}
          value={email}
          disabled={isSubmitting}
          onChange={(e) => {
            setEmail(e.target.value);
            setEmailError('');
            setStatusFeedback(null);
          }}
          onBlur={handleEmailBlur}
          placeholder="name@liminalityglobal.com"
          required
        />

        <PasswordInput
          ref={passwordInputRef}
          id="password-input"
          name="password"
          label="Password"
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          value={password}
          disabled={isSubmitting}
          onChange={(e) => {
            setPassword(e.target.value);
            setPasswordError('');
            setStatusFeedback(null);
          }}
          placeholder={mode === 'login' ? 'Enter your password' : 'Create a strong password'}
          error={passwordError}
          required
          rightLabelAction={
            mode === 'login' ? (
              <Button variant="link" onClick={handleForgotPassword} disabled={isSubmitting}>
                Forgot password?
              </Button>
            ) : undefined
          }
          belowContent={
            mode === 'register' ? (
              <div className="auth-strength-block flex flex-col gap-1.5 pt-0.5 sm:pt-0 sm:gap-0">
                <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
                  <span
                    className={`h-1 rounded-full transition-colors duration-state-change ${
                      strength.score >= 1 ? strength.barColor : 'bg-light-surface-container-high'
                    }`}
                  />
                  <span
                    className={`h-1 rounded-full transition-colors duration-state-change ${
                      strength.score >= 2 ? strength.barColor : 'bg-light-surface-container-high'
                    }`}
                  />
                  <span
                    className={`h-1 rounded-full transition-colors duration-state-change ${
                      strength.score >= 3 ? strength.barColor : 'bg-light-surface-container-high'
                    }`}
                  />
                </div>
                <span
                  id="password-strength-hint"
                  className="auth-strength-hint font-body text-[0.8125rem] text-light-on-surface-variant"
                >
                  {strength.hint}
                </span>
              </div>
            ) : undefined
          }
        />

        {statusFeedback && (
          <div
            role={statusFeedback.isError ? 'alert' : 'status'}
            aria-live="polite"
            className={`auth-status-banner rounded-[0.5rem] sm:rounded-[0.75rem] px-3.5 py-2.5 font-body text-[0.875rem] break-words flex items-center gap-2 ${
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
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <span>{statusFeedback.text}</span>
              {statusFeedback.offerLogin && (
                <Button variant="link" onClick={handleGoToLoginFromExistingUser} className="min-h-0 h-auto py-0">
                  Log in
                </Button>
              )}
            </div>
          </div>
        )}

        <Button type="submit" fullWidth disabled={isSubmitting} className="mt-1 sm:mt-0">
          <span>
            {mode === 'login'
              ? isSubmitting
                ? 'Logging in...'
                : 'Log in'
              : isSubmitting
                ? 'Registering...'
                : 'Register'}
          </span>
        </Button>
      </ResponsiveForm>

      {!isExistingAccountError && (
        <footer className="desktop-auth-footer pt-1 sm:pt-0 flex items-center justify-center gap-2 flex-wrap">
          <span className="font-body text-[0.9375rem] text-light-on-surface-variant">
            {mode === 'login' ? 'New to AI Hub?' : 'Already have an account?'}
          </span>
          <Button variant="link" onClick={handleSwitchMode} disabled={isSubmitting}>
            {mode === 'login' ? 'Create account' : 'Log in'}
          </Button>
        </footer>
      )}
    </div>
  );
}
