import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type DragEvent,
  type FormEvent,
} from 'react';
import type { AuthUser } from '../../user/api/authApi';
import { ACCEPTED, MAX_FILES, validateFile } from '../../user/services/attachmentService';
import { workspaceService } from '../../user/services/workspaceService';
import type {
  ArticleComment,
  ArticleItem,
  ArticlesListCounts,
  ArticleStatus,
  ArticleTab,
  ArticleTopic,
} from '../../user/types/workspace';
import {
  classifyScreenError,
  formatAuthorShort,
  formatBytes,
  getInitials,
  isValidHttpUrl,
  type ScreenErrorInfo,
} from '../../user/components/workspace/workspaceUtils';
import {
  AdminAttachmentPreviewModal,
  type AdminPreviewTarget,
} from './AdminAttachmentPreviewModal';
import { AdminAttachmentsPanel } from './AdminAttachmentsPanel';
import {
  AdminErrorStateView,
  handleAdminSessionReauth,
} from './AdminErrorStateView';

interface ArticlesViewProps {
  user: AuthUser;
  isRestoringAuth?: boolean;
  resetSignal?: number;
  canShareIdea?: boolean;
  onShareIdea?: () => void;
  onNotify?: (message: string, tone?: 'success' | 'error' | 'warning' | 'info') => void;
}

const ARTICLE_TOPICS: readonly ArticleTopic[] = [
  'Engineering',
  'AI Workflows',
  'Product',
  'Architecture',
];

const ARTICLES_PAGE_LIMIT = 12;
const SEARCH_DEBOUNCE_MS = 300;
const TITLE_MAX_LENGTH = 120;
const EXCERPT_MAX_LENGTH = 160;

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function parseArticleTopicParam(value: string | null): ArticleTopic | '' {
  return value && ARTICLE_TOPICS.includes(value as ArticleTopic) ? (value as ArticleTopic) : '';
}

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

