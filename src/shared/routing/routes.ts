import type { NavSection } from '../../admin/types';

export const ROUTES = {
  root: '/',
  public: {
    login: '/login',
    register: '/register',
    verifyEmail: '/verify-email',
    registrationSuccess: '/registration-success',
    forgotPassword: '/forgot-password',
    resetPassword: '/reset-password',
  },
  admin: {
    root: '/admin',
    overview: '/admin/overview',
    ideaApprovals: '/admin/idea-approvals',
    ideaChangeRequests: '/admin/ideas/:ideaId/change-requests',
    legacyIdeas: '/admin/ideas',
    projects: '/admin/projects',
    teams: '/admin/teams',
    documents: '/admin/documents',
    directory: '/admin/directory',
    workflow: '/admin/workflow',
    settings: '/admin/settings',
  },
  app: {
    root: '/app',
    ideas: '/app/ideas',
    ideaNew: '/app/ideas/new',
    ideaDetail: '/app/ideas/:ideaId',
    articles: '/app/articles',
    articleDetail: '/app/articles/:articleId',
    projects: '/app/projects',
    projectDetail: '/app/projects/:projectId',
  },
} as const;

export function buildIdeaDetailPath(ideaId: string | number, options?: { comments?: boolean }): string {
  const base = `/app/ideas/${encodeURIComponent(String(ideaId))}`;
  return options?.comments ? `${base}?comments=1` : base;
}

export function buildAdminIdeaChangeRequestsPath(ideaId: string | number): string {
  return `/admin/ideas/${encodeURIComponent(String(ideaId))}/change-requests`;
}

export function buildArticleDetailPath(
  articleId: string | number,
  options?: { comments?: boolean },
): string {
  const base = `/app/articles/${encodeURIComponent(String(articleId))}`;
  return options?.comments ? `${base}?comments=1` : base;
}

export function buildProjectDetailPath(
  projectId: string | number,
  substageId?: string | null,
): string {
  const base = `/app/projects/${encodeURIComponent(String(projectId))}`;
  return substageId ? `${base}?substage=${encodeURIComponent(substageId)}` : base;
}

const ADMIN_PATH_TO_SECTION: ReadonlyArray<{ prefixes: readonly string[]; section: NavSection }> = [
  { prefixes: ['/admin/overview'], section: 'overview' },
  { prefixes: ['/admin/idea-approvals', '/admin/ideas'], section: 'ideas' },
  { prefixes: ['/admin/projects'], section: 'projects' },
  { prefixes: ['/admin/teams'], section: 'teams' },
  { prefixes: ['/admin/documents'], section: 'documents' },
  { prefixes: ['/admin/directory'], section: 'directory' },
  { prefixes: ['/admin/workflow'], section: 'workflow' },
  { prefixes: ['/admin/settings'], section: 'settings' },
];

export function getAdminSectionFromPath(pathname: string): NavSection {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  for (const entry of ADMIN_PATH_TO_SECTION) {
    if (
      entry.prefixes.some(
        (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
      )
    ) {
      return entry.section;
    }
  }
  return 'overview';
}

export function getAdminPathForSection(section: NavSection): string {
  switch (section) {
    case 'overview':
      return ROUTES.admin.overview;
    case 'ideas':
      return ROUTES.admin.ideaApprovals;
    case 'projects':
      return ROUTES.admin.projects;
    case 'teams':
      return ROUTES.admin.teams;
    case 'documents':
      return ROUTES.admin.documents;
    case 'directory':
      return ROUTES.admin.directory;
    case 'workflow':
      return ROUTES.admin.workflow;
    case 'settings':
      return ROUTES.admin.settings;
    default:
      return ROUTES.admin.overview;
  }
}

export function isAdminPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return normalized === ROUTES.admin.root || normalized.startsWith(`${ROUTES.admin.root}/`);
}

export function isAppPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return normalized === ROUTES.app.root || normalized.startsWith(`${ROUTES.app.root}/`);
}

export function navigateAcrossPortal(to: string, options?: { replace?: boolean }): void {
  if (typeof window === 'undefined') return;
  if (options?.replace) {
    window.location.replace(to);
  } else {
    window.location.assign(to);
  }
}
