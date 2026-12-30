import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from 'react';
import { useSearchParams } from 'react-router-dom';
import { getUserPermissions } from '../../../shared/auth/permissions';
import type { AuthUser } from '../../api/authApi';
import { workspaceService } from '../../services/workspaceService';
import type {
  ArticleComment,
  ArticleItem,
  ArticlesListCounts,
  ArticleTab,
  ArticleTopic,
} from '../../types/workspace';
import { Button } from '../ui/Button';
import { CardGrid } from '../ui/CardGrid';
import { Textarea } from '../ui/FormControls';
import { useToast } from '../ui/Toast';
import { AddArticleModal } from './AddArticleModal';
import { AttachmentsPanel } from './AttachmentsPanel';
import { ErrorStateView } from './ScreenStateView';
import { ContentCard, ContentCardSkeleton } from './shared/ContentCard';
import { EmptyState } from './shared/EmptyState';
import { FilterTabs, type FilterTabItem } from './shared/FilterTabs';
import { PageHeader, type PageHeaderAction } from './shared/PageHeader';
import { SearchBox } from './shared/SearchBox';
import {
  classifyScreenError,
  formatAuthorShort,
  getArticleStatusBadgeClass,
  getInitials,
  isValidHttpUrl,
  type ScreenErrorInfo,
} from './workspaceUtils';

interface ArticlesViewProps {
  user: AuthUser;
  onShareIdea?: () => void;
  routeArticleId?: string | null;
  onOpenArticle?: (articleId: string, options?: { scrollToComments?: boolean }) => void;
  onCloseArticle?: () => void;
  autoOpenComposer?: boolean;
  onComposerOpened?: () => void;
}

const ARTICLE_TOPICS: readonly ArticleTopic[] = [
  'Engineering',
  'AI Workflows',
  'Product',
  'Architecture',
];

function parseArticleTopicParam(value: string | null): ArticleTopic | '' {
  return value && ARTICLE_TOPICS.includes(value as ArticleTopic) ? (value as ArticleTopic) : '';
}

const ARTICLES_PAGE_LIMIT = 12;
const SEARCH_DEBOUNCE_MS = 300;

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException
    ? err.name === 'AbortError'
    : err instanceof Error && err.name === 'AbortError';
}

function isAuthorOf(article: ArticleItem, user: AuthUser): boolean {
  if (typeof article.isMine === 'boolean') return article.isMine;
  return (
    (article.authorId !== undefined && String(article.authorId) === String(user.id)) ||
    (Boolean(article.authorEmail) &&
      article.authorEmail.trim().toLowerCase() === user.email.trim().toLowerCase())
  );
}

function getTopicAccentColor(topic: ArticleTopic): string {
  switch (topic) {
    case 'Engineering':
      return 'var(--tone-blue)';
    case 'AI Workflows':
      return 'var(--tone-violet)';
    case 'Product':
      return 'var(--tone-amber)';
    case 'Architecture':
    default:
      return 'var(--tone-cyan)';
  }
}

function getTopicBadgeStyle(topic: ArticleTopic): CSSProperties {
  const tone = getTopicAccentColor(topic);
  return {
    backgroundColor: `color-mix(in srgb, ${tone} 15%, transparent)`,
    borderColor: `color-mix(in srgb, ${tone} 34%, transparent)`,
    color: tone,
  };
}

function getLocalArticleStatusBadgeStyle(status: ArticleItem['status']): {
  badgeStyle: CSSProperties;
  dotColor: string;
} {
  const tone =
    status === 'Published'
      ? 'var(--tone-green)'
      : status === 'Pending Approval'
        ? 'var(--tone-blue)'
        : 'var(--tone-red)';
  return {
    badgeStyle: {
      backgroundColor: `color-mix(in srgb, ${tone} 15%, transparent)`,
      borderColor: `color-mix(in srgb, ${tone} 34%, transparent)`,
      color: tone,
    },
    dotColor: tone,
  };
}

const AUTHOR_AVATAR_TONES = [
  'var(--tone-teal)',
  'var(--tone-violet)',
  'var(--tone-blue)',
  'var(--tone-cyan)',
  'var(--tone-amber)',
  'var(--tone-green)',
] as const;

function getAuthorAvatarTone(name: string): string {
  const normalized = name.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return AUTHOR_AVATAR_TONES[hash % AUTHOR_AVATAR_TONES.length];
}

function CommentAvatar({ name }: { name: string }) {
  const tone = getAuthorAvatarTone(name);
  return (
    <span
      aria-hidden="true"
      className="w-7 h-7 rounded-full border text-[0.6875rem] font-bold inline-flex items-center justify-center shrink-0"
      style={{
        backgroundColor: `color-mix(in srgb, ${tone} 16%, transparent)`,
        borderColor: `color-mix(in srgb, ${tone} 36%, transparent)`,
        color: tone,
      }}
    >
      {getInitials(name)}
    </span>
  );
}