function getLocalArticleStatusBadgeStyle(status: ArticleStatus): {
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

function getAdminArticleStatusBadgeClass(status: ArticleStatus): string {
  switch (status) {
    case 'Published':
      return 'bg-done-bg text-done-ink border border-done-border';
    case 'Pending Approval':
      return 'bg-track-bg text-track-ink border border-track-border';
    case 'Rejected':
    default:
      return 'bg-breached-bg text-breached-ink border border-breached-border';
  }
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

function getFileIcon(name: string, type: string): { icon: string; color: string } {
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot).toLowerCase() : '';
  const mime = type.toLowerCase();

  if (ext === '.pdf' || mime.includes('pdf')) {
    return { icon: 'picture_as_pdf', color: 'var(--tone-red)' };
  }
  if (ext === '.png' || ext === '.jpg' || ext === '.jpeg' || mime.startsWith('image/')) {
    return { icon: 'image', color: 'var(--tone-blue)' };
  }
  if (ext === '.csv' || ext === '.xlsx' || mime.includes('csv') || mime.includes('spreadsheet')) {
    return { icon: 'table_chart', color: 'var(--tone-green)' };
  }
  if (ext === '.docx' || mime.includes('word') || mime.includes('document')) {
    return { icon: 'description', color: 'var(--tone-cyan)' };
  }
  if (ext === '.txt' || mime.startsWith('text/')) {
    return { icon: 'article', color: 'var(--tone-violet)' };
  }
  return { icon: 'insert_drive_file', color: 'var(--tone-grey)' };
}

function CommentAvatar({ name }: { name: string }) {
  const tone = getAuthorAvatarTone(name);
  return (
    <span
      aria-hidden="true"
      className="w-7 h-7 rounded-full border text-[0.6875rem] font-bold inline-flex items-center justify-center shrink-0 select-none"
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

function useAdminQueryParams() {
  const [searchParams, setSearchParamsState] = useState<URLSearchParams>(
    () => new URLSearchParams(typeof window !== 'undefined' ? window.location.search : ''),
  );

  useEffect(() => {
    const handlePopState = () => {
      setSearchParamsState(new URLSearchParams(window.location.search));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const setSearchParams = useCallback(
    (
      updater: URLSearchParams | ((prev: URLSearchParams) => URLSearchParams),
      options?: { replace?: boolean },
    ) => {
      setSearchParamsState((prev) => {
        const next =
          typeof updater === 'function' ? updater(new URLSearchParams(prev)) : updater;
        const query = next.toString();
        const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
        const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        if (nextUrl !== currentUrl) {
          if (options?.replace) {
            window.history.replaceState(null, '', nextUrl);
          } else {
            window.history.pushState(null, '', nextUrl);
          }
        }
        return next;
      });
    },
    [],
  );

  return [searchParams, setSearchParams] as const;
}

interface FilterTabItem {
  key: ArticleTab;
  label: string;
  icon: string;
  count: number;
  accentColor: string;
}

function ArticleFilterTabs({
  tabs,
  activeKey,
  onChange,
}: {
  tabs: readonly FilterTabItem[];
  activeKey: ArticleTab;
  onChange: (key: ArticleTab) => void;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [thumb, setThumb] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const activeTab = tabs.find((t) => t.key === activeKey);
  const activeAccent = activeTab?.accentColor ?? 'var(--tone-teal)';

  const measureThumb = useCallback(() => {
    const activeEl = tabRefs.current[activeKey];
    if (!activeEl) {
      setThumb((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    setThumb({
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
      ready: true,
    });
  }, [activeKey]);

  useLayoutEffect(() => {
    measureThumb();
  }, [measureThumb, tabs]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const handleResize = () => measureThumb();
    window.addEventListener('resize', handleResize);
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => measureThumb());
      observer.observe(track);
      Object.values(tabRefs.current).forEach((el) => {
        if (el) observer?.observe(el);
      });
    }
    return () => {
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
    };
  }, [measureThumb, tabs]);

  const thumbStyle = {
    transform: `translateX(${thumb.left}px)`,
    width: `${thumb.width}px`,
    opacity: thumb.ready ? 1 : 0,
    '--thumb-accent': activeAccent,
  } as CSSProperties;

  return (
    <div className="w-full min-w-0">
      {/* Mobile (< md): 2-column grid matching User Dashboard */}
      <div
        role="tablist"
        aria-label="Filter articles"
        className="grid md:hidden grid-cols-2 gap-1.5 p-1.5 rounded-[0.875rem] bg-surface-subtle border border-line w-full min-w-0"
      >
        {tabs.map((tab) => {
          const isActive = tab.key === activeKey;
          const tileStyle = isActive
            ? ({ '--thumb-accent': tab.accentColor, color: tab.accentColor } as CSSProperties)
            : undefined;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(tab.key)}
              style={tileStyle}
              className={`min-h-[2.75rem] w-full px-2 py-1.5 rounded-[0.625rem] inline-flex items-center justify-between gap-1.5 text-left cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone-teal)] focus-visible:ring-offset-1 focus-visible:ring-offset-surface-subtle min-w-0 ${
                isActive
                  ? 'segmented-thumb font-semibold'
                  : 'bg-surface/55 border border-transparent text-ink-muted font-medium hover:bg-surface/80 hover:text-ink'
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0 flex-1">
                <span
                  aria-hidden="true"
                  className="w-6 h-6 rounded-[0.4375rem] inline-flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${tab.accentColor} 16%, transparent)`,
                    color: tab.accentColor,
                  }}
                >
                  <span className="material-symbols-outlined text-[0.9375rem]">{tab.icon}</span>
                </span>
                <span className="text-[0.75rem] leading-[1.2] break-words min-w-0">{tab.label}</span>
              </span>
              <span
                className={`inline-flex items-center justify-center min-w-[1.25rem] h-[1.1875rem] px-1.5 rounded-[0.375rem] text-[0.6875rem] font-semibold leading-none border tabular-nums shrink-0 ${
                  isActive ? '' : 'bg-surface/80 text-ink-muted border-line'
                }`}
                style={
                  isActive
                    ? {
                        backgroundColor: `color-mix(in srgb, ${tab.accentColor} 16%, transparent)`,
                        color: tab.accentColor,
                        borderColor: `color-mix(in srgb, ${tab.accentColor} 36%, transparent)`,
                      }
                    : undefined
                }
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tablet & Desktop (md+): single-row sliding segmented tabs */}
      <div
        ref={trackRef}
        role="tablist"
        aria-label="Filter articles"
        className="relative hidden md:inline-flex items-center h-[2.75rem] max-w-full p-[4px] rounded-[0.875rem] bg-surface-subtle border border-line overflow-x-auto flex-nowrap scroll-smooth no-scrollbar"
      >
        <span
          aria-hidden="true"
          className="segmented-thumb pointer-events-none absolute top-[4px] bottom-[4px] left-0 rounded-[0.625rem] transition-[transform,width,border-color,box-shadow,opacity] duration-200 ease-out motion-reduce:transition-none"
          style={thumbStyle}
        />
        {tabs.map((tab) => {
          const isActive = tab.key === activeKey;
          return (
            <button
              key={tab.key}
              ref={(el) => {
                tabRefs.current[tab.key] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(tab.key)}
              style={isActive ? { color: tab.accentColor } : undefined}
              className={`relative z-10 inline-flex items-center gap-2 !min-h-0 !min-w-0 h-full pl-1.5 pr-3 rounded-[0.625rem] text-[0.8125rem] leading-none whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone-teal)] focus-visible:ring-offset-1 focus-visible:ring-offset-surface-subtle ${
                isActive ? 'font-semibold' : 'text-ink-muted font-medium hover:text-ink'
              }`}
            >
              <span
                aria-hidden="true"
                className="w-7 h-7 rounded-[0.5rem] inline-flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: `color-mix(in srgb, ${tab.accentColor} 16%, transparent)`,
                  color: tab.accentColor,
                }}
              >
                <span className="material-symbols-outlined text-[1rem]">{tab.icon}</span>
              </span>
              <span>{tab.label}</span>
              <span
                className={`inline-flex items-center justify-center min-w-[1.25rem] h-[1.1875rem] px-1.5 rounded-[0.375rem] text-[0.6875rem] font-semibold leading-none border tabular-nums ${
                  isActive ? '' : 'bg-surface/75 text-ink-muted border-line'
                }`}
                style={
                  isActive
                    ? {
                        backgroundColor: `color-mix(in srgb, ${tab.accentColor} 16%, transparent)`,
                        color: tab.accentColor,
                        borderColor: `color-mix(in srgb, ${tab.accentColor} 36%, transparent)`,
                      }
                    : undefined
                }
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ArticleCardSkeletonGrid({ count }: { count: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))] gap-3.5 sm:gap-6 min-w-0">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={`skeleton-${idx}`}
          aria-hidden="true"
          className="rounded-[1rem] bg-surface border border-line shadow-[var(--token-shadow-card)] overflow-hidden flex flex-col animate-pulse min-w-0 h-full"
        >
          <div className="h-[3px] w-full bg-line" />
          <div className="p-4 sm:p-5 flex flex-col flex-1 gap-4">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <div className="h-5 w-24 bg-surface-subtle rounded-full" />
                <div className="h-3.5 w-16 bg-surface-subtle rounded" />
              </div>
              <div className="h-5 w-4/5 bg-surface-subtle rounded" />
              <div className="h-4 w-full bg-surface-subtle rounded" />
              <div className="h-4 w-full bg-surface-subtle rounded" />
              <div className="h-4 w-2/3 bg-surface-subtle rounded" />
            </div>
            <div className="mt-auto pt-3 border-t border-line flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-surface-subtle" />
                <div className="h-3.5 w-24 bg-surface-subtle rounded" />
              </div>
              <div className="h-7 w-20 bg-surface-subtle rounded-[0.5rem]" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

interface AddArticleModalProps {
  open: boolean;
  user: AuthUser;
  topics: readonly ArticleTopic[];
  editingArticle?: ArticleItem | null;
  onClose: () => void;
  onSubmitted: (saved: ArticleItem, mode: 'create' | 'edit') => void;
}

interface FieldErrors {
  title?: string;
  topic?: string;
  referenceUrl?: string;
  coverImageUrl?: string;
  content?: string;
  summary?: string;
  files?: string;
}

function AddArticleModal({
  open,
  user,
  topics,
  editingArticle = null,
  onClose,
  onSubmitted,
}: AddArticleModalProps) {
  const isEditMode = Boolean(editingArticle);

  const titleId = useId();
  const subtitleId = useId();
  const confirmTitleId = useId();
  const fileInputId = useId();

  const panelRef = useRef<HTMLDivElement | null>(null);
  const confirmDialogRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const linkInputRef = useRef<HTMLInputElement | null>(null);
  const coverUrlInputRef = useRef<HTMLInputElement | null>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const summaryInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const keepEditingBtnRef = useRef<HTMLButtonElement | null>(null);

  const defaultTopic = topics[0] ?? 'Engineering';

  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState<ArticleTopic>(defaultTopic);
  const [referenceUrl, setReferenceUrl] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [coverPreviewFailed, setCoverPreviewFailed] = useState(false);
  const [content, setContent] = useState('');
  const [summary, setSummary] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [previewTarget, setPreviewTarget] = useState<AdminPreviewTarget | null>(null);

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<{
    title?: boolean;
    referenceUrl?: boolean;
    coverImageUrl?: boolean;
    content?: boolean;
    summary?: boolean;
  }>({});
  const [submitError, setSubmitError] = useState('');
  const [needsReauth, setNeedsReauth] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const hydrateFromEditing = useCallback(
    (article: ArticleItem | null) => {
      if (article) {
        setTitle(article.title ?? '');
        setTopic(article.topic ?? defaultTopic);
        setReferenceUrl(article.referenceUrl ?? '');
        setCoverImageUrl(article.coverImageUrl ?? '');
        setContent(article.content ?? '');
        setSummary((article.summary ?? '').slice(0, EXCERPT_MAX_LENGTH));
      } else {
        setTitle('');
        setTopic(defaultTopic);
        setReferenceUrl('');
        setCoverImageUrl('');
        setContent('');
        setSummary('');
      }
      setCoverPreviewFailed(false);
      setFiles([]);
      setIsDragging(false);
      setPreviewTarget(null);
      setFieldErrors({});
      setTouched({});
      setSubmitError('');
      setNeedsReauth(false);
      setConfirmDiscardOpen(false);
      if (bodyTextareaRef.current) {
        bodyTextareaRef.current.style.height = '';
      }
    },
    [defaultTopic],
  );

  useEffect(() => {
    if (!open) return;
    hydrateFromEditing(editingArticle);
  }, [open, editingArticle, hydrateFromEditing]);

  useEffect(() => {
    setCoverPreviewFailed(false);
  }, [coverImageUrl]);

  const isDirty = editingArticle
    ? title !== (editingArticle.title ?? '') ||
      topic !== (editingArticle.topic ?? defaultTopic) ||
      referenceUrl !== (editingArticle.referenceUrl ?? '') ||
      coverImageUrl !== (editingArticle.coverImageUrl ?? '') ||
      content !== (editingArticle.content ?? '') ||
      summary !== (editingArticle.summary ?? '').slice(0, EXCERPT_MAX_LENGTH)
    : Boolean(title.trim()) ||
      Boolean(referenceUrl.trim()) ||
      Boolean(coverImageUrl.trim()) ||
      Boolean(content.trim()) ||
      Boolean(summary.trim()) ||
      files.length > 0 ||
      topic !== defaultTopic;

  const canSubmit =
    Boolean(title.trim()) &&
    Boolean(topic) &&
    Boolean(content.trim()) &&
    summary.length <= EXCERPT_MAX_LENGTH &&
    !isSubmitting;

  const requestClose = useCallback(() => {
    if (isSubmitting) return;
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    setPreviewTarget(null);
    onClose();
  }, [isDirty, isSubmitting, onClose]);

  const handleConfirmDiscard = () => {
    setConfirmDiscardOpen(false);
    setPreviewTarget(null);
    onClose();
  };

  useEffect(() => {
    if (!open || !isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [open, isDirty]);

  useEffect(() => {
    if (!open) return;
    const el = bodyTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [content, open]);

  useEffect(() => {
    if (!open) return;

    triggerRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      titleInputRef.current?.focus();
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      const trigger = triggerRef.current;
      if (trigger && typeof trigger.focus === 'function') {
        window.setTimeout(() => {
          trigger.focus();
        }, 0);
      }
    };
  }, [open]);

  useEffect(() => {
    if (confirmDiscardOpen) {
      const timer = window.setTimeout(() => {
        keepEditingBtnRef.current?.focus();
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [confirmDiscardOpen]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (previewTarget) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (confirmDiscardOpen) {
          setConfirmDiscardOpen(false);
          return;
        }
        requestClose();
        return;
      }

      if (event.key !== 'Tab') return;

      const container = confirmDiscardOpen ? confirmDialogRef.current : panelRef.current;
      if (!container) return;

      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);

      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!active || !container.contains(active) || active === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || !container.contains(active) || active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, confirmDiscardOpen, previewTarget, requestClose]);

  const validateFields = (next: {
    title: string;
    topic: ArticleTopic;
    referenceUrl: string;
    coverImageUrl: string;
    content: string;
    summary: string;
  }): FieldErrors => {
    const errors: FieldErrors = {};
    const cleanTitle = next.title.trim();
    const cleanUrl = next.referenceUrl.trim();
    const cleanCoverUrl = next.coverImageUrl.trim();
    const cleanContent = next.content.trim();

    if (!cleanTitle) {
      errors.title = 'Please enter an article title.';
    }

    if (!next.topic || !topics.includes(next.topic)) {
      errors.topic = 'Please choose a topic.';
    }

    if (!cleanContent) {
      errors.content = 'Please write the article content.';
    }

    if (next.summary.length > EXCERPT_MAX_LENGTH) {
      errors.summary = `Excerpt must be ${EXCERPT_MAX_LENGTH} characters or fewer.`;
    }

    if (cleanUrl && !isValidHttpUrl(cleanUrl)) {
      errors.referenceUrl = 'Please enter a valid http:// or https:// URL.';
    }

    if (cleanCoverUrl && !isValidHttpUrl(cleanCoverUrl)) {
      errors.coverImageUrl = 'Please enter a valid http:// or https:// URL.';
    }

    return errors;
  };

  const handleFieldBlur = (
    field: 'title' | 'referenceUrl' | 'coverImageUrl' | 'content' | 'summary',
  ) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const nextErrors = validateFields({
      title,
      topic,
      referenceUrl,
      coverImageUrl,
      content,
      summary,
    });
    setFieldErrors((prev) => ({
      ...prev,
      [field]: nextErrors[field],
    }));
  };

  const addAttachmentFiles = (incoming: FileList | File[] | null) => {
    if (!incoming || incoming.length === 0) return;
    const picked = Array.from(incoming);
    const messages: string[] = [];

    setFiles((prev) => {
      const next = [...prev];
      for (const file of picked) {
        if (next.length >= MAX_FILES) {
          messages.push(`Maximum ${MAX_FILES} files allowed.`);
          break;
        }
        const validationError = validateFile(file);
        if (validationError) {
          messages.push(validationError);
          continue;
        }
        next.push(file);
      }
      return next;
    });

    setFieldErrors((prev) => ({
      ...prev,
      files: messages.length > 0 ? messages.join(' ') : undefined,
    }));
    setSubmitError('');
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    addAttachmentFiles(e.target.files);
    e.target.value = '';
  };

  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    addAttachmentFiles(e.dataTransfer.files);
  };

  const handleRemoveFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    setFieldErrors((prev) => ({ ...prev, files: undefined }));
  };

  const handlePreviewLocalFile = (file: File) => {
    setPreviewTarget({
      name: file.name,
      type: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      loadBlob: async () => file,
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setTouched({
      title: true,
      referenceUrl: true,
      coverImageUrl: true,
      content: true,
      summary: true,
    });

    const errors = validateFields({
      title,
      topic,
      referenceUrl,
      coverImageUrl,
      content,
      summary,
    });
    setFieldErrors((prev) => ({
      ...prev,
      title: errors.title,
      topic: errors.topic,
      content: errors.content,
      summary: errors.summary,
      referenceUrl: errors.referenceUrl,
      coverImageUrl: errors.coverImageUrl,
    }));

    if (errors.title) {
      titleInputRef.current?.focus();
      return;
    }
    if (errors.referenceUrl) {
      linkInputRef.current?.focus();
      return;
    }
    if (errors.content) {
      bodyTextareaRef.current?.focus();
      return;
    }
    if (errors.summary) {
      summaryInputRef.current?.focus();
      return;
    }
    if (errors.coverImageUrl) {
      coverUrlInputRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    setSubmitError('');
    setNeedsReauth(false);
    try {
      if (editingArticle) {
        const updated = await workspaceService.updateArticle(user, editingArticle.id, {
          title: title.trim(),
          topic,
          body: content.trim(),
          excerpt: summary.trim(),
          linkUrl: referenceUrl.trim(),
          coverImageUrl: coverImageUrl.trim(),
        });
        onSubmitted(updated, 'edit');
      } else {
        const created = await workspaceService.createArticle(user, {
          title: title.trim(),
          topic,
          summary: summary.trim(),
          referenceUrl: referenceUrl.trim() || undefined,
          coverImageUrl: coverImageUrl.trim() || undefined,
          content: content.trim(),
          files,
        });
        onSubmitted(created, 'create');
      }
    } catch (err) {
      const info = classifyScreenError(err);
      setSubmitError(info.message);
      setNeedsReauth(info.kind === 'unauthorized');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!open) return null;

  const trimmedCoverUrl = coverImageUrl.trim();
  const hasValidCoverPreview =
    Boolean(trimmedCoverUrl) && isValidHttpUrl(trimmedCoverUrl) && !coverPreviewFailed;
  const remainingSlots = Math.max(0, MAX_FILES - files.length);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[rgba(15,23,42,0.48)] backdrop-blur-[2px]"
      onClick={(event) => {
        if (previewTarget) return;
        if (event.target === event.currentTarget) {
          if (confirmDiscardOpen) {
            setConfirmDiscardOpen(false);
          } else {
            requestClose();
          }
        }
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitleId}
        className="relative flex flex-col w-full h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[90dvh] sm:max-w-[720px] rounded-t-[1rem] sm:rounded-[1rem] bg-surface border border-line shadow-[0_24px_60px_-16px_rgba(15,23,42,0.28)] overflow-hidden"
      >
        {/* Sticky Header */}
        <div className="shrink-0 flex items-start justify-between gap-4 px-5 py-4 sm:px-6 border-b border-line bg-surface">
          <div className="flex flex-col gap-0.5 min-w-0">
            <h2
              id={titleId}
              className="font-display text-[1.25rem] sm:text-[1.375rem] leading-[1.25] font-bold text-ink"
            >
              {isEditMode ? 'Edit article' : 'Add article'}
            </h2>
            <p
              id={subtitleId}
              className="font-body text-[0.875rem] text-ink-muted truncate"
            >
              {isEditMode
                ? 'Update your article details before admin approval'
                : 'Share knowledge with your colleagues'}
            </p>
          </div>

          <button
            type="button"
            onClick={requestClose}
            disabled={isSubmitting}
            aria-label={isEditMode ? 'Close Edit article dialog' : 'Close Add article dialog'}
            className="min-w-[2.75rem] min-h-[2.75rem] -mr-2 -mt-1 inline-flex items-center justify-center rounded-[0.625rem] text-ink-muted hover:text-ink hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/25 transition-colors shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[1.375rem]">close</span>
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col flex-1 min-h-0 overflow-hidden"
        >
          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5 flex flex-col gap-4 sm:gap-5 no-scrollbar">
            {/* Slim Info Banner */}
            <div className="rounded-[0.625rem] bg-surface-subtle border border-line px-3.5 py-2.5 flex items-center gap-2 text-[0.8125rem] sm:text-[0.875rem] text-ink-muted">
              <span
                aria-hidden="true"
                className="material-symbols-outlined text-[1rem] text-brand-ink shrink-0"
              >
                info
              </span>
              <span>
                {isEditMode ? (
                  <>
                    Changes apply to this <strong className="text-ink">{editingArticle?.status}</strong> article. Manage attachments on the article detail page.
                  </>
                ) : (
                  <>
                    Saved as <strong className="text-ink">Pending Approval</strong>. Visible to everyone after admin approval.
                  </>
                )}
              </span>
            </div>

            {/* Title */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="font-body text-[0.875rem] sm:text-[0.9375rem] font-medium sm:font-semibold text-ink">
                  Title *
                </label>
                <span
                  className="font-body text-[0.75rem] sm:text-[0.8125rem] text-ink-muted tabular-nums"
                  aria-live="polite"
                >
                  {title.length}/{TITLE_MAX_LENGTH}
                </span>
              </div>
              <input
                ref={titleInputRef}
                type="text"
                required
                aria-required="true"
                maxLength={TITLE_MAX_LENGTH}
                value={title}
                disabled={isSubmitting}
                onChange={(e) => {
                  const value = e.target.value;
                  setTitle(value);
                  setSubmitError('');
                  if (touched.title) {
                    setFieldErrors((prev) => ({
                      ...prev,
                      title: value.trim() ? undefined : 'Please enter an article title.',
                    }));
                  }
                }}
                onBlur={() => handleFieldBlur('title')}
                placeholder="e.g., Optimizing RAG Retrieval Latency"
                className={`w-full h-11 px-3.5 rounded-[0.625rem] border bg-surface text-ink placeholder:text-ink-subtle text-[0.9375rem] focus:outline-none focus:ring-2 disabled:opacity-60 ${
                  fieldErrors.title
                    ? 'border-breached-border focus:border-breached-ink focus:ring-breached-ink/25'
                    : 'border-line focus:border-brand focus:ring-brand/25'
                }`}
              />
              {fieldErrors.title && (
                <p role="alert" className="text-[0.8125rem] text-breached-ink">
                  {fieldErrors.title}
                </p>
              )}
            </div>

            {/* Topic and Link */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div className="flex flex-col gap-1.5">
                <label className="font-body text-[0.875rem] sm:text-[0.9375rem] font-medium sm:font-semibold text-ink">
                  Topic *
                </label>
                <select
                  required
                  aria-required="true"
                  value={topic}
                  disabled={isSubmitting}
                  onChange={(e) => {
                    setTopic(e.target.value as ArticleTopic);
                    setFieldErrors((prev) => ({ ...prev, topic: undefined }));
                    setSubmitError('');
                  }}
                  className="w-full h-11 px-3 rounded-[0.625rem] border border-line bg-surface text-ink text-[0.9375rem] focus:border-brand focus:ring-2 focus:ring-brand/25 focus:outline-none disabled:opacity-60"
                >
                  {topics.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
                {fieldErrors.topic && (
                  <p role="alert" className="text-[0.8125rem] text-breached-ink">
                    {fieldErrors.topic}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-body text-[0.875rem] sm:text-[0.9375rem] font-medium sm:font-semibold text-ink">
                  External link
                </label>
                <input
                  ref={linkInputRef}
                  type="url"
                  value={referenceUrl}
                  disabled={isSubmitting}
                  onChange={(e) => {
                    const value = e.target.value;
                    setReferenceUrl(value);
                    setSubmitError('');
                    if (touched.referenceUrl) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        referenceUrl:
                          !value.trim() || isValidHttpUrl(value.trim())
                            ? undefined
                            : 'Please enter a valid http:// or https:// URL.',
                      }));
                    }
                  }}
                  onBlur={() => handleFieldBlur('referenceUrl')}
                  placeholder="https://docs.example.com/article"
                  className={`w-full h-11 px-3.5 rounded-[0.625rem] border bg-surface text-ink placeholder:text-ink-subtle text-[0.9375rem] focus:outline-none focus:ring-2 disabled:opacity-60 ${
                    fieldErrors.referenceUrl
                      ? 'border-breached-border focus:border-breached-ink focus:ring-breached-ink/25'
                      : 'border-line focus:border-brand focus:ring-brand/25'
                  }`}
                />
                {fieldErrors.referenceUrl && (
                  <p role="alert" className="text-[0.8125rem] text-breached-ink">
                    {fieldErrors.referenceUrl}
                  </p>
                )}
              </div>
            </div>

            {/* Content * */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="font-body text-[0.875rem] sm:text-[0.9375rem] font-medium sm:font-semibold text-ink">
                  Content *
                </label>
                <span
                  className="font-body text-[0.75rem] sm:text-[0.8125rem] text-ink-muted tabular-nums"
                  aria-live="polite"
                >
                  {content.length} chars
                </span>
              </div>
              <textarea
                ref={bodyTextareaRef}
                required
                aria-required="true"
                rows={8}
                value={content}
                disabled={isSubmitting}
                onChange={(e) => {
                  const value = e.target.value;
                  setContent(value);
                  setSubmitError('');
                  if (touched.content) {
                    setFieldErrors((prev) => ({
                      ...prev,
                      content: value.trim() ? undefined : 'Please write the article content.',
                    }));
                  }
                }}
                onBlur={() => handleFieldBlur('content')}
                placeholder="Write your article, notes, or key takeaways..."
                className={`w-full min-h-[12rem] px-3.5 py-2.5 rounded-[0.625rem] border bg-surface text-ink placeholder:text-ink-subtle text-[0.9375rem] focus:outline-none focus:ring-2 resize-none overflow-hidden disabled:opacity-60 ${
                  fieldErrors.content
                    ? 'border-breached-border focus:border-breached-ink focus:ring-breached-ink/25'
                    : 'border-line focus:border-brand focus:ring-brand/25'
                }`}
              />
              {fieldErrors.content && (
                <p role="alert" className="text-[0.8125rem] text-breached-ink">
                  {fieldErrors.content}
                </p>
              )}
            </div>

            {/* Short excerpt */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="font-body text-[0.875rem] sm:text-[0.9375rem] font-medium sm:font-semibold text-ink">
                  Short excerpt
                </label>
                <span
                  className="font-body text-[0.75rem] sm:text-[0.8125rem] text-ink-muted tabular-nums"
                  aria-live="polite"
                >
                  {summary.length}/{EXCERPT_MAX_LENGTH}
                </span>
              </div>
              <input
                ref={summaryInputRef}
                type="text"
                maxLength={EXCERPT_MAX_LENGTH}
                value={summary}
                disabled={isSubmitting}
                onChange={(e) => {
                  const value = e.target.value;
                  setSummary(value);
                  setSubmitError('');
                  if (touched.summary) {
                    setFieldErrors((prev) => ({
                      ...prev,
                      summary:
                        value.length > EXCERPT_MAX_LENGTH
                          ? `Excerpt must be ${EXCERPT_MAX_LENGTH} characters or fewer.`
                          : undefined,
                    }));
                  }
                }}
                onBlur={() => handleFieldBlur('summary')}
                placeholder="Brief excerpt shown on the article card (optional)"
                className={`w-full h-11 px-3.5 rounded-[0.625rem] border bg-surface text-ink placeholder:text-ink-subtle text-[0.9375rem] focus:outline-none focus:ring-2 disabled:opacity-60 ${
                  fieldErrors.summary
                    ? 'border-breached-border focus:border-breached-ink focus:ring-breached-ink/25'
                    : 'border-line focus:border-brand focus:ring-brand/25'
                }`}
              />
              {fieldErrors.summary && (
                <p role="alert" className="text-[0.8125rem] text-breached-ink">
                  {fieldErrors.summary}
                </p>
              )}
            </div>

            {/* Cover image URL */}
            <div className="flex flex-col gap-2 min-w-0">
              <div className="flex flex-col gap-1.5">
                <label className="font-body text-[0.875rem] sm:text-[0.9375rem] font-medium sm:font-semibold text-ink">
                  Cover image URL
                </label>
                <input
                  ref={coverUrlInputRef}
                  type="url"
                  value={coverImageUrl}
                  disabled={isSubmitting}
                  onChange={(e) => {
                    const value = e.target.value;
                    setCoverImageUrl(value);
                    setSubmitError('');
                    if (touched.coverImageUrl) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        coverImageUrl:
                          !value.trim() || isValidHttpUrl(value.trim())
                            ? undefined
                            : 'Please enter a valid http:// or https:// URL.',
                      }));
                    }
                  }}
                  onBlur={() => handleFieldBlur('coverImageUrl')}
                  placeholder="https://images.example.com/cover.png"
                  className={`w-full h-11 px-3.5 rounded-[0.625rem] border bg-surface text-ink placeholder:text-ink-subtle text-[0.9375rem] focus:outline-none focus:ring-2 disabled:opacity-60 ${
                    fieldErrors.coverImageUrl
                      ? 'border-breached-border focus:border-breached-ink focus:ring-breached-ink/25'
                      : 'border-line focus:border-brand focus:ring-brand/25'
                  }`}
                />
                {fieldErrors.coverImageUrl ? (
                  <p role="alert" className="text-[0.8125rem] text-breached-ink">
                    {fieldErrors.coverImageUrl}
                  </p>
                ) : (
                  <p className="text-[0.75rem] text-ink-muted">
                    Optional. Must start with http:// or https://
                  </p>
                )}
              </div>

              {hasValidCoverPreview && (
                <div className="rounded-[0.75rem] border border-line bg-surface-subtle p-2.5 flex items-center gap-3 min-w-0">
                  <img
                    src={trimmedCoverUrl}
                    alt="Cover preview"
                    onError={() => setCoverPreviewFailed(true)}
                    className="w-24 h-16 rounded-[0.5rem] object-cover border border-line shrink-0"
                  />
                  <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                    <span className="text-[0.8125rem] font-semibold text-ink">
                      Cover image preview
                    </span>
                    <span className="text-[0.75rem] text-ink-muted truncate">
                      {trimmedCoverUrl}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Optional Attachments (Create mode only) */}
            {!isEditMode && (
              <div className="flex flex-col gap-2.5 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={fileInputId}
                    className="font-body text-[0.875rem] sm:text-[0.9375rem] font-medium sm:font-semibold text-ink"
                  >
                    Attachments (optional)
                  </label>
                  <span className="text-[0.75rem] text-ink-muted tabular-nums">
                    {files.length} / {MAX_FILES}
                  </span>
                </div>

                <input
                  ref={fileInputRef}
                  id={fileInputId}
                  type="file"
                  multiple
                  accept={ACCEPTED}
                  disabled={isSubmitting || remainingSlots === 0}
                  onChange={handleFileInputChange}
                  className="sr-only"
                />

                {files.length > 0 && (
                  <ul className="flex flex-col gap-2">
                    {files.map((file, idx) => {
                      const meta = getFileIcon(file.name, file.type);
                      return (
                        <li
                          key={`${file.name}-${file.size}-${idx}`}
                          className="rounded-[0.75rem] border border-line bg-surface-subtle px-3 py-2.5 flex items-center gap-3 min-w-0"
                        >
                          <span
                            aria-hidden="true"
                            className="w-8 h-8 rounded-[0.5rem] inline-flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: `color-mix(in srgb, ${meta.color} 15%, transparent)`,
                              color: meta.color,
                            }}
                          >
                            <span className="material-symbols-outlined text-[1.125rem]">
                              {meta.icon}
                            </span>
                          </span>
                          <div className="flex flex-col min-w-0 flex-1">
                            <span className="text-[0.875rem] font-medium text-ink truncate">
                              {file.name}
                            </span>
                            <span className="text-[0.75rem] text-ink-muted tabular-nums">
                              {formatBytes(file.size)}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handlePreviewLocalFile(file)}
                              disabled={isSubmitting}
                              title="Preview file"
                              aria-label={`Preview ${file.name}`}
                              className="!w-8 !h-8 !min-h-0 !min-w-0 inline-flex items-center justify-center rounded-[0.5rem] border border-line bg-surface text-ink-muted hover:text-[var(--tone-cyan)] hover:border-[var(--tone-cyan)] transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <span
                                aria-hidden="true"
                                className="material-symbols-outlined text-[1.0625rem]"
                              >
                                visibility
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveFile(idx)}
                              disabled={isSubmitting}
                              title="Remove file"
                              aria-label={`Remove ${file.name}`}
                              className="!w-8 !h-8 !min-h-0 !min-w-0 inline-flex items-center justify-center rounded-[0.5rem] border border-breached-border bg-breached-bg text-breached-ink hover:brightness-95 transition-[filter] cursor-pointer disabled:opacity-50"
                            >
                              <span
                                aria-hidden="true"
                                className="material-symbols-outlined text-[1.0625rem]"
                              >
                                close
                              </span>
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {remainingSlots > 0 && (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      if (!isSubmitting) fileInputRef.current?.click();
                    }}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && !isSubmitting) {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    onDragEnter={handleDragEnter}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className={`rounded-[0.75rem] border-2 border-dashed px-4 py-4 flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/25 ${
                      isDragging
                        ? 'border-brand bg-brand/10'
                        : fieldErrors.files
                          ? 'border-breached-border bg-breached-bg'
                          : 'border-line bg-surface-subtle hover:border-brand/70'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="material-symbols-outlined text-[1.375rem] text-brand-ink"
                    >
                      upload_file
                    </span>
                    <span className="font-body text-[0.875rem] font-semibold text-ink">
                      Drag files here or{' '}
                      <span className="text-brand-ink underline underline-offset-2">browse</span>
                    </span>
                    <span className="font-body text-[0.75rem] text-ink-muted">
                      PDF, PNG, JPG, JPEG, TXT, CSV, DOCX, XLSX · max 10 MB each · {remainingSlots}{' '}
                      {remainingSlots === 1 ? 'slot' : 'slots'} left
                    </span>
                  </div>
                )}

                {fieldErrors.files && (
                  <span
                    role="alert"
                    className="font-body text-[0.8125rem] text-breached-ink inline-flex items-center gap-1.5"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[1rem] shrink-0">
                      error
                    </span>
                    <span>{fieldErrors.files}</span>
                  </span>
                )}
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="rounded-[0.625rem] bg-breached-bg border border-breached-border px-3.5 py-3 flex flex-col gap-2"
              >
                <p className="font-body text-[0.875rem] text-breached-ink">{submitError}</p>
                {needsReauth && (
                  <button
                    type="button"
                    onClick={handleAdminSessionReauth}
                    className="self-start min-h-[2.75rem] px-4 rounded-[0.625rem] border border-line bg-surface text-ink text-[0.875rem] font-semibold hover:bg-surface-hover cursor-pointer"
                  >
                    Log in again
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Sticky Footer */}
          <div className="shrink-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3 px-5 py-3.5 sm:px-6 sm:py-4 border-t border-line bg-surface">
            <button
              type="button"
              onClick={requestClose}
              disabled={isSubmitting}
              className="min-h-[2.75rem] px-4 py-2 rounded-[0.75rem] border border-line bg-surface hover:bg-surface-hover text-ink text-[0.9375rem] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="min-h-[2.75rem] px-5 py-2 rounded-[0.75rem] bg-brand hover:bg-brand-hover text-brand-on text-[0.9375rem] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
            >
              {isSubmitting && (
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined text-[1.125rem] animate-spin"
                >
                  progress_activity
                </span>
              )}
              <span>
                {isSubmitting
                  ? isEditMode
                    ? 'Saving...'
                    : 'Submitting...'
                  : isEditMode
                    ? 'Save changes'
                    : 'Submit for approval'}
              </span>
            </button>
          </div>
        </form>

        {/* Unsaved Changes Confirmation Dialog */}
        {confirmDiscardOpen && (
          <div
            className="absolute inset-0 z-10 flex items-center justify-center p-4 bg-[rgba(15,23,42,0.52)] backdrop-blur-[1px]"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setConfirmDiscardOpen(false);
              }
            }}
          >
            <div
              ref={confirmDialogRef}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby={confirmTitleId}
              className="w-full max-w-[24rem] rounded-[1rem] bg-surface border border-line shadow-[0_20px_50px_-12px_rgba(15,23,42,0.35)] p-5 flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1">
                <h3
                  id={confirmTitleId}
                  className="font-display text-[1.125rem] font-bold text-ink"
                >
                  Discard changes?
                </h3>
                <p className="font-body text-[0.875rem] text-ink-muted">
                  Your unsaved changes will be lost.
                </p>
              </div>
              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
                <button
                  ref={keepEditingBtnRef}
                  type="button"
                  onClick={() => setConfirmDiscardOpen(false)}
                  className="min-h-[2.75rem] px-4 py-2 rounded-[0.625rem] border border-line bg-surface text-[0.9375rem] font-semibold text-ink hover:bg-surface-hover cursor-pointer"
                >
                  Keep editing
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDiscard}
                  className="min-h-[2.75rem] px-4 py-2 rounded-[0.625rem] bg-danger-solid hover:bg-danger-solid-hover text-danger-on text-[0.9375rem] font-semibold cursor-pointer"
                >
                  Discard
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <AdminAttachmentPreviewModal target={previewTarget} onClose={() => setPreviewTarget(null)} />
    </div>
  );
}

export function ArticlesView({
  user,
  isRestoringAuth = false,
  resetSignal = 0,
  canShareIdea = false,
  onShareIdea,
  onNotify,
}: ArticlesViewProps) {
  const showShareIdeaButton = Boolean(canShareIdea && onShareIdea);
  const userId = String(user.id);
  const userEmailLower = user.email.trim().toLowerCase();
  const deleteDialogTitleId = useId();
  const discardDialogTitleId = useId();

  const [searchParams, setSearchParams] = useAdminQueryParams();
  const viewTab: ArticleTab = searchParams.get('atab') === 'mine' ? 'mine' : 'published';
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

  const selectedArticleId = searchParams.get('article') || null;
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

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const commentsSectionRef = useRef<HTMLElement | null>(null);
  const topRef = useRef<HTMLDivElement | null>(null);
  const commentMenuRef = useRef<HTMLDivElement | null>(null);
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const postCommentWrapRef = useRef<HTMLDivElement | null>(null);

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

  const resetCommentState = useCallback(() => {
    setCommentBody('');
    setEditingCommentId(null);
    setEditingCommentBody('');
    setDeletingCommentId(null);
    setOpenCommentMenuId(null);
    setPendingDiscardAction(null);
    setCommentsError(null);
  }, []);

  // Reset to main feed when clicking Articles nav item while already on Articles
  const prevResetSignalRef = useRef(resetSignal);
  useEffect(() => {
    if (resetSignal === prevResetSignalRef.current) return;
    prevResetSignalRef.current = resetSignal;
    setSearchQuery('');
    setSearchParams(new URLSearchParams(), { replace: true });
    setDetailArticle(null);
    setDetailError(null);
    setActionError(null);
    setComposerOpen(false);
    setEditingArticle(null);
    setConfirmDeleteArticle(null);
    setCopiedArticleId(null);
    resetCommentState();
    setRefreshToken((prev) => prev + 1);
  }, [resetSignal, resetCommentState, setSearchParams]);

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

  // Fetch articles list from real backend whenever tab, topic, search, auth, or refresh changes
  useEffect(() => {
    if (isRestoringAuth) {
      setLoading(true);
      return;
    }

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
  }, [user, isRestoringAuth, viewTab, selectedTopic, debouncedQuery, refreshToken]);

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
    if (isRestoringAuth) return;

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
  }, [user, isRestoringAuth, selectedArticleId, detailRefreshToken]);

  const activeDetail =
    selectedArticleId && detailArticle?.id === selectedArticleId
      ? detailArticle
      : selectedArticleId
        ? articles.find((item) => item.id === selectedArticleId) ?? null
        : null;

  const activeDetailStatus = activeDetail?.status;

  // Load comments only for Published articles
  useEffect(() => {
    if (isRestoringAuth || !selectedArticleId || activeDetailStatus !== 'Published') {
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
  }, [user, isRestoringAuth, selectedArticleId, activeDetailStatus, detailRefreshToken]);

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

  const performBackToArticles = useCallback(() => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('article');
      next.delete('comments');
      return next;
    });
    setDetailArticle(null);
    setDetailError(null);
    setCopiedArticleId(null);
    resetCommentState();
    setActionError(null);
  }, [resetCommentState, setSearchParams]);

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
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('atab', saved.status === 'Published' ? 'published' : 'mine');
        if (saved.status === 'Published') next.delete('atab');
        next.delete('topic');
        next.delete('article');
        next.delete('comments');
        return next;
      });
      onNotify?.(
        saved.status === 'Published' ? 'Article published' : 'Article submitted for approval',
        'success',
      );
      setRefreshToken((prev) => prev + 1);
      return;
    }

    setDetailArticle((prev) => (prev && prev.id === saved.id ? { ...prev, ...saved } : saved));
    setArticles((prev) =>
      prev.map((item) => (item.id === saved.id ? { ...item, ...saved } : item)),
    );
    onNotify?.('Article updated', 'success');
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
        window.requestAnimationFrame(() => {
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
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete('article');
            next.delete('comments');
            return next;
          },
          { replace: true },
        );
        setDetailArticle(null);
        setCopiedArticleId(null);
        resetCommentState();
      }
      onNotify?.('Article deleted', 'success');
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
      onNotify?.('Link copied to clipboard', 'info');
    } catch {
      setCopiedArticleId(article.id);
      onNotify?.('Share text ready', 'info');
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
      onNotify?.('Comment posted', 'success');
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
      onNotify?.('Comment updated', 'success');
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
      onNotify?.('Comment deleted', 'success');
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
          className="w-full max-w-[26rem] rounded-[1rem] bg-surface border border-line shadow-[0_20px_50px_-12px_rgba(15,23,42,0.35)] p-5 flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <h3
              id={deleteDialogTitleId}
              className="font-display text-[1.125rem] font-bold text-ink"
            >
              Delete this article?
            </h3>
            <p className="font-body text-[0.875rem] text-ink-muted break-words">
              &ldquo;{confirmDeleteArticle.title}&rdquo; and its attachments will be permanently
              removed. This cannot be undone.
            </p>
          </div>
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={isMutating}
              onClick={() => setConfirmDeleteArticle(null)}
              className="min-h-[2.75rem] px-4 py-2 rounded-[0.75rem] border border-line bg-surface text-ink text-[0.9375rem] font-semibold hover:bg-surface-hover cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isMutating}
              onClick={handleConfirmDeleteArticle}
              className="min-h-[2.75rem] px-4 py-2 rounded-[0.75rem] bg-danger-solid hover:bg-danger-solid-hover text-danger-on text-[0.9375rem] font-semibold cursor-pointer disabled:opacity-50"
            >
              {isMutating ? 'Deleting...' : 'Delete article'}
            </button>
          </div>
        </div>
      </div>
    ) : null;

  // Dedicated Article Detail Page
  if (selectedArticleId) {
    if (!activeDetail && (detailLoading || isRestoringAuth)) {
      return (
        <div
          role="status"
          aria-live="polite"
          aria-label="Loading article..."
          className="w-full max-w-[1280px] mx-auto flex flex-col gap-5 animate-pulse"
        >
          <div className="h-10 w-36 rounded-[0.625rem] bg-surface-subtle" />
          <div className="rounded-[1rem] bg-surface border border-line p-6 sm:p-8 flex flex-col gap-4">
            <div className="h-5 w-48 rounded bg-surface-subtle" />
            <div className="h-8 w-2/3 rounded bg-surface-subtle" />
            <div className="h-4 w-full rounded bg-surface-subtle" />
            <div className="h-4 w-5/6 rounded bg-surface-subtle" />
          </div>
        </div>
      );
    }

    if (!activeDetail && detailError) {
      return (
        <div className="w-full max-w-[1280px] mx-auto flex flex-col gap-5">
          <div>
            <button
              type="button"
              onClick={performBackToArticles}
              className="min-h-[2.75rem] !min-w-0 px-3.5 rounded-[0.75rem] border border-line bg-surface text-ink shadow-[var(--token-shadow-card)] inline-flex items-center gap-1.5 text-[0.875rem] font-semibold hover:bg-surface-hover cursor-pointer"
            >
              <span className="material-symbols-outlined text-[1rem] text-ink-muted">arrow_back</span>
              <span>Back to Articles</span>
            </button>
          </div>
          <AdminErrorStateView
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
              className="min-h-[2.75rem] px-3 rounded-[0.75rem] border border-line bg-surface text-ink shadow-[var(--token-shadow-card)] inline-flex items-center gap-1.5 text-[0.875rem] font-semibold hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand shrink-0 cursor-pointer"
            >
              <span
                aria-hidden="true"
                className="material-symbols-outlined text-[1.125rem] text-ink-muted"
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
                    className="w-11 h-11 inline-flex items-center justify-center rounded-[0.75rem] border border-line bg-surface text-ink-muted shadow-[var(--token-shadow-card)] hover:bg-surface-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50 disabled:pointer-events-none shrink-0 cursor-pointer"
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
                    className="w-11 h-11 inline-flex items-center justify-center rounded-[0.75rem] border border-breached-border bg-breached-bg text-breached-ink shadow-[var(--token-shadow-card)] hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-breached-ink/40 disabled:opacity-50 disabled:pointer-events-none shrink-0 cursor-pointer"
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
                className="w-11 h-11 inline-flex items-center justify-center rounded-[0.75rem] border border-line bg-surface text-ink shadow-[var(--token-shadow-card)] hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand shrink-0 cursor-pointer"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[1.25rem]">
                  add
                </span>
              </button>
            </div>
          </div>

          {/* Desktop Action Row (768px+) */}
          <div className="hidden md:flex items-center justify-between gap-3 flex-wrap min-w-0">
            <button
              type="button"
              onClick={handleRequestBackToArticles}
              className="md:!min-h-[2.5rem] !min-w-0 h-10 px-3.5 rounded-[0.75rem] border border-line bg-surface text-ink shadow-[var(--token-shadow-card)] inline-flex items-center gap-1.5 text-[0.875rem] font-semibold hover:bg-surface-hover transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[1rem] text-ink-muted" aria-hidden="true">
                arrow_back
              </span>
              <span>Back to Articles</span>
            </button>

            <div className="flex items-center gap-2 flex-wrap">
              {canModifyArticle && (
                <>
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => handleOpenEditModal(activeDetail)}
                    className="md:!min-h-[2.5rem] !min-w-0 h-10 px-3.5 rounded-[0.75rem] border border-line bg-surface text-ink shadow-[var(--token-shadow-card)] inline-flex items-center gap-1.5 text-[0.875rem] font-semibold hover:bg-surface-hover transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[1rem]" aria-hidden="true">
                      edit
                    </span>
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => setConfirmDeleteArticle(activeDetail)}
                    className="md:!min-h-[2.5rem] !min-w-0 h-10 px-3.5 rounded-[0.75rem] border border-breached-border bg-breached-bg text-breached-ink inline-flex items-center gap-1.5 text-[0.875rem] font-semibold hover:brightness-95 transition-all disabled:opacity-50 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[1rem]" aria-hidden="true">
                      delete
                    </span>
                    <span>Delete</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="md:!min-h-[2.5rem] !min-w-0 h-10 px-3.5 rounded-[0.75rem] border border-line bg-surface text-ink shadow-[var(--token-shadow-card)] inline-flex items-center gap-1.5 text-[0.875rem] font-semibold hover:bg-surface-hover transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[1rem]" aria-hidden="true">
                  add
                </span>
                <span>Add Article</span>
              </button>
            </div>
          </div>

          {detailError && (
            <AdminErrorStateView
              error={detailError}
              onRetry={() => setDetailRefreshToken((prev) => prev + 1)}
            />
          )}

          {actionError && (
            <AdminErrorStateView error={actionError} onRetry={() => setActionError(null)} />
          )}

          <article className="rounded-[0.75rem] sm:rounded-[1rem] bg-surface border border-line shadow-[var(--token-shadow-card)] overflow-hidden flex flex-col min-w-0">
            {validCover && (
              <div className="w-full max-h-[22rem] overflow-hidden bg-surface-subtle border-b border-line">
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
                    className={`inline-flex items-center px-2 py-0.5 rounded-[0.375rem] text-[0.75rem] font-semibold ${getAdminArticleStatusBadgeClass(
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

                {/* Desktop inline meta line (768px+) */}
                <div className="hidden md:flex items-center gap-2 text-[0.8125rem] text-ink-muted flex-wrap min-w-0">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-[0.375rem] text-[0.75rem] font-semibold ${getAdminArticleStatusBadgeClass(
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
                    <span className="font-medium text-ink">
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

                <h1 className="font-display text-[1.25rem] md:text-[clamp(1.375rem,2vw+0.7rem,1.875rem)] leading-[1.22] md:leading-[1.2] font-extrabold text-ink break-words">
                  {activeDetail.title}
                </h1>

                {/* Mobile muted author/date/read-time row (< 768px) */}
                <div className="flex md:hidden items-center gap-x-2.5 gap-y-1 flex-wrap text-[0.8125rem] text-ink-muted min-w-0">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <CommentAvatar
                      name={formatAuthorShort(
                        activeDetail.authorEmail,
                        activeDetail.authorName,
                        user,
                      )}
                    />
                    <span className="font-medium text-ink truncate">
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
                  <p className="font-body text-[0.9375rem] md:text-body-md text-ink-muted leading-[1.55] break-words">
                    {activeDetail.summary}
                  </p>
                )}
              </div>

              {activeDetail.status === 'Pending Approval' && (
                <div className="rounded-[0.75rem] bg-surface-subtle border border-track-border p-4 text-[0.875rem] text-ink">
                  <strong className="text-track-ink">Pending Approval:</strong> Only you can see this
                  article right now. It will appear to everyone after an admin approves it.
                </div>
              )}

              {activeDetail.status === 'Rejected' && (
                <div className="rounded-[0.75rem] bg-breached-bg border border-breached-border p-4 flex flex-col gap-1">
                  <span className="text-[0.875rem] font-bold text-breached-ink">
                    Rejected by admin
                  </span>
                  <p className="font-body text-[0.875rem] text-ink break-words">
                    {activeDetail.adminReason || 'No reason provided.'}
                  </p>
                </div>
              )}

              {detailLoading && !activeDetail.content ? (
                <div className="flex flex-col gap-2.5 animate-pulse max-w-3xl">
                  <div className="h-4 w-full rounded bg-surface-subtle" />
                  <div className="h-4 w-11/12 rounded bg-surface-subtle" />
                  <div className="h-4 w-4/5 rounded bg-surface-subtle" />
                </div>
              ) : (
                activeDetail.content && (
                  <div className="font-body text-[0.9375rem] md:text-body-md text-ink leading-[1.65] md:leading-[1.75] whitespace-pre-line break-words max-w-3xl">
                    {activeDetail.content}
                  </div>
                )
              )}

              {validLink && (
                <div className="rounded-[0.75rem] bg-surface-subtle border border-line p-3 md:p-4 flex items-center justify-between gap-3 flex-wrap min-w-0">
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="text-[0.8125rem] font-semibold text-ink-muted">
                      External article link
                    </span>
                    <span className="text-[0.875rem] text-ink break-all md:break-normal md:truncate max-w-full">
                      {validLink}
                    </span>
                  </div>
                  <a
                    href={validLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[2.75rem] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[0.625rem] bg-surface border border-line text-[0.875rem] font-semibold text-brand-ink hover:border-brand shrink-0"
                  >
                    <span>Open link</span>
                    <span className="material-symbols-outlined text-[1rem]">open_in_new</span>
                  </a>
                </div>
              )}

              <p className="text-[0.8125rem] text-ink-muted">
                Articles are separate from ideas and never become a project.
              </p>

              <div className="flex items-center justify-between gap-3 pt-3 md:pt-4 border-t border-line flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  {isPublished && (
                    <button
                      type="button"
                      onClick={() => handleToggleLike(activeDetail.id)}
                      aria-pressed={likedByMe}
                      className={`!min-h-[2.75rem] !h-11 md:!h-10 md:!min-h-[2.5rem] !min-w-0 px-3.5 rounded-[0.625rem] border inline-flex items-center gap-1.5 text-[0.875rem] font-semibold transition-colors cursor-pointer ${
                        likedByMe
                          ? 'bg-brand hover:bg-brand-hover text-brand-on border-transparent'
                          : 'bg-surface hover:bg-surface-hover text-ink border-line'
                      }`}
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
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleShareArticle(activeDetail)}
                    className="!min-h-[2.75rem] !h-11 md:!h-10 md:!min-h-[2.5rem] !min-w-0 px-3.5 rounded-[0.625rem] border border-line bg-surface hover:bg-surface-hover text-ink inline-flex items-center gap-1.5 text-[0.875rem] font-semibold transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[1rem]">
                      {isCopied ? 'check' : 'share'}
                    </span>
                    <span>{isCopied ? 'Copied to share' : 'Share'}</span>
                  </button>
                </div>
              </div>
            </div>
          </article>

          {/* Attachments */}
          {showAttachmentsSection && (
            <AdminAttachmentsPanel
              articleId={activeDetail.id}
              basePath={attachmentsBasePath}
              canEdit={canModifyArticle}
              canDelete={isOwner}
              allowRenameReplace={false}
              compactMobile
              onNotify={onNotify}
            />
          )}

          {/* Comments Section (Published articles only) */}
          {isPublished && (
            <section
              ref={commentsSectionRef}
              id="article-comments"
              className="rounded-[0.875rem] md:rounded-[1rem] bg-surface border border-line shadow-[var(--token-shadow-card)] p-3.5 md:p-5 flex flex-col gap-3 md:gap-4 min-w-0 scroll-mt-24"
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
                    <h2 className="font-headline text-[1rem] font-bold text-ink">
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
                  className="rounded-[0.625rem] bg-breached-bg border border-breached-border px-3.5 py-2.5 text-[0.875rem] text-breached-ink flex items-center justify-between gap-3 flex-wrap"
                >
                  <span>{commentsError.message}</span>
                  <button
                    type="button"
                    onClick={() => setDetailRefreshToken((prev) => prev + 1)}
                    className="!min-h-0 !min-w-0 font-semibold underline underline-offset-2 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {commentsLoading ? (
                <div className="flex flex-col gap-3 animate-pulse">
                  <div className="h-20 rounded-[0.875rem] bg-surface-subtle border border-line" />
                  <div className="h-20 rounded-[0.875rem] bg-surface-subtle border border-line" />
                </div>
              ) : comments.length === 0 ? (
                <div className="rounded-[0.75rem] bg-surface-subtle border border-line px-4 py-7 flex flex-col items-center justify-center gap-1.5 text-center">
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
                  <p className="text-[0.875rem] font-semibold text-ink">
                    No comments yet
                  </p>
                  <p className="text-[0.8125rem] text-ink-muted">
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
                                  'color-mix(in srgb, var(--tone-teal) 9%, var(--token-surface))',
                                borderColor:
                                  'color-mix(in srgb, var(--tone-teal) 28%, var(--token-line))',
                              }
                            : undefined
                        }
                        className={`rounded-[0.75rem] md:rounded-[0.875rem] border p-3 md:p-4 flex flex-col gap-2 md:gap-2.5 min-w-0 ${
                          isCommentAuthor
                            ? ''
                            : 'bg-surface-subtle border-line'
                        }`}
                      >
                        <div className="flex items-center md:items-start justify-between gap-2 flex-nowrap md:flex-wrap min-w-0">
                          <div className="flex items-center gap-2 md:gap-2.5 min-w-0 flex-1">
                            <CommentAvatar name={authorLabel} />
                            <div className="flex items-center gap-x-1.5 gap-y-0.5 flex-nowrap md:flex-wrap overflow-hidden text-[0.8125rem] min-w-0">
                              <span className="font-semibold text-ink truncate md:overflow-visible md:whitespace-normal">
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
                              <span aria-hidden="true" className="hidden md:inline text-ink-muted">
                                ·
                              </span>
                              <span className="text-[0.75rem] md:text-[0.8125rem] text-ink-muted tabular-nums shrink-0">
                                {entry.createdAt}
                              </span>
                              {entry.updatedAt && (
                                <>
                                  <span aria-hidden="true" className="hidden md:inline text-ink-muted">
                                    ·
                                  </span>
                                  <span className="text-[0.75rem] md:text-[0.8125rem] text-ink-muted italic shrink-0">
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
                                  className="w-11 h-11 -mr-1.5 inline-flex items-center justify-center rounded-[0.5rem] text-ink-muted hover:text-ink hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50 cursor-pointer"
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
                                    className="absolute right-0 top-full mt-1 z-30 min-w-[9.5rem] rounded-[0.75rem] bg-surface border border-line shadow-[0_12px_28px_-8px_rgba(15,23,42,0.3)] p-1 flex flex-col gap-0.5"
                                  >
                                    <button
                                      type="button"
                                      role="menuitem"
                                      disabled={isMutating}
                                      onClick={() => handleStartEditComment(entry)}
                                      className="min-h-[2.75rem] w-full px-3 rounded-[0.5rem] inline-flex items-center gap-2 text-left text-[0.875rem] font-medium text-ink hover:bg-surface-hover disabled:opacity-50 cursor-pointer"
                                    >
                                      <span
                                        aria-hidden="true"
                                        className="material-symbols-outlined text-[1.0625rem] text-ink-muted"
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
                                      className="min-h-[2.75rem] w-full px-3 rounded-[0.5rem] inline-flex items-center gap-2 text-left text-[0.875rem] font-medium text-breached-ink hover:bg-breached-bg disabled:opacity-50 cursor-pointer"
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

                              {/* Desktop inline actions (768px+) */}
                              <div className="hidden md:flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleStartEditComment(entry)}
                                  disabled={isMutating}
                                  title="Edit comment"
                                  aria-label="Edit comment"
                                  className="!w-7 !h-7 !min-h-0 !min-w-0 inline-flex items-center justify-center rounded-[0.4375rem] border border-line bg-surface text-ink-muted hover:text-[var(--tone-teal)] hover:border-[var(--tone-teal)] hover:bg-[color-mix(in_srgb,var(--tone-teal)_12%,transparent)] transition-colors disabled:opacity-50 cursor-pointer"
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
                                  className="!w-7 !h-7 !min-h-0 !min-w-0 inline-flex items-center justify-center rounded-[0.4375rem] border border-breached-border bg-breached-bg text-breached-ink hover:brightness-95 transition-[filter] disabled:opacity-50 cursor-pointer"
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
                          <div className="rounded-[0.625rem] bg-breached-bg border border-breached-border px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <span className="text-[0.8125rem] font-medium text-breached-ink">
                              Delete this comment? This cannot be undone.
                            </span>
                            <div className="flex items-center justify-end gap-2 shrink-0 w-full md:w-auto">
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => setDeletingCommentId(null)}
                                className="!h-11 !min-h-[2.75rem] md:!h-8 md:!min-h-[2rem] !min-w-0 px-3 rounded-[0.5rem] border border-line bg-surface hover:bg-surface-hover text-ink text-[0.8125rem] font-semibold cursor-pointer disabled:opacity-50"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() =>
                                  handleConfirmDeleteComment(activeDetail.id, entry.id)
                                }
                                className="!h-11 !min-h-[2.75rem] md:!h-8 md:!min-h-[2rem] !min-w-0 px-3 rounded-[0.5rem] text-[0.8125rem] font-semibold bg-breached-bg border border-breached-border text-breached-ink hover:brightness-95 cursor-pointer disabled:opacity-50"
                              >
                                {isMutating ? 'Deleting...' : 'Delete'}
                              </button>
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
                            <label className="font-body text-[0.875rem] font-medium text-ink">
                              Edit comment
                            </label>
                            <textarea
                              rows={3}
                              value={editingCommentBody}
                              onChange={(e) => setEditingCommentBody(e.target.value)}
                              disabled={isMutating}
                              className="w-full px-3.5 py-2.5 rounded-[0.625rem] border border-line bg-surface text-ink text-[0.9375rem] focus:border-brand focus:ring-2 focus:ring-brand/25 focus:outline-none disabled:opacity-60"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={handleRequestCancelEditComment}
                                className="!h-11 !min-h-[2.75rem] md:!h-9 md:!min-h-[2.25rem] !min-w-0 px-3 rounded-[0.5rem] border border-line bg-surface hover:bg-surface-hover text-ink text-[0.8125rem] font-semibold cursor-pointer disabled:opacity-50"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={isMutating || !editingCommentBody.trim()}
                                className="!h-11 !min-h-[2.75rem] md:!h-9 md:!min-h-[2.25rem] !min-w-0 px-4 rounded-[0.5rem] text-[0.8125rem] bg-brand hover:bg-brand-hover text-brand-on font-semibold cursor-pointer disabled:opacity-50"
                              >
                                {isMutating ? 'Saving...' : 'Save'}
                              </button>
                            </div>
                          </form>
                        ) : (
                          <p className="font-body text-[0.875rem] md:text-[0.9375rem] leading-[1.55] md:leading-[1.6] text-ink whitespace-pre-line break-words">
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
                className="flex flex-col gap-2.5 md:gap-3 pt-2.5 md:pt-2 border-t border-line"
              >
                <label className="font-body text-[0.875rem] font-medium text-ink">
                  Add a comment
                </label>
                <textarea
                  ref={composerTextareaRef}
                  rows={1}
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  disabled={isMutating}
                  placeholder="Write your thoughts, questions, or takeaways on this article..."
                  className="w-full !min-h-[2.75rem] max-h-[10rem] overflow-y-auto resize-none md:!min-h-[7rem] md:max-h-none md:resize-y px-3.5 py-2.5 rounded-[0.625rem] border border-line bg-surface text-ink placeholder:text-ink-subtle text-[0.9375rem] focus:border-brand focus:ring-2 focus:ring-brand/25 focus:outline-none disabled:opacity-60"
                />

                <div
                  ref={postCommentWrapRef}
                  className="flex items-center justify-end gap-3 flex-wrap"
                >
                  <button
                    type="submit"
                    disabled={isMutating || !commentBody.trim()}
                    className="w-full md:w-auto !h-11 !min-h-[2.75rem] md:!h-10 md:!min-h-[2.5rem] !min-w-0 px-5 rounded-[0.625rem] bg-brand hover:bg-brand-hover text-brand-on font-semibold shadow-[var(--token-shadow-card)] inline-flex items-center justify-center gap-2 disabled:bg-surface-hover disabled:text-ink-muted disabled:shadow-none shrink-0 cursor-pointer"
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
                  </button>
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
              className="md:hidden fixed right-3.5 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 w-11 h-11 rounded-full border border-line bg-surface text-ink shadow-[0_8px_24px_-6px_rgba(15,23,42,0.32)] inline-flex items-center justify-center hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand active:scale-[0.96] transition-transform cursor-pointer"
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
                className="w-full max-w-[26rem] rounded-[1rem] bg-surface border border-line shadow-[0_20px_50px_-12px_rgba(15,23,42,0.35)] p-5 flex flex-col gap-4"
              >
                <div className="flex flex-col gap-1.5">
                  <h3
                    id={discardDialogTitleId}
                    className="font-display text-[1.125rem] font-bold text-ink"
                  >
                    Discard unsaved changes?
                  </h3>
                  <p className="font-body text-[0.875rem] text-ink-muted">
                    Your comment text hasn&apos;t been saved yet. If you leave now, those changes
                    will be lost.
                  </p>
                </div>
                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPendingDiscardAction(null)}
                    className="min-h-[2.75rem] px-4 py-2 rounded-[0.75rem] border border-line bg-surface hover:bg-surface-hover text-ink text-[0.9375rem] font-semibold cursor-pointer"
                  >
                    Keep editing
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDiscardCommentChanges}
                    className="min-h-[2.75rem] px-4 py-2 rounded-[0.75rem] bg-danger-solid hover:bg-danger-solid-hover text-danger-on text-[0.9375rem] font-semibold cursor-pointer"
                  >
                    Discard changes
                  </button>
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

  const articleTabs: readonly FilterTabItem[] = [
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
    <div className="w-full max-w-[1280px] mx-auto flex flex-col gap-4 sm:gap-6 min-w-0">
      {/* PageHeader — 1:1 replica of User Dashboard PageHeader */}
      <section className="page-header-panel relative overflow-hidden rounded-[0.875rem] sm:rounded-[1rem] border border-line shadow-[var(--token-shadow-card)] px-3.5 py-3 sm:px-4 sm:py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 min-w-0">
        <div
          aria-hidden="true"
          className="page-header-dots hidden sm:block pointer-events-none absolute inset-y-0 right-0 w-[30%] max-w-[18rem]"
        />

        <div className="relative z-10 flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0 max-w-2xl">
          <span
            aria-hidden="true"
            className="page-header-icon-tile w-9 h-9 sm:w-10 sm:h-10 rounded-[0.6875rem] inline-flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[1.1875rem] sm:text-[1.25rem]">
              article
            </span>
          </span>

          <div className="flex flex-col gap-0.5 min-w-0">
            <h1 className="font-display text-[1.1875rem] sm:text-[1.375rem] leading-[1.2] font-extrabold tracking-[-0.02em] text-ink text-balance">
              Articles
            </h1>
            <p className="font-body text-[0.8125rem] sm:text-[0.875rem] leading-[1.35] sm:leading-[1.4] text-ink-muted text-pretty">
              Read published team articles and share notes or links. Articles stay separate from
              ideas and never become projects.
            </p>
          </div>
        </div>

        <div
          className={`relative z-10 ${
            showShareIdeaButton
              ? 'grid grid-cols-2 sm:flex sm:flex-row sm:items-center gap-2 shrink-0'
              : 'flex sm:flex-row sm:items-center gap-2 shrink-0'
          }`}
        >
          {showShareIdeaButton && (
            <button
              type="button"
              onClick={onShareIdea}
              className="!h-10 !min-h-[2.5rem] !min-w-0 px-3 sm:px-3.5 rounded-[0.625rem] text-[0.8125rem] sm:text-[0.875rem] whitespace-nowrap bg-surface text-ink border border-line shadow-[var(--token-shadow-card)] hover:bg-surface-hover hover:border-line-strong inline-flex items-center justify-center gap-2 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface cursor-pointer"
            >
              <span
                aria-hidden="true"
                className="material-symbols-outlined text-[1rem] sm:text-[1.0625rem] shrink-0 text-ink-muted"
              >
                add
              </span>
              <span className="truncate">Share Idea</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="!h-10 !min-h-[2.5rem] !min-w-0 px-3 sm:px-3.5 rounded-[0.625rem] text-[0.8125rem] sm:text-[0.875rem] whitespace-nowrap bg-brand hover:bg-brand-hover text-brand-on font-semibold shadow-[var(--token-shadow-card)] inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface cursor-pointer"
          >
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[1rem] sm:text-[1.0625rem] shrink-0"
            >
              edit_square
            </span>
            <span className="truncate">Add Article</span>
          </button>
        </div>
      </section>

      {actionError && (
        <AdminErrorStateView error={actionError} onRetry={() => setActionError(null)} />
      )}

      {/* Toolbar: Segmented Tabs, Search, Topic Chips */}
      <section className="flex flex-col gap-3 sm:gap-4 min-w-0">
        <ArticleFilterTabs
          tabs={articleTabs}
          activeKey={viewTab}
          onChange={(tab) => {
            setSearchParams((prev) => {
              const next = new URLSearchParams(prev);
              if (tab === 'mine') {
                next.set('atab', 'mine');
              } else {
                next.delete('atab');
              }
              return next;
            });
            setActionError(null);
          }}
        />

        {/* Full-width SearchBox */}
        <div className="group relative flex items-center w-full h-11 min-h-[2.75rem] rounded-[0.75rem] bg-surface border border-line shadow-[var(--token-shadow-card)] transition-[border-color,box-shadow] duration-150 hover:border-line-strong focus-within:border-[var(--tone-teal)] focus-within:ring-2 focus-within:ring-[var(--tone-teal)]/25">
          <span
            aria-hidden="true"
            className="material-symbols-outlined text-[1.125rem] text-ink-muted group-focus-within:text-[var(--tone-teal)] transition-colors duration-150 absolute left-3.5 pointer-events-none"
          >
            search
          </span>

          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search articles or authors..."
            aria-label="Search articles or authors"
            className="search-box-input w-full h-full bg-transparent pl-10 pr-10 font-body text-[1rem] sm:text-[0.9375rem] text-ink placeholder:text-ink-muted focus:outline-none"
          />

          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                searchInputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="absolute right-2 !min-h-0 !min-w-0 w-7 h-7 rounded-[0.5rem] inline-flex items-center justify-center text-ink-muted hover:bg-surface-hover hover:text-ink transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[1rem]">
                close
              </span>
            </button>
          )}
        </div>

        {/* Topic Filter Pills */}
        <div
          role="group"
          aria-label="Filter by topic"
          className="flex items-center gap-2 flex-wrap"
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
            }}
            className={`min-h-[2.5rem] sm:!min-h-[2.125rem] !min-w-0 px-3 py-1 rounded-full text-[0.8125rem] font-semibold border transition-colors cursor-pointer ${
              selectedTopic === ''
                ? 'bg-brand-tint border-brand/45 text-brand-tint-ink'
                : 'bg-surface border-line text-ink-muted hover:text-ink hover:bg-surface-hover'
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
                className={`min-h-[2.5rem] sm:!min-h-[2.125rem] !min-w-0 px-3 py-1 rounded-full text-[0.8125rem] font-semibold border transition-colors cursor-pointer ${
                  active
                    ? ''
                    : 'bg-surface border-line text-ink-muted hover:text-ink hover:bg-surface-hover'
                }`}
              >
                {topic}
              </button>
            );
          })}
        </div>
      </section>

      {/* Articles Cards */}
      {listError ? (
        <AdminErrorStateView
          error={listError}
          onRetry={() => setRefreshToken((prev) => prev + 1)}
        />
      ) : loading ? (
        <ArticleCardSkeletonGrid count={6} />
      ) : articles.length === 0 ? (
        <div className="rounded-[1rem] bg-surface border border-line shadow-[var(--token-shadow-card)] p-8 sm:p-12 text-center flex flex-col items-center gap-3">
          <span
            aria-hidden="true"
            className="w-14 h-14 rounded-[1rem] border inline-flex items-center justify-center mb-1"
            style={{
              backgroundColor: `color-mix(in srgb, ${
                viewTab === 'mine' ? 'var(--tone-violet)' : 'var(--tone-teal)'
              } 16%, transparent)`,
              borderColor: `color-mix(in srgb, ${
                viewTab === 'mine' ? 'var(--tone-violet)' : 'var(--tone-teal)'
              } 34%, transparent)`,
              color: viewTab === 'mine' ? 'var(--tone-violet)' : 'var(--tone-teal)',
            }}
          >
            <span className="material-symbols-outlined text-[1.75rem]">
              {viewTab === 'mine' ? 'edit_note' : 'public'}
            </span>
          </span>

          <h2 className="font-headline text-[1.125rem] leading-[1.3] font-bold text-ink">
            {viewTab === 'mine'
              ? 'No submitted articles match this view'
              : 'No published articles match this view'}
          </h2>

          <p className="font-body text-[0.9375rem] leading-[1.5] text-ink-muted max-w-md text-pretty">
            {hasActiveFilters
              ? 'Clear your search or topic filter, or add a new article for admin review.'
              : 'Be the first to share notes or links for admin review.'}
          </p>

          <div className="mt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchParams((prev) => {
                    const next = new URLSearchParams(prev);
                    next.delete('topic');
                    next.delete('q');
                    return next;
                  });
                }}
                className="!h-11 !min-h-[2.75rem] !min-w-0 px-5 rounded-[0.75rem] bg-brand hover:bg-brand-hover text-brand-on font-semibold shadow-[var(--token-shadow-card)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem]">
                  refresh
                </span>
                <span>Reset filters</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="!h-11 !min-h-[2.75rem] !min-w-0 px-5 rounded-[0.75rem] bg-brand hover:bg-brand-hover text-brand-on font-semibold shadow-[var(--token-shadow-card)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem]">
                  edit_square
                </span>
                <span>Add Article</span>
              </button>
            )}

            {showShareIdeaButton && (
              <button
                type="button"
                onClick={onShareIdea}
                className="!h-11 !min-h-[2.75rem] !min-w-0 px-5 rounded-[0.75rem] bg-surface text-ink border border-line shadow-[var(--token-shadow-card)] hover:bg-surface-hover hover:border-line-strong font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem] text-ink-muted">
                  add
                </span>
                <span>Share Idea</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))] gap-3.5 sm:gap-6 min-w-0">
            {articles.map((article, idx) => {
              const isPublished = article.status === 'Published';
              const likedByMe = article.likedByUserIds.includes(userId);
              const shortAuthor = formatAuthorShort(article.authorEmail, article.authorName, user);
              const showStatusBadge = viewTab === 'mine' || !isPublished;
              const statusStyle = getLocalArticleStatusBadgeStyle(article.status);
              const topicAccent = getTopicAccentColor(article.topic);
              const commentCount = article.commentCount ?? 0;
              const staggerMs = Math.min(idx, 8) * 35;
              const validCover =
                article.coverImageUrl &&
                isValidHttpUrl(article.coverImageUrl) &&
                !brokenCovers[article.id]
                  ? article.coverImageUrl
                  : undefined;

              const openArticle = (withComments = false) => {
                setSearchParams((prev) => {
                  const next = new URLSearchParams(prev);
                  next.set('article', article.id);
                  if (withComments) {
                    next.set('comments', '1');
                  } else {
                    next.delete('comments');
                  }
                  return next;
                });
                setDetailArticle(article);
                setCopiedArticleId(null);
                resetCommentState();
                setActionError(null);
              };

              return (
                <div
                  key={article.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openArticle(false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openArticle(false);
                    }
                  }}
                  style={
                    {
                      animationDelay: `${staggerMs}ms`,
                      '--card-accent': topicAccent,
                    } as CSSProperties
                  }
                  className="content-card card-fade-in group relative cursor-pointer rounded-[1rem] bg-surface border border-line shadow-[var(--token-shadow-card)] overflow-hidden flex flex-col text-left min-w-0 h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone-teal)] focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
                >
                  {/* Thin 3px top accent bar colored by topic */}
                  <div
                    aria-hidden="true"
                    className="h-[3px] w-full shrink-0"
                    style={{ backgroundColor: topicAccent }}
                  />

                  {validCover && (
                    <div className="w-full h-36 overflow-hidden bg-surface-subtle border-b border-line shrink-0">
                      <img
                        src={validCover}
                        alt={article.title}
                        onError={() =>
                          setBrokenCovers((prev) => ({ ...prev, [article.id]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  <div className="p-4 sm:p-5 flex flex-col flex-1 gap-4 min-w-0">
                    <div className="flex flex-col gap-2 min-w-0 w-full">
                      <div className="flex items-center gap-2 flex-wrap min-w-0">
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
                        <span className="text-[0.75rem] text-ink-muted tabular-nums">
                          {article.createdAt}
                        </span>
                      </div>

                      <h2 className="font-headline text-[1.0625rem] leading-[1.35] font-bold text-ink line-clamp-2 break-words">
                        {article.title}
                      </h2>

                      <p className="font-body text-[0.875rem] leading-[1.55] text-ink-muted line-clamp-3 break-words">
                        {article.summary}
                      </p>

                      {article.status === 'Rejected' && article.adminReason && (
                        <div className="flex flex-col gap-2 pt-1 min-w-0">
                          <p className="rounded-[0.625rem] bg-breached-bg border border-breached-border px-3 py-2 text-[0.8125rem] text-breached-ink line-clamp-2 break-words">
                            Reason: {article.adminReason}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Footer always pinned to bottom */}
                    <div className="mt-auto pt-3 border-t border-line flex items-center justify-between gap-2 text-[0.8125rem] text-ink-muted min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <CommentAvatar name={shortAuthor} />
                        <span className="truncate font-medium text-ink">
                          {shortAuthor}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                        {isPublished && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleLike(article.id);
                            }}
                            aria-pressed={likedByMe}
                            aria-label={
                              likedByMe
                                ? `Unlike ${article.title} (${article.likesCount})`
                                : `Like ${article.title} (${article.likesCount})`
                            }
                            style={
                              likedByMe
                                ? {
                                    backgroundColor:
                                      'color-mix(in srgb, var(--tone-teal) 15%, transparent)',
                                    color: 'var(--tone-teal)',
                                  }
                                : undefined
                            }
                            className={`inline-flex items-center gap-1 !min-h-[2rem] !min-w-0 h-8 px-2 rounded-[0.5rem] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone-teal)] ${
                              likedByMe
                                ? 'font-semibold hover:brightness-95'
                                : 'text-ink-muted hover:bg-surface-hover hover:text-[var(--tone-teal)]'
                            }`}
                          >
                            <span
                              onAnimationEnd={() =>
                                setJumpingLikes((prev) => ({
                                  ...prev,
                                  [article.id]: false,
                                }))
                              }
                              className={`material-symbols-outlined text-[0.95rem] ${
                                jumpingLikes[article.id] ? 'animate-like-jump' : ''
                              }`}
                              style={likedByMe ? { fontVariationSettings: "'FILL' 1" } : undefined}
                            >
                              thumb_up
                            </span>
                            <span>{article.likesCount}</span>
                          </button>
                        )}

                        {isPublished && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openArticle(true);
                            }}
                            aria-label={`View comments on ${article.title} (${commentCount})`}
                            className="inline-flex items-center gap-1 !min-h-[2rem] !min-w-0 h-8 px-2 rounded-[0.5rem] text-ink-muted hover:bg-[color-mix(in_srgb,var(--tone-blue)_14%,transparent)] hover:text-[var(--tone-blue)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone-blue)]"
                          >
                            <span aria-hidden="true" className="material-symbols-outlined text-[0.95rem]">
                              chat_bubble
                            </span>
                            <span>{commentCount}</span>
                          </button>
                        )}

                        <span className="inline-flex items-center gap-0.5 pl-1 font-semibold text-[var(--tone-teal)]">
                          <span>Read</span>
                          <span
                            aria-hidden="true"
                            className="material-symbols-outlined text-[0.95rem] transition-transform duration-150 group-hover:translate-x-1"
                          >
                            arrow_forward
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col items-center justify-center pt-2 pb-4">
            {nextCursor ? (
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="!min-h-[2.75rem] !min-w-0 px-6 rounded-[0.75rem] border border-line bg-surface hover:bg-surface-hover text-ink text-[0.9375rem] font-semibold inline-flex items-center justify-center gap-2 shadow-[var(--token-shadow-card)] transition-colors disabled:opacity-50 cursor-pointer"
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
              </button>
            ) : (
              <p className="text-[0.8125rem] text-ink-muted">
                You have reached the end of the list.
              </p>
            )}
          </div>
        </>
      )}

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
