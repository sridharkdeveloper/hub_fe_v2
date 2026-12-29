import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  hasInMemorySession,
  hasStoredSessionHint,
  logoutUser,
  restoreInitialSession,
  setOnSessionExpired,
  type AuthUser,
} from './api/authApi';
import { AiHubWorkspace } from './components/AiHubWorkspace';
import { AuthFormStep } from './components/AuthFormStep';
import { ConfirmRegistrationStep } from './components/ConfirmRegistrationStep';
import { ForgotPasswordStep } from './components/ForgotPasswordStep';
import { AuthLayout } from './components/layout/AuthLayout';
import { RegistrationSuccessStep } from './components/RegistrationSuccessStep';
import { ResetPasswordStep } from './components/ResetPasswordStep';
import { ToastProvider } from './components/ui/Toast';

interface LoginLocationState {
  email?: string;
  banner?: string;
}

interface RegisterLocationState {
  email?: string;
}

interface VerifyEmailLocationState {
  email?: string;
  resendAfterSeconds?: number;
  banner?: string | null;
  isErrorBanner?: boolean;
}

interface RegistrationSuccessLocationState {
  email?: string;
  verified?: boolean;
}

interface ForgotPasswordLocationState {
  email?: string;
}

interface ResetPasswordLocationState {
  email?: string;
  resendAfterSeconds?: number;
  banner?: string | null;
}

function LoginRoute({ onLoginSuccess }: { onLoginSuccess: (user: AuthUser) => void }) {
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state as LoginLocationState | null) ?? null;
  const [banner, setBanner] = useState<string | null>(() => state?.banner ?? null);

  useEffect(() => {
    if (state?.banner) {
      setBanner(state.banner);
      navigate(location.pathname, {
        replace: true,
        state: state.email ? { email: state.email } : null,
      });
    }
  }, [location.pathname, state?.banner, state?.email, navigate]);

  return (
    <AuthLayout activeStage={1} ariaLabel="Employee login form">
      <AuthFormStep
        key="login"
        mode="login"
        initialEmail={state?.email ?? ''}
        initialBanner={banner}
        onModeChange={(nextMode) => {
          if (nextMode === 'register') {
            navigate('/register');
          }
        }}
        onRegisterSuccess={() => {}}
        onLoginSuccess={onLoginSuccess}
        onEmailNotVerified={(email) =>
          navigate('/verify-email', {
            state: {
              email,
              resendAfterSeconds: 0,
              banner:
                'Your email is not verified yet. Enter your 6-digit code or click Resend code.',
              isErrorBanner: true,
            } satisfies VerifyEmailLocationState,
          })
        }
        onForgotPassword={(email) =>
          navigate('/forgot-password', {
            state: email ? ({ email } satisfies ForgotPasswordLocationState) : undefined,
          })
        }
      />
    </AuthLayout>
  );
}

function RegisterRoute() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state as RegisterLocationState | null) ?? null;

  return (
    <AuthLayout activeStage={1} ariaLabel="Employee registration form">
      <AuthFormStep
        key="register"
        mode="register"
        initialEmail={state?.email ?? ''}
        onModeChange={(nextMode, nextEmail) => {
          if (nextMode === 'login') {
            navigate('/login', {
              state: nextEmail ? ({ email: nextEmail } satisfies LoginLocationState) : undefined,
            });
          }
        }}
        onRegisterSuccess={({ email, resendAfterSeconds }) =>
          navigate('/verify-email', {
            state: {
              email,
              resendAfterSeconds,
            } satisfies VerifyEmailLocationState,
          })
        }
        onLoginSuccess={() => {}}
        onEmailNotVerified={() => {}}
        onForgotPassword={() => {}}
      />
    </AuthLayout>
  );
}

function VerifyEmailRoute() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state as VerifyEmailLocationState | null) ?? null;
  const email = state?.email?.trim() ?? '';

  if (!email) {
    return <Navigate to="/register" replace />;
  }

  return (
    <AuthLayout activeStage={2} ariaLabel="Confirm registration form">
      <ConfirmRegistrationStep
        targetEmail={email}
        initialResendAfterSeconds={state?.resendAfterSeconds ?? 0}
        initialBanner={state?.banner ?? null}
        initialBannerIsError={state?.isErrorBanner ?? false}
        onMissingEmail={() => navigate('/register', { replace: true })}
        onConfirmSuccess={() =>
          navigate('/registration-success', {
            replace: true,
            state: { email, verified: true } satisfies RegistrationSuccessLocationState,
          })
        }
        onBackToRegister={() => navigate('/register')}
      />
    </AuthLayout>
  );
}

function RegistrationSuccessRoute() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state as RegistrationSuccessLocationState | null) ?? null;

  if (!state?.verified) {
    return <Navigate to="/login" replace />;
  }

  return (
    <AuthLayout activeStage={3} ariaLabel="Registration successful">
      <RegistrationSuccessStep
        onGoToLogin={() =>
          navigate('/login', {
            replace: true,
            state: {
              email: state.email ?? '',
              banner: 'Email confirmed. You can now log in.',
            } satisfies LoginLocationState,
          })
        }
      />
    </AuthLayout>
  );
}

