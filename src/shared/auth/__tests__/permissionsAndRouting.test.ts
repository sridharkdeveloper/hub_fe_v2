import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isUserActiveAndValid,
  isUserAdmin,
  normalizeAuthUser,
  type AuthUser,
} from '../../../user/api/authApi.ts';
import {
  canExecuteAdminMutation,
  getProjectPermissions,
  getUserPermissions,
  isValidActiveUser,
  resolveEffectiveAdminSession,
  sanitizeIntendedDestination,
} from '../permissions.ts';
import {
  buildArticleDetailPath,
  buildIdeaDetailPath,
  buildProjectDetailPath,
  getAdminPathForSection,
  getAdminSectionFromPath,
  ROUTES,
} from '../../routing/routes.ts';

const activeAdmin: AuthUser = normalizeAuthUser({
  id: 1,
  userName: 'Alice Admin',
  email: 'alice@company.com',
  is_admin: 'Y',
  is_captain: 'N',
  is_active: 'Y',
  is_deleted: 'N',
});

const activeCaptain: AuthUser = normalizeAuthUser({
  id: 2,
  userName: 'Bob Captain',
  email: 'bob@company.com',
  is_admin: 'N',
  is_captain: 'Y',
  is_active: 'Y',
  is_deleted: 'N',
});

const activeMember: AuthUser = normalizeAuthUser({
  id: 3,
  userName: 'Carol Member',
  email: 'carol@company.com',
  is_admin: 'N',
  is_captain: 'N',
  is_active: 'Y',
  is_deleted: 'N',
});

test('user normalization and active/deleted checks', () => {
  assert.equal(isUserAdmin(activeAdmin), true);
  assert.equal(isUserAdmin(activeCaptain), false);
  assert.equal(isUserActiveAndValid(activeAdmin), true);

  const inactiveAdmin = normalizeAuthUser({
    id: 1,
    userName: 'Alice Admin',
    email: 'alice@company.com',
    is_admin: 'Y',
    is_active: 'N',
    is_deleted: 'N',
  });
  const deletedMember = normalizeAuthUser({
    id: 3,
    userName: 'Carol Member',
    email: 'carol@company.com',
    is_admin: 'N',
    is_active: 'Y',
    is_deleted: 'Y',
  });
  const inactiveCamel = normalizeAuthUser({
    id: 4,
    userName: 'Dave',
    email: 'dave@company.com',
    isActive: false,
    isDeleted: false,
  });
  assert.equal(isValidActiveUser(inactiveAdmin), false);
  assert.equal(isValidActiveUser(deletedMember), false);
  assert.equal(isValidActiveUser(inactiveCamel), false);
});

test('role permissions enforce admin vs employee idea creation and admin access', () => {
  const adminPerms = getUserPermissions(activeAdmin);
  assert.equal(adminPerms.isAdmin, true);
  assert.equal(adminPerms.canAccessAdminConsole, true);
  assert.equal(adminPerms.canReviewIdeas, true);
  assert.equal(adminPerms.canCreateProject, true);
  assert.equal(adminPerms.canManageWorkflow, true);
  assert.equal(adminPerms.canCreateIdea, false);
  assert.equal(adminPerms.canReadWorkspace, true);

  const captainPerms = getUserPermissions(activeCaptain);
  assert.equal(captainPerms.isAdmin, false);
  assert.equal(captainPerms.userCategory, 'captain');
  assert.equal(captainPerms.canAccessAdminConsole, false);
  assert.equal(captainPerms.canCreateIdea, true);

  const memberPerms = getUserPermissions(activeMember);
  assert.equal(memberPerms.isAdmin, false);
  assert.equal(memberPerms.userCategory, 'member');
  assert.equal(memberPerms.canAccessAdminConsole, false);
  assert.equal(memberPerms.canCreateIdea, true);

  const inactiveAdminPerms = getUserPermissions({ ...activeAdmin, is_active: 'N', isActive: 'N' });
  assert.equal(inactiveAdminPerms.isValid, false);
  assert.equal(inactiveAdminPerms.canAccessAdminConsole, false);
  assert.equal(inactiveAdminPerms.canCreateIdea, false);
});

