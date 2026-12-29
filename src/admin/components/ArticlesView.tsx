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
import {
  ArticleAttachmentItem,
  ArticleCommentItem,
  ArticleItem,
  ArticleStatus,
  ArticleTopic,
  Project,
  RoleSession,
} from '../types';
import { getInitials } from '../utils/workflow';

interface ArticlesViewProps {
  articles: ArticleItem[];
  projects: Project[];
  session: RoleSession;
  resetSignal?: number;
  onShareIdea: () => void;
  onCreateArticle: (
    article: Omit<ArticleItem, 'id' | 'publishedAt' | 'category'> & {
      category?: ArticleItem['category'];
      topic: ArticleTopic;
    },
  ) => ArticleItem;
  onUpdateArticle: (
    articleId: string,
    updates: {
      title: string;
      topic: ArticleTopic;
      summary: string;
      content: string;
      referenceUrl?: string;
      coverImageUrl?: string;
      attachments?: ArticleAttachmentItem[];
    },
  ) => void;
  onReviewArticle: (
    articleId: string,
    status: Extract<ArticleStatus, 'Published' | 'Rejected'>,
    reason?: string,
  ) => void;
  onDeleteArticle: (articleId: string) => void;
  onArchiveArticle: (articleId: string) => void;
  onToggleLike: (articleId: string) => boolean;
  onAddComment: (articleId: string, body: string) => void;
  onEditComment: (articleId: string, commentId: string, body: string) => void;
  onDeleteComment: (articleId: string, commentId: string) => void;
  onOpenProject: (projectId: string) => void;
  onNotify?: (message: string, tone?: 'success' | 'error' | 'warning' | 'info') => void;
}

type ArticleTab = 'published' | 'mine';

const ARTICLE_TOPICS: readonly ArticleTopic[] = [
  'Engineering',
  'AI Workflows',
  'Product',
  'Architecture',
];

const TITLE_MAX_LENGTH = 120;
const EXCERPT_MAX_LENGTH = 160;
const MAX_FILES = 5;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.txt', '.csv', '.docx', '.xlsx'];
const ACCEPTED_MIME_STRING =
  '.pdf,.png,.jpg,.jpeg,.txt,.csv,.docx,.xlsx,application/pdf,image/png,image/jpeg,text/plain,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const AUTHOR_AVATAR_TONES = [
  'var(--tone-teal)',
  'var(--tone-violet)',
  'var(--tone-blue)',
  'var(--tone-cyan)',
  'var(--tone-amber)',
  'var(--tone-green)',
] as const;

function resolveArticleTopic(article: ArticleItem): ArticleTopic {
  if (article.topic && ARTICLE_TOPICS.includes(article.topic)) {
    return article.topic;
  }
  switch (article.category) {
    case 'AI Evolution':
      return 'AI Workflows';
    case 'Release Update':
      return 'Product';
    case 'Architecture Note':
      return 'Architecture';
    case 'Retrospective':
    default:
      return 'Engineering';
  }
}

function resolveArticleStatus(article: ArticleItem): ArticleStatus {
  if (
    article.status === 'Pending Approval' ||
    article.status === 'Published' ||
    article.status === 'Rejected'
  ) {
    return article.status;
  }
  return 'Published';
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

function getArticleStatusBadgeStyle(status: ArticleStatus): {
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

function getArticleStatusTextClass(status: ArticleStatus): string {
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

function getAuthorAvatarTone(name: string): string {
  const normalized = name.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return AUTHOR_AVATAR_TONES[hash % AUTHOR_AVATAR_TONES.length];
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function estimateReadMinutes(content: string, summary: string): number {
  const words = `${summary} ${content}`.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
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

function validateAttachmentFile(file: File): string | null {
  const dot = file.name.lastIndexOf('.');
  const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : '';
  if (!ACCEPTED_EXTENSIONS.includes(ext)) {
    return `"${file.name}" is not a supported format (PDF, PNG, JPG, JPEG, TXT, CSV, DOCX, XLSX).`;
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `"${file.name}" exceeds the 10 MB limit.`;
  }
  return null;
}

function AuthorAvatar({ name }: { name: string }) {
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

interface ArticleComposerModalProps {
  open: boolean;
  session: RoleSession;
  editingArticle: ArticleItem | null;
  onClose: () => void;
  onSaveCreate: (
    article: Omit<ArticleItem, 'id' | 'publishedAt' | 'category'> & {
      category?: ArticleItem['category'];
      topic: ArticleTopic;
    },
  ) => ArticleItem;
  onSaveEdit: (
    articleId: string,
    updates: {
      title: string;
      topic: ArticleTopic;
      summary: string;
      content: string;
      referenceUrl?: string;
      coverImageUrl?: string;
      attachments?: ArticleAttachmentItem[];
    },
  ) => void;
}

function ArticleComposerModal({
  open,
  session,
  editingArticle,
  onClose,
  onSaveCreate,
  onSaveEdit,
}: ArticleComposerModalProps) {
  const isEditMode = Boolean(editingArticle);
  const titleId = useId();
  const subtitleId = useId();
  const confirmTitleId = useId();
  const fileInputId = useId();

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const linkInputRef = useRef<HTMLInputElement | null>(null);
  const coverUrlInputRef = useRef<HTMLInputElement | null>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const summaryInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const keepEditingBtnRef = useRef<HTMLButtonElement | null>(null);

  const defaultTopic: ArticleTopic = ARTICLE_TOPICS[0];

  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState<ArticleTopic>(defaultTopic);
  const [referenceUrl, setReferenceUrl] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [coverPreviewFailed, setCoverPreviewFailed] = useState(false);
  const [content, setContent] = useState('');
  const [summary, setSummary] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    title?: string;
    referenceUrl?: string;
    coverImageUrl?: string;
    content?: string;
    summary?: string;
    files?: string;
  }>({});
  const [touched, setTouched] = useState<{
    title?: boolean;
    referenceUrl?: boolean;
    coverImageUrl?: boolean;
    content?: boolean;
    summary?: boolean;
  }>({});
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const hydrateFromEditing = useCallback(
    (article: ArticleItem | null) => {
      if (article) {
        setTitle(article.title ?? '');
        setTopic(resolveArticleTopic(article));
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
      setFieldErrors({});
      setTouched({});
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

  const initialEditTopic = editingArticle ? resolveArticleTopic(editingArticle) : defaultTopic;
  const isDirty = editingArticle
    ? title !== (editingArticle.title ?? '') ||
      topic !== initialEditTopic ||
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
    summary.length <= EXCERPT_MAX_LENGTH;

  const requestClose = useCallback(() => {
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  }, [isDirty, onClose]);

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
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => {
      titleInputRef.current?.focus();
    }, 0);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!confirmDiscardOpen) return;
    const timer = window.setTimeout(() => keepEditingBtnRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [confirmDiscardOpen]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (confirmDiscardOpen) {
        setConfirmDiscardOpen(false);
        return;
      }
      requestClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, confirmDiscardOpen, requestClose]);

  const validateFields = (next: {
    title: string;
    referenceUrl: string;
    coverImageUrl: string;
    content: string;
    summary: string;
  }) => {
    const errors: typeof fieldErrors = {};
    if (!next.title.trim()) errors.title = 'Please enter an article title.';
    if (!next.content.trim()) errors.content = 'Please write the article content.';
    if (next.summary.length > EXCERPT_MAX_LENGTH) {
      errors.summary = `Excerpt must be ${EXCERPT_MAX_LENGTH} characters or fewer.`;
    }
    if (next.referenceUrl.trim() && !isValidHttpUrl(next.referenceUrl.trim())) {
      errors.referenceUrl = 'Please enter a valid http:// or https:// URL.';
    }
    if (next.coverImageUrl.trim() && !isValidHttpUrl(next.coverImageUrl.trim())) {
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
      referenceUrl,
      coverImageUrl,
      content,
      summary,
    });
    setFieldErrors((prev) => ({ ...prev, [field]: nextErrors[field] }));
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
        const err = validateAttachmentFile(file);
        if (err) {
          messages.push(err);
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

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setTouched({
      title: true,
      referenceUrl: true,
      coverImageUrl: true,
      content: true,
      summary: true,
    });

    const errors = validateFields({
      title,
      referenceUrl,
      coverImageUrl,
      content,
      summary,
    });
    setFieldErrors((prev) => ({
      ...prev,
      ...errors,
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

    const cleanSummary =
      summary.trim() ||
      content.trim().slice(0, EXCERPT_MAX_LENGTH);

    if (editingArticle) {
      onSaveEdit(editingArticle.id, {
        title: title.trim(),
        topic,
        summary: cleanSummary,
        content: content.trim(),
        referenceUrl: referenceUrl.trim() || undefined,
        coverImageUrl: coverImageUrl.trim() || undefined,
      });
      onClose();
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const attachmentItems: ArticleAttachmentItem[] = files.map((file, idx) => ({
      id: `att-${Date.now()}-${idx}`,
      name: file.name,
      type: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      uploadedAt: today,
    }));

    onSaveCreate({
      title: title.trim(),
      topic,
      status: session.role === 'Admin' ? 'Published' : 'Pending Approval',
      summary: cleanSummary,
      content: content.trim(),
      referenceUrl: referenceUrl.trim() || undefined,
      coverImageUrl: coverImageUrl.trim() || undefined,
      attachments: attachmentItems,
      authorName: session.userName,
      authorEmail: session.userEmail,
      authorTeam: session.functionalTeam,
      tags: [],
    });
    onClose();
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
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitleId}
        className="relative flex flex-col w-full h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[90dvh] sm:max-w-[720px] rounded-t-[1rem] sm:rounded-[1rem] bg-surface border border-line shadow-[0_24px_60px_-16px_rgba(15,23,42,0.28)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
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
                ? 'Update your article details'
                : 'Share knowledge with your colleagues'}
            </p>
          </div>

          <button
            type="button"
            onClick={requestClose}
            aria-label={isEditMode ? 'Close Edit article dialog' : 'Close Add article dialog'}
            className="min-w-[2.75rem] min-h-[2.75rem] -mr-2 -mt-1 inline-flex items-center justify-center rounded-[0.625rem] text-ink-muted hover:text-ink hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/25 transition-colors shrink-0 cursor-pointer"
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
                    Changes apply to this{' '}
                    <strong className="text-ink">
                      {editingArticle ? resolveArticleStatus(editingArticle) : 'Published'}
                    </strong>{' '}
                    article.
                  </>
                ) : session.role === 'Admin' ? (
                  <>
                    Published directly as <strong className="text-ink">Published</strong> in the
                    team feed. Articles stay separate from ideas and projects.
                  </>
                ) : (
                  <>
                    Saved as <strong className="text-ink">Pending Approval</strong>. Visible to
                    everyone after admin approval.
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
                <span className="font-body text-[0.75rem] sm:text-[0.8125rem] text-ink-muted tabular-nums">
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
                onChange={(e) => {
                  const value = e.target.value;
                  setTitle(value);
                  if (touched.title) {
                    setFieldErrors((prev) => ({
                      ...prev,
                      title: value.trim() ? undefined : 'Please enter an article title.',
                    }));
                  }
                }}
                onBlur={() => handleFieldBlur('title')}
                placeholder="e.g., Optimizing RAG Retrieval Latency"
                className={`w-full h-11 px-3.5 rounded-[0.625rem] border bg-surface text-ink placeholder:text-ink-subtle text-[0.9375rem] focus:outline-none focus:ring-2 ${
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

            {/* Topic and External link */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div className="flex flex-col gap-1.5">
                <label className="font-body text-[0.875rem] sm:text-[0.9375rem] font-medium sm:font-semibold text-ink">
                  Topic *
                </label>
                <select
                  required
                  aria-required="true"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value as ArticleTopic)}
                  className="w-full h-11 px-3 rounded-[0.625rem] border border-line bg-surface text-ink text-[0.9375rem] focus:border-brand focus:ring-2 focus:ring-brand/25 focus:outline-none"
                >
                  {ARTICLE_TOPICS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-body text-[0.875rem] sm:text-[0.9375rem] font-medium sm:font-semibold text-ink">
                  External link
                </label>
                <input
                  ref={linkInputRef}
                  type="url"
                  value={referenceUrl}
                  onChange={(e) => {
                    const value = e.target.value;
                    setReferenceUrl(value);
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
                  className={`w-full h-11 px-3.5 rounded-[0.625rem] border bg-surface text-ink placeholder:text-ink-subtle text-[0.9375rem] focus:outline-none focus:ring-2 ${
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
                <span className="font-body text-[0.75rem] sm:text-[0.8125rem] text-ink-muted tabular-nums">
                  {content.length} chars
                </span>
              </div>
              <textarea
                ref={bodyTextareaRef}
                required
                aria-required="true"
                rows={8}
                value={content}
                onChange={(e) => {
                  const value = e.target.value;
                  setContent(value);
                  if (touched.content) {
                    setFieldErrors((prev) => ({
                      ...prev,
                      content: value.trim() ? undefined : 'Please write the article content.',
                    }));
                  }
                }}
                onBlur={() => handleFieldBlur('content')}
                placeholder="Write your article, notes, or key takeaways..."
                className={`w-full min-h-[12rem] px-3.5 py-2.5 rounded-[0.625rem] border bg-surface text-ink placeholder:text-ink-subtle text-[0.9375rem] focus:outline-none focus:ring-2 resize-none overflow-hidden ${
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
                <span className="font-body text-[0.75rem] sm:text-[0.8125rem] text-ink-muted tabular-nums">
                  {summary.length}/{EXCERPT_MAX_LENGTH}
                </span>
              </div>
              <input
                ref={summaryInputRef}
                type="text"
                maxLength={EXCERPT_MAX_LENGTH}
                value={summary}
                onChange={(e) => {
                  const value = e.target.value;
                  setSummary(value);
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
                className={`w-full h-11 px-3.5 rounded-[0.625rem] border bg-surface text-ink placeholder:text-ink-subtle text-[0.9375rem] focus:outline-none focus:ring-2 ${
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
                  onChange={(e) => {
                    const value = e.target.value;
                    setCoverImageUrl(value);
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
                  className={`w-full h-11 px-3.5 rounded-[0.625rem] border bg-surface text-ink placeholder:text-ink-subtle text-[0.9375rem] focus:outline-none focus:ring-2 ${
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

            {/* Optional Attachments (Create mode) */}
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
                  accept={ACCEPTED_MIME_STRING}
                  disabled={remainingSlots === 0}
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
                          <button
                            type="button"
                            onClick={() => {
                              setFiles((prev) => prev.filter((_, i) => i !== idx));
                              setFieldErrors((prev) => ({ ...prev, files: undefined }));
                            }}
                            title="Remove file"
                            aria-label={`Remove ${file.name}`}
                            className="!min-h-0 !min-w-0 w-8 h-8 inline-flex items-center justify-center rounded-[0.5rem] border border-breached-border bg-breached-bg text-breached-ink hover:brightness-95 transition-[filter] cursor-pointer shrink-0"
                          >
                            <span aria-hidden="true" className="material-symbols-outlined text-[1.0625rem]">
                              close
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {remainingSlots > 0 && (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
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
          </div>

          {/* Sticky Footer */}
          <div className="shrink-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3 px-5 py-3.5 sm:px-6 sm:py-4 border-t border-line bg-surface">
            <button
              type="button"
              onClick={requestClose}
              className="min-h-[2.75rem] px-4 py-2 rounded-[0.75rem] border border-line bg-surface hover:bg-surface-hover text-ink text-[0.9375rem] font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="min-h-[2.75rem] px-5 py-2 rounded-[0.75rem] bg-brand hover:bg-brand-hover text-brand-on text-[0.9375rem] font-semibold transition-colors disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
            >
              {isEditMode
                ? 'Save changes'
                : session.role === 'Admin'
                  ? 'Add Article'
                  : 'Submit for approval'}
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
                  onClick={() => {
                    setConfirmDiscardOpen(false);
                    onClose();
                  }}
                  className="min-h-[2.75rem] px-4 py-2 rounded-[0.625rem] bg-danger-solid hover:bg-danger-solid-hover text-danger-on text-[0.9375rem] font-semibold cursor-pointer"
                >
                  Discard
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function ArticlesView({
  articles,
  projects,
  session,
  resetSignal = 0,
  onShareIdea,
  onCreateArticle,
  onUpdateArticle,
  onReviewArticle,
  onDeleteArticle,
  onToggleLike,
  onAddComment,
  onEditComment,
  onDeleteComment,
  onOpenProject,
  onNotify,
}: ArticlesViewProps) {
  const deleteDialogTitleId = useId();
  const discardDialogTitleId = useId();
  const rejectDialogTitleId = useId();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const commentsSectionRef = useRef<HTMLElement | null>(null);
  const commentMenuRef = useRef<HTMLDivElement | null>(null);
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [viewTab, setViewTab] = useState<ArticleTab>('published');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTopic, setSelectedTopic] = useState<ArticleTopic | ''>('');
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);
  const [scrollToCommentsOnOpen, setScrollToCommentsOnOpen] = useState(false);

  const [composerOpen, setComposerOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<ArticleItem | null>(null);

  const [confirmDeleteArticle, setConfirmDeleteArticle] = useState<ArticleItem | null>(null);
  const [rejectModalArticle, setRejectModalArticle] = useState<ArticleItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [copiedArticleId, setCopiedArticleId] = useState<string | null>(null);
  const [jumpingLikes, setJumpingLikes] = useState<Record<string, boolean>>({});
  const [brokenCovers, setBrokenCovers] = useState<Record<string, boolean>>({});

  // Comments state
  const [commentBody, setCommentBody] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentBody, setEditingCommentBody] = useState('');
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const [openCommentMenuId, setOpenCommentMenuId] = useState<string | null>(null);
  const [pendingDiscardAction, setPendingDiscardAction] = useState<
    | { kind: 'back' }
    | { kind: 'cancel-edit' }
    | { kind: 'start-edit'; comment: ArticleCommentItem }
    | null
  >(null);

  useEffect(() => {
    if (!resetSignal) return;
    setViewTab('published');
    setSearchQuery('');
    setSelectedTopic('');
    setSelectedArticleId(null);
    setScrollToCommentsOnOpen(false);
    setComposerOpen(false);
    setEditingArticle(null);
    setConfirmDeleteArticle(null);
    setRejectModalArticle(null);
    setRejectReason('');
    setCopiedArticleId(null);
    setCommentBody('');
    setEditingCommentId(null);
    setEditingCommentBody('');
    setDeletingCommentId(null);
    setOpenCommentMenuId(null);
    setPendingDiscardAction(null);
  }, [resetSignal]);

  const sessionEmailLower = session.userEmail.trim().toLowerCase();
  const visibleArticles = articles.filter((a) => !a.isArchived);

  const publishedArticles = visibleArticles.filter(
    (a) => resolveArticleStatus(a) === 'Published',
  );
  const mySubmissionArticles = visibleArticles.filter((a) => {
    const isMine = a.authorEmail.trim().toLowerCase() === sessionEmailLower;
    if (session.role === 'Admin') {
      return isMine || resolveArticleStatus(a) === 'Pending Approval';
    }
    return isMine;
  });

  useEffect(() => {
    if (selectedArticleId && !visibleArticles.some((a) => a.id === selectedArticleId)) {
      setSelectedArticleId(null);
    }
  }, [selectedArticleId, visibleArticles]);

  const activeDetail = selectedArticleId
    ? visibleArticles.find((a) => a.id === selectedArticleId) ?? null
    : null;
  const activeDetailStatus = activeDetail ? resolveArticleStatus(activeDetail) : undefined;
  const activeComments: ArticleCommentItem[] = Array.isArray(activeDetail?.comments)
    ? activeDetail.comments
    : [];

  // Scroll to comments when opened from the card comment button
  useEffect(() => {
    if (!selectedArticleId || !scrollToCommentsOnOpen || activeDetailStatus !== 'Published') return;
    const timer = window.setTimeout(() => {
      commentsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setScrollToCommentsOnOpen(false);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [selectedArticleId, scrollToCommentsOnOpen, activeDetailStatus]);

  // Escape closes delete / discard / reject dialogs
  useEffect(() => {
    if (!confirmDeleteArticle && !pendingDiscardAction && !rejectModalArticle) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (pendingDiscardAction) {
          setPendingDiscardAction(null);
        } else if (rejectModalArticle) {
          setRejectModalArticle(null);
          setRejectReason('');
        } else {
          setConfirmDeleteArticle(null);
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [confirmDeleteArticle, pendingDiscardAction, rejectModalArticle]);

  // Close mobile comment menu on outside tap / Escape
  useEffect(() => {
    if (!openCommentMenuId) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (commentMenuRef.current && !commentMenuRef.current.contains(event.target as Node)) {
        setOpenCommentMenuId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenCommentMenuId(null);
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

  // Auto-grow mobile comment composer (< md)
  useEffect(() => {
    const syncTextareaHeight = () => {
      const el = composerTextareaRef.current;
      if (!el) return;
      if (window.innerWidth >= 768) {
        el.style.height = '';
        return;
      }
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
    };
    syncTextareaHeight();
    window.addEventListener('resize', syncTextareaHeight);
    return () => window.removeEventListener('resize', syncTextareaHeight);
  }, [commentBody, selectedArticleId]);

  const editingOriginalComment = editingCommentId
    ? activeComments.find((item) => item.id === editingCommentId) ?? null
    : null;
  const isEditingCommentDirty = Boolean(
    editingCommentId &&
      editingOriginalComment &&
      editingCommentBody !== editingOriginalComment.body,
  );
  const hasUnsavedCommentChanges =
    Boolean(selectedArticleId) && (Boolean(commentBody.trim()) || isEditingCommentDirty);

  useEffect(() => {
    if (!hasUnsavedCommentChanges) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedCommentChanges]);

  const resetCommentState = useCallback(() => {
    setCommentBody('');
    setEditingCommentId(null);
    setEditingCommentBody('');
    setDeletingCommentId(null);
    setOpenCommentMenuId(null);
    setPendingDiscardAction(null);
  }, []);

  const performBackToArticles = useCallback(() => {
    setSelectedArticleId(null);
    setScrollToCommentsOnOpen(false);
    setCopiedArticleId(null);
    resetCommentState();
  }, [resetCommentState]);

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
    }
  };

  const handleOpenCreateModal = () => {
    setEditingArticle(null);
    setComposerOpen(true);
  };

  const handleOpenEditModal = (article: ArticleItem) => {
    setEditingArticle(article);
    setComposerOpen(true);
  };

  const handleTriggerLike = (articleId: string) => {
    const liked = onToggleLike(articleId);
    if (liked) {
      setJumpingLikes((prev) => ({ ...prev, [articleId]: false }));
      window.requestAnimationFrame(() => {
        setJumpingLikes((prev) => ({ ...prev, [articleId]: true }));
      });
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

  const handleConfirmDeleteArticle = () => {
    if (!confirmDeleteArticle) return;
    const targetId = confirmDeleteArticle.id;
    setConfirmDeleteArticle(null);
    if (selectedArticleId === targetId) {
      performBackToArticles();
    }
    onDeleteArticle(targetId);
  };

  const handlePostComment = (e: FormEvent, articleId: string) => {
    e.preventDefault();
    const trimmed = commentBody.trim();
    if (!trimmed) return;
    onAddComment(articleId, trimmed);
    setCommentBody('');
  };

  const handleStartEditComment = (comment: ArticleCommentItem) => {
    if (editingCommentId && editingCommentId !== comment.id && isEditingCommentDirty) {
      setOpenCommentMenuId(null);
      setPendingDiscardAction({ kind: 'start-edit', comment });
      return;
    }
    setDeletingCommentId(null);
    setOpenCommentMenuId(null);
    setEditingCommentId(comment.id);
    setEditingCommentBody(comment.body);
  };

  const handleSaveEditComment = (e: FormEvent, articleId: string, commentId: string) => {
    e.preventDefault();
    const trimmed = editingCommentBody.trim();
    if (!trimmed) return;
    onEditComment(articleId, commentId, trimmed);
    setEditingCommentId(null);
    setEditingCommentBody('');
  };

  const handleConfirmDeleteComment = (articleId: string, commentId: string) => {
    onDeleteComment(articleId, commentId);
    setDeletingCommentId(null);
  };

  const renderDeleteArticleModal = () =>
    confirmDeleteArticle ? (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[rgba(15,23,42,0.52)] backdrop-blur-[1px]"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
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
              onClick={() => setConfirmDeleteArticle(null)}
              className="min-h-[2.75rem] px-4 py-2 rounded-[0.75rem] border border-line bg-surface text-ink text-[0.9375rem] font-semibold hover:bg-surface-hover cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDeleteArticle}
              className="min-h-[2.75rem] px-4 py-2 rounded-[0.75rem] bg-danger-solid hover:bg-danger-solid-hover text-danger-on text-[0.9375rem] font-semibold cursor-pointer"
            >
              Delete article
            </button>
          </div>
        </div>
      </div>
    ) : null;

  const renderRejectModal = () =>
    rejectModalArticle ? (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[rgba(15,23,42,0.52)] backdrop-blur-[1px]"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            setRejectModalArticle(null);
            setRejectReason('');
          }
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={rejectDialogTitleId}
          className="w-full max-w-[26rem] rounded-[1rem] bg-surface border border-line shadow-[0_20px_50px_-12px_rgba(15,23,42,0.35)] p-5 flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1">
            <h3
              id={rejectDialogTitleId}
              className="font-display text-[1.125rem] font-bold text-ink"
            >
              Reject article submission
            </h3>
            <p className="font-body text-[0.875rem] text-ink-muted break-words">
              Provide feedback for &ldquo;{rejectModalArticle.title}&rdquo;.
            </p>
          </div>
          <textarea
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Reason for rejection (shown on the author's card)..."
            className="w-full px-3 py-2 rounded-[0.625rem] border border-line bg-surface text-ink text-[0.9375rem] placeholder:text-ink-subtle focus:border-brand focus:outline-none"
          />
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => {
                setRejectModalArticle(null);
                setRejectReason('');
              }}
              className="min-h-[2.75rem] px-4 py-2 rounded-[0.75rem] border border-line bg-surface text-ink text-[0.9375rem] font-semibold hover:bg-surface-hover cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onReviewArticle(rejectModalArticle.id, 'Rejected', rejectReason);
                setRejectModalArticle(null);
                setRejectReason('');
              }}
              className="min-h-[2.75rem] px-4 py-2 rounded-[0.75rem] bg-danger-solid hover:bg-danger-solid-hover text-danger-on text-[0.9375rem] font-semibold cursor-pointer"
            >
              Reject article
            </button>
          </div>
        </div>
      </div>
    ) : null;

  const renderComposerModal = () => (
    <ArticleComposerModal
      open={composerOpen}
      session={session}
      editingArticle={editingArticle}
      onClose={() => {
        setComposerOpen(false);
        setEditingArticle(null);
      }}
      onSaveCreate={(payload) => {
        const created = onCreateArticle(payload);
        if (resolveArticleStatus(created) === 'Pending Approval') {
          setViewTab('mine');
          setSelectedTopic('');
          setSelectedArticleId(null);
        } else {
          setViewTab('published');
          setSelectedArticleId(null);
        }
        return created;
      }}
      onSaveEdit={onUpdateArticle}
    />
  );

  // Dedicated Article Detail View (1:1 replica of User Dashboard)
  if (activeDetail) {
    const status = resolveArticleStatus(activeDetail);
    const topic = resolveArticleTopic(activeDetail);
    const isPublished = status === 'Published';
    const likedByList = Array.isArray(activeDetail.likedBy) ? activeDetail.likedBy : [];
    const likedByMe = likedByList.includes(sessionEmailLower);
    const likesCount = likedByList.length;
    const isOwner = activeDetail.authorEmail.trim().toLowerCase() === sessionEmailLower;
    const canModifyArticle =
      session.role === 'Admin' ||
      (isOwner && (status === 'Pending Approval' || status === 'Rejected'));
    const canModeratePending =
      session.role === 'Admin' && status === 'Pending Approval';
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
    const readMinutes = estimateReadMinutes(activeDetail.content, activeDetail.summary);
    const attachments = Array.isArray(activeDetail.attachments) ? activeDetail.attachments : [];
    const linkedProject = activeDetail.projectId
      ? projects.find((p) => p.id === activeDetail.projectId)
      : undefined;

    return (
      <div className="w-full max-w-[1280px] mx-auto flex flex-col gap-3 md:gap-6 min-w-0">
        {/* Mobile Action Row (< md): single compact row */}
        <div className="flex md:hidden items-center justify-between gap-2 min-w-0">
          <button
            type="button"
            onClick={handleRequestBackToArticles}
            className="min-h-[2.75rem] px-3 rounded-[0.75rem] border border-line bg-surface text-ink shadow-[var(--token-shadow-card)] inline-flex items-center gap-1.5 text-[0.875rem] font-semibold hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand shrink-0 cursor-pointer"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem] text-ink-muted">
              arrow_back
            </span>
            <span>Articles</span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            {canModeratePending && (
              <>
                <button
                  type="button"
                  aria-label="Approve and publish"
                  title="Approve & Publish"
                  onClick={() => onReviewArticle(activeDetail.id, 'Published')}
                  className="w-11 h-11 inline-flex items-center justify-center rounded-[0.75rem] border border-done-border bg-done-bg text-done-ink shadow-[var(--token-shadow-card)] hover:brightness-95 shrink-0 cursor-pointer"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[1.1875rem]">
                    check
                  </span>
                </button>
                <button
                  type="button"
                  aria-label="Reject submission"
                  title="Reject"
                  onClick={() => {
                    setRejectReason('');
                    setRejectModalArticle(activeDetail);
                  }}
                  className="w-11 h-11 inline-flex items-center justify-center rounded-[0.75rem] border border-breached-border bg-breached-bg text-breached-ink shadow-[var(--token-shadow-card)] hover:brightness-95 shrink-0 cursor-pointer"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[1.1875rem]">
                    close
                  </span>
                </button>
              </>
            )}
            {canModifyArticle && (
              <>
                <button
                  type="button"
                  aria-label="Edit article"
                  title="Edit article"
                  onClick={() => handleOpenEditModal(activeDetail)}
                  className="w-11 h-11 inline-flex items-center justify-center rounded-[0.75rem] border border-line bg-surface text-ink-muted shadow-[var(--token-shadow-card)] hover:bg-surface-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand shrink-0 cursor-pointer"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[1.1875rem]">
                    edit
                  </span>
                </button>
                <button
                  type="button"
                  aria-label="Delete article"
                  title="Delete article"
                  onClick={() => setConfirmDeleteArticle(activeDetail)}
                  className="w-11 h-11 inline-flex items-center justify-center rounded-[0.75rem] border border-breached-border bg-breached-bg text-breached-ink shadow-[var(--token-shadow-card)] hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-breached-ink/40 shrink-0 cursor-pointer"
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

        {/* Tablet & Desktop Action Row (md+) */}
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
            {canModeratePending && (
              <>
                <button
                  type="button"
                  onClick={() => onReviewArticle(activeDetail.id, 'Published')}
                  className="md:!min-h-[2.5rem] !min-w-0 h-10 px-3.5 rounded-[0.75rem] border border-done-border bg-done-bg text-done-ink inline-flex items-center gap-1.5 text-[0.875rem] font-semibold hover:brightness-95 transition-all cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[1rem]" aria-hidden="true">
                    check_circle
                  </span>
                  <span>Approve</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRejectReason('');
                    setRejectModalArticle(activeDetail);
                  }}
                  className="md:!min-h-[2.5rem] !min-w-0 h-10 px-3.5 rounded-[0.75rem] border border-breached-border bg-breached-bg text-breached-ink inline-flex items-center gap-1.5 text-[0.875rem] font-semibold hover:brightness-95 transition-all cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[1rem]" aria-hidden="true">
                    cancel
                  </span>
                  <span>Reject</span>
                </button>
              </>
            )}
            {canModifyArticle && (
              <>
                <button
                  type="button"
                  onClick={() => handleOpenEditModal(activeDetail)}
                  className="md:!min-h-[2.5rem] !min-w-0 h-10 px-3.5 rounded-[0.75rem] border border-line bg-surface text-ink shadow-[var(--token-shadow-card)] inline-flex items-center gap-1.5 text-[0.875rem] font-semibold hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[1rem]" aria-hidden="true">
                    edit
                  </span>
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteArticle(activeDetail)}
                  className="md:!min-h-[2.5rem] !min-w-0 h-10 px-3.5 rounded-[0.75rem] border border-breached-border bg-breached-bg text-breached-ink inline-flex items-center gap-1.5 text-[0.875rem] font-semibold hover:brightness-95 transition-all cursor-pointer"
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
              {/* Mobile chips (< md) */}
              <div className="flex md:hidden items-center gap-1.5 flex-wrap min-w-0">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-[0.375rem] text-[0.75rem] font-semibold ${getArticleStatusTextClass(
                    status,
                  )}`}
                >
                  {status}
                </span>
                <span
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[0.75rem] font-semibold border whitespace-nowrap"
                  style={getTopicBadgeStyle(topic)}
                >
                  {topic}
                </span>
              </div>

              {/* Desktop inline meta line (md+) */}
              <div className="hidden md:flex items-center gap-2 text-[0.8125rem] text-ink-muted flex-wrap min-w-0">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-[0.375rem] text-[0.75rem] font-semibold ${getArticleStatusTextClass(
                    status,
                  )}`}
                >
                  {status}
                </span>
                <span
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[0.75rem] font-semibold border whitespace-nowrap"
                  style={getTopicBadgeStyle(topic)}
                >
                  {topic}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  By <span className="font-medium text-ink">{activeDetail.authorName}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{activeDetail.publishedAt}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{readMinutes} min read</span>
              </div>

              <h1 className="font-display text-[1.25rem] md:text-[clamp(1.375rem,2vw+0.7rem,1.875rem)] leading-[1.22] md:leading-[1.2] font-extrabold text-ink break-words">
                {activeDetail.title}
              </h1>

              {/* Mobile muted author/date/read-time row (< md) */}
              <div className="flex md:hidden items-center gap-x-2.5 gap-y-1 flex-wrap text-[0.8125rem] text-ink-muted min-w-0">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <AuthorAvatar name={activeDetail.authorName} />
                  <span className="font-medium text-ink truncate">
                    {activeDetail.authorName}
                  </span>
                </span>
                <span className="tabular-nums">{activeDetail.publishedAt}</span>
                <span className="tabular-nums">{readMinutes} min read</span>
              </div>

              {activeDetail.summary && (
                <p className="font-body text-[0.9375rem] md:text-body-md text-ink-muted leading-[1.55] break-words">
                  {activeDetail.summary}
                </p>
              )}
            </div>

            {status === 'Pending Approval' && (
              <div className="rounded-[0.75rem] bg-surface-subtle border border-track-border p-4 text-[0.875rem] text-ink">
                <strong className="text-track-ink">Pending Approval:</strong> Only visible to the
                author and administrators right now. It will appear in Published after approval.
              </div>
            )}

            {status === 'Rejected' && (
              <div className="rounded-[0.75rem] bg-breached-bg border border-breached-border p-4 flex flex-col gap-1">
                <span className="text-[0.875rem] font-bold text-breached-ink">
                  Rejected by admin
                </span>
                <p className="font-body text-[0.875rem] text-ink break-words">
                  {activeDetail.adminReason || 'No reason provided.'}
                </p>
              </div>
            )}

            {activeDetail.content && (
              <div className="font-body text-[0.9375rem] md:text-body-md text-ink leading-[1.65] md:leading-[1.75] whitespace-pre-line break-words max-w-3xl">
                {activeDetail.content}
              </div>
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

            {linkedProject && (
              <div className="rounded-[0.75rem] bg-surface-subtle border border-line p-3 md:p-4 flex items-center justify-between gap-3 flex-wrap min-w-0">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-[0.8125rem] font-semibold text-ink-muted">
                    Related Project
                  </span>
                  <span className="text-[0.9375rem] font-semibold text-ink truncate max-w-full">
                    {linkedProject.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenProject(linkedProject.id)}
                  className="min-h-[2.75rem] !min-w-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[0.625rem] bg-surface border border-line text-[0.875rem] font-semibold text-brand-ink hover:border-brand transition-colors shrink-0 cursor-pointer"
                >
                  <span>Open project</span>
                  <span className="material-symbols-outlined text-[1rem]" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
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
                    onClick={() => handleTriggerLike(activeDetail.id)}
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
                      {likedByMe ? 'Liked' : 'Like'} ({likesCount})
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

        {/* Attachments Section */}
        {attachments.length > 0 && (
          <section className="rounded-[0.875rem] md:rounded-[1rem] bg-surface border border-line shadow-[var(--token-shadow-card)] p-3.5 md:p-5 flex flex-col gap-3 min-w-0">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="w-8 h-8 rounded-[0.5rem] inline-flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--tone-teal) 15%, transparent)',
                  color: 'var(--tone-teal)',
                }}
              >
                <span className="material-symbols-outlined text-[1.125rem]">attach_file</span>
              </span>
              <h2 className="font-headline text-[1rem] font-bold text-ink">
                Attachments ({attachments.length})
              </h2>
            </div>

            <ul className="flex flex-col gap-2">
              {attachments.map((att) => {
                const meta = getFileIcon(att.name, att.type);
                return (
                  <li
                    key={att.id}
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
                        {att.name}
                      </span>
                      <span className="text-[0.75rem] text-ink-muted tabular-nums">
                        {formatBytes(att.sizeBytes)} · Uploaded {att.uploadedAt}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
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
                  <h2 className="font-headline text-[1rem] font-bold text-ink">Comments</h2>
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-[0.75rem] font-semibold tabular-nums border"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--tone-blue) 12%, transparent)',
                      borderColor: 'color-mix(in srgb, var(--tone-blue) 28%, transparent)',
                      color: 'var(--tone-blue)',
                    }}
                  >
                    {activeComments.length}
                  </span>
                </div>
              </div>
            </div>

            {activeComments.length === 0 ? (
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
                <p className="text-[0.875rem] font-semibold text-ink">No comments yet</p>
                <p className="text-[0.8125rem] text-ink-muted">
                  Share thoughts, questions, or takeaways to start the conversation.
                </p>
              </div>
            ) : (
              <ul className="flex flex-col gap-3">
                {activeComments.map((entry) => {
                  const isCommentAuthor =
                    entry.authorEmail.trim().toLowerCase() === sessionEmailLower;
                  const canModifyComment = isCommentAuthor || session.role === 'Admin';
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
                        isCommentAuthor ? '' : 'bg-surface-subtle border-line'
                      }`}
                    >
                      <div className="flex items-center md:items-start justify-between gap-2 flex-nowrap md:flex-wrap min-w-0">
                        <div className="flex items-center gap-2 md:gap-2.5 min-w-0 flex-1">
                          <AuthorAvatar name={entry.authorName} />
                          <div className="flex items-center gap-x-1.5 gap-y-0.5 flex-nowrap md:flex-wrap overflow-hidden text-[0.8125rem] min-w-0">
                            <span className="font-semibold text-ink truncate md:overflow-visible md:whitespace-normal">
                              {entry.authorName}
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

                        {canModifyComment && !isEditingThis && !isConfirmingDelete && (
                          <>
                            {/* Mobile menu (< md) */}
                            <div
                              ref={openCommentMenuId === entry.id ? commentMenuRef : null}
                              className="relative md:hidden shrink-0"
                            >
                              <button
                                type="button"
                                aria-label="Comment actions"
                                aria-haspopup="menu"
                                aria-expanded={openCommentMenuId === entry.id}
                                onClick={() =>
                                  setOpenCommentMenuId((prev) =>
                                    prev === entry.id ? null : entry.id,
                                  )
                                }
                                className="w-11 h-11 -mr-1.5 inline-flex items-center justify-center rounded-[0.5rem] text-ink-muted hover:text-ink hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand cursor-pointer"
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
                                    onClick={() => handleStartEditComment(entry)}
                                    className="min-h-[2.75rem] w-full px-3 rounded-[0.5rem] inline-flex items-center gap-2 text-left text-[0.875rem] font-medium text-ink hover:bg-surface-hover cursor-pointer"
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
                                    onClick={() => {
                                      setOpenCommentMenuId(null);
                                      setEditingCommentId(null);
                                      setDeletingCommentId(entry.id);
                                    }}
                                    className="min-h-[2.75rem] w-full px-3 rounded-[0.5rem] inline-flex items-center gap-2 text-left text-[0.875rem] font-medium text-breached-ink hover:bg-breached-bg cursor-pointer"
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

                            {/* Desktop inline actions (md+) */}
                            <div className="hidden md:flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleStartEditComment(entry)}
                                title="Edit comment"
                                aria-label="Edit comment"
                                className="md:!min-h-0 md:!min-w-0 w-7 h-7 inline-flex items-center justify-center rounded-[0.4375rem] border border-line bg-surface text-ink-muted hover:text-[var(--tone-teal)] hover:border-[var(--tone-teal)] hover:bg-[color-mix(in_srgb,var(--tone-teal)_12%,transparent)] transition-colors cursor-pointer"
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
                                title="Delete comment"
                                aria-label="Delete comment"
                                className="md:!min-h-0 md:!min-w-0 w-7 h-7 inline-flex items-center justify-center rounded-[0.4375rem] border border-breached-border bg-breached-bg text-breached-ink hover:brightness-95 transition-[filter] cursor-pointer"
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
                              onClick={() => setDeletingCommentId(null)}
                              className="!h-11 !min-h-[2.75rem] md:!h-8 md:!min-h-[2rem] !min-w-0 px-3 rounded-[0.5rem] border border-line bg-surface text-ink text-[0.8125rem] font-semibold hover:bg-surface-hover cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleConfirmDeleteComment(activeDetail.id, entry.id)
                              }
                              className="!h-11 !min-h-[2.75rem] md:!h-8 md:!min-h-[2rem] !min-w-0 px-3 rounded-[0.5rem] bg-breached-bg border border-breached-border text-breached-ink text-[0.8125rem] font-semibold hover:brightness-95 cursor-pointer"
                            >
                              Delete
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
                          <label className="text-[0.8125rem] font-semibold text-ink">
                            Edit comment
                          </label>
                          <textarea
                            rows={3}
                            value={editingCommentBody}
                            onChange={(e) => setEditingCommentBody(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-[0.625rem] border border-line bg-surface text-ink text-[0.9375rem] focus:border-brand focus:outline-none"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={handleRequestCancelEditComment}
                              className="!h-11 !min-h-[2.75rem] md:!h-9 md:!min-h-[2.25rem] !min-w-0 px-3 rounded-[0.5rem] border border-line bg-surface text-ink text-[0.8125rem] font-semibold hover:bg-surface-hover cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={!editingCommentBody.trim()}
                              className="!h-11 !min-h-[2.75rem] md:!h-9 md:!min-h-[2.25rem] !min-w-0 px-4 rounded-[0.5rem] bg-brand hover:bg-brand-hover text-brand-on text-[0.8125rem] font-semibold disabled:opacity-50 cursor-pointer"
                            >
                              Save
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
              <div className="flex flex-col gap-1.5">
                <label className="font-body text-[0.875rem] sm:text-[0.9375rem] font-medium sm:font-semibold text-ink">
                  Add a comment
                </label>
                <textarea
                  ref={composerTextareaRef}
                  rows={1}
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Write your thoughts, questions, or takeaways on this article..."
                  className="w-full px-3.5 py-2.5 rounded-[0.625rem] border border-line bg-surface text-ink placeholder:text-ink-subtle text-[0.9375rem] focus:border-brand focus:ring-2 focus:ring-brand/25 focus:outline-none !min-h-[2.75rem] max-h-[10rem] overflow-y-auto resize-none md:!min-h-[7rem] md:max-h-none md:resize-y"
                />
              </div>

              <div className="flex items-center justify-end gap-3 flex-wrap">
                <button
                  type="submit"
                  disabled={!commentBody.trim()}
                  className="w-full md:w-auto !h-11 !min-h-[2.75rem] md:!h-10 md:!min-h-[2.5rem] !min-w-0 px-5 rounded-[0.625rem] inline-flex items-center justify-center gap-2 bg-brand hover:bg-brand-hover text-brand-on text-[0.9375rem] font-semibold shadow-[var(--token-shadow-card)] disabled:bg-surface-hover disabled:text-ink-muted disabled:shadow-none shrink-0 cursor-pointer transition-colors"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[1.0625rem]">
                    send
                  </span>
                  <span>Post comment</span>
                </button>
              </div>
            </form>
          </section>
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
                  className="min-h-[2.75rem] px-4 py-2 rounded-[0.75rem] border border-line bg-surface text-ink text-[0.9375rem] font-semibold hover:bg-surface-hover cursor-pointer"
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

        {renderComposerModal()}
        {renderDeleteArticleModal()}
        {renderRejectModal()}
      </div>
    );
  }

  // Filter logic for list view
  const tabSource = viewTab === 'mine' ? mySubmissionArticles : publishedArticles;
  const q = searchQuery.trim().toLowerCase();
  const filteredArticles = tabSource.filter((art) => {
    const topic = resolveArticleTopic(art);
    const matchesTopic = selectedTopic === '' || topic === selectedTopic;
    const matchesQuery =
      !q ||
      art.title.toLowerCase().includes(q) ||
      art.summary.toLowerCase().includes(q) ||
      art.content.toLowerCase().includes(q) ||
      art.authorName.toLowerCase().includes(q) ||
      art.authorEmail.toLowerCase().includes(q);
    return matchesTopic && matchesQuery;
  });

  const articleTabs: readonly FilterTabItem[] = [
    {
      key: 'published',
      label: 'Published',
      icon: 'public',
      count: publishedArticles.length,
      accentColor: 'var(--tone-teal)',
    },
    {
      key: 'mine',
      label: 'My submissions',
      icon: 'edit_note',
      count: mySubmissionArticles.length,
      accentColor: 'var(--tone-violet)',
    },
  ];

  const hasActiveFilters = Boolean(searchQuery.trim()) || Boolean(selectedTopic);

  return (
    <div className="w-full max-w-[1280px] mx-auto flex flex-col gap-4 sm:gap-6 min-w-0">
      {/* PageHeader — 1:1 replica of User Dashboard PageHeader */}
      <section className="page-header-panel relative overflow-hidden rounded-[1.125rem] sm:rounded-[1.25rem] border border-line shadow-[var(--token-shadow-card)] p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5 sm:gap-4 min-w-0">
        <div
          aria-hidden="true"
          className="page-header-dots hidden sm:block pointer-events-none absolute inset-y-0 right-0 w-[32%] max-w-[20rem]"
        />

        <div className="relative z-10 flex items-start sm:items-center gap-3 sm:gap-4 min-w-0 max-w-2xl">
          <span
            aria-hidden="true"
            className="page-header-icon-tile w-11 h-11 sm:w-12 sm:h-12 rounded-[0.875rem] inline-flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[1.375rem] sm:text-[1.5rem]">
              article
            </span>
          </span>

          <div className="flex flex-col gap-0.5 sm:gap-1 min-w-0">
            <h1 className="font-display text-[1.375rem] sm:text-[1.75rem] leading-[1.2] font-extrabold tracking-[-0.02em] text-ink text-balance">
              Articles
            </h1>
            <p className="font-body text-[0.84375rem] sm:text-[0.9375rem] leading-[1.4] sm:leading-[1.45] text-ink-muted text-pretty">
              Read published team articles and share notes or links. Articles stay separate from
              ideas and never become projects.
            </p>
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-2 sm:flex sm:flex-row sm:items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onShareIdea}
            className="!h-11 !min-h-[2.75rem] !min-w-0 px-3 sm:px-4 rounded-[0.75rem] text-[0.875rem] sm:text-[0.9375rem] whitespace-nowrap bg-surface text-ink border border-line shadow-[var(--token-shadow-card)] hover:bg-surface-hover hover:border-line-strong inline-flex items-center justify-center gap-2 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface cursor-pointer"
          >
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[1.0625rem] sm:text-[1.125rem] shrink-0 text-ink-muted"
            >
              add
            </span>
            <span className="truncate">Share Idea</span>
          </button>

          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="!h-11 !min-h-[2.75rem] !min-w-0 px-3 sm:px-4 rounded-[0.75rem] text-[0.875rem] sm:text-[0.9375rem] whitespace-nowrap bg-brand hover:bg-brand-hover text-brand-on font-semibold shadow-[var(--token-shadow-card)] inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface cursor-pointer"
          >
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[1.0625rem] sm:text-[1.125rem] shrink-0"
            >
              edit_square
            </span>
            <span className="truncate">Add Article</span>
          </button>
        </div>
      </section>

      {/* Toolbar: Segmented Tabs, Search, Topic Chips */}
      <section className="flex flex-col gap-3 sm:gap-4 min-w-0">
        <ArticleFilterTabs
          tabs={articleTabs}
          activeKey={viewTab}
          onChange={(tab) => setViewTab(tab)}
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
            onClick={() => setSelectedTopic('')}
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
                onClick={() => setSelectedTopic(active ? '' : topic)}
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

      {/* Articles CardGrid (1 col mobile, 2 cols tablet, 3 cols desktop) */}
      {filteredArticles.length === 0 ? (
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
              : 'Be the first to share notes or links with your team.'}
          </p>

          <div className="mt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedTopic('');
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
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))] gap-3.5 sm:gap-6 min-w-0">
            {filteredArticles.map((article, idx) => {
              const topic = resolveArticleTopic(article);
              const status = resolveArticleStatus(article);
              const isPublished = status === 'Published';
              const showStatusBadge = viewTab === 'mine' || !isPublished;
              const statusStyle = getArticleStatusBadgeStyle(status);
              const topicAccent = getTopicAccentColor(topic);
              const likedByList = Array.isArray(article.likedBy) ? article.likedBy : [];
              const likedByMe = likedByList.includes(sessionEmailLower);
              const likesCount = likedByList.length;
              const commentCount = Array.isArray(article.comments) ? article.comments.length : 0;
              const staggerMs = Math.min(idx, 8) * 35;
              const validCover =
                article.coverImageUrl &&
                isValidHttpUrl(article.coverImageUrl) &&
                !brokenCovers[article.id]
                  ? article.coverImageUrl
                  : undefined;

              return (
                <div
                  key={article.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setSelectedArticleId(article.id);
                    setScrollToCommentsOnOpen(false);
                    setCopiedArticleId(null);
                    resetCommentState();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedArticleId(article.id);
                      setScrollToCommentsOnOpen(false);
                      setCopiedArticleId(null);
                      resetCommentState();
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
                          style={getTopicBadgeStyle(topic)}
                        >
                          {topic}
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
                            <span>{status}</span>
                          </span>
                        )}
                        <span className="text-[0.75rem] text-ink-muted tabular-nums">
                          {article.publishedAt}
                        </span>
                      </div>

                      <h2 className="font-headline text-[1.0625rem] leading-[1.35] font-bold text-ink line-clamp-2 break-words">
                        {article.title}
                      </h2>

                      <p className="font-body text-[0.875rem] leading-[1.55] text-ink-muted line-clamp-3 break-words">
                        {article.summary}
                      </p>

                      {status === 'Rejected' && article.adminReason && (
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
                        <AuthorAvatar name={article.authorName} />
                        <span className="truncate font-medium text-ink">
                          {article.authorName}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                        {isPublished && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleTriggerLike(article.id);
                            }}
                            aria-pressed={likedByMe}
                            aria-label={
                              likedByMe
                                ? `Unlike ${article.title} (${likesCount})`
                                : `Like ${article.title} (${likesCount})`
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
                            <span>{likesCount}</span>
                          </button>
                        )}

                        {isPublished && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedArticleId(article.id);
                              setScrollToCommentsOnOpen(true);
                              setCopiedArticleId(null);
                              resetCommentState();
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
            <p className="text-[0.8125rem] text-ink-muted">
              You have reached the end of the list.
            </p>
          </div>
        </>
      )}

      {renderComposerModal()}
      {renderDeleteArticleModal()}
      {renderRejectModal()}
    </div>
  );
}