function ForgotPasswordRoute() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state as ForgotPasswordLocationState | null) ?? null;

  return (
    <AuthLayout activeStage={1} ariaLabel="Forgot password form">
      <ForgotPasswordStep
        initialEmail={state?.email ?? ''}
        onSuccess={({ email, resendAfterSeconds }) =>
          navigate('/reset-password', {
            state: {
              email,
              resendAfterSeconds,
              banner: 'If this email is registered, a code has been sent.',
            } satisfies ResetPasswordLocationState,
          })
        }
        onBackToLogin={() => navigate('/login')}
      />
    </AuthLayout>
  );
}

function ResetPasswordRoute() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state as ResetPasswordLocationState | null) ?? null;
  const email = state?.email?.trim() ?? '';

  if (!email) {
    return <Navigate to="/forgot-password" replace />;
  }

  return (
    <AuthLayout activeStage={2} ariaLabel="Reset password form">
      <ResetPasswordStep
        email={email}
        initialResendAfterSeconds={state?.resendAfterSeconds ?? 0}
        initialBanner={state?.banner ?? null}
        onMissingEmail={() => navigate('/forgot-password', { replace: true })}
        onChangeEmail={() =>
          navigate('/forgot-password', {
            state: { email } satisfies ForgotPasswordLocationState,
          })
        }
        onSuccess={(resetEmail) =>
          navigate('/login', {
            replace: true,
            state: {
              email: resetEmail,
              banner: 'Password updated. Please log in with your new password.',
            } satisfies LoginLocationState,
          })
        }
      />
    </AuthLayout>
  );
}

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const shouldAttemptInitialRestore =
    location.pathname === '/app' || hasStoredSessionHint();
  const didStartRestoreRef = useRef(false);
  const [isRestoringSession, setIsRestoringSession] = useState(shouldAttemptInitialRestore);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleSessionExpired = useCallback(() => {
    setCurrentUser(null);
    navigate('/login', { replace: true });
  }, [navigate]);

  useEffect(() => {
    setOnSessionExpired(handleSessionExpired);
    return () => {
      setOnSessionExpired(null);
    };
  }, [handleSessionExpired]);

  useEffect(() => {
    if (didStartRestoreRef.current) return;
    didStartRestoreRef.current = true;

    if (!shouldAttemptInitialRestore) {
      setIsRestoringSession(false);
      return;
    }

    let active = true;

    restoreInitialSession().then((session) => {
      if (!active) return;
      if (session?.user) {
        setCurrentUser(session.user);
      }
      setIsRestoringSession(false);
    });

    return () => {
      active = false;
    };
  }, [shouldAttemptInitialRestore]);

  const handleLoginSuccess = (user: AuthUser) => {
    setCurrentUser(user);
    navigate('/app', { replace: true });
  };

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logoutUser();
    } catch {
      // In-memory session is always cleared inside logoutUser()
    } finally {
      setIsLoggingOut(false);
      setCurrentUser(null);
      navigate('/login', { replace: true });
    }
  };

  if (isRestoringSession) {
    return (
      <AuthLayout activeStage={1} ariaLabel="Restoring session">
        <div
          role="status"
          aria-live="polite"
          className="desktop-auth-step flex flex-col items-center justify-center py-8 gap-3 text-center"
        >
          <span
            aria-hidden="true"
            className="w-7 h-7 rounded-full border-2 border-cyan-primary border-t-transparent animate-spin"
          />
          <p className="font-body text-[0.9375rem] text-light-on-surface-variant">
            Checking your session...
          </p>
        </div>
      </AuthLayout>
    );
  }

  const isAuthenticated = Boolean(currentUser && hasInMemorySession());

  return (
    <ToastProvider>
      <Routes>
        <Route path="/" element={<Navigate to={isAuthenticated ? '/app' : '/login'} replace />} />

        <Route
          path="/login"
          element={
            isAuthenticated ? (
              <Navigate to="/app" replace />
            ) : (
              <LoginRoute onLoginSuccess={handleLoginSuccess} />
            )
          }
        />

        <Route
          path="/register"
          element={isAuthenticated ? <Navigate to="/app" replace /> : <RegisterRoute />}
        />

        <Route
          path="/verify-email"
          element={isAuthenticated ? <Navigate to="/app" replace /> : <VerifyEmailRoute />}
        />

        <Route
          path="/registration-success"
          element={isAuthenticated ? <Navigate to="/app" replace /> : <RegistrationSuccessRoute />}
        />

        <Route
          path="/forgot-password"
          element={isAuthenticated ? <Navigate to="/app" replace /> : <ForgotPasswordRoute />}
        />

        <Route
          path="/reset-password"
          element={isAuthenticated ? <Navigate to="/app" replace /> : <ResetPasswordRoute />}
        />

        <Route
          path="/app"
          element={
            isAuthenticated && currentUser ? (
              <AiHubWorkspace
                user={currentUser}
                onUserUpdated={setCurrentUser}
                onLogout={handleLogout}
                isLoggingOut={isLoggingOut}
              />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />

        <Route path="*" element={<Navigate to={isAuthenticated ? '/app' : '/login'} replace />} />
      </Routes>
    </ToastProvider>
  );
}
