import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getUserPermissions } from '../../../shared/auth/permissions';
import { isAbortError } from '../../api/apiClient';
import type { AuthUser } from '../../api/authApi';
import { workspaceService } from '../../services/workspaceService';
import {
  IDEA_LIFECYCLE_STAGES,
  type IdeaItem,
  type IdeaOutcome,
  type IdeaStage,
  type IdeaStageCounts,
} from '../../types/workspace';
import { CardGrid } from '../ui/CardGrid';
import { ErrorStateView } from './ScreenStateView';
import { ContentCard, ContentCardSkeleton } from './shared/ContentCard';
import { EmptyState } from './shared/EmptyState';
import { FilterTabs, type FilterTabItem } from './shared/FilterTabs';
import { PageHeader, type PageHeaderAction } from './shared/PageHeader';
import { SearchBox } from './shared/SearchBox';
import {
  classifyScreenError,
  formatAuthorShort,
  getInitials,
  type ScreenErrorInfo,
} from './workspaceUtils';

interface IdeasViewProps {
  user: AuthUser;
  ideas: IdeaItem[];
  loading: boolean;
  error: ScreenErrorInfo | null;
  onRetry: () => void;
  onIdeasUpdated: (next: IdeaItem[]) => void;
  onSelectIdea: (ideaId: string, options?: { scrollToComments?: boolean }) => void;
  onOpenNewIdea: () => void;
  onAddArticle: () => void;
  refreshToken?: number;
}

type IdeaFilterKey = 'all' | 'mine' | IdeaStage | IdeaOutcome | 'Draft';

const OUTCOME_FILTERS: readonly (IdeaOutcome | 'Draft')[] = [
  'Changes Requested',
  'Rejected',
  'Draft',
];

const VALID_IDEA_FILTERS: ReadonlySet<IdeaFilterKey> = new Set<IdeaFilterKey>([
  'all',
  'mine',
  ...IDEA_LIFECYCLE_STAGES.map((s) => s.stage),
  ...OUTCOME_FILTERS,
]);

function parseIdeaFilterParam(value: string | null): IdeaFilterKey {
  return value && VALID_IDEA_FILTERS.has(value as IdeaFilterKey)
    ? (value as IdeaFilterKey)
    : 'all';
}

const DEFAULT_PAGE_LIMIT = 12;
const SEARCH_DEBOUNCE_MS = 300;

const EMPTY_COUNTS: IdeaStageCounts = {
  'Pending Approval': 0,
  'Approved by Admin': 0,
  'On Progress': 0,
  Launched: 0,
  'Changes Requested': 0,
  Rejected: 0,
  Draft: 0,
};

function isOwnerOf(idea: IdeaItem, user: AuthUser): boolean {
  if (typeof idea.isMine === 'boolean') return idea.isMine;
  return (
    String(idea.authorId) === String(user.id) ||
    (Boolean(idea.authorEmail) &&
      idea.authorEmail.trim().toLowerCase() === user.email.trim().toLowerCase())
  );
}

function isOwnerOnlyStatus(status: IdeaItem['status']): boolean {
  return (
    status === 'Draft' ||
    status === 'Changes Requested' ||
    status === 'Rejected'
  );
}

function mergeUniqueIdeas(existing: IdeaItem[], incoming: IdeaItem[]): IdeaItem[] {
  if (incoming.length === 0) return existing;
  const seen = new Set(existing.map((item) => String(item.id)));
  const merged = [...existing];
  for (const item of incoming) {
    const idKey = String(item.id);
    if (!seen.has(idKey)) {
      seen.add(idKey);
      merged.push(item);
    }
  }
  return merged;
}

function getIdeaTabIcon(key: IdeaFilterKey): string {
  switch (key) {
    case 'all':
      return 'grid_view';
    case 'mine':
      return 'person';
    case 'Pending Approval':
      return 'schedule';
    case 'Approved by Admin':
      return 'verified';
    case 'On Progress':
      return 'trending_up';
    case 'Launched':
      return 'rocket_launch';
    case 'Changes Requested':
      return 'edit_note';
    case 'Rejected':
      return 'cancel';
    case 'Draft':
      return 'draft';
    default:
      return 'lightbulb';
  }
}

function getIdeaFilterColor(key: IdeaFilterKey): string {
  switch (key) {
    case 'all':
      return 'var(--tone-teal)';
    case 'mine':
      return 'var(--tone-violet)';
    case 'Pending Approval':
      return 'var(--tone-blue)';
    case 'Approved by Admin':
      return 'var(--tone-cyan)';
    case 'On Progress':
      return 'var(--tone-amber)';
    case 'Launched':
      return 'var(--tone-green)';
    case 'Changes Requested':
      return 'var(--tone-amber)';
    case 'Rejected':
      return 'var(--tone-red)';
    case 'Draft':
    default:
      return 'var(--tone-grey)';
  }
}

function getIdeaAccentColor(status: IdeaItem['status']): string {
  switch (status) {
    case 'Pending Approval':
      return 'var(--tone-blue)';
    case 'Approved by Admin':
      return 'var(--tone-cyan)';
    case 'On Progress':
      return 'var(--tone-amber)';
    case 'Launched':
      return 'var(--tone-green)';
    case 'Changes Requested':
      return 'var(--tone-amber)';
    case 'Rejected':
      return 'var(--tone-red)';
    case 'Draft':
    default:
      return 'var(--tone-grey)';
  }
}

function getLocalIdeaBadgeStyle(status: IdeaItem['status']): {
  badgeStyle: CSSProperties;
  dotColor: string;
} {
  const tone = getIdeaAccentColor(status);
  return {
    badgeStyle: {
      backgroundColor: `color-mix(in srgb, ${tone} 15%, transparent)`,
      borderColor: `color-mix(in srgb, ${tone} 34%, transparent)`,
      color: tone,
    },
    dotColor: tone,
  };
}

function getOutcomeChipStyle(key: IdeaOutcome | 'Draft', active: boolean): {
  style: CSSProperties;
  dotColor: string;
} {
  const tone = getIdeaFilterColor(key);
  return {
    style: {
      backgroundColor: `color-mix(in srgb, ${tone} ${active ? '20%' : '12%'}, transparent)`,
      borderColor: active
        ? tone
        : `color-mix(in srgb, ${tone} 36%, transparent)`,
      color: tone,
      boxShadow: active
        ? `0 0 0 1px color-mix(in srgb, ${tone} 28%, transparent)`
        : undefined,
    },
    dotColor: tone,
  };
}