export function ArticlesView({
  user,
  onShareIdea,
  routeArticleId,
  onOpenArticle,
  onCloseArticle,
  autoOpenComposer = false,
  onComposerOpened,
}: ArticlesViewProps) {
  const canCreateIdea = getUserPermissions(user).canCreateIdea;
  const userId = String(user.id);
  const userEmailLower = user.email.trim().toLowerCase();
  const deleteDialogTitleId = useId();

  const [searchParams, setSearchParams] = useSearchParams();
  const viewTab: ArticleTab = searchParams.get('atab') === 'mine' ? 'mine' : 'published';
  const { showToast } = useToast();
  const selectedTopic = parseArticleTopicParam(searchParams.get('topic'));
  const debouncedQuery = (searchParams.get('q') ?? '').trim();
  const [searchQuery, setSearchQuery] = useState(debouncedQuery);

  const [articles, setArticles] = useState<ArticleItem[]>([]);
  const [counts, setCounts] = useState<ArticlesListCounts>({ published: 0, mine: 0 });
  const [nextCursor, setNextCursor] = useState<string | number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [listError, setListError] = useState<ScreenErrorInfo | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);

  const [composerOpen, setComposerOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<ArticleItem | null>(null);

  const selectedArticleId =
    routeArticleId !== undefined ? routeArticleId : searchParams.get('article') || null;
  const scrollToCommentsOnOpen = searchParams.get('comments') === '1';
  const [detailArticle, setDetailArticle] = useState<ArticleItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<ScreenErrorInfo | null>(null);
  const [detailRefreshToken, setDetailRefreshToken] = useState(0);

  const [comments, setComments] = useState<ArticleComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState<ScreenErrorInfo | null>(null);
  const [commentBody, setCommentBody] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentBody, setEditingCommentBody] = useState('');
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const commentsSectionRef = useRef<HTMLElement | null>(null);
  const topRef = useRef<HTMLDivElement | null>(null);
  const listRootRef = useRef<HTMLDivElement | null>(null);
  const toolbarRef = useRef<HTMLElement | null>(null);
  const topicsRowRef = useRef<HTMLDivElement | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const prevSelectedArticleIdRef = useRef<string | null>(selectedArticleId);
  const commentMenuRef = useRef<HTMLDivElement | null>(null);
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const postCommentWrapRef = useRef<HTMLDivElement | null>(null);
  const discardDialogTitleId = useId();
  const [openCommentMenuId, setOpenCommentMenuId] = useState<string | null>(null);
  const [isScrolledDown, setIsScrolledDown] = useState(false);
  const [isPostBtnVisible, setIsPostBtnVisible] = useState(false);
  const [pendingDiscardAction, setPendingDiscardAction] = useState<
    | { kind: 'back' }
    | { kind: 'cancel-edit' }
    | { kind: 'start-edit'; comment: ArticleComment }
    | null
  >(null);

  const [confirmDeleteArticle, setConfirmDeleteArticle] = useState<ArticleItem | null>(null);
  const [copiedArticleId, setCopiedArticleId] = useState<string | null>(null);

  const [isMutating, setIsMutating] = useState(false);
  const [actionError, setActionError] = useState<ScreenErrorInfo | null>(null);
  const [jumpingLikes, setJumpingLikes] = useState<Record<string, boolean>>({});
  const [brokenCovers, setBrokenCovers] = useState<Record<string, boolean>>({});

  // Sync local search input when URL changes via Back/Forward or reset
  useEffect(() => {
    setSearchQuery((prev) => (prev.trim() === debouncedQuery ? prev : debouncedQuery));
  }, [debouncedQuery]);

  // Debounce search input before updating URL (replace so typing doesn't spam history)
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed === debouncedQuery) return;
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
    return () => window.clearTimeout(timer);
  }, [searchQuery, debouncedQuery, setSearchParams]);

  // Fetch articles list from real backend whenever tab, topic, search, or refresh changes
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setLoading(true);
    setListError(null);

    workspaceService
      .listArticles(user, {
        tab: viewTab,
        topic: selectedTopic || undefined,
        q: debouncedQuery || undefined,
        limit: ARTICLES_PAGE_LIMIT,
        signal: controller.signal,
      })
      .then((res) => {
        if (!active) return;
        setArticles(res.items);
        setNextCursor(res.nextCursor);
        if (res.counts) {
          setCounts(res.counts);
        }
      })
      .catch((err) => {
        if (!active || isAbortError(err)) return;
        setListError(classifyScreenError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [user, viewTab, selectedTopic, debouncedQuery, refreshToken]);

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setActionError(null);
    try {
      const res = await workspaceService.listArticles(user, {
        tab: viewTab,
        topic: selectedTopic || undefined,
        q: debouncedQuery || undefined,
        cursor: nextCursor,
        limit: ARTICLES_PAGE_LIMIT,
      });
      setArticles((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const appended = res.items.filter((item) => !seen.has(item.id));
        return [...prev, ...appended];
      });
      setNextCursor(res.nextCursor);
      if (res.counts) {
        setCounts(res.counts);
      }
    } catch (err) {
      setActionError(classifyScreenError(err));
    } finally {
      setLoadingMore(false);
    }
  };

  // Load full article detail (body, isMine, attachments) when opened
  useEffect(() => {
    if (!selectedArticleId) {
      setDetailArticle(null);
      setDetailError(null);
      setDetailLoading(false);
      setComments([]);
      setCommentsError(null);
      setCommentsLoading(false);
      return;
    }

    const controller = new AbortController();
    let active = true;

    setDetailLoading(true);
    setDetailError(null);

    workspaceService
      .getArticleById(user, selectedArticleId, controller.signal)
      .then((fresh) => {
        if (!active) return;
        setDetailArticle(fresh);
        setArticles((prev) =>
          prev.map((item) => (item.id === fresh.id ? { ...item, ...fresh } : item)),
        );
      })
      .catch((err) => {
        if (!active || isAbortError(err)) return;
        setDetailError(classifyScreenError(err));
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [user, selectedArticleId, detailRefreshToken]);

  const activeDetail =
    selectedArticleId && detailArticle?.id === selectedArticleId
      ? detailArticle
      : selectedArticleId
        ? articles.find((item) => item.id === selectedArticleId) ?? null
        : null;

  const activeDetailStatus = activeDetail?.status;

  // Load comments only for Published articles
  useEffect(() => {
    if (!selectedArticleId || activeDetailStatus !== 'Published') {
      setComments([]);
      setCommentsError(null);
      setCommentsLoading(false);
      return;
    }

    const controller = new AbortController();
    let active = true;

    setCommentsLoading(true);
    setCommentsError(null);

    workspaceService
      .getArticleComments(user, selectedArticleId, controller.signal)
      .then((res) => {
        if (!active) return;
        setComments(res.comments);
        const count = res.commentCount ?? res.comments.length;
        setDetailArticle((prev) =>
          prev && prev.id === selectedArticleId ? { ...prev, commentCount: count } : prev,
        );
        setArticles((prev) =>
          prev.map((item) =>
            item.id === selectedArticleId ? { ...item, commentCount: count } : item,
          ),
        );
      })
      .catch((err) => {
        if (!active || isAbortError(err)) return;
        setCommentsError(classifyScreenError(err));
      })
      .finally(() => {
        if (active) setCommentsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [user, selectedArticleId, activeDetailStatus, detailRefreshToken]);

  // Scroll to comments section when opened via the card's comment icon
  useEffect(() => {
    if (!selectedArticleId || !scrollToCommentsOnOpen || activeDetailStatus !== 'Published') return;
    const timer = window.setTimeout(() => {
      commentsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setSearchParams(
        (prev) => {
          if (!prev.has('comments')) return prev;
          const next = new URLSearchParams(prev);
          next.delete('comments');
          return next;
        },
        { replace: true },
      );
    }, 80);
    return () => window.clearTimeout(timer);
  }, [selectedArticleId, scrollToCommentsOnOpen, activeDetailStatus, commentsLoading, setSearchParams]);

  // Reset scroll to top when opening an article detail (unless jumping straight to comments) or returning to list
  useEffect(() => {
    const prevId = prevSelectedArticleIdRef.current;
    prevSelectedArticleIdRef.current = selectedArticleId;
    if (prevId === selectedArticleId) return;
    if (selectedArticleId && scrollToCommentsOnOpen) return;

    requestAnimationFrame(() => {
      const anchor = topRef.current ?? listRootRef.current;
      const mainEl = anchor?.closest('main');
      if (mainEl && mainEl.scrollTop > 0) {
        mainEl.scrollTo({ top: 0, behavior: 'auto' });
      }
      if (window.scrollY > 0) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    });
  }, [selectedArticleId, scrollToCommentsOnOpen]);

  // Escape key closes delete confirmation and discard confirmation modals
  useEffect(() => {
    if (!confirmDeleteArticle && !pendingDiscardAction) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isMutating) {
        event.preventDefault();
        if (pendingDiscardAction) {
          setPendingDiscardAction(null);
        } else {
          setConfirmDeleteArticle(null);
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [confirmDeleteArticle, pendingDiscardAction, isMutating]);

  // Close mobile comment "more" menu on outside tap or Escape
  useEffect(() => {
    if (!openCommentMenuId) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (commentMenuRef.current && !commentMenuRef.current.contains(event.target as Node)) {
        setOpenCommentMenuId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenCommentMenuId(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openCommentMenuId]);

  // Auto-grow mobile comment composer (< 768px only)
  useEffect(() => {
    const syncTextareaHeight = () => {
      const el = composerTextareaRef.current;
      if (!el) return;
      if (window.innerWidth >= 768) {
        el.style.height = '';
        return;
      }
      el.style.height = 'auto';
      const maxPx = 160;
      el.style.height = `${Math.min(el.scrollHeight, maxPx)}px`;
    };
    syncTextareaHeight();
    window.addEventListener('resize', syncTextareaHeight);
    return () => window.removeEventListener('resize', syncTextareaHeight);
  }, [commentBody, selectedArticleId]);

  // Track scroll position for mobile floating Back-to-top button
  useEffect(() => {
    if (!selectedArticleId) {
      setIsScrolledDown(false);
      return;
    }
    const mainEl = topRef.current?.closest('main');
    const handleScroll = () => {
      const scrollTop = Math.max(window.scrollY, mainEl ? mainEl.scrollTop : 0);
      setIsScrolledDown(scrollTop > 280);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    mainEl?.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      mainEl?.removeEventListener('scroll', handleScroll);
    };
  }, [selectedArticleId, activeDetail?.id]);

  // Hide mobile floating Back-to-top button when Post comment is visible
  useEffect(() => {
    const target = postCommentWrapRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') {
      setIsPostBtnVisible(false);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        setIsPostBtnVisible(entries.some((entry) => entry.isIntersecting));
      },
      { root: null, rootMargin: '0px 0px 80px 0px', threshold: 0 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [selectedArticleId, activeDetail?.id, activeDetailStatus, commentsLoading]);

  const editingOriginalComment = editingCommentId
    ? comments.find((item) => item.id === editingCommentId) ?? null
    : null;
  const isEditingCommentDirty = Boolean(
    editingCommentId &&
      editingOriginalComment &&
      editingCommentBody !== editingOriginalComment.body,
  );
  const hasUnsavedCommentChanges =
    Boolean(selectedArticleId) && (Boolean(commentBody.trim()) || isEditingCommentDirty);

  // Warn before unloading the page when an article comment draft or edit is unsaved
  useEffect(() => {
    if (!hasUnsavedCommentChanges) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedCommentChanges]);

  useEffect(() => {
    if (autoOpenComposer) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('article');
          next.delete('comments');
          return next;
        },
        { replace: true },
      );
      setEditingArticle(null);
      setComposerOpen(true);
      onComposerOpened?.();
    }
  }, [autoOpenComposer, onComposerOpened, setSearchParams]);

  const resetCommentState = useCallback(() => {
    setCommentBody('');
    setEditingCommentId(null);
    setEditingCommentBody('');
    setDeletingCommentId(null);
    setOpenCommentMenuId(null);
    setPendingDiscardAction(null);
    setCommentsError(null);
  }, []);

  const performBackToArticles = useCallback(() => {
    setDetailArticle(null);
    setDetailError(null);
    setCopiedArticleId(null);
    resetCommentState();
    setActionError(null);
    if (onCloseArticle) {
      onCloseArticle();
      return;
    }
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('article');
      next.delete('comments');
      return next;
    });
  }, [onCloseArticle, resetCommentState, setSearchParams]);

  const handleRequestBackToArticles = () => {
    if (hasUnsavedCommentChanges) {
      setPendingDiscardAction({ kind: 'back' });
      return;
    }
    performBackToArticles();
  };

  const handleRequestCancelEditComment = () => {
    if (isEditingCommentDirty) {
      setPendingDiscardAction({ kind: 'cancel-edit' });
      return;
    }
    setEditingCommentId(null);
    setEditingCommentBody('');
  };

  const handleConfirmDiscardCommentChanges = () => {
    const action = pendingDiscardAction;
    setPendingDiscardAction(null);
    if (!action) return;
    if (action.kind === 'back') {
      performBackToArticles();
      return;
    }
    if (action.kind === 'cancel-edit') {
      setEditingCommentId(null);
      setEditingCommentBody('');
      return;
    }
    if (action.kind === 'start-edit') {
      setDeletingCommentId(null);
      setOpenCommentMenuId(null);
      setEditingCommentId(action.comment.id);
      setEditingCommentBody(action.comment.body);
      setCommentsError(null);
    }
  };

  const handleScrollToTop = () => {
    const mainEl = topRef.current?.closest('main');
    if (mainEl && mainEl.scrollTop > 0) {
      mainEl.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const scrollToArticleArea = useCallback(
    (primaryEl: HTMLElement | null, fallbackEl?: HTMLElement | null) => {
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const behavior: ScrollBehavior = prefersReducedMotion ? 'auto' : 'smooth';

      requestAnimationFrame(() => {
        const target = primaryEl ?? fallbackEl ?? null;
        if (!target) return;

        if (fallbackEl && primaryEl && fallbackEl !== primaryEl) {
          const mainEl = primaryEl.closest('main');
          const containerHeight = mainEl ? mainEl.clientHeight : window.innerHeight;
          const offsetToResults =
            fallbackEl.getBoundingClientRect().top - primaryEl.getBoundingClientRect().top;
          const headerOffset = mainEl ? 20 : 80;
          const minPreviewPx = 180;
          if (containerHeight - offsetToResults - headerOffset < minPreviewPx) {
            fallbackEl.scrollIntoView({ behavior, block: 'start' });
            return;
          }
        }

        target.scrollIntoView({ behavior, block: 'start' });
      });
    },
    [],
  );

  const syncArticleCommentCount = (articleId: string, nextCount: number) => {
    setDetailArticle((prev) =>
      prev && prev.id === articleId ? { ...prev, commentCount: nextCount } : prev,
    );
    setArticles((prev) =>
      prev.map((item) =>
        item.id === articleId ? { ...item, commentCount: nextCount } : item,
      ),
    );
  };

  const handleOpenCreateModal = () => {
    setEditingArticle(null);
    setComposerOpen(true);
  };

  const handleOpenEditModal = (article: ArticleItem) => {
    setEditingArticle(article);
    setComposerOpen(true);
  };

  const handleArticleSaved = (saved: ArticleItem, mode: 'create' | 'edit') => {
    setComposerOpen(false);
    setEditingArticle(null);

    if (mode === 'create') {
      if (onCloseArticle) {
        onCloseArticle();
      }
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (!onOpenArticle) {
          next.set('tab', 'articles');
        } else {
          next.delete('tab');
        }
        next.set('atab', 'mine');
        next.delete('topic');
        next.delete('article');
        next.delete('comments');
        return next;
      });
      showToast('Article submitted for approval');
      setRefreshToken((prev) => prev + 1);
      return;
    }

    setDetailArticle((prev) => (prev && prev.id === saved.id ? { ...prev, ...saved } : saved));
    setArticles((prev) =>
      prev.map((item) => (item.id === saved.id ? { ...item, ...saved } : item)),
    );
    showToast('Article updated');
    setRefreshToken((prev) => prev + 1);
    if (selectedArticleId === saved.id) {
      setDetailRefreshToken((prev) => prev + 1);
    }
  };

  const handleToggleLike = async (articleId: string) => {
    setActionError(null);
    try {
      const result = await workspaceService.toggleArticleLikeState(user, articleId);
      const applyLike = (item: ArticleItem): ArticleItem =>
        item.id === articleId
          ? {
              ...item,
              likedByUserIds: result.liked ? [userId] : [],
              likesCount: result.likesCount,
            }
          : item;

      setArticles((prev) => prev.map(applyLike));
      setDetailArticle((prev) => (prev ? applyLike(prev) : prev));

      if (result.liked) {
        setJumpingLikes((prev) => ({ ...prev, [articleId]: false }));
        requestAnimationFrame(() => {
          setJumpingLikes((prev) => ({ ...prev, [articleId]: true }));
        });
      }
    } catch (err) {
      setActionError(classifyScreenError(err));
    }
  };

  const handleConfirmDeleteArticle = async () => {
    if (!confirmDeleteArticle || isMutating) return;
    const targetId = confirmDeleteArticle.id;
    setIsMutating(true);
    setActionError(null);
    try {
      await workspaceService.deleteArticle(user, targetId);
      setConfirmDeleteArticle(null);
      setArticles((prev) => prev.filter((item) => item.id !== targetId));
      if (selectedArticleId === targetId) {
        setDetailArticle(null);
        setCopiedArticleId(null);
        resetCommentState();
        if (onCloseArticle) {
          onCloseArticle();
        } else {
          setSearchParams(
            (prev) => {
              const next = new URLSearchParams(prev);
              next.delete('article');
              next.delete('comments');
              return next;
            },
            { replace: true },
          );
        }
      }
      showToast('Article deleted');
      setRefreshToken((prev) => prev + 1);
    } catch (err) {
      setActionError(classifyScreenError(err));
    } finally {
      setIsMutating(false);
    }
  };

  const handleShareArticle = async (article: ArticleItem) => {
    const shareText = article.referenceUrl
      ? `${article.title} — ${article.referenceUrl}`
      : `${article.title}\n\n${article.summary}\n\nShared from AI Hub`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
      }
      setCopiedArticleId(article.id);
      showToast('Link copied to clipboard', { tone: 'info' });
    } catch {
      setCopiedArticleId(article.id);
      showToast('Share text ready', { tone: 'info' });
    }
  };

  const handlePostComment = async (e: FormEvent, articleId: string) => {
    e.preventDefault();
    const trimmed = commentBody.trim();
    if (!trimmed || isMutating) return;
    setIsMutating(true);
    setCommentsError(null);
    try {
      const result = await workspaceService.postArticleComment(user, articleId, trimmed);
      setComments((prev) => {
        const next = [result.comment, ...prev];
        syncArticleCommentCount(articleId, result.commentCount ?? next.length);
        return next;
      });
      setCommentBody('');
      showToast('Comment posted');
    } catch (err) {
      setCommentsError(classifyScreenError(err));
    } finally {
      setIsMutating(false);
    }
  };

  const handleStartEditComment = (comment: ArticleComment) => {
    if (editingCommentId && editingCommentId !== comment.id && isEditingCommentDirty) {
      setOpenCommentMenuId(null);
      setPendingDiscardAction({ kind: 'start-edit', comment });
      return;
    }
    setDeletingCommentId(null);
    setOpenCommentMenuId(null);
    setEditingCommentId(comment.id);
    setEditingCommentBody(comment.body);
    setCommentsError(null);
  };

  const handleSaveEditComment = async (e: FormEvent, articleId: string, commentId: string) => {
    e.preventDefault();
    const trimmed = editingCommentBody.trim();
    if (!trimmed || isMutating) return;
    setIsMutating(true);
    setCommentsError(null);
    try {
      const result = await workspaceService.editArticleComment(user, articleId, commentId, trimmed);
      setComments((prev) =>
        prev.map((item) => (item.id === commentId ? result.comment : item)),
      );
      if (result.commentCount !== undefined) {
        syncArticleCommentCount(articleId, result.commentCount);
      }
      setEditingCommentId(null);
      setEditingCommentBody('');
      showToast('Comment updated');
    } catch (err) {
      setCommentsError(classifyScreenError(err));
    } finally {
      setIsMutating(false);
    }
  };

  const handleConfirmDeleteComment = async (articleId: string, commentId: string) => {
    if (isMutating) return;
    setIsMutating(true);
    setCommentsError(null);
    try {
      const result = await workspaceService.removeArticleComment(user, articleId, commentId);
      setComments((prev) => {
        const next = prev.filter((item) => item.id !== commentId);
        syncArticleCommentCount(articleId, result.commentCount ?? next.length);
        return next;
      });
      setDeletingCommentId(null);
      showToast('Comment deleted');
    } catch (err) {
      setCommentsError(classifyScreenError(err));
    } finally {
      setIsMutating(false);
    }
  };

  const renderDeleteArticleModal = () =>
    confirmDeleteArticle ? (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[rgba(15,23,42,0.52)] backdrop-blur-[1px]"
        onClick={(event) => {
          if (event.target === event.currentTarget && !isMutating) {
            setConfirmDeleteArticle(null);
          }
        }}
      >
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={deleteDialogTitleId}
          className="w-full max-w-[26rem] rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.35)] p-5 flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <h3
              id={deleteDialogTitleId}
              className="font-display text-[1.125rem] font-bold text-[var(--text)]"
            >
              Delete this article?
            </h3>
            <p className="font-body text-[0.875rem] text-[var(--text-muted)] break-words">
              &ldquo;{confirmDeleteArticle.title}&rdquo; and its attachments will be permanently
              removed. This cannot be undone.
            </p>
          </div>
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
            <Button
              variant="outline"
              disabled={isMutating}
              onClick={() => setConfirmDeleteArticle(null)}
              className="min-h-[2.75rem]"
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={isMutating}
              onClick={handleConfirmDeleteArticle}
              className="min-h-[2.75rem]"
            >
              {isMutating ? 'Deleting...' : 'Delete article'}
            </Button>
          </div>
        </div>
      </div>
    ) : null;

  // Dedicated Article Detail Page
  if (selectedArticleId) {
    if (!activeDetail && detailLoading) {
      return (
        <div
          role="status"
          aria-live="polite"
          aria-label="Loading article..."
          className="w-full max-w-[1280px] mx-auto flex flex-col gap-5 animate-pulse"
        >
          <div className="h-10 w-36 rounded-[0.625rem] bg-[var(--surface-subtle)]" />
          <div className="rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] p-6 sm:p-8 flex flex-col gap-4">
            <div className="h-5 w-48 rounded bg-[var(--surface-subtle)]" />
            <div className="h-8 w-2/3 rounded bg-[var(--surface-subtle)]" />
            <div className="h-4 w-full rounded bg-[var(--surface-subtle)]" />
            <div className="h-4 w-5/6 rounded bg-[var(--surface-subtle)]" />
          </div>
        </div>
      );
    }

    if (!activeDetail && detailError) {
      return (
        <div className="w-full max-w-[1280px] mx-auto flex flex-col gap-5">
          <div>
            <Button
              variant="outline"
              onClick={performBackToArticles}
            >
              <span className="material-symbols-outlined text-[1rem]">arrow_back</span>
              <span>Back to Articles</span>
            </Button>
          </div>
          <ErrorStateView
            error={detailError}
            onRetry={() => setDetailRefreshToken((prev) => prev + 1)}
          />
        </div>
      );
    }

    if (activeDetail) {
      const isPublished = activeDetail.status === 'Published';
      const likedByMe = activeDetail.likedByUserIds.includes(userId);
      const isOwner = isAuthorOf(activeDetail, user);
      const canModifyArticle =
        isOwner && (activeDetail.status === 'Pending Approval' || activeDetail.status === 'Rejected');
      const isCopied = copiedArticleId === activeDetail.id;
      const validLink =
        activeDetail.referenceUrl && isValidHttpUrl(activeDetail.referenceUrl)
          ? activeDetail.referenceUrl
          : undefined;
      const validCover =
        activeDetail.coverImageUrl &&
        isValidHttpUrl(activeDetail.coverImageUrl) &&
        !brokenCovers[activeDetail.id]
          ? activeDetail.coverImageUrl
          : undefined;
      const showAttachmentsSection =
        canModifyArticle || (activeDetail.attachments?.length ?? 0) > 0;
      const attachmentsBasePath = `/api/auth/articles/${encodeURIComponent(activeDetail.id)}/attachments`;

      const showFloatingTop =
        isScrolledDown &&
        !isPostBtnVisible &&
        !confirmDeleteArticle &&
        !pendingDiscardAction &&
        !composerOpen;

      return (
        <div
          ref={topRef}
          className="w-full max-w-[1280px] mx-auto flex flex-col gap-3 md:gap-6 min-w-0"
        >
          {/* Mobile Action Row (< 768px): single compact row */}
          <div className="flex md:hidden items-center justify-between gap-2 min-w-0">
            <button
              type="button"
              onClick={handleRequestBackToArticles}
              className="min-h-[2.75rem] px-3 rounded-[0.75rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-card)] inline-flex items-center gap-1.5 text-[0.875rem] font-semibold hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] shrink-0 cursor-pointer"
            >
              <span
                aria-hidden="true"
                className="material-symbols-outlined text-[1.125rem] text-[var(--text-muted)]"
              >
                arrow_back
              </span>
              <span>Articles</span>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {canModifyArticle && (
                <>
                  <button
                    type="button"
                    disabled={isMutating}
                    aria-label="Edit article"
                    title="Edit article"
                    onClick={() => handleOpenEditModal(activeDetail)}
                    className="w-11 h-11 inline-flex items-center justify-center rounded-[0.75rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] shadow-[var(--shadow-card)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50 disabled:pointer-events-none shrink-0 cursor-pointer"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[1.1875rem]">
                      edit
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isMutating}
                    aria-label="Delete article"
                    title="Delete article"
                    onClick={() => setConfirmDeleteArticle(activeDetail)}
                    className="w-11 h-11 inline-flex items-center justify-center rounded-[0.75rem] border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)] shadow-[var(--shadow-card)] hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--danger-text)]/40 disabled:opacity-50 disabled:pointer-events-none shrink-0 cursor-pointer"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[1.1875rem]">
                      delete
                    </span>
                  </button>
                </>
              )}
              <button
                type="button"
                aria-label="Add article"
                title="Add article"
                onClick={handleOpenCreateModal}
                className="w-11 h-11 inline-flex items-center justify-center rounded-[0.75rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-card)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] shrink-0 cursor-pointer"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[1.25rem]">
                  add
                </span>
              </button>
            </div>
          </div>

          {/* Desktop Action Row (768px+) — unchanged */}
          <div className="hidden md:flex items-center justify-between gap-3 flex-wrap min-w-0">
            <Button variant="outline" onClick={handleRequestBackToArticles}>
              <span className="material-symbols-outlined text-[1rem]">arrow_back</span>
              <span>Back to Articles</span>
            </Button>

            <div className="flex items-center gap-2 flex-wrap">
              {canModifyArticle && (
                <>
                  <Button
                    variant="outline"
                    disabled={isMutating}
                    onClick={() => handleOpenEditModal(activeDetail)}
                  >
                    <span className="material-symbols-outlined text-[1rem]">edit</span>
                    <span>Edit</span>
                  </Button>
                  <Button
                    variant="danger"
                    disabled={isMutating}
                    onClick={() => setConfirmDeleteArticle(activeDetail)}
                  >
                    <span className="material-symbols-outlined text-[1rem]">delete</span>
                    <span>Delete</span>
                  </Button>
                </>
              )}
              <Button variant="outline" onClick={handleOpenCreateModal}>
                <span className="material-symbols-outlined text-[1rem]">add</span>
                <span>Add Article</span>
              </Button>
            </div>
          </div>

          {detailError && (
            <ErrorStateView
              error={detailError}
              onRetry={() => setDetailRefreshToken((prev) => prev + 1)}
            />
          )}

          {actionError && (
            <ErrorStateView error={actionError} onRetry={() => setActionError(null)} />
          )}

          <article className="rounded-[0.75rem] sm:rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-card)] overflow-hidden flex flex-col min-w-0">
            {validCover && (
              <div className="w-full max-h-[22rem] overflow-hidden bg-[var(--surface-subtle)] border-b border-[var(--border)]">
                <img
                  src={validCover}
                  alt={activeDetail.title}
                  onError={() =>
                    setBrokenCovers((prev) => ({ ...prev, [activeDetail.id]: true }))
                  }
                  className="w-full h-full max-h-[22rem] object-cover"
                />
              </div>
            )}

            <div className="p-3.5 md:p-6 lg:p-8 flex flex-col gap-3.5 md:gap-5 min-w-0">
              <div className="flex flex-col gap-2 md:gap-2.5 min-w-0">
                {/* Mobile chips (< 768px) */}
                <div className="flex md:hidden items-center gap-1.5 flex-wrap min-w-0">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-[0.375rem] text-[0.75rem] font-semibold ${getArticleStatusBadgeClass(
                      activeDetail.status,
                    )}`}
                  >
                    {activeDetail.status}
                  </span>
                  <span
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[0.75rem] font-semibold border whitespace-nowrap"
                    style={getTopicBadgeStyle(activeDetail.topic)}
                  >
                    {activeDetail.topic}
                  </span>
                </div>

                {/* Desktop inline meta line (768px+) — unchanged */}
                <div className="hidden md:flex items-center gap-2 text-[0.8125rem] text-[var(--text-muted)] flex-wrap min-w-0">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-[0.375rem] text-[0.75rem] font-semibold ${getArticleStatusBadgeClass(
                      activeDetail.status,
                    )}`}
                  >
                    {activeDetail.status}
                  </span>
                  <span
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[0.75rem] font-semibold border whitespace-nowrap"
                    style={getTopicBadgeStyle(activeDetail.topic)}
                  >
                    {activeDetail.topic}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    By{' '}
                    <span className="font-medium text-[var(--text)]">
                      {formatAuthorShort(
                        activeDetail.authorEmail,
                        activeDetail.authorName,
                        user,
                      )}
                    </span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{activeDetail.createdAt}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{activeDetail.readMinutes} min read</span>
                </div>

                <h1 className="font-display text-[1.25rem] md:text-[clamp(1.375rem,2vw+0.7rem,1.875rem)] leading-[1.22] md:leading-[1.2] font-extrabold text-[var(--text)] break-words">
                  {activeDetail.title}
                </h1>

                {/* Mobile muted author/date/read-time row (< 768px) — no stray separator dots */}
                <div className="flex md:hidden items-center gap-x-2.5 gap-y-1 flex-wrap text-[0.8125rem] text-[var(--text-muted)] min-w-0">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <CommentAvatar
                      name={formatAuthorShort(
                        activeDetail.authorEmail,
                        activeDetail.authorName,
                        user,
                      )}
                    />
                    <span className="font-medium text-[var(--text)] truncate">
                      {formatAuthorShort(
                        activeDetail.authorEmail,
                        activeDetail.authorName,
                        user,
                      )}
                    </span>
                  </span>
                  <span className="tabular-nums">{activeDetail.createdAt}</span>
                  <span className="tabular-nums">{activeDetail.readMinutes} min read</span>
                </div>

                {activeDetail.summary && (
                  <p className="font-body text-[0.9375rem] md:text-body-md text-[var(--text-muted)] leading-[1.55] break-words">
                    {activeDetail.summary}
                  </p>
                )}
              </div>

              {activeDetail.status === 'Pending Approval' && (
                <div className="rounded-[0.75rem] bg-[var(--surface-subtle)] border border-cyan-link/35 p-4 text-[0.875rem] text-[var(--text)]">
                  <strong className="text-cyan-link">Pending Approval:</strong> Only you can see this
                  article right now. It will appear to everyone after an admin approves it.
                </div>
              )}

              {activeDetail.status === 'Rejected' && (
                <div className="rounded-[0.75rem] bg-[var(--danger-bg)] border border-[var(--danger-border)] p-4 flex flex-col gap-1">
                  <span className="text-[0.875rem] font-bold text-[var(--danger-text)]">
                    Rejected by admin
                  </span>
                  <p className="font-body text-body-sm text-[var(--text)] break-words">
                    {activeDetail.adminReason || 'No reason provided.'}
                  </p>
                </div>
              )}

              {detailLoading && !activeDetail.content ? (
                <div className="flex flex-col gap-2.5 animate-pulse max-w-3xl">
                  <div className="h-4 w-full rounded bg-[var(--surface-subtle)]" />
                  <div className="h-4 w-11/12 rounded bg-[var(--surface-subtle)]" />
                  <div className="h-4 w-4/5 rounded bg-[var(--surface-subtle)]" />
                </div>
              ) : (
                activeDetail.content && (
                  <div className="font-body text-[0.9375rem] md:text-body-md text-[var(--text)] leading-[1.65] md:leading-[1.75] whitespace-pre-line break-words max-w-3xl">
                    {activeDetail.content}
                  </div>
                )
              )}

              {validLink && (
                <div className="rounded-[0.75rem] bg-[var(--surface-subtle)] border border-[var(--border)] p-3 md:p-4 flex items-center justify-between gap-3 flex-wrap min-w-0">
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="text-[0.8125rem] font-semibold text-[var(--text-muted)]">
                      External article link
                    </span>
                    <span className="text-[0.875rem] text-[var(--text)] break-all md:break-normal md:truncate max-w-full">
                      {validLink}
                    </span>
                  </div>
                  <a
                    href={validLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[2.75rem] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[0.625rem] bg-[var(--surface)] border border-[var(--border)] text-[0.875rem] font-semibold text-cyan-link hover:text-cyan-link-hover hover:border-cyan-primary/70 shrink-0"
                  >
                    <span>Open link</span>
                    <span className="material-symbols-outlined text-[1rem]">open_in_new</span>
                  </a>
                </div>
              )}

              <p className="text-[0.8125rem] text-[var(--text-muted)]">
                Articles are separate from ideas and never become a project.
              </p>

              <div className="flex items-center justify-between gap-3 pt-3 md:pt-4 border-t border-[var(--border)] flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  {isPublished && (
                    <Button
                      variant={likedByMe ? 'primary' : 'outline'}
                      onClick={() => handleToggleLike(activeDetail.id)}
                      aria-pressed={likedByMe}
                      className="!min-h-[2.75rem] !h-11 md:!h-10 md:!min-h-[2.5rem] px-3.5"
                    >
                      <span
                        onAnimationEnd={() =>
                          setJumpingLikes((prev) => ({
                            ...prev,
                            [activeDetail.id]: false,
                          }))
                        }
                        className={`material-symbols-outlined text-[1rem] ${
                          jumpingLikes[activeDetail.id] ? 'animate-like-jump' : ''
                        }`}
                        style={likedByMe ? { fontVariationSettings: "'FILL' 1" } : undefined}
                      >
                        thumb_up
                      </span>
                      <span className="tabular-nums">
                        {likedByMe ? 'Liked' : 'Like'} ({activeDetail.likesCount})
                      </span>
                    </Button>
                  )}

                  <Button
                    variant="outline"
                    onClick={() => handleShareArticle(activeDetail)}
                    className="!min-h-[2.75rem] !h-11 md:!h-10 md:!min-h-[2.5rem] px-3.5"
                  >
                    <span className="material-symbols-outlined text-[1rem]">
                      {isCopied ? 'check' : 'share'}
                    </span>
                    <span>{isCopied ? 'Copied to share' : 'Share'}</span>
                  </Button>
                </div>
              </div>
            </div>
          </article>

          {/* Attachments (reused from Ideas) */}
          {showAttachmentsSection && (
            <AttachmentsPanel
              ideaId={activeDetail.id}
              basePath={attachmentsBasePath}
              canEdit={canModifyArticle}
              canDelete={isOwner}
              allowRenameReplace={false}
              compactMobile
            />
          )}

          {/* Comments Section (Published articles only) */}
          {isPublished && (
            <section
              ref={commentsSectionRef}
              id="article-comments"
              className="rounded-[0.875rem] md:rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-card)] p-3.5 md:p-5 flex flex-col gap-3 md:gap-4 min-w-0 scroll-mt-24"
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-9 h-9 rounded-[0.625rem] inline-flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--tone-blue) 16%, transparent)',
                      border: '1px solid color-mix(in srgb, var(--tone-blue) 32%, transparent)',
                      color: 'var(--tone-blue)',
                    }}
                  >
                    <span className="material-symbols-outlined text-[1.1875rem]">forum</span>
                  </span>
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <h2 className="font-headline text-[1rem] font-bold text-[var(--text)]">
                      Comments
                    </h2>
                    <span
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-[0.75rem] font-semibold tabular-nums border"
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--tone-blue) 12%, transparent)',
                        borderColor: 'color-mix(in srgb, var(--tone-blue) 28%, transparent)',
                        color: 'var(--tone-blue)',
                      }}
                    >
                      {commentsLoading ? activeDetail.commentCount ?? 0 : comments.length}
                    </span>
                  </div>
                </div>
              </div>

              {commentsError && (
                <div
                  role="alert"
                  className="rounded-[0.625rem] bg-[var(--danger-bg)] border border-[var(--danger-border)] px-3.5 py-2.5 text-[0.875rem] text-[var(--danger-text)] flex items-center justify-between gap-3 flex-wrap"
                >
                  <span>{commentsError.message}</span>
                  <button
                    type="button"
                    onClick={() => setDetailRefreshToken((prev) => prev + 1)}
                    className="font-semibold underline underline-offset-2 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {commentsLoading ? (
                <div className="flex flex-col gap-3 animate-pulse">
                  <div className="h-20 rounded-[0.875rem] bg-[var(--surface-subtle)] border border-[var(--border)]" />
                  <div className="h-20 rounded-[0.875rem] bg-[var(--surface-subtle)] border border-[var(--border)]" />
                </div>
              ) : comments.length === 0 ? (
                <div className="rounded-[0.75rem] bg-[var(--surface-subtle)] border border-[var(--border)] px-4 py-7 flex flex-col items-center justify-center gap-1.5 text-center">
                  <span
                    aria-hidden="true"
                    className="w-10 h-10 rounded-[0.75rem] inline-flex items-center justify-center mb-0.5"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--tone-blue) 14%, transparent)',
                      color: 'var(--tone-blue)',
                    }}
                  >
                    <span className="material-symbols-outlined text-[1.25rem]">
                      chat_bubble_outline
                    </span>
                  </span>
                  <p className="text-[0.875rem] font-semibold text-[var(--text)]">
                    No comments yet
                  </p>
                  <p className="text-[0.8125rem] text-[var(--text-muted)]">
                    Share thoughts, questions, or takeaways to start the conversation.
                  </p>
                </div>
              ) : (
                <ul className="flex flex-col gap-3">
                  {comments.map((entry) => {
                    const authorLabel = formatAuthorShort(
                      entry.authorEmail,
                      entry.authorName,
                      user,
                    );
                    const isCommentAuthor =
                      String(entry.authorId) === userId ||
                      (Boolean(entry.authorEmail) &&
                        entry.authorEmail.trim().toLowerCase() === userEmailLower);
                    const isEditingThis = editingCommentId === entry.id;
                    const isConfirmingDelete = deletingCommentId === entry.id;

                    return (
                      <li
                        key={entry.id}
                        style={
                          isCommentAuthor
                            ? {
                                backgroundColor:
                                  'color-mix(in srgb, var(--tone-teal) 9%, var(--surface))',
                                borderColor:
                                  'color-mix(in srgb, var(--tone-teal) 28%, var(--border))',
                              }
                            : undefined
                        }
                        className={`rounded-[0.75rem] md:rounded-[0.875rem] border p-3 md:p-4 flex flex-col gap-2 md:gap-2.5 min-w-0 ${
                          isCommentAuthor
                            ? ''
                            : 'bg-[var(--surface-subtle)] border-[var(--border)]'
                        }`}
                      >
                        <div className="flex items-center md:items-start justify-between gap-2 flex-nowrap md:flex-wrap min-w-0">
                          <div className="flex items-center gap-2 md:gap-2.5 min-w-0 flex-1">
                            <CommentAvatar name={authorLabel} />
                            <div className="flex items-center gap-x-1.5 gap-y-0.5 flex-nowrap md:flex-wrap overflow-hidden text-[0.8125rem] min-w-0">
                              <span className="font-semibold text-[var(--text)] truncate md:overflow-visible md:whitespace-normal">
                                {authorLabel}
                              </span>
                              {isCommentAuthor && (
                                <span
                                  className="px-1.5 py-0.5 rounded-full text-[0.6875rem] font-semibold leading-none shrink-0"
                                  style={{
                                    backgroundColor:
                                      'color-mix(in srgb, var(--tone-teal) 16%, transparent)',
                                    color: 'var(--tone-teal)',
                                  }}
                                >
                                  You
                                </span>
                              )}
                              <span aria-hidden="true" className="hidden md:inline text-[var(--text-muted)]">
                                ·
                              </span>
                              <span className="text-[0.75rem] md:text-[0.8125rem] text-[var(--text-muted)] tabular-nums shrink-0">
                                {entry.createdAt}
                              </span>
                              {entry.updatedAt && (
                                <>
                                  <span aria-hidden="true" className="hidden md:inline text-[var(--text-muted)]">
                                    ·
                                  </span>
                                  <span className="text-[0.75rem] md:text-[0.8125rem] text-[var(--text-muted)] italic shrink-0">
                                    edited
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          {isCommentAuthor && !isEditingThis && !isConfirmingDelete && (
                            <>
                              {/* Mobile "more" menu (< 768px) */}
                              <div
                                ref={openCommentMenuId === entry.id ? commentMenuRef : null}
                                className="relative md:hidden shrink-0"
                              >
                                <button
                                  type="button"
                                  disabled={isMutating}
                                  aria-label="Comment actions"
                                  aria-haspopup="menu"
                                  aria-expanded={openCommentMenuId === entry.id}
                                  onClick={() =>
                                    setOpenCommentMenuId((prev) =>
                                      prev === entry.id ? null : entry.id,
                                    )
                                  }
                                  className="w-11 h-11 -mr-1.5 inline-flex items-center justify-center rounded-[0.5rem] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50 cursor-pointer"
                                >
                                  <span
                                    aria-hidden="true"
                                    className="material-symbols-outlined text-[1.25rem]"
                                  >
                                    more_vert
                                  </span>
                                </button>

                                {openCommentMenuId === entry.id && (
                                  <div
                                    role="menu"
                                    className="absolute right-0 top-full mt-1 z-30 min-w-[9.5rem] rounded-[0.75rem] bg-[var(--surface)] border border-[var(--border)] shadow-[0_12px_28px_-8px_rgba(15,23,42,0.3)] p-1 flex flex-col gap-0.5"
                                  >
                                    <button
                                      type="button"
                                      role="menuitem"
                                      disabled={isMutating}
                                      onClick={() => handleStartEditComment(entry)}
                                      className="min-h-[2.75rem] w-full px-3 rounded-[0.5rem] inline-flex items-center gap-2 text-left text-[0.875rem] font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] disabled:opacity-50 cursor-pointer"
                                    >
                                      <span
                                        aria-hidden="true"
                                        className="material-symbols-outlined text-[1.0625rem] text-[var(--text-muted)]"
                                      >
                                        edit
                                      </span>
                                      <span>Edit</span>
                                    </button>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      disabled={isMutating}
                                      onClick={() => {
                                        setOpenCommentMenuId(null);
                                        setEditingCommentId(null);
                                        setDeletingCommentId(entry.id);
                                      }}
                                      className="min-h-[2.75rem] w-full px-3 rounded-[0.5rem] inline-flex items-center gap-2 text-left text-[0.875rem] font-medium text-[var(--danger-text)] hover:bg-[var(--danger-bg)] disabled:opacity-50 cursor-pointer"
                                    >
                                      <span
                                        aria-hidden="true"
                                        className="material-symbols-outlined text-[1.0625rem]"
                                      >
                                        delete
                                      </span>
                                      <span>Delete</span>
                                    </button>
                                  </div>
                                )}
                              </div>

                              {/* Desktop inline actions (768px+) — unchanged */}
                              <div className="hidden md:flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleStartEditComment(entry)}
                                  disabled={isMutating}
                                  title="Edit comment"
                                  aria-label="Edit comment"
                                  className="w-7 h-7 inline-flex items-center justify-center rounded-[0.4375rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--tone-teal)] hover:border-[var(--tone-teal)] hover:bg-[color-mix(in_srgb,var(--tone-teal)_12%,transparent)] transition-colors disabled:opacity-50 cursor-pointer"
                                >
                                  <span
                                    aria-hidden="true"
                                    className="material-symbols-outlined text-[0.95rem]"
                                  >
                                    edit
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCommentId(null);
                                    setDeletingCommentId(entry.id);
                                  }}
                                  disabled={isMutating}
                                  title="Delete comment"
                                  aria-label="Delete comment"
                                  className="w-7 h-7 inline-flex items-center justify-center rounded-[0.4375rem] border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)] hover:brightness-95 transition-[filter] disabled:opacity-50 cursor-pointer"
                                >
                                  <span
                                    aria-hidden="true"
                                    className="material-symbols-outlined text-[0.95rem]"
                                  >
                                    delete
                                  </span>
                                </button>
                              </div>
                            </>
                          )}
                        </div>

                        {isConfirmingDelete && (
                          <div className="rounded-[0.625rem] bg-[var(--danger-bg)] border border-[var(--danger-border)] px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <span className="text-[0.8125rem] font-medium text-[var(--danger-text)]">
                              Delete this comment? This cannot be undone.
                            </span>
                            <div className="flex items-center justify-end gap-2 shrink-0 w-full md:w-auto">
                              <Button
                                type="button"
                                variant="outline"
                                disabled={isMutating}
                                onClick={() => setDeletingCommentId(null)}
                                className="!h-11 !min-h-[2.75rem] md:!h-8 md:!min-h-[2rem] px-3 rounded-[0.5rem] text-[0.8125rem]"
                              >
                                Cancel
                              </Button>
                              <Button
                                type="button"
                                variant="danger"
                                disabled={isMutating}
                                onClick={() =>
                                  handleConfirmDeleteComment(activeDetail.id, entry.id)
                                }
                                className="!h-11 !min-h-[2.75rem] md:!h-8 md:!min-h-[2rem] px-3 rounded-[0.5rem] text-[0.8125rem] bg-[var(--danger-bg)] border-[var(--danger-border)] text-[var(--danger-text)]"
                              >
                                {isMutating ? 'Deleting...' : 'Delete'}
                              </Button>
                            </div>
                          </div>
                        )}

                        {isEditingThis ? (
                          <form
                            onSubmit={(e) =>
                              handleSaveEditComment(e, activeDetail.id, entry.id)
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                e.preventDefault();
                                handleRequestCancelEditComment();
                              }
                            }}
                            className="flex flex-col gap-2.5"
                          >
                            <Textarea
                              label="Edit comment"
                              rows={3}
                              value={editingCommentBody}
                              onChange={(e) => setEditingCommentBody(e.target.value)}
                              disabled={isMutating}
                            />
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                disabled={isMutating}
                                onClick={handleRequestCancelEditComment}
                                className="!h-11 !min-h-[2.75rem] md:!h-9 md:!min-h-[2.25rem] px-3 rounded-[0.5rem] text-[0.8125rem]"
                              >
                                Cancel
                              </Button>
                              <Button
                                type="submit"
                                disabled={isMutating || !editingCommentBody.trim()}
                                className="!h-11 !min-h-[2.75rem] md:!h-9 md:!min-h-[2.25rem] px-4 rounded-[0.5rem] text-[0.8125rem] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on)] font-semibold"
                              >
                                {isMutating ? 'Saving...' : 'Save'}
                              </Button>
                            </div>
                          </form>
                        ) : (
                          <p className="font-body text-[0.875rem] md:text-[0.9375rem] leading-[1.55] md:leading-[1.6] text-[var(--text)] whitespace-pre-line break-words">
                            {entry.body}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              <form
                onSubmit={(e) => handlePostComment(e, activeDetail.id)}
                className="flex flex-col gap-2.5 md:gap-3 pt-2.5 md:pt-2 border-t border-[var(--border)]"
              >
                <Textarea
                  ref={composerTextareaRef}
                  label="Add a comment"
                  rows={1}
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  disabled={isMutating}
                  placeholder="Write your thoughts, questions, or takeaways on this article..."
                  className="!min-h-[2.75rem] max-h-[10rem] overflow-y-auto resize-none md:!min-h-[7rem] md:max-h-none md:resize-y"
                />

                <div
                  ref={postCommentWrapRef}
                  className="flex items-center justify-end gap-3 flex-wrap"
                >
                  <Button
                    type="submit"
                    disabled={isMutating || !commentBody.trim()}
                    className="w-full md:w-auto !h-11 !min-h-[2.75rem] md:!h-10 md:!min-h-[2.5rem] px-5 rounded-[0.625rem] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on)] font-semibold shadow-[var(--shadow-card)] disabled:bg-[var(--surface-hover)] disabled:text-[var(--text-muted)] disabled:shadow-none shrink-0"
                  >
                    <span
                      aria-hidden="true"
                      className={`material-symbols-outlined text-[1.0625rem] ${
                        isMutating ? 'animate-spin' : ''
                      }`}
                    >
                      {isMutating ? 'progress_activity' : 'send'}
                    </span>
                    <span>{isMutating ? 'Posting...' : 'Post comment'}</span>
                  </Button>
                </div>
              </form>
            </section>
          )}

          {/* Mobile Floating Back to Top (< 768px) */}
          {showFloatingTop && (
            <button
              type="button"
              onClick={handleScrollToTop}
              aria-label="Back to top"
              className="md:hidden fixed right-3.5 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 w-11 h-11 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-[0_8px_24px_-6px_rgba(15,23,42,0.32)] inline-flex items-center justify-center hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] active:scale-[0.96] transition-transform cursor-pointer"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[1.25rem]">
                arrow_upward
              </span>
            </button>
          )}

          {pendingDiscardAction && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[rgba(15,23,42,0.52)] backdrop-blur-[1px]"
              onClick={(event) => {
                if (event.target === event.currentTarget) {
                  setPendingDiscardAction(null);
                }
              }}
            >
              <div
                role="alertdialog"
                aria-modal="true"
                aria-labelledby={discardDialogTitleId}
                className="w-full max-w-[26rem] rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.35)] p-5 flex flex-col gap-4"
              >
                <div className="flex flex-col gap-1.5">
                  <h3
                    id={discardDialogTitleId}
                    className="font-display text-[1.125rem] font-bold text-[var(--text)]"
                  >
                    Discard unsaved changes?
                  </h3>
                  <p className="font-body text-[0.875rem] text-[var(--text-muted)]">
                    Your comment text hasn&apos;t been saved yet. If you leave now, those changes
                    will be lost.
                  </p>
                </div>
                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
                  <Button
                    variant="outline"
                    onClick={() => setPendingDiscardAction(null)}
                    className="min-h-[2.75rem]"
                  >
                    Keep editing
                  </Button>
                  <Button
                    variant="danger"
                    onClick={handleConfirmDiscardCommentChanges}
                    className="min-h-[2.75rem]"
                  >
                    Discard changes
                  </Button>
                </div>
              </div>
            </div>
          )}

          <AddArticleModal
            open={composerOpen}
            user={user}
            topics={ARTICLE_TOPICS}
            editingArticle={editingArticle}
            onClose={() => {
              setComposerOpen(false);
              setEditingArticle(null);
            }}
            onSubmitted={handleArticleSaved}
          />
          {renderDeleteArticleModal()}
        </div>
      );
    }
  }

  const headerActions: readonly PageHeaderAction[] =
    canCreateIdea && onShareIdea
      ? [
          { label: 'Share Idea', icon: 'add', onClick: onShareIdea, variant: 'outline' },
          {
            label: 'Add Article',
            icon: 'edit_square',
            onClick: handleOpenCreateModal,
            variant: 'primary',
          },
        ]
      : [
          {
            label: 'Add Article',
            icon: 'edit_square',
            onClick: handleOpenCreateModal,
            variant: 'primary',
          },
        ];

  const articleTabs: ReadonlyArray<FilterTabItem<ArticleTab>> = [
    {
      key: 'published',
      label: 'Published',
      icon: 'public',
      count: counts.published,
      accentColor: 'var(--tone-teal)',
    },
    {
      key: 'mine',
      label: 'My submissions',
      icon: 'edit_note',
      count: counts.mine,
      accentColor: 'var(--tone-violet)',
    },
  ];

  const hasActiveFilters = Boolean(searchQuery.trim()) || Boolean(selectedTopic);

  return (
    <div
      ref={listRootRef}
      className="w-full max-w-[1280px] mx-auto flex flex-col gap-4 sm:gap-6 min-w-0"
    >
      <PageHeader
        icon="article"
        title="Articles"
        subtitle="Read published team articles and share notes or links. Articles stay separate from ideas and never become projects."
        actions={headerActions}
      />

      {actionError && (
        <ErrorStateView error={actionError} onRetry={() => setActionError(null)} />
      )}

      {/* Toolbar: Segmented Tabs, Search, Topic Chips */}
      <section
        ref={toolbarRef}
        className="scroll-mt-20 lg:scroll-mt-5 flex flex-col gap-3 sm:gap-4 min-w-0"
      >
        <FilterTabs
          tabs={articleTabs}
          activeKey={viewTab}
          onChange={(tab) => {
            setSearchParams((prev) => {
              const next = new URLSearchParams(prev);
              if (!onOpenArticle) {
                next.set('tab', 'articles');
              } else {
                next.delete('tab');
              }
              if (tab === 'mine') {
                next.set('atab', 'mine');
              } else {
                next.delete('atab');
              }
              return next;
            });
            setActionError(null);
            scrollToArticleArea(toolbarRef.current, resultsRef.current);
          }}
          ariaLabel="Filter articles"
        />

        <SearchBox
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search articles or authors..."
          ariaLabel="Search articles or authors"
        />

        <div
          ref={topicsRowRef}
          role="group"
          aria-label="Filter by topic"
          className="scroll-mt-20 lg:scroll-mt-5 flex items-center gap-2 flex-wrap"
        >
          <button
            type="button"
            aria-pressed={selectedTopic === ''}
            onClick={() => {
              setSearchParams((prev) => {
                const next = new URLSearchParams(prev);
                next.delete('topic');
                return next;
              });
              scrollToArticleArea(topicsRowRef.current, resultsRef.current);
            }}
            className={`min-h-[2.5rem] sm:min-h-[2.125rem] px-3 py-1 rounded-full text-[0.8125rem] font-semibold border transition-colors cursor-pointer ${
              selectedTopic === ''
                ? 'bg-[var(--accent-soft)] border-[var(--accent-soft-border)] text-[var(--accent-text)]'
                : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            All topics
          </button>
          {ARTICLE_TOPICS.map((topic) => {
            const active = selectedTopic === topic;
            const tone = getTopicAccentColor(topic);
            return (
              <button
                key={topic}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSearchParams((prev) => {
                    const next = new URLSearchParams(prev);
                    if (active) {
                      next.delete('topic');
                    } else {
                      next.set('topic', topic);
                    }
                    return next;
                  });
                  scrollToArticleArea(topicsRowRef.current, resultsRef.current);
                }}
                style={
                  active
                    ? {
                        backgroundColor: `color-mix(in srgb, ${tone} 16%, transparent)`,
                        borderColor: `color-mix(in srgb, ${tone} 42%, transparent)`,
                        color: tone,
                      }
                    : undefined
                }
                className={`min-h-[2.5rem] sm:min-h-[2.125rem] px-3 py-1 rounded-full text-[0.8125rem] font-semibold border transition-colors cursor-pointer ${
                  active
                    ? ''
                    : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                {topic}
              </button>
            );
          })}
        </div>
      </section>

      {/* Articles Cards */}
      <div
        ref={resultsRef}
        className="scroll-mt-20 lg:scroll-mt-5 flex flex-col gap-4 sm:gap-6 min-w-0"
      >
      {listError ? (
        <ErrorStateView
          error={listError}
          onRetry={() => setRefreshToken((prev) => prev + 1)}
        />
      ) : loading ? (
        <CardGrid className="gap-3.5 sm:gap-6">
          <ContentCardSkeleton count={6} />
        </CardGrid>
      ) : articles.length === 0 ? (
        <EmptyState
          icon={viewTab === 'mine' ? 'edit_note' : 'public'}
          accentColor={viewTab === 'mine' ? 'var(--tone-violet)' : 'var(--tone-teal)'}
          title={
            viewTab === 'mine'
              ? 'No submitted articles match this view'
              : 'No published articles match this view'
          }
          description={
            hasActiveFilters
              ? 'Clear your search or topic filter, or add a new article for admin review.'
              : 'Be the first to share notes or links for admin review.'
          }
          actionLabel={hasActiveFilters ? 'Reset filters' : 'Add Article'}
          actionIcon={hasActiveFilters ? 'refresh' : 'edit_square'}
          onAction={() => {
            if (hasActiveFilters) {
              setSearchQuery('');
              setSearchParams((prev) => {
                const next = new URLSearchParams(prev);
                next.delete('topic');
                next.delete('q');
                return next;
              });
              scrollToArticleArea(toolbarRef.current, resultsRef.current);
            } else {
              handleOpenCreateModal();
            }
          }}
          secondaryActionLabel={canCreateIdea && onShareIdea ? 'Share Idea' : undefined}
          secondaryActionIcon={canCreateIdea && onShareIdea ? 'add' : undefined}
          onSecondaryAction={canCreateIdea && onShareIdea ? onShareIdea : undefined}
        />
      ) : (
        <>
          <CardGrid className="gap-3.5 sm:gap-6">
            {articles.map((article, idx) => {
              const isPublished = article.status === 'Published';
              const likedByMe = article.likedByUserIds.includes(userId);
              const shortAuthor = formatAuthorShort(article.authorEmail, article.authorName, user);
              const showStatusBadge = viewTab === 'mine' || !isPublished;
              const statusStyle = getLocalArticleStatusBadgeStyle(article.status);
              const validCover =
                article.coverImageUrl &&
                isValidHttpUrl(article.coverImageUrl) &&
                !brokenCovers[article.id]
                  ? article.coverImageUrl
                  : undefined;

              return (
                <ContentCard
                  key={article.id}
                  index={idx}
                  accentColor={getTopicAccentColor(article.topic)}
                  coverImageUrl={validCover}
                  coverImageAlt={article.title}
                  onClick={() => {
                    if (onOpenArticle) {
                      onOpenArticle(article.id);
                    } else {
                      setSearchParams((prev) => {
                        const next = new URLSearchParams(prev);
                        next.set('tab', 'articles');
                        next.set('article', article.id);
                        next.delete('comments');
                        return next;
                      });
                    }
                    setDetailArticle(article);
                    setCopiedArticleId(null);
                    resetCommentState();
                    setActionError(null);
                  }}
                  topMeta={
                    <>
                      <span
                        className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[0.75rem] font-semibold border whitespace-nowrap"
                        style={getTopicBadgeStyle(article.topic)}
                      >
                        {article.topic}
                      </span>
                      {showStatusBadge && (
                        <span
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[0.75rem] font-semibold border whitespace-nowrap"
                          style={statusStyle.badgeStyle}
                        >
                          <span
                            aria-hidden="true"
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: statusStyle.dotColor }}
                          />
                          <span>{article.status}</span>
                        </span>
                      )}
                      <span className="text-[0.75rem] text-[var(--text-muted)] tabular-nums">
                        {article.createdAt}
                      </span>
                    </>
                  }
                  title={article.title}
                  description={article.summary}
                  extra={
                    article.status === 'Rejected' && article.adminReason ? (
                      <p className="rounded-[0.625rem] bg-[var(--danger-bg)] border border-[var(--danger-border)] px-3 py-2 text-[0.8125rem] text-[var(--danger-text)] line-clamp-2 break-words">
                        Reason: {article.adminReason}
                      </p>
                    ) : undefined
                  }
                  authorName={shortAuthor}
                  showLike={isPublished}
                  likesCount={article.likesCount}
                  likedByMe={likedByMe}
                  likeJumping={Boolean(jumpingLikes[article.id])}
                  onLikeAnimationEnd={() =>
                    setJumpingLikes((prev) => ({ ...prev, [article.id]: false }))
                  }
                  onToggleLike={() => handleToggleLike(article.id)}
                  commentCount={isPublished ? article.commentCount ?? 0 : undefined}
                  onOpenComments={
                    isPublished
                      ? () => {
                          if (onOpenArticle) {
                            onOpenArticle(article.id, { scrollToComments: true });
                          } else {
                            setSearchParams((prev) => {
                              const next = new URLSearchParams(prev);
                              next.set('tab', 'articles');
                              next.set('article', article.id);
                              next.set('comments', '1');
                              return next;
                            });
                          }
                          setDetailArticle(article);
                          setCopiedArticleId(null);
                          resetCommentState();
                          setActionError(null);
                        }
                      : undefined
                  }
                  ctaLabel="Read"
                />
              );
            })}
          </CardGrid>

          <div className="flex flex-col items-center justify-center pt-2 pb-4">
            {nextCursor ? (
              <Button
                variant="outline"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="min-h-[2.75rem] px-6"
              >
                {loadingMore && (
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined text-[1.0625rem] animate-spin"
                  >
                    progress_activity
                  </span>
                )}
                <span>{loadingMore ? 'Loading more...' : 'Load more'}</span>
              </Button>
            ) : (
              <p className="text-[0.8125rem] text-[var(--text-muted)]">
                You have reached the end of the list.
              </p>
            )}
          </div>
        </>
      )}
      </div>

      {/* Add / Edit Article Modal */}
      <AddArticleModal
        open={composerOpen}
        user={user}
        topics={ARTICLE_TOPICS}
        editingArticle={editingArticle}
        onClose={() => {
          setComposerOpen(false);
          setEditingArticle(null);
        }}
        onSubmitted={handleArticleSaved}
      />

      {renderDeleteArticleModal()}
    </div>
  );
}
