import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getCurrentUser, type AuthUser } from '../api/authApi';
import type { IdeaItem, NavTabKey, ProjectItem } from '../types/workspace';
import { AppLayout, type AppNavItem } from './layout/AppLayout';
import { ArticlesView } from './workspace/ArticlesView';
import { IdeaDetailView } from './workspace/IdeaDetailView';
import { IdeaFormModal } from './workspace/IdeaFormModal';
import { IdeasView } from './workspace/IdeasView';
import { ProjectPageView } from './workspace/ProjectPageView';
import { Button } from './ui/Button';
import { useToast } from './ui/Toast';

interface AiHubWorkspaceProps {
  user: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onLogout: () => void;
  isLoggingOut?: boolean;
}

const NAV_ITEMS: readonly AppNavItem[] = [
  { key: 'all-ideas', label: 'All Ideas' },
  { key: 'articles', label: 'Articles' },
  { key: 'share-idea', label: 'Share Idea' },
];

export function AiHubWorkspace({
  user,
  onUserUpdated,
  onLogout,
  isLoggingOut = false,
}: AiHubWorkspaceProps) {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab: 'all-ideas' | 'articles' =
    searchParams.get('tab') === 'articles' ? 'articles' : 'all-ideas';
  const selectedIdeaId = searchParams.get('idea') || null;
  const scrollToCommentsOnOpen = searchParams.get('comments') === '1';
  const selectedProjectId = searchParams.get('project') || null;
  const focusSubstageId = searchParams.get('substage') || null;

  const [ideaModalOpen, setIdeaModalOpen] = useState(false);
  const [editingIdea, setEditingIdea] = useState<IdeaItem | null>(null);
  const [ideaModalInitialError, setIdeaModalInitialError] = useState<string | undefined>(undefined);
  const [openAddArticle, setOpenAddArticle] = useState(false);
  const [draftPaused, setDraftPaused] = useState(false);
  const [pendingEditIdea, setPendingEditIdea] = useState<IdeaItem | null>(null);

  useEffect(() => {
    if (ideaModalOpen) setDraftPaused(false);
  }, [ideaModalOpen]);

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

  const handleNavChange = (key: string) => {
    if (key === 'share-idea') {
      setEditingIdea(null);
      setIdeaModalInitialError(undefined);
      setIdeaModalOpen(true);
      return;
    }
    const next = new URLSearchParams();
    if (key === 'articles') {
      next.set('tab', 'articles');
    }
    setSearchParams(next);
  };

  const handleOpenProject = (projectId: string, substageId?: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('project', projectId);
      if (substageId) {
        next.set('substage', substageId);
      } else {
        next.delete('substage');
      }
      return next;
    });
  };

  const handleBackFromProject = () => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('project');
      next.delete('substage');
      return next;
    });
    if (activeTab === 'all-ideas') {
      refreshIdeasList();
    }
  };

  const handleProjectUpdated = (_updated: ProjectItem) => {
    // Project edits persist in workspaceService
  };

  const handleIdeaSaved = (saved: IdeaItem, meta?: { failedUploads?: string[] }) => {
    const isUpdate = Boolean(editingIdea);
    setIdeas((prev) => {
      const exists = prev.some((i) => String(i.id) === String(saved.id));
      return exists
        ? prev.map((i) => (String(i.id) === String(saved.id) ? saved : i))
        : [saved, ...prev];
    });
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('tab');
      next.delete('article');
      next.delete('atab');
      next.delete('topic');
      next.delete('project');
      next.delete('substage');
      next.delete('comments');
      next.set('idea', String(saved.id));
      return next;
    });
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
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('idea');
        next.delete('comments');
        return next;
      },
      { replace: true },
    );
    refreshIdeasList();
    showToast('Idea deleted');
  };

  const handleViewIdea = (ideaId: string) => {
    setDraftPaused(true);
    setIdeaModalOpen(false);
    setEditingIdea(null);
    setIdeaModalInitialError(undefined);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('tab');
      next.delete('article');
      next.delete('atab');
      next.delete('topic');
      next.delete('project');
      next.delete('substage');
      next.delete('comments');
      next.set('idea', String(ideaId));
      return next;
    });
  };

  const handleOpenAddArticle = () => {
    const next = new URLSearchParams();
    next.set('tab', 'articles');
    setSearchParams(next);
    setOpenAddArticle(true);
  };

  const selectedIdea = selectedIdeaId
    ? ideas.find((i) => String(i.id) === String(selectedIdeaId)) ?? null
    : null;

  const activeNavKey: NavTabKey = ideaModalOpen ? 'share-idea' : activeTab;

  return (
    <AppLayout
      navItems={NAV_ITEMS}
      activeNavKey={activeNavKey}
      onNavChange={handleNavChange}
      user={user}
      onLogout={onLogout}
      isLoggingOut={isLoggingOut}
    >
      {draftPaused && !ideaModalOpen && (
        <div className="mb-4 rounded-[0.75rem] border border-cyan-primary/35 bg-cyan-primary/10 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
          <span className="text-[0.875rem]">Your unsubmitted idea is kept while you review.</span>
          <button
            type="button"
            className="text-[0.875rem] font-semibold underline cursor-pointer"
            onClick={() => setIdeaModalOpen(true)}
          >
            Back to my idea
          </button>
        </div>
      )}

      {selectedProjectId ? (
        <ProjectPageView
          user={user}
          projectId={selectedProjectId}
          focusSubstageId={focusSubstageId}
          onBack={handleBackFromProject}
          onProjectUpdated={handleProjectUpdated}
        />
      ) : activeTab === 'all-ideas' && selectedIdeaId ? (
        <IdeaDetailView
          user={user}
          ideaId={selectedIdeaId}
          initialIdea={selectedIdea}
          refreshToken={ideaDetailRefreshToken}
          scrollToComments={scrollToCommentsOnOpen}
          onScrolledToComments={clearScrollToComments}
          onBack={() => {
            setSearchParams((prev) => {
              const next = new URLSearchParams(prev);
              next.delete('idea');
              next.delete('comments');
              return next;
            });
          }}
          onIdeaUpdated={handleIdeaUpdated}
          onIdeaSubmitted={() => {
            refreshIdeasList();
            setIdeaDetailRefreshToken((prev) => prev + 1);
          }}
          onIdeaDeleted={handleIdeaDeleted}
          onEditIdea={(idea, options) => {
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
      ) : activeTab === 'all-ideas' ? (
        <IdeasView
          user={user}
          ideas={ideas}
          loading={false}
          error={null}
          onRetry={refreshIdeasList}
          onIdeasUpdated={setIdeas}
          refreshToken={ideasRefreshToken}
          onSelectIdea={(ideaId, options) => {
            setSearchParams((prev) => {
              const next = new URLSearchParams(prev);
              next.set('idea', String(ideaId));
              if (options?.scrollToComments) {
                next.set('comments', '1');
              } else {
                next.delete('comments');
              }
              return next;
            });
          }}
          onOpenNewIdea={() => {
            setEditingIdea(null);
            setIdeaModalInitialError(undefined);
            setIdeaModalOpen(true);
          }}
          onAddArticle={handleOpenAddArticle}
        />
      ) : (
        <ArticlesView
          user={user}
          onShareIdea={() => {
            setEditingIdea(null);
            setIdeaModalInitialError(undefined);
            setIdeaModalOpen(true);
          }}
          autoOpenComposer={openAddArticle}
          onComposerOpened={() => setOpenAddArticle(false)}
        />
      )}

      <IdeaFormModal
        open={ideaModalOpen}
        user={user}
        editingIdea={editingIdea}
        initialError={ideaModalInitialError}
        onClose={() => {
          setIdeaModalOpen(false);
          setEditingIdea(null);
          setIdeaModalInitialError(undefined);
        }}
        onSaved={(saved, meta) => {
          setIdeaModalInitialError(undefined);
          handleIdeaSaved(saved, meta);
        }}
        onViewIdea={handleViewIdea}
      />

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