import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { getUserPermissions } from '../../shared/auth/permissions';
import {
  buildArticleDetailPath,
  buildIdeaDetailPath,
  buildProjectDetailPath,
  navigateAcrossPortal,
  ROUTES,
} from '../../shared/routing/routes';
import { getCurrentUser, type AuthUser } from '../api/authApi';
import { workspaceService } from '../services/workspaceService';
import type { IdeaItem, NavTabKey, ProjectItem } from '../types/workspace';
import { AppLayout, type AppNavItem } from './layout/AppLayout';
import { ArticlesView } from './workspace/ArticlesView';
import { IdeaDetailView } from './workspace/IdeaDetailView';
import { IdeaFormModal } from './workspace/IdeaFormModal';
import { IdeasView } from './workspace/IdeasView';
import { ProjectPageView } from './workspace/ProjectPageView';
import { ProjectsListView } from './workspace/ProjectsListView';
import { classifyScreenError, type ScreenErrorInfo } from './workspace/workspaceUtils';
import { Button } from './ui/Button';
import { useToast } from './ui/Toast';

export type WorkspaceSection =
  | 'ideas'
  | 'idea-new'
  | 'idea-detail'
  | 'articles'
  | 'article-detail'
  | 'projects'
  | 'project-detail';

interface AiHubWorkspaceProps {
  user: AuthUser;
  section: WorkspaceSection;
  onUserUpdated: (user: AuthUser) => void;
  onLogout: () => void;
  isLoggingOut?: boolean;
}

