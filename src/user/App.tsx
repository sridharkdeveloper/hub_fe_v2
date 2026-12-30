import { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../shared/auth/AuthContext';
import {
  AdminRoute,
  AuthenticatedRoute,
  CrossPortalRedirect,
  IdeaCreationRoute,
  PublicRoute,
} from '../shared/routing/RouteGuards';
import { ROUTES } from '../shared/routing/routes';
import type { AuthUser } from './api/authApi';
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
  from?: string;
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
      navigate(`${location.pathname}${location.search}`, {
        replace: true,
        state: {
          ...(state.email ? { email: state.email } : {}),
          ...(state.from ? { from: state.from } : {}),
        },
      });
    }
  }, [location.pathname, location.search, state?.banner, state?.email, state?.from, navigate]);

  return (
    <AuthLayout activeStage={1} ariaLabel="Employee login form">
      <AuthFormStep
        key="login"
        mode="login"
        initialEmail={state?.email ?? ''}
        initialBanner={banner}
        onModeChange={(nextMode) => {
          if (nextMode === 'register') {
            navigate(ROUTES.public.register);
          }
        }}
        onRegisterSuccess={() => {}}
        onLoginSuccess={onLoginSuccess}
        onEmailNotVerified={(email) =>
          navigate(ROUTES.public.verifyEmail, {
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
          navigate(ROUTES.public.forgotPassword, {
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
            navigate(ROUTES.public.login, {
              state: nextEmail ? ({ email: nextEmail } satisfies LoginLocationState) : undefined,
            });
          }
        }}
        onRegisterSuccess={({ email, resendAfterSeconds }) =>
          navigate(ROUTES.public.verifyEmail, {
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
    return <Navigate to={ROUTES.public.register} replace />;
  }

  return (
    <AuthLayout activeStage={2} ariaLabel="Confirm registration form">
      <ConfirmRegistrationStep
        targetEmail={email}
        initialResendAfterSeconds={state?.resendAfterSeconds ?? 0}
        initialBanner={state?.banner ?? null}
        initialBannerIsError={state?.isErrorBanner ?? false}
        onMissingEmail={() => navigate(ROUTES.public.register, { replace: true })}
        onConfirmSuccess={() =>
          navigate(ROUTES.public.registrationSuccess, {
            replace: true,
            state: { email, verified: true } satisfies RegistrationSuccessLocationState,
          })
        }
        onBackToRegister={() => navigate(ROUTES.public.register)}
      />
    </AuthLayout>
  );
}

function RegistrationSuccessRoute() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state as RegistrationSuccessLocationState | null) ?? null;

  if (!state?.verified) {
    return <Navigate to={ROUTES.public.login} replace />;
  }

  return (
    <AuthLayout activeStage={3} ariaLabel="Registration successful">
      <RegistrationSuccessStep
        onGoToLogin={() =>
          navigate(ROUTES.public.login, {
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
          navigate(ROUTES.public.resetPassword, {
            state: {
              email,
              resendAfterSeconds,
              banner: 'If this email is registered, a code has been sent.',
            } satisfies ResetPasswordLocationState,
          })
        }
        onBackToLogin={() => navigate(ROUTES.public.login)}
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
    return <Navigate to={ROUTES.public.forgotPassword} replace />;
  }

  return (
    <AuthLayout activeStage={2} ariaLabel="Reset password form">
      <ResetPasswordStep
        email={email}
        initialResendAfterSeconds={state?.resendAfterSeconds ?? 0}
        initialBanner={state?.banner ?? null}
        onMissingEmail={() => navigate(ROUTES.public.forgotPassword, { replace: true })}
        onChangeEmail={() =>
          navigate(ROUTES.public.forgotPassword, {
            state: { email } satisfies ForgotPasswordLocationState,
          })
        }
        onSuccess={(resetEmail) =>
          navigate(ROUTES.public.login, {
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

function WorkspaceElement({
  section,
}: {
  section:
    | 'ideas'
    | 'idea-new'
    | 'idea-detail'
    | 'articles'
    | 'article-detail'
    | 'projects'
    | 'project-detail';
}) {
  const navigate = useNavigate();
  const { user, updateUser, logout, isLoggingOut } = useAuth();

  const handleLogout = useCallback(async () => {
    await logout();
    navigate(ROUTES.public.login, { replace: true });
  }, [logout, navigate]);

  if (!user) return null;

  return (
    <AiHubWorkspace
      user={user}
      section={section}
      onUserUpdated={updateUser}
      onLogout={handleLogout}
      isLoggingOut={isLoggingOut}
    />
  );
}

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    user,
    isAuthenticated,
    isRestoringSession,
    permissions,
    loginSuccess,
    setSessionExpiredCallback,
  } = useAuth();

  useEffect(() => {
    setSessionExpiredCallback(() => {
      navigate(ROUTES.public.login, { replace: true });
    });
    return () => {
      setSessionExpiredCallback(null);
    };
  }, [navigate, setSessionExpiredCallback]);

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

  return (
    <ToastProvider>
      <Routes>
        <Route
          path={ROUTES.root}
          element={
            isAuthenticated && user ? (
              permissions.isAdmin ? (
                <CrossPortalRedirect
                  to={ROUTES.admin.overview}
                  label="Redirecting to Admin Console..."
                />
              ) : (
                <Navigate to={ROUTES.app.root} replace />
              )
            ) : (
              <Navigate to={ROUTES.public.login} replace />
            )
          }
        />

        <Route
          path={ROUTES.public.login}
          element={
            <PublicRoute>
              <LoginRoute onLoginSuccess={loginSuccess} />
            </PublicRoute>
          }
        />

        <Route
          path={ROUTES.public.register}
          element={
            <PublicRoute>
              <RegisterRoute />
            </PublicRoute>
          }
        />

        <Route
          path={ROUTES.public.verifyEmail}
          element={
            <PublicRoute>
              <VerifyEmailRoute />
            </PublicRoute>
          }
        />

        <Route
          path={ROUTES.public.registrationSuccess}
          element={
            <PublicRoute>
              <RegistrationSuccessRoute />
            </PublicRoute>
          }
        />

        <Route
          path={ROUTES.public.forgotPassword}
          element={
            <PublicRoute>
              <ForgotPasswordRoute />
            </PublicRoute>
          }
        />

        <Route
          path={ROUTES.public.resetPassword}
          element={
            <PublicRoute>
              <ResetPasswordRoute />
            </PublicRoute>
          }
        />

        {/* Employee AI Hub Workspace routes */}
        <Route
          path={ROUTES.app.root}
          element={
            <AuthenticatedRoute>
              <WorkspaceElement section="ideas" />
            </AuthenticatedRoute>
          }
        />
        <Route
          path={ROUTES.app.ideas}
          element={
            <AuthenticatedRoute>
              <WorkspaceElement section="ideas" />
            </AuthenticatedRoute>
          }
        />
        <Route
          path={ROUTES.app.ideaNew}
          element={
            <AuthenticatedRoute>
              <IdeaCreationRoute>
                <WorkspaceElement section="idea-new" />
              </IdeaCreationRoute>
            </AuthenticatedRoute>
          }
        />
        <Route
          path={ROUTES.app.ideaDetail}
          element={
            <AuthenticatedRoute>
              <WorkspaceElement section="idea-detail" />
            </AuthenticatedRoute>
          }
        />
        <Route
          path={ROUTES.app.articles}
          element={
            <AuthenticatedRoute>
              <WorkspaceElement section="articles" />
            </AuthenticatedRoute>
          }
        />
        <Route
          path={ROUTES.app.articleDetail}
          element={
            <AuthenticatedRoute>
              <WorkspaceElement section="article-detail" />
            </AuthenticatedRoute>
          }
        />
        <Route
          path={ROUTES.app.projects}
          element={
            <AuthenticatedRoute>
              <WorkspaceElement section="projects" />
            </AuthenticatedRoute>
          }
        />
        <Route
          path={ROUTES.app.projectDetail}
          element={
            <AuthenticatedRoute>
              <WorkspaceElement section="project-detail" />
            </AuthenticatedRoute>
          }
        />

        {/* Admin MPA handover route */}
        <Route
          path="/admin/*"
          element={
            <AdminRoute>
              <CrossPortalRedirect
                to={`${location.pathname}${location.search}${location.hash}`}
                label="Redirecting to Admin Dashboard..."
              />
            </AdminRoute>
          }
        />

        <Route
          path="*"
          element={
            isAuthenticated && user ? (
              permissions.isAdmin ? (
                <CrossPortalRedirect
                  to={ROUTES.admin.overview}
                  label="Redirecting to Admin Console..."
                />
              ) : (
                <Navigate to={ROUTES.app.root} replace />
              )
            ) : (
              <Navigate to={ROUTES.public.login} replace />
            )
          }
        />
      </Routes>
    </ToastProvider>
  );
}