export function IdeasView({
  user,
  onIdeasUpdated,
  onSelectIdea,
  onOpenNewIdea,
  onAddArticle,
  refreshToken = 0,
}: IdeasViewProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = parseIdeaFilterParam(searchParams.get('filter'));
  const debouncedSearch = (searchParams.get('q') ?? '').trim();
  const [searchQuery, setSearchQuery] = useState(debouncedSearch);

  const [items, setItems] = useState<IdeaItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | number | null>(null);
  const [stageCounts, setStageCounts] = useState<IdeaStageCounts>(EMPTY_COUNTS);
  const [mineCount, setMineCount] = useState<number | null>(null);

  const [isLoadingFirst, setIsLoadingFirst] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [listError, setListError] = useState<ScreenErrorInfo | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<ScreenErrorInfo | null>(null);

  const [jumpingLikes, setJumpingLikes] = useState<Record<string, boolean>>({});
  const [likingIds, setLikingIds] = useState<Record<string, boolean>>({});
  const [actionError, setActionError] = useState<ScreenErrorInfo | null>(null);

  const userId = String(user.id);
  const likingIdsRef = useRef<Set<string>>(new Set());
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const toolbarRef = useRef<HTMLElement | null>(null);

  // Sync local search input when URL changes via Back/Forward or reset
  useEffect(() => {
    setSearchQuery((prev) => (prev.trim() === debouncedSearch ? prev : debouncedSearch));
  }, [debouncedSearch]);

  const handleFilterSelect = useCallback(
    (nextFilter: IdeaFilterKey) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (nextFilter === 'all') {
          next.delete('filter');
        } else {
          next.set('filter', nextFilter);
        }
        return next;
      });
      requestAnimationFrame(() => {
        toolbarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    },
    [setSearchParams],
  );

  // 300ms debounce on search input synced with URL (replace so typing doesn't spam history)
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed === debouncedSearch) return;
    const timer = window.setTimeout(() => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (trimmed) {
            next.set('q', trimmed);
          } else {
            next.delete('q');
          }
          return next;
        },
        { replace: true },
      );
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [searchQuery, debouncedSearch, setSearchParams]);

  const fetchIdeasPage = useCallback(
    async (cursor: string | number | null) => {
      const isFirstPage = cursor === null;

      if (isFirstPage) {
        abortControllerRef.current?.abort();
        loadingMoreRef.current = false;
        setIsLoadingMore(false);
        setIsLoadingFirst(true);
        setListError(null);
        setLoadMoreError(null);
      } else {
        if (loadingMoreRef.current) return;
        loadingMoreRef.current = true;
        setIsLoadingMore(true);
        setLoadMoreError(null);
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      const requestId = ++requestIdRef.current;

      const mine = filter === 'mine';
      const stage = filter !== 'all' && filter !== 'mine' ? filter : undefined;

      try {
        const result = await workspaceService.ideasList(user, {
          stage,
          mine,
          q: debouncedSearch || undefined,
          cursor,
          limit: DEFAULT_PAGE_LIMIT,
          signal: controller.signal,
        });

        if (controller.signal.aborted || requestId !== requestIdRef.current) {
          return;
        }

        if (isFirstPage) {
          const deduped = mergeUniqueIdeas([], result.items);
          setItems(deduped);
          onIdeasUpdated(deduped);
          if (result.counts) {
            setStageCounts(result.counts);
            setMineCount(result.counts.Mine ?? null);
          }
        } else {
          setItems((prev) => {
            const merged = mergeUniqueIdeas(prev, result.items);
            onIdeasUpdated(merged);
            return merged;
          });
        }

        setNextCursor(result.nextCursor ?? null);
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err) || requestId !== requestIdRef.current) {
          return;
        }
        const classified = classifyScreenError(err);
        if (isFirstPage) {
          setItems([]);
          setNextCursor(null);
          setListError(classified);
        } else {
          setLoadMoreError(classified);
        }
      } finally {
        if (requestId === requestIdRef.current) {
          if (isFirstPage) {
            setIsLoadingFirst(false);
          } else {
            loadingMoreRef.current = false;
            setIsLoadingMore(false);
          }
        }
      }
    },
    [user, filter, debouncedSearch, onIdeasUpdated],
  );

  // Reset list & cursor and fetch first page when tab, "My ideas", debounced search, or refreshToken changes
  useEffect(() => {
    setItems([]);
    setNextCursor(null);
    setListError(null);
    setLoadMoreError(null);
    fetchIdeasPage(null);

    return () => {
      abortControllerRef.current?.abort();
    };
  }, [fetchIdeasPage, refreshToken]);

  // Infinite scroll observer near the bottom of the list
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    if (nextCursor === null || isLoadingFirst || isLoadingMore || listError || loadMoreError) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          fetchIdeasPage(nextCursor);
        }
      },
      { rootMargin: '200px' },
    );

    observer.observe(sentinel);
    return () => {
      observer.disconnect();
    };
  }, [nextCursor, isLoadingFirst, isLoadingMore, listError, loadMoreError, fetchIdeasPage]);

  // Defense-in-depth: drafts and separate outcomes appear only to their owner
  const visibleIdeas = useMemo(
    () =>
      items.filter((item) => {
        if (isOwnerOnlyStatus(item.status)) {
          return isOwnerOf(item, user);
        }
        return true;
      }),
    [items, user],
  );

  // All count is strictly the sum of the four lifecycle stages from first-page counts
  const allLifecycleCount =
    stageCounts['Pending Approval'] +
    stageCounts['Approved by Admin'] +
    stageCounts['On Progress'] +
    stageCounts.Launched;

  const handleToggleLike = async (ideaId: string) => {
    if (likingIdsRef.current.has(ideaId)) return;
    likingIdsRef.current.add(ideaId);
    setLikingIds((prev) => ({ ...prev, [ideaId]: true }));
    setActionError(null);
    try {
      const result = await workspaceService.toggleIdeaLikeState(user, ideaId);
      setItems((prev) => {
        const next = prev.map((item) => {
          if (String(item.id) !== String(ideaId)) return item;
          const withoutMe = item.likedByUserIds.filter((id) => String(id) !== userId);
          return {
            ...item,
            likesCount: result.likesCount,
            likedByUserIds: result.liked ? [...withoutMe, userId] : withoutMe,
          };
        });
        onIdeasUpdated(next);
        return next;
      });
      if (result.liked) {
        setJumpingLikes((prev) => ({ ...prev, [ideaId]: false }));
        requestAnimationFrame(() => {
          setJumpingLikes((prev) => ({ ...prev, [ideaId]: true }));
        });
      }
    } catch (err) {
      setActionError(classifyScreenError(err));
    } finally {
      likingIdsRef.current.delete(ideaId);
      setLikingIds((prev) => {
        const next = { ...prev };
        delete next[ideaId];
        return next;
      });
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('filter');
      next.delete('q');
      return next;
    });
  };

  const primaryTabs: ReadonlyArray<FilterTabItem<IdeaFilterKey>> = [
    {
      key: 'all',
      label: 'All',
      count: allLifecycleCount,
      icon: getIdeaTabIcon('all'),
      accentColor: getIdeaFilterColor('all'),
    },
    {
      key: 'mine',
      label: 'My ideas',
      count: mineCount,
      icon: getIdeaTabIcon('mine'),
      accentColor: getIdeaFilterColor('mine'),
    },
    ...IDEA_LIFECYCLE_STAGES.map((s) => ({
      key: s.stage as IdeaFilterKey,
      label: s.stage,
      count: stageCounts[s.stage],
      icon: getIdeaTabIcon(s.stage),
      accentColor: getIdeaFilterColor(s.stage),
    })),
  ];

  const canCreateIdea = useMemo(() => getUserPermissions(user).canCreateIdea, [user]);

  const headerActions: readonly PageHeaderAction[] = canCreateIdea
    ? [
        { label: 'Add Article', icon: 'article', onClick: onAddArticle, variant: 'outline' },
        { label: 'Share Idea', icon: 'add', onClick: onOpenNewIdea, variant: 'primary' },
      ]
    : [{ label: 'Add Article', icon: 'article', onClick: onAddArticle, variant: 'primary' }];

  return (
    <div className="w-full max-w-[1280px] mx-auto flex flex-col gap-4 sm:gap-6 min-w-0">
      <PageHeader
        icon="lightbulb"
        title="All Ideas"
        subtitle="Track ideas from submission to launch, collaborate on approved ideas, and share learnings via articles."
        actions={headerActions}
      />

      {actionError && (
        <ErrorStateView error={actionError} onRetry={() => setActionError(null)} />
      )}

      {/* Toolbar: Segmented Tabs, Full-Width Search, Quiet Outcome/Draft Chips */}
      <section ref={toolbarRef} className="scroll-mt-5 flex flex-col gap-3 sm:gap-4 min-w-0">
        <FilterTabs
          tabs={primaryTabs}
          activeKey={filter}
          onChange={handleFilterSelect}
          ariaLabel="Filter ideas by stage"
        />

        <SearchBox
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search ideas, benefits, or authors..."
          ariaLabel="Search ideas"
        />

        <div className="flex items-center gap-2 flex-wrap text-[0.75rem] min-w-0">
          <span className="w-full sm:w-auto text-[var(--text-muted)] font-medium">
            Outcomes &amp; drafts:
          </span>
          {OUTCOME_FILTERS.map((key) => {
            const active = filter === key;
            const chip = getOutcomeChipStyle(key, active);
            const label = key === 'Draft' ? 'Draft (mine)' : key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => handleFilterSelect(active ? 'all' : key)}
                style={chip.style}
                className={`inline-flex items-center gap-1.5 min-h-[2.5rem] sm:min-h-[2rem] h-10 sm:h-8 px-3 rounded-full text-[0.75rem] leading-none tabular-nums border cursor-pointer transition-[filter,box-shadow,background-color,border-color] duration-150 hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone-teal)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--page-bg)] ${
                  active ? 'font-semibold' : 'font-medium'
                }`}
              >
                {active ? (
                  <span aria-hidden="true" className="material-symbols-outlined text-[0.875rem]">
                    check
                  </span>
                ) : (
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: chip.dotColor }}
                  />
                )}
                <span>{label}</span>
                <span className="tabular-nums opacity-90">{stageCounts[key]}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Initial Error State (401, 403, 400, 500, Network) */}
      {listError ? (
        <ErrorStateView error={listError} onRetry={() => fetchIdeasPage(null)} />
      ) : isLoadingFirst ? (
        <div role="status" aria-live="polite" aria-label="Loading ideas...">
          <CardGrid className="gap-3.5 sm:gap-6">
            <ContentCardSkeleton count={6} />
          </CardGrid>
        </div>
      ) : visibleIdeas.length === 0 ? (
        <EmptyState
          icon={getIdeaTabIcon(filter)}
          accentColor={getIdeaFilterColor(filter)}
          title="No ideas match this view"
          description={
            canCreateIdea
              ? 'Clear your filters or share a new idea to get started.'
              : 'Clear your filters or review incoming submissions in Admin Console.'
          }
          actionLabel={
            filter !== 'all' || searchQuery
              ? 'Reset filters'
              : canCreateIdea
                ? 'Share Idea'
                : undefined
          }
          actionIcon={
            filter !== 'all' || searchQuery
              ? 'refresh'
              : canCreateIdea
                ? 'add'
                : undefined
          }
          onAction={
            filter !== 'all' || searchQuery
              ? handleResetFilters
              : canCreateIdea
                ? onOpenNewIdea
                : undefined
          }
          secondaryActionLabel={
            canCreateIdea && (filter !== 'all' || searchQuery) ? 'Share Idea' : undefined
          }
          secondaryActionIcon={
            canCreateIdea && (filter !== 'all' || searchQuery) ? 'add' : undefined
          }
          onSecondaryAction={
            canCreateIdea && (filter !== 'all' || searchQuery) ? onOpenNewIdea : undefined
          }
        />
      ) : (
        <>
          <CardGrid className="gap-3.5 sm:gap-6">
            {visibleIdeas.map((idea, idx) => {
              const likedByMe = idea.likedByUserIds.includes(userId);
              const shortAuthor = formatAuthorShort(idea.authorEmail, idea.authorName, user);
              const isOutcome =
                idea.status === 'Changes Requested' || idea.status === 'Rejected';
              const showCollabs =
                idea.collaborators.length > 0 || idea.status === 'Approved by Admin';
              const displayCommentCount = idea.commentCount ?? idea.comments.length;
              const statusStyle = getLocalIdeaBadgeStyle(idea.status);

              const extraContent =
                (isOutcome && idea.adminReason) || showCollabs ? (
                  <>
                    {isOutcome && idea.adminReason && (
                      <p
                        className={`rounded-[0.625rem] px-3 py-2 text-[0.8125rem] line-clamp-2 break-words border ${
                          idea.status === 'Rejected'
                            ? 'bg-[var(--danger-bg)] border-[var(--danger-border)] text-[var(--danger-text)]'
                            : 'bg-[var(--warning-bg)] border-[var(--warning-border)] text-[var(--warning-text)]'
                        }`}
                      >
                        Admin reason: {idea.adminReason}
                      </p>
                    )}

                    {showCollabs && (
                      <div className="flex items-center gap-2 min-w-0">
                        {idea.collaborators.length > 0 && (
                          <div className="flex items-center -space-x-1.5 shrink-0">
                            {idea.collaborators.slice(0, 3).map((collab) => (
                              <span
                                key={collab.userId}
                                title={collab.name}
                                className="w-6 h-6 rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)] text-[0.6875rem] font-bold inline-flex items-center justify-center border border-[var(--surface)]"
                              >
                                {getInitials(collab.name)}
                              </span>
                            ))}
                          </div>
                        )}
                        <span className="text-[0.75rem] text-[var(--text-muted)] tabular-nums truncate">
                          {idea.collaborators.length} collaborator
                          {idea.collaborators.length === 1 ? '' : 's'}
                          {idea.status === 'Approved by Admin' ? ' · Open' : ''}
                        </span>
                      </div>
                    )}
                  </>
                ) : undefined;

              return (
                <ContentCard
                  key={idea.id}
                  index={idx}
                  accentColor={getIdeaAccentColor(idea.status)}
                  onClick={() => onSelectIdea(idea.id)}
                  topMeta={
                    <>
                      <span
                        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[0.75rem] font-semibold border whitespace-nowrap"
                        style={statusStyle.badgeStyle}
                      >
                        <span
                          aria-hidden="true"
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: statusStyle.dotColor }}
                        />
                        <span>{idea.status}</span>
                      </span>
                      <span className="text-[0.75rem] text-[var(--text-muted)] tabular-nums">
                        {idea.updatedAt}
                      </span>
                      {idea.attachments.length > 0 && (
                        <span className="text-[0.75rem] text-[var(--text-muted)] tabular-nums">
                          · {idea.attachments.length} file{idea.attachments.length === 1 ? '' : 's'}
                        </span>
                      )}
                    </>
                  }
                  title={idea.title}
                  description={idea.problem}
                  extra={extraContent}
                  authorName={shortAuthor}
                  likesCount={idea.likesCount}
                  likedByMe={likedByMe}
                  likeDisabled={Boolean(likingIds[idea.id])}
                  likeJumping={Boolean(jumpingLikes[idea.id])}
                  onLikeAnimationEnd={() =>
                    setJumpingLikes((prev) => ({ ...prev, [idea.id]: false }))
                  }
                  onToggleLike={() => handleToggleLike(idea.id)}
                  commentCount={displayCommentCount}
                  onOpenComments={() => onSelectIdea(idea.id, { scrollToComments: true })}
                  ctaLabel="Open"
                />
              );
            })}

            {isLoadingMore && <ContentCardSkeleton count={3} />}
          </CardGrid>

          {loadMoreError && (
            <ErrorStateView
              error={loadMoreError}
              onRetry={() => fetchIdeasPage(nextCursor)}
            />
          )}

          {nextCursor !== null && !loadMoreError && (
            <div ref={sentinelRef} className="h-1 w-full" aria-hidden="true" />
          )}

          {nextCursor === null && !isLoadingMore && !loadMoreError && (
            <p className="text-center font-body text-[0.8125rem] text-[var(--text-muted)] py-2">
              You have reached the end of the list.
            </p>
          )}
        </>
      )}
    </div>
  );
}