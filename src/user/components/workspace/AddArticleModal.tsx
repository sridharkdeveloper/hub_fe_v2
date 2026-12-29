import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import type { AuthUser } from '../../api/authApi';
import { ACCEPTED, MAX_FILES, validateFile } from '../../services/attachmentService';
import { workspaceService } from '../../services/workspaceService';
import type { ArticleItem, ArticleTopic } from '../../types/workspace';
import { Button } from '../ui/Button';
import { Input, Select, Textarea } from '../ui/FormControls';
import { AttachmentPreviewModal, type PreviewTarget } from './AttachmentPreviewModal';
import {
  classifyScreenError,
  formatBytes,
  handleSessionReauth,
  isValidHttpUrl,
} from './workspaceUtils';

interface AddArticleModalProps {
  open: boolean;
  user: AuthUser;
  topics: readonly ArticleTopic[];
  editingArticle?: ArticleItem | null;
  onClose: () => void;
  onSubmitted: (saved: ArticleItem, mode: 'create' | 'edit') => void;
}

const TITLE_MAX_LENGTH = 120;
const EXCERPT_MAX_LENGTH = 160;

interface FieldErrors {
  title?: string;
  topic?: string;
  referenceUrl?: string;
  coverImageUrl?: string;
  content?: string;
  summary?: string;
  files?: string;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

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

export function AddArticleModal({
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
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(null);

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

  // Sync form state whenever modal opens or target article changes
  useEffect(() => {
    if (!open) return;
    hydrateFromEditing(editingArticle);
  }, [open, editingArticle, hydrateFromEditing]);

  // Reset cover image preview failure when URL changes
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

  // Warn before unloading the page when the modal has unsaved changes
  useEffect(() => {
    if (!open || !isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [open, isDirty]);

  // Auto-grow body textarea with a minimum height of 8 rows
  useEffect(() => {
    if (!open) return;
    const el = bodyTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [content, open]);

  // Body scroll lock + save/restore focus to trigger element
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

  // Focus "Keep editing" when discard dialog opens
  useEffect(() => {
    if (confirmDiscardOpen) {
      const timer = window.setTimeout(() => {
        keepEditingBtnRef.current?.focus();
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [confirmDiscardOpen]);

  // Escape handling & focus trap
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

  const titleCounter = `${title.length}/${TITLE_MAX_LENGTH}`;
  const excerptCounter = `${summary.length}/${EXCERPT_MAX_LENGTH}`;
  const bodyCounter = `${content.length} chars`;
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
        className="relative flex flex-col w-full h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[90dvh] sm:max-w-[720px] rounded-t-[1rem] sm:rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[0_24px_60px_-16px_rgba(15,23,42,0.28)] overflow-hidden"
      >
        {/* Sticky Header */}
        <div className="shrink-0 flex items-start justify-between gap-4 px-5 py-4 sm:px-6 border-b border-[var(--border)] bg-[var(--surface)]">
          <div className="flex flex-col gap-0.5 min-w-0">
            <h2
              id={titleId}
              className="font-display text-[1.25rem] sm:text-[1.375rem] leading-[1.25] font-bold text-[var(--text)]"
            >
              {isEditMode ? 'Edit article' : 'Add article'}
            </h2>
            <p
              id={subtitleId}
              className="font-body text-[0.875rem] text-[var(--text-muted)] truncate"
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
            className="min-w-[2.75rem] min-h-[2.75rem] -mr-2 -mt-1 inline-flex items-center justify-center rounded-[0.625rem] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cyan-primary/25 transition-colors shrink-0 disabled:opacity-50"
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
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5 flex flex-col gap-4 sm:gap-5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            {/* Slim Info Banner */}
            <div className="rounded-[0.625rem] bg-[var(--surface-subtle)] border border-[var(--border)] px-3.5 py-2.5 flex items-center gap-2 text-[0.8125rem] sm:text-[0.875rem] text-[var(--text-muted)]">
              <span
                aria-hidden="true"
                className="material-symbols-outlined text-[1rem] text-cyan-link shrink-0"
              >
                info
              </span>
              <span>
                {isEditMode ? (
                  <>
                    Changes apply to this <strong className="text-[var(--text)]">{editingArticle?.status}</strong> article. Manage attachments on the article detail page.
                  </>
                ) : (
                  <>
                    Saved as <strong className="text-[var(--text)]">Pending Approval</strong>. Visible to everyone after admin approval.
                  </>
                )}
              </span>
            </div>

            {/* Title */}
            <Input
              ref={titleInputRef}
              label="Title *"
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
              error={fieldErrors.title}
              placeholder="e.g., Optimizing RAG Retrieval Latency"
              rightLabelAction={
                <span
                  className="font-body text-[0.75rem] sm:text-[0.8125rem] text-[var(--text-muted)] tabular-nums"
                  aria-live="polite"
                >
                  {titleCounter}
                </span>
              }
            />

            {/* Topic and Link */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <Select
                label="Topic *"
                required
                aria-required="true"
                value={topic}
                disabled={isSubmitting}
                error={fieldErrors.topic}
                onChange={(e) => {
                  setTopic(e.target.value as ArticleTopic);
                  setFieldErrors((prev) => ({ ...prev, topic: undefined }));
                  setSubmitError('');
                }}
              >
                {topics.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>

              <Input
                ref={linkInputRef}
                label="External link"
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
                error={fieldErrors.referenceUrl}
                placeholder="https://docs.example.com/article"
              />
            </div>

            {/* Content / Body (required) */}
            <Textarea
              ref={bodyTextareaRef}
              label="Content *"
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
              error={fieldErrors.content}
              placeholder="Write your article, notes, or key takeaways..."
              className="min-h-[12rem] resize-none overflow-hidden"
              rightLabelAction={
                <span
                  className="font-body text-[0.75rem] sm:text-[0.8125rem] text-[var(--text-muted)] tabular-nums"
                  aria-live="polite"
                >
                  {bodyCounter}
                </span>
              }
            />

            {/* Short excerpt (max 160 chars) */}
            <Input
              ref={summaryInputRef}
              label="Short excerpt"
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
              error={fieldErrors.summary}
              placeholder="Brief excerpt shown on the article card (optional)"
              rightLabelAction={
                <span
                  className="font-body text-[0.75rem] sm:text-[0.8125rem] text-[var(--text-muted)] tabular-nums"
                  aria-live="polite"
                >
                  {excerptCounter}
                </span>
              }
            />

            {/* Cover image URL */}
            <div className="flex flex-col gap-2 min-w-0">
              <Input
                ref={coverUrlInputRef}
                label="Cover image URL"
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
                error={fieldErrors.coverImageUrl}
                hint="Optional. Must start with http:// or https://"
                placeholder="https://images.example.com/cover.png"
              />

              {hasValidCoverPreview && (
                <div className="rounded-[0.75rem] border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5 flex items-center gap-3 min-w-0">
                  <img
                    src={trimmedCoverUrl}
                    alt="Cover preview"
                    onError={() => setCoverPreviewFailed(true)}
                    className="w-24 h-16 rounded-[0.5rem] object-cover border border-[var(--border)] shrink-0"
                  />
                  <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                    <span className="text-[0.8125rem] font-semibold text-[var(--text)]">
                      Cover image preview
                    </span>
                    <span className="text-[0.75rem] text-[var(--text-muted)] truncate">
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
                    className="font-body text-[0.875rem] sm:text-[0.9375rem] font-medium sm:font-semibold text-[var(--text)]"
                  >
                    Attachments (optional)
                  </label>
                  <span className="text-[0.75rem] text-[var(--text-muted)] tabular-nums">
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
                          className="rounded-[0.75rem] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2.5 flex items-center gap-3 min-w-0"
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
                            <span className="text-[0.875rem] font-medium text-[var(--text)] truncate">
                              {file.name}
                            </span>
                            <span className="text-[0.75rem] text-[var(--text-muted)] tabular-nums">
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
                              className="w-8 h-8 inline-flex items-center justify-center rounded-[0.5rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--tone-cyan)] hover:border-[var(--tone-cyan)] transition-colors cursor-pointer disabled:opacity-50"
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
                              className="w-8 h-8 inline-flex items-center justify-center rounded-[0.5rem] border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)] hover:brightness-95 transition-[filter] cursor-pointer disabled:opacity-50"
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
                    className={`rounded-[0.75rem] border-2 border-dashed px-4 py-4 flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cyan-primary/25 ${
                      isDragging
                        ? 'border-cyan-primary bg-cyan-primary/10'
                        : fieldErrors.files
                          ? 'border-[var(--danger-border)] bg-[var(--danger-bg)]'
                          : 'border-[var(--border)] bg-[var(--surface-subtle)] hover:border-cyan-primary/70'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="material-symbols-outlined text-[1.375rem] text-cyan-link"
                    >
                      upload_file
                    </span>
                    <span className="font-body text-[0.875rem] font-semibold text-[var(--text)]">
                      Drag files here or{' '}
                      <span className="text-cyan-link underline underline-offset-2">browse</span>
                    </span>
                    <span className="font-body text-[0.75rem] text-[var(--text-muted)]">
                      PDF, PNG, JPG, JPEG, TXT, CSV, DOCX, XLSX · max 10 MB each · {remainingSlots}{' '}
                      {remainingSlots === 1 ? 'slot' : 'slots'} left
                    </span>
                  </div>
                )}

                {fieldErrors.files && (
                  <span
                    role="alert"
                    className="font-body text-[0.8125rem] text-[var(--danger-text)] inline-flex items-center gap-1.5"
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
                className="rounded-[0.625rem] bg-[var(--danger-bg)] border border-[var(--danger-border)] px-3.5 py-3 flex flex-col gap-2"
              >
                <p className="font-body text-[0.875rem] text-[var(--danger-text)]">{submitError}</p>
                {needsReauth && (
                  <Button variant="outline" onClick={handleSessionReauth}>
                    Log in again
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* Sticky Footer */}
          <div className="shrink-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3 px-5 py-3.5 sm:px-6 sm:py-4 border-t border-[var(--border)] bg-[var(--surface)]">
            <Button
              variant="outline"
              onClick={requestClose}
              disabled={isSubmitting}
              className="min-h-[2.75rem]"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit} className="min-h-[2.75rem]">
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
            </Button>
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
              className="w-full max-w-[24rem] rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.35)] p-5 flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1">
                <h3
                  id={confirmTitleId}
                  className="font-display text-[1.125rem] font-bold text-[var(--text)]"
                >
                  Discard changes?
                </h3>
                <p className="font-body text-[0.875rem] text-[var(--text-muted)]">
                  Your unsaved changes will be lost.
                </p>
              </div>
              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
                <button
                  ref={keepEditingBtnRef}
                  type="button"
                  onClick={() => setConfirmDiscardOpen(false)}
                  className="min-h-[2.75rem] px-4 py-2 rounded-[0.625rem] border border-[var(--border)] bg-[var(--surface)] text-[0.9375rem] font-semibold text-[var(--text)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cyan-primary/20"
                >
                  Keep editing
                </button>
                <Button variant="danger" onClick={handleConfirmDiscard} className="min-h-[2.75rem]">
                  Discard
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      <AttachmentPreviewModal target={previewTarget} onClose={() => setPreviewTarget(null)} />
    </div>
  );
}
