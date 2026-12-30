import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { AuthUser } from '../../user/api/authApi';
import { useAuth } from '../auth/AuthContext';
import {
  getProjectPermissions,
  isValidActiveUser,
  sanitizeIntendedDestination,
  type ProjectPermissionInput,
} from '../auth/permissions';
import { isAdminPath, navigateAcrossPortal, ROUTES } from './routes';

export function CrossPortalRedirect({
  to,
  label = 'Redirecting...',
  replace = true,
}: {
  to: string;
  label?: string;
  replace?: boolean;
}) {
  useEffect(() => {
    navigateAcrossPortal(to, { replace });
  }, [to, replace]);

  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-[var(--page-bg,var(--token-bg-canvas,#0b1116))] text-[var(--text,var(--token-ink,#f8fafc))] px-4">
      <div
        role="status"
        aria-live="polite"
        className="flex flex-col items-center justify-center gap-3 text-center"
      >
        <span
          aria-hidden="true"
          className="w-7 h-7 rounded-full border-2 border-[var(--accent,#00c8b3)] border-t-transparent animate-spin"
        />
        <p className="font-body text-[0.9375rem] opacity-80">{label}</p>
      </div>
    </div>
  );
}

function getIntendedDestinationFromLocation(
  location: ReturnType<typeof useLocation>,
  user: Partial<AuthUser> | null,
): string | null {
  const search = new URLSearchParams(location.search);
  const nextQuery = search.get('next');
  const fromState =
    typeof (location.state as { from?: unknown } | null)?.from === 'string'
      ? (location.state as { from: string }).from
      : null;

  return (
    sanitizeIntendedDestination(fromState, user) ??
    sanitizeIntendedDestination(nextQuery, user)
  );
}

/**
 * Wraps public auth pages (/login, /register, etc.).
 * Authenticated valid users are redirected to their intended destination (when authorized)
 * or their default role landing route (/admin for Admins, /app for Captains/Members).
 */
export function PublicRoute({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, permissions } = useAuth();
  const location = useLocation();

  if (!isAuthenticated || !user || !isValidActiveUser(user)) {
    return <>{children}</>;
  }

  const intended = getIntendedDestinationFromLocation(location, user);
  const target = intended ?? (permissions.isAdmin ? ROUTES.admin.overview : ROUTES.app.root);

  if (isAdminPath(target) && !isAdminPath(location.pathname)) {
    return <CrossPortalRedirect to={target} label="Redirecting to Admin Console..." />;
  }

  if (!isAdminPath(target) && isAdminPath(location.pathname)) {
    return <CrossPortalRedirect to={target} label="Redirecting to AI Hub..." />;
  }

  return <Navigate to={target} replace />;
}

/**
 * Requires an active, non-deleted authenticated user.
 * Redirects to /login while preserving intended destination for post-login restoration.
 */
export function AuthenticatedRoute({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, isRestoringSession } = useAuth();
  const location = useLocation();

  if (isRestoringSession) {
    return null;
  }

  if (!isAuthenticated || !user || !isValidActiveUser(user)) {
    const intended = `${location.pathname}${location.search}${location.hash}`;
    if (isAdminPath(location.pathname)) {
      const loginTarget = `${ROUTES.public.login}?next=${encodeURIComponent(intended)}`;
      return <CrossPortalRedirect to={loginTarget} label="Redirecting to login..." />;
    }
    return <Navigate to={ROUTES.public.login} replace state={{ from: intended }} />;
  }

  return <>{children}</>;
}

/**
 * Requires an authenticated Admin user (`is_admin = 'Y'`).
 * Unauthenticated -> /login; authenticated non-admin -> /app.
 */
export function AdminRoute({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, isRestoringSession, permissions } = useAuth();
  const location = useLocation();

  if (isRestoringSession) {
    return null;
  }

  if (!isAuthenticated || !user || !isValidActiveUser(user)) {
    const intended = `${location.pathname}${location.search}${location.hash}`;
    if (isAdminPath(location.pathname)) {
      return (
        <CrossPortalRedirect
          to={`${ROUTES.public.login}?next=${encodeURIComponent(intended)}`}
          label="Redirecting to login..."
        />
      );
    }
    return <Navigate to={ROUTES.public.login} replace state={{ from: intended }} />;
  }

  if (!permissions.isAdmin) {
    if (isAdminPath(location.pathname)) {
      return <CrossPortalRedirect to={ROUTES.app.root} label="Redirecting to employee portal..." />;
    }
    return <Navigate to={ROUTES.app.root} replace />;
  }

  return <>{children}</>;
}

/**
 * Blocks Admin accounts from accessing /app/ideas/new or idea creation flows.
 */
export function IdeaCreationRoute({
  children,
  redirectTo = ROUTES.app.ideas,
}: {
  children: ReactNode;
  redirectTo?: string;
}) {
  const { user, isAuthenticated, permissions } = useAuth();

  if (!isAuthenticated || !user || !isValidActiveUser(user)) {
    return <Navigate to={ROUTES.public.login} replace />;
  }

  if (!permissions.canCreateIdea) {
    return (
      <Navigate
        to={redirectTo}
        replace
        state={{
          adminIdeaBlockedMessage:
            'Admins review and approve ideas in Idea Approvals and cannot create new ideas.',
        }}
      />
    );
  }

  return <>{children}</>;
}

/**
 * Enforces project-scoped membership access for /app/projects/:projectId.
 * Non-members (unless Admin) are blocked even if they have a global is_captain flag.
 */
export function ProjectMemberRoute({
  project,
  user,
  isLoading = false,
  renderForbidden,
  children,
}: {
  project: ProjectPermissionInput | null | undefined;
  user: AuthUser | null | undefined;
  isLoading?: boolean;
  renderForbidden: () => ReactNode;
  children: ReactNode;
}) {
  if (isLoading) {
    return <>{children}</>;
  }

  const projectPerms = getProjectPermissions(project, user);
  if (project && !projectPerms.canViewProject) {
    return <>{renderForbidden()}</>;
  }

  return <>{children}</>;
}

/**
 * Enforces project-scoped Captain authority on a specific project.
 * Only renders children (or enables Captain controls) when the user is Captain ON THAT PROJECT.
 */
export function ProjectCaptainRoute({
  project,
  user,
  fallback = null,
  children,
}: {
  project: ProjectPermissionInput | null | undefined;
  user: AuthUser | null | undefined;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const projectPerms = getProjectPermissions(project, user);
  if (!projectPerms.canManageProjectAsCaptain) {
    return <>{fallback}</>;
  }
  return <>{children}</>;
}