test('project permissions are strictly project-scoped and ignore global is_captain', () => {
  const projectA = {
    id: 'p-1',
    captainEmail: 'bob@company.com',
    team: [
      { userId: '2', email: 'bob@company.com', member_role: 'CAPTAIN', is_active: 'Y', is_deleted: 'N' },
      { userId: '3', email: 'carol@company.com', member_role: 'MEMBER', is_active: 'Y', is_deleted: 'N' },
    ],
  };

  const projectB = {
    id: 'p-2',
    captainEmail: 'carol@company.com',
    team: [
      { userId: '3', email: 'carol@company.com', member_role: 'CAPTAIN', is_active: 'Y', is_deleted: 'N' },
      { userId: '2', email: 'bob@company.com', member_role: 'MEMBER', is_active: 'Y', is_deleted: 'N' },
    ],
  };

  const projectC = {
    id: 'p-3',
    captainEmail: 'other@company.com',
    team: [
      { userId: '99', email: 'other@company.com', member_role: 'CAPTAIN', is_active: 'Y', is_deleted: 'N' },
      // Inactive membership should not grant access
      { userId: '2', email: 'bob@company.com', member_role: 'CAPTAIN', is_active: 'N', is_deleted: 'N' },
    ],
  };

  // Global Captain Bob on Project A (Captain)
  const bobOnA = getProjectPermissions(projectA, activeCaptain);
  assert.equal(bobOnA.isMember, true);
  assert.equal(bobOnA.isProjectCaptain, true);
  assert.equal(bobOnA.memberRole, 'CAPTAIN');
  assert.equal(bobOnA.canManageProjectAsCaptain, true);
  assert.equal(bobOnA.canParticipateInProject, true);
  assert.equal(bobOnA.canViewProject, true);

  // Global Captain Bob on Project B (Member) -> NOT Captain on B
  const bobOnB = getProjectPermissions(projectB, activeCaptain);
  assert.equal(bobOnB.isMember, true);
  assert.equal(bobOnB.isProjectCaptain, false);
  assert.equal(bobOnB.memberRole, 'MEMBER');
  assert.equal(bobOnB.canManageProjectAsCaptain, false);
  assert.equal(bobOnB.canParticipateInProject, true);

  // Global Captain Bob on Project C (Not an active member) -> NO access
  const bobOnC = getProjectPermissions(projectC, activeCaptain);
  assert.equal(bobOnC.isMember, false);
  assert.equal(bobOnC.isProjectCaptain, false);
  assert.equal(bobOnC.canManageProjectAsCaptain, false);
  assert.equal(bobOnC.canParticipateInProject, false);
  assert.equal(bobOnC.canViewProject, false);

  // Admin can read Project C without Captain/Member participation mutations
  const adminOnC = getProjectPermissions(projectC, activeAdmin);
  assert.equal(adminOnC.canViewProject, true);
  assert.equal(adminOnC.isMember, false);
  assert.equal(adminOnC.canParticipateInProject, false);
  assert.equal(adminOnC.canManageProjectAsCaptain, false);
});

test('intended destination sanitization blocks open redirects and cross-role leaks', () => {
  assert.equal(sanitizeIntendedDestination('https://evil.com', activeAdmin), null);
  assert.equal(sanitizeIntendedDestination('//evil.com', activeAdmin), null);
  assert.equal(sanitizeIntendedDestination('/login', activeMember), null);
  assert.equal(sanitizeIntendedDestination('/admin/projects', activeMember), null);
  assert.equal(sanitizeIntendedDestination('/admin/projects', activeAdmin), '/admin/projects');
  assert.equal(sanitizeIntendedDestination('/app/ideas/new', activeAdmin), null);
  assert.equal(sanitizeIntendedDestination('/app/ideas/new', activeMember), '/app/ideas/new');
  assert.equal(sanitizeIntendedDestination('/app/projects/42?substage=s1', activeCaptain), '/app/projects/42?substage=s1');
});

test('centralized route builders and admin section resolvers', () => {
  assert.equal(getAdminSectionFromPath('/admin'), 'overview');
  assert.equal(getAdminSectionFromPath('/admin/overview'), 'overview');
  assert.equal(getAdminSectionFromPath('/admin/idea-approvals'), 'ideas');
  assert.equal(getAdminSectionFromPath('/admin/ideas'), 'ideas');
  assert.equal(getAdminSectionFromPath('/admin/articles'), 'overview');
  assert.equal(getAdminPathForSection('ideas'), ROUTES.admin.ideaApprovals);
  assert.equal(buildIdeaDetailPath('idea-7', { comments: true }), '/app/ideas/idea-7?comments=1');
  assert.equal(buildArticleDetailPath('art-3'), '/app/articles/art-3');
  assert.equal(buildProjectDetailPath('p-1', 'sub-2'), '/app/projects/p-1?substage=sub-2');
});

test('effective admin session ignores persisted preview overrides when not in dev mode', () => {
  const captainPreviewSession = {
    role: 'Captain' as const,
    userName: 'Fake Preview',
    userEmail: 'fake@company.com',
    functionalTeam: 'Ping Me' as const,
  };

  const prodResolved = resolveEffectiveAdminSession({
    realUser: activeAdmin,
    persistedSession: captainPreviewSession,
    isDev: false,
  });
  assert.equal(prodResolved.role, 'Admin');
  assert.equal(prodResolved.userName, 'Alice Admin');
  assert.equal(canExecuteAdminMutation(activeAdmin, prodResolved), true);
  assert.equal(canExecuteAdminMutation(activeCaptain, prodResolved), false);

  const devAdminResolved = resolveEffectiveAdminSession({
    realUser: activeAdmin,
    persistedSession: {
      role: 'Admin',
      userName: 'Priya Nair',
      userEmail: 'priya.nair@liminalityglobal.com',
      functionalTeam: 'Spark Me',
    },
    isDev: true,
  });
  assert.equal(devAdminResolved.role, 'Admin');
  assert.equal(devAdminResolved.userName, 'Alice Admin');
  assert.equal(devAdminResolved.userEmail, 'alice@company.com');

  const devPreviewResolved = resolveEffectiveAdminSession({
    realUser: activeAdmin,
    persistedSession: captainPreviewSession,
    isDev: true,
  });
  assert.equal(devPreviewResolved.role, 'Captain');
  assert.equal(devPreviewResolved.userName, 'Fake Preview');
});

test('unified theme helpers persist and apply theme uniformly across user and admin keys', async () => {
  const store = new Map<string, string>();
  const attrs = new Map<string, string>();
  const classes = new Set<string>();
  const style: Record<string, string> = {};

  (globalThis as Record<string, unknown>).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {},
    removeEventListener() {},
  };
  (globalThis as Record<string, unknown>).document = {
    documentElement: {
      setAttribute: (k: string, v: string) => attrs.set(k, v),
      getAttribute: (k: string) => attrs.get(k) ?? null,
      classList: {
        add: (c: string) => classes.add(c),
        remove: (c: string) => classes.delete(c),
        contains: (c: string) => classes.has(c),
      },
      style,
    },
  };

  const themeMod = await import('../../theme/theme.ts');
  // Legacy admin key migrates cleanly when canonical key is absent
  store.set(themeMod.LEGACY_ADMIN_THEME_KEY, 'dark');
  assert.equal(themeMod.getSavedTheme(), 'dark');
  assert.equal(store.get(themeMod.THEME_STORAGE_KEY), 'dark');

  // Saving dark sets both keys and both DOM mechanisms
  themeMod.saveThemePreference('dark');
  assert.equal(store.get(themeMod.THEME_STORAGE_KEY), 'dark');
  assert.equal(store.get(themeMod.LEGACY_ADMIN_THEME_KEY), 'dark');
  assert.equal(attrs.get('data-theme'), 'dark');
  assert.equal(classes.has('dark'), true);
  assert.equal(style.colorScheme, 'dark');

  // Switching to light clears .dark and updates data-theme & both keys
  themeMod.saveThemePreference('light');
  assert.equal(store.get(themeMod.THEME_STORAGE_KEY), 'light');
  assert.equal(store.get(themeMod.LEGACY_ADMIN_THEME_KEY), 'light');
  assert.equal(attrs.get('data-theme'), 'light');
  assert.equal(classes.has('dark'), false);
  assert.equal(style.colorScheme, 'light');

  delete (globalThis as Record<string, unknown>).window;
  delete (globalThis as Record<string, unknown>).document;
});