export function AiHubWorkspace({
  user,
  section,
  onUserUpdated,
  onLogout,
  isLoggingOut = false,
}: AiHubWorkspaceProps) {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const { ideaId: routeIdeaId, articleId: routeArticleId, projectId: routeProjectId } =
    useParams<{ ideaId?: string; articleId?: string; projectId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const permissions = useMemo(() => getUserPermissions(user), [user]);
  const canCreateIdea = permissions.canCreateIdea;
  const canAccessAdminConsole = permissions.canAccessAdminConsole;

  const selectedIdeaId = routeIdeaId ?? searchParams.get('idea') ?? null;
  const selectedArticleId = routeArticleId ?? searchParams.get('article') ?? null;
  const selectedProjectId = routeProjectId ?? searchParams.get('project') ?? null;
  const scrollToCommentsOnOpen = searchParams.get('comments') === '1';
  const focusSubstageId = searchParams.get('substage') || null;

  const [ideaModalOpen, setIdeaModalOpen] = useState(false);
  const [editingIdea, setEditingIdea] = useState<IdeaItem | null>(null);
  const [ideaModalInitialError, setIdeaModalInitialError] = useState<string | undefined>(undefined);
  const [openAddArticle, setOpenAddArticle] = useState(false);
  const [draftPaused, setDraftPaused] = useState(false);
  const [pendingEditIdea, setPendingEditIdea] = useState<IdeaItem | null>(null);

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState<ScreenErrorInfo | null>(null);

  const effectiveIdeaModalOpen =
    ideaModalOpen || (section === 'idea-new' && canCreateIdea);

  useEffect(() => {
    if (effectiveIdeaModalOpen) setDraftPaused(false);
  }, [effectiveIdeaModalOpen]);

  // Display notice once if an Admin was redirected away from /app/ideas/new
  useEffect(() => {
    const blockedMsg = (location.state as { adminIdeaBlockedMessage?: string } | null)
      ?.adminIdeaBlockedMessage;
    if (!blockedMsg) return;
    showToast(blockedMsg, { tone: 'info', durationMs: 5500 });
    navigate(`${location.pathname}${location.search}`, { replace: true, state: {} });
  }, [location.pathname, location.search, location.state, navigate, showToast]);

  // Redirect legacy /app?idea=... / ?tab=articles / ?project=... query URLs to canonical routes
  useEffect(() => {
    const legacyProject = searchParams.get('project');
    const legacySubstage = searchParams.get('substage');
    const legacyIdea = searchParams.get('idea');
    const legacyTab = searchParams.get('tab');
    const legacyArticle = searchParams.get('article');
    const legacyComments = searchParams.get('comments') === '1';

    if (legacyProject && section !== 'project-detail') {
      navigate(buildProjectDetailPath(legacyProject, legacySubstage), { replace: true });
      return;
    }

    if (legacyIdea && section !== 'idea-detail') {
      navigate(buildIdeaDetailPath(legacyIdea, { comments: legacyComments }), { replace: true });
      return;
    }

    if (legacyTab === 'articles') {
      const nextQuery = new URLSearchParams(searchParams);
      nextQuery.delete('tab');
      nextQuery.delete('article');
      if (legacyArticle) {
        nextQuery.delete('comments');
        const qs = nextQuery.toString();
        const base = buildArticleDetailPath(legacyArticle, { comments: legacyComments });
        const target = qs ? `${base}${base.includes('?') ? '&' : '?'}${qs}` : base;
        navigate(target, { replace: true });
      } else if (section !== 'articles') {
        const qs = nextQuery.toString();
        navigate(qs ? `${ROUTES.app.articles}?${qs}` : ROUTES.app.articles, { replace: true });
      }
    }
  }, [navigate, searchParams, section]);

  const [ideas, setIdeas] = useState<IdeaItem[]>([]);
  const [ideasRefreshToken, setIdeasRefreshToken] = useState(0);
  const [ideaDetailRefreshToken, setIdeaDetailRefreshToken] = useState(0);

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then((freshUser) => {
        if (active) {
          onUserUpdated(freshUser);
        }
      })
      .catch(() => {
        // 401 refresh failure is handled globally via session expiration listener
      });
    return () => {
      active = false;
    };
  }, [onUserUpdated]);

  const loadProjects = useCallback(async () => {
    setProjectsLoading(true);
    setProjectsError(null);
    try {
      const list = await workspaceService.getProjects(user);
      setProjects(list);
    } catch (err) {
      setProjectsError(classifyScreenError(err));
    } finally {
      setProjectsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (section === 'projects') {
      loadProjects();
    }
  }, [section, loadProjects]);

  const refreshIdeasList = useCallback(() => {
    setIdeasRefreshToken((prev) => prev + 1);
  }, []);

  const clearScrollToComments = useCallback(() => {
    setSearchParams(
      (prev) => {
        if (!prev.has('comments')) return prev;
        const next = new URLSearchParams(prev);
        next.delete('comments');
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  const navItems: readonly AppNavItem[] = useMemo(() => {
    const items: AppNavItem[] = [
      { key: 'all-ideas', label: 'All Ideas' },
      { key: 'projects', label: 'Projects' },
      { key: 'articles', label: 'Articles' },
    ];
    if (canCreateIdea) {
      items.push({ key: 'share-idea', label: 'Share Idea' });
    }
    return items;
  }, [canCreateIdea]);

  const handleNavChange = (key: string) => {
    if (key === 'share-idea') {
      if (!canCreateIdea) return;
      setEditingIdea(null);
      setIdeaModalInitialError(undefined);
      navigate(ROUTES.app.ideaNew);
      return;
    }
    if (key === 'articles') {
      navigate(ROUTES.app.articles);
      return;
    }
    if (key === 'projects') {
      navigate(ROUTES.app.projects);
      return;
    }
    navigate(ROUTES.app.ideas);
  };

  const handleOpenProject = (projectId: string, substageId?: string) => {
    navigate(buildProjectDetailPath(projectId, substageId));
  };

  const handleBackFromProject = () => {
    navigate(ROUTES.app.projects);
  };

  const handleProjectUpdated = (updated: ProjectItem) => {
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const handleCloseIdeaModal = () => {
    setIdeaModalOpen(false);
    setEditingIdea(null);
    setIdeaModalInitialError(undefined);
    if (section === 'idea-new') {
      navigate(ROUTES.app.ideas, { replace: true });
    }
  };

  const handleIdeaSaved = (saved: IdeaItem, meta?: { failedUploads?: string[] }) => {
    const isUpdate = Boolean(editingIdea);
    setIdeas((prev) => {
      const exists = prev.some((i) => String(i.id) === String(saved.id));
      return exists
        ? prev.map((i) => (String(i.id) === String(saved.id) ? saved : i))
        : [saved, ...prev];
    });
    setIdeaModalOpen(false);
    setEditingIdea(null);
    setIdeaModalInitialError(undefined);
    navigate(buildIdeaDetailPath(saved.id));
    refreshIdeasList();
    setIdeaDetailRefreshToken((prev) => prev + 1);
    const failedCount = meta?.failedUploads?.length ?? 0;
    if (failedCount > 0) {
      showToast(
        `Idea saved, but ${failedCount} file${failedCount === 1 ? '' : 's'} failed to upload. Add them from the idea page.`,
        { tone: 'error', durationMs: 6500 },
      );
    } else {
      showToast(isUpdate ? 'Idea updated' : 'Idea saved');
    }
  };

  const handleIdeaUpdated = useCallback((updated: IdeaItem) => {
    setIdeas((prev) =>
      prev.map((item) => (String(item.id) === String(updated.id) ? updated : item)),
    );
  }, []);

  const handleIdeaDeleted = (ideaId: string) => {
    setIdeas((prev) => prev.filter((item) => String(item.id) !== String(ideaId)));
    navigate(ROUTES.app.ideas, { replace: true });
    refreshIdeasList();
    showToast('Idea deleted');
  };

  const handleViewIdea = (ideaId: string) => {
    setDraftPaused(true);
    setIdeaModalOpen(false);
    setEditingIdea(null);
    setIdeaModalInitialError(undefined);
    navigate(buildIdeaDetailPath(ideaId));
  };

  const handleOpenAddArticle = () => {
    setOpenAddArticle(true);
    navigate(ROUTES.app.articles);
  };

  const selectedIdea = selectedIdeaId
    ? ideas.find((i) => String(i.id) === String(selectedIdeaId)) ?? null
    : null;

  const activeNavKey: NavTabKey = effectiveIdeaModalOpen
    ? 'share-idea'
    : section === 'articles' || section === 'article-detail'
      ? 'articles'
      : section === 'projects' || section === 'project-detail'
        ? 'projects'
        : 'all-ideas';

  return (
    <AppLayout
      navItems={navItems}
      activeNavKey={activeNavKey}
      onNavChange={handleNavChange}
      user={user}
      onLogout={onLogout}
      isLoggingOut={isLoggingOut}
    >
      {canAccessAdminConsole && (
        <div
          role="region"
          aria-label="Admin workspace quick links"
          className="rounded-[0.75rem] border border-[var(--accent-soft-border)] bg-[var(--accent-soft)] px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[1.125rem] text-[var(--accent-text)] shrink-0"
            >
              shield_person
            </span>
            <p className="text-[0.8125rem] text-[var(--text)] leading-snug">
              <strong className="font-semibold text-[var(--accent-text)]">Admin Read-Only View</strong>
              <span className="text-[var(--text-muted)]">
                {' '}
                — Review ideas or create projects from the Admin Console.
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => navigateAcrossPortal(ROUTES.admin.ideaApprovals)}
              className="min-h-[2.25rem] px-3 py-1 rounded-[0.5rem] bg-[var(--surface)] border border-[var(--border)] text-[0.8125rem] font-semibold text-[var(--text)] hover:bg-[var(--surface-hover)] cursor-pointer transition-colors"
            >
              Review Ideas
            </button>
            <button
              type="button"
              onClick={() => navigateAcrossPortal(ROUTES.admin.projects)}
              className="min-h-[2.25rem] px-3 py-1 rounded-[0.5rem] bg-[var(--surface)] border border-[var(--border)] text-[0.8125rem] font-semibold text-[var(--text)] hover:bg-[var(--surface-hover)] cursor-pointer transition-colors"
            >
              Create Project
            </button>
            <button
              type="button"
              onClick={() => navigateAcrossPortal(ROUTES.admin.overview)}
              className="min-h-[2.25rem] px-3 py-1 rounded-[0.5rem] bg-[var(--accent)] text-[var(--accent-on)] text-[0.8125rem] font-semibold hover:bg-[var(--accent-hover)] cursor-pointer transition-colors"
            >
              Admin Console
            </button>
          </div>
        </div>
      )}

      {draftPaused && !effectiveIdeaModalOpen && canCreateIdea && (
        <div className="mb-4 rounded-[0.75rem] border border-cyan-primary/35 bg-cyan-primary/10 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
          <span className="text-[0.875rem]">Your unsubmitted idea is kept while you review.</span>
          <button
            type="button"
            className="text-[0.875rem] font-semibold underline cursor-pointer"
            onClick={() => navigate(ROUTES.app.ideaNew)}
          >
            Back to my idea
          </button>
        </div>
      )}

      {section === 'project-detail' && selectedProjectId ? (
        <ProjectPageView
          user={user}
          projectId={selectedProjectId}
          focusSubstageId={focusSubstageId}
          onBack={handleBackFromProject}
          onProjectUpdated={handleProjectUpdated}
        />
      ) : section === 'projects' ? (
        <ProjectsListView
          mode="my-projects"
          user={user}
          projects={projects}
          loading={projectsLoading}
          error={projectsError}
          onRetry={loadProjects}
          onOpenProject={(projectId) => handleOpenProject(projectId)}
        />
      ) : section === 'idea-detail' && selectedIdeaId ? (
        <IdeaDetailView
          user={user}
          ideaId={selectedIdeaId}
          initialIdea={selectedIdea}
          refreshToken={ideaDetailRefreshToken}
          scrollToComments={scrollToCommentsOnOpen}
          onScrolledToComments={clearScrollToComments}
          onBack={() => navigate(ROUTES.app.ideas)}
          onIdeaUpdated={handleIdeaUpdated}
          onIdeaSubmitted={() => {
            refreshIdeasList();
            setIdeaDetailRefreshToken((prev) => prev + 1);
          }}
          onIdeaDeleted={handleIdeaDeleted}
          onEditIdea={(idea, options) => {
            if (!canCreateIdea) return;
            if (draftPaused) {
              setPendingEditIdea(idea);
              return;
            }
            setEditingIdea(idea);
            setIdeaModalInitialError(options?.missingFieldsMessage);
            setIdeaModalOpen(true);
          }}
          onOpenProject={(projectId) => handleOpenProject(projectId)}
        />
      ) : section === 'articles' || section === 'article-detail' ? (
        <ArticlesView
          user={user}
          routeArticleId={section === 'article-detail' ? selectedArticleId : null}
          onOpenArticle={(articleId, options) =>
            navigate(
              buildArticleDetailPath(articleId, {
                comments: options?.scrollToComments,
              }),
            )
          }
          onCloseArticle={() => navigate(ROUTES.app.articles)}
          onShareIdea={
            canCreateIdea
              ? () => {
                  setEditingIdea(null);
                  setIdeaModalInitialError(undefined);
                  navigate(ROUTES.app.ideaNew);
                }
              : undefined
          }
          autoOpenComposer={openAddArticle}
          onComposerOpened={() => setOpenAddArticle(false)}
        />
      ) : (
        <IdeasView
          user={user}
          ideas={ideas}
          loading={false}
          error={null}
          onRetry={refreshIdeasList}
          onIdeasUpdated={setIdeas}
          refreshToken={ideasRefreshToken}
          onSelectIdea={(ideaId, options) => {
            navigate(
              buildIdeaDetailPath(ideaId, {
                comments: options?.scrollToComments,
              }),
            );
          }}
          onOpenNewIdea={() => {
            if (!canCreateIdea) return;
            setEditingIdea(null);
            setIdeaModalInitialError(undefined);
            navigate(ROUTES.app.ideaNew);
          }}
          onAddArticle={handleOpenAddArticle}
        />
      )}

      {canCreateIdea && (
        <IdeaFormModal
          open={effectiveIdeaModalOpen}
          user={user}
          editingIdea={editingIdea}
          initialError={ideaModalInitialError}
          onClose={handleCloseIdeaModal}
          onSaved={(saved, meta) => {
            setIdeaModalInitialError(undefined);
            handleIdeaSaved(saved, meta);
          }}
          onViewIdea={handleViewIdea}
        />
      )}

      {pendingEditIdea && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[rgba(15,23,42,0.52)] backdrop-blur-[1px]"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setPendingEditIdea(null);
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="replace-draft-dialog-title"
            className="w-full max-w-[26rem] rounded-[1rem] bg-light-surface border border-light-outline-variant/80 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.35)] p-5 flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1">
              <h3
                id="replace-draft-dialog-title"
                className="font-display text-[1.125rem] font-bold text-light-on-surface"
              >
                Replace your unsubmitted idea?
              </h3>
              <p className="font-body text-[0.875rem] text-light-on-surface-variant">
                Your unsubmitted new idea is being kept while you review. Editing this idea will
                discard that draft.
              </p>
            </div>
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              <Button
                variant="outline"
                onClick={() => setPendingEditIdea(null)}
                className="min-h-[2.75rem]"
              >
                Keep reviewing
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  const target = pendingEditIdea;
                  setPendingEditIdea(null);
                  setDraftPaused(false);
                  setEditingIdea(target);
                  setIdeaModalInitialError(undefined);
                  setIdeaModalOpen(true);
                }}
                className="min-h-[2.75rem]"
              >
                Discard draft &amp; edit
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}