import {
  isUserActiveAndValid,
  isUserAdmin,
  normalizeAdminFlag,
  normalizeAuthUser,
  type AdminFlag,
  type AuthUser,
} from '../../user/api/authApi';
import type { NavSection, RoleSession } from '../../admin/types';

export type UserCategory = 'admin' | 'captain' | 'member';
export type ProjectScopedRole = 'CAPTAIN' | 'MEMBER' | null;

export interface UserPermissions {
  isValid: boolean;
  isAdmin: boolean;
  userCategory: UserCategory;
  canAccessAdminConsole: boolean;
  canReviewIdeas: boolean;
  canCreateProject: boolean;
  canManageWorkflow: boolean;
  canCreateIdea: boolean;
  canReadWorkspace: boolean;
}

export interface ProjectMembershipRecord {
  userId?: string | number | null;
  user_id?: string | number | null;
  employeeId?: string | number | null;
  email?: string | null;
  role?: string | null;
  member_role?: string | null;
  isCaptain?: boolean | string | number | null;
  is_captain?: boolean | string | number | null;
  isActive?: boolean | string | number | null;
  is_active?: boolean | string | number | null;
  isDeleted?: boolean | string | number | null;
  is_deleted?: boolean | string | number | null;
}

export interface ProjectPermissionInput {
  id?: string | number;
  captainEmail?: string | null;
  captain_email?: string | null;
  captainId?: string | number | null;
  captain_id?: string | number | null;
  team?: ReadonlyArray<ProjectMembershipRecord> | null;
  members?: ReadonlyArray<ProjectMembershipRecord> | null;
}

export interface ProjectPermissions {
  isMember: boolean;
  isProjectCaptain: boolean;
  memberRole: ProjectScopedRole;
  canViewProject: boolean;
  canParticipateInProject: boolean;
  canManageProjectAsCaptain: boolean;
}

export function parseFlag(raw: unknown, defaultValue = false): boolean {
  if (raw === undefined || raw === null || raw === '') return defaultValue;
  if (raw === true || raw === 1) return true;
  if (raw === false || raw === 0) return false;
  if (typeof raw === 'string') {
    const normalized = raw.trim().toUpperCase();
    if (normalized === 'Y' || normalized === 'YES' || normalized === 'TRUE' || normalized === '1') {
      return true;
    }
    if (normalized === 'N' || normalized === 'NO' || normalized === 'FALSE' || normalized === '0') {
      return false;
    }
  }
  return defaultValue;
}

export function normalizeAuthUserProfile(
  rawUser: AuthUser,
  fallbackUser?: AuthUser | null,
): AuthUser {
  return normalizeAuthUser(rawUser, fallbackUser);
}

export function isValidActiveUser(user?: Partial<AuthUser> | null): boolean {
  return isUserActiveAndValid(user);
}

export function isCaptainFlagSet(user?: Partial<AuthUser> | null): boolean {
  if (!user) return false;
  const raw =
    user.isCaptain !== undefined && user.isCaptain !== null && user.isCaptain !== ''
      ? user.isCaptain
      : user.is_captain;
  return parseFlag(raw, false);
}

export function getUserCategory(user?: Partial<AuthUser> | null): UserCategory {
  if (isUserAdmin(user)) return 'admin';
  if (isCaptainFlagSet(user)) return 'captain';
  return 'member';
}

export function getUserPermissions(user?: Partial<AuthUser> | null): UserPermissions {
  const isValid = isValidActiveUser(user);
  const isAdmin = isValid && isUserAdmin(user);
  const userCategory = getUserCategory(user);

  return {
    isValid,
    isAdmin,
    userCategory,
    canAccessAdminConsole: isAdmin,
    canReviewIdeas: isAdmin,
    canCreateProject: isAdmin,
    canManageWorkflow: isAdmin,
    // Admin accounts are strictly blocked from creating/submitting ideas
    canCreateIdea: isValid && !isAdmin,
    canReadWorkspace: isValid,
  };
}

function sameEmail(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const left = a.trim().toLowerCase();
  const right = b.trim().toLowerCase();
  return Boolean(left && right && left === right);
}

function sameId(a?: string | number | null, b?: string | number | null): boolean {
  if (a === undefined || a === null || b === undefined || b === null) return false;
  const left = String(a).trim();
  const right = String(b).trim();
  return Boolean(left && right && left === right);
}

function isMembershipRecordActive(record: ProjectMembershipRecord): boolean {
  const active = parseFlag(record.isActive ?? record.is_active, true);
  const deleted = parseFlag(record.isDeleted ?? record.is_deleted, false);
  return active && !deleted;
}

function isMembershipRecordCaptain(record: ProjectMembershipRecord): boolean {
  if (parseFlag(record.isCaptain ?? record.is_captain, false)) return true;
  const rawRole = (record.member_role ?? record.role ?? '').trim().toUpperCase();
  return rawRole === 'CAPTAIN';
}

function matchesProjectUser(
  record: ProjectMembershipRecord,
  user: Partial<AuthUser>,
): boolean {
  const userEmail = user.email || user.user_email || '';
  return (
    sameEmail(record.email, userEmail) ||
    sameId(record.userId ?? record.user_id, user.id) ||
    sameId(record.employeeId, user.id)
  );
}

/**
 * Evaluates project-scoped permissions strictly against THIS project's membership.
 * Global `user.isCaptain` / `user.is_captain` NEVER grants Captain rights across projects.
 */
export function getProjectPermissions(
  project: ProjectPermissionInput | null | undefined,
  user: Partial<AuthUser> | null | undefined,
): ProjectPermissions {
  const isValid = isValidActiveUser(user);
  const isAdmin = isValid && isUserAdmin(user);

  if (!project || !user || !isValid) {
    return {
      isMember: false,
      isProjectCaptain: false,
      memberRole: null,
      canViewProject: false,
      canParticipateInProject: false,
      canManageProjectAsCaptain: false,
    };
  }

  const userEmail = user.email || user.user_email || '';
  const allRecords = [
    ...(Array.isArray(project.team) ? project.team : []),
    ...(Array.isArray(project.members) ? project.members : []),
  ];

  const matchingRecords = allRecords.filter(
    (record) => isMembershipRecordActive(record) && matchesProjectUser(record, user),
  );

  const explicitCaptainByIdOrEmail =
    sameId(project.captainId ?? project.captain_id, user.id) ||
    sameEmail(project.captainEmail ?? project.captain_email, userEmail);

  const captainFromMembership = matchingRecords.some((record) =>
    isMembershipRecordCaptain(record),
  );

  const hasAnyActiveMembership = matchingRecords.length > 0 || explicitCaptainByIdOrEmail;
  const isProjectCaptain = captainFromMembership || explicitCaptainByIdOrEmail;
  const memberRole: ProjectScopedRole = isProjectCaptain
    ? 'CAPTAIN'
    : hasAnyActiveMembership
      ? 'MEMBER'
      : null;

  return {
    isMember: hasAnyActiveMembership,
    isProjectCaptain,
    memberRole,
    canViewProject: hasAnyActiveMembership || isAdmin,
    canParticipateInProject: hasAnyActiveMembership,
    canManageProjectAsCaptain: isProjectCaptain,
  };
}

const PUBLIC_AUTH_PATHS = new Set<string>([
  '/',
  '/login',
  '/register',
  '/verify-email',
  '/registration-success',
  '/forgot-password',
  '/reset-password',
]);

/**
 * Validates and normalizes an intended redirect target so:
 * - external / protocol-relative / unsafe URLs are rejected
 * - non-admin users cannot be bounced into /admin/*
 * - admin users cannot be bounced into /app/ideas/new
 * - auth routes themselves are never treated as post-login targets
 */
export function sanitizeIntendedDestination(
  rawTarget: unknown,
  user: Partial<AuthUser> | null | undefined,
): string | null {
  if (typeof rawTarget !== 'string') return null;
  const trimmed = rawTarget.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, 'http://aihub.local');
  } catch {
    return null;
  }
  if (parsed.origin !== 'http://aihub.local') {
    return null;
  }

  const normalizedPathname = parsed.pathname.replace(/\/+$/, '') || '/';
  if (PUBLIC_AUTH_PATHS.has(normalizedPathname)) {
    return null;
  }

  const perms = getUserPermissions(user);
  if (!perms.isValid) {
    return null;
  }

  if (normalizedPathname === '/admin' || normalizedPathname.startsWith('/admin/')) {
    if (!perms.canAccessAdminConsole) {
      return null;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  }

  if (normalizedPathname === '/app/ideas/new' && !perms.canCreateIdea) {
    return null;
  }

  if (normalizedPathname === '/app' || normalizedPathname.startsWith('/app/')) {
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  }

  return null;
}

export function isDevRoleSwitcherEnabled(): boolean {
  return Boolean(import.meta.env?.DEV);
}

export function resolveEffectiveAdminSession(params: {
  realUser: AuthUser | null | undefined;
  persistedSession: RoleSession;
  isDev?: boolean;
}): RoleSession {
  const { realUser, persistedSession, isDev = isDevRoleSwitcherEnabled() } = params;
  const fallbackName = realUser?.userName?.trim() || realUser?.user_name?.trim() || 'Admin';
  const fallbackEmail = realUser?.email?.trim() || realUser?.user_email?.trim() || '';

  if (!isDev || persistedSession.role === 'Admin' || !persistedSession.role) {
    return {
      role: isUserAdmin(realUser) ? 'Admin' : 'Member',
      userName: fallbackName,
      userEmail: fallbackEmail,
      functionalTeam: persistedSession.functionalTeam || 'Spark Me',
    };
  }

  return persistedSession;
}

export function isAdminPreviewMismatch(
  realUser: Partial<AuthUser> | null | undefined,
  effectiveSession: RoleSession,
): boolean {
  if (!isDevRoleSwitcherEnabled()) return false;
  return isUserAdmin(realUser) && effectiveSession.role !== 'Admin';
}

export function canExecuteAdminMutation(
  realUser: Partial<AuthUser> | null | undefined,
  effectiveSession: RoleSession,
): boolean {
  if (!isValidActiveUser(realUser) || !isUserAdmin(realUser)) {
    return false;
  }
  if (!isDevRoleSwitcherEnabled()) {
    return true;
  }
  return effectiveSession.role === 'Admin';
}

export const ADMIN_SECTION_LABELS: Record<NavSection, string> = {
  overview: 'Overview',
  ideas: 'Idea Approvals',
  projects: 'Projects',
  teams: 'Teams',
  documents: 'Documents',
  directory: 'Directory',
  workflow: 'Workflow Settings',
  settings: 'Hub Settings',
};

export type NormalizedAdminFlag = AdminFlag;
export { normalizeAdminFlag };
