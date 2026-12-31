import { useEffect, useRef, useState } from 'react';
import {
  downloadFile,
  fetchAttachmentBlob,
  listFiles,
  type AttachmentFile,
} from '../../user/services/attachmentService';
import {
  createIdeaChangeRequest,
  fetchAdminIdeaComments,
  fetchIdeaHistory,
  isAbortError as isAdminIdeasAbortError,
  postAdminIdeaComment,
  postChangeRequestMessage,
  resolveAdminIdea,
} from '../services/adminIdeasService';
import type {
  ChangeRequestStatus,
  IdeaChangeRequestHistory,
  IdeaItem,
  IdeaStatus,
} from '../types';
import {
  AdminAttachmentPreviewModal,
  formatAdminAttachmentDate,
  formatAdminAttachmentSize,
  getAdminAttachmentFileMeta,
  type AdminPreviewTarget,
} from './AdminAttachmentPreviewModal';
import { Avatar, StatusChip, type StatusTone } from './DesignPrimitives';
import { LikeButton } from './LikeButton';

interface IdeaDetailModalProps {
  idea: IdeaItem | null;
  isOpen: boolean;
  /** True when a child confirmation/reason/approve modal is open above this modal. */
  isBlockedByChildModal?: boolean;
  isLoadingDetails?: boolean;
  detailError?: string | null;
  onRetryDetails?: () => void;
  sessionEmailLower: string;
  sessionUserName?: string;
  canReview: boolean;
  canCreateIdea: boolean;
  onClose: () => void;
  onToggleLike?: (ideaId: string) => void;
  onRequestApprove: (idea: IdeaItem) => void;
  onRequestReason: (
    idea: IdeaItem,
    status: Extract<IdeaStatus, 'Changes Requested' | 'Rejected'>,
  ) => void;
  onResubmit: (ideaId: string) => void;
  onOpenProject: (projectId: string) => void;
  onArchive: (ideaId: string) => void;
  onUnarchive: (ideaId: string) => void;
  onIdeaStatusUpdated?: (
    ideaId: string,
    status: IdeaStatus,
    rawStage: string,
    reviewReason?: string,
  ) => void;
  onNotify?: (message: string, tone?: 'success' | 'error' | 'warning' | 'info') => void;
}

type SidePanelTab = 'attachments' | 'comments' | 'history';

const NOT_PROVIDED = 'Not provided';
const BULLET_LINE_RE = /^\s*(?:[-*•])\s+(.+)$/;
const ORDERED_LINE_RE = /^\s*\d+[.)]\s+(.+)$/;

function getSafeAttachmentUrl(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'blob:'
    ) {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function getStatusTone(status: IdeaStatus): StatusTone {
  if (status === 'Approved') return 'done';
  if (status === 'Changes Requested') return 'risk';
  if (status === 'Rejected') return 'breached';
  return 'track';
}

function getChangeRequestStatusTone(status: ChangeRequestStatus): StatusTone {
  if (status === 'RESOLVED') return 'done';
  if (status === 'CLOSED') return 'hold';
  return 'risk';
}

function formatHistoryTimestamp(raw?: string | null): string {
  const cleaned = raw?.trim() ?? '';
  if (!cleaned) return '';
  const parsed = Date.parse(cleaned);
  if (!Number.isFinite(parsed)) return cleaned;
  const date = new Date(parsed);
  try {
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return cleaned;
  }
}

type TextBlock =
  | { kind: 'paragraph'; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] };

/** Safely parses plain text into paragraphs, bullet lists, and numbered lists while keeping line breaks. */
function parseStructuredText(raw: string): TextBlock[] {
  const normalized = raw.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const blocks: TextBlock[] = [];
  let paraLines: string[] = [];
  let ulItems: string[] = [];
  let olItems: string[] = [];

  const flushParagraph = () => {
    if (paraLines.length === 0) return;
    const text = paraLines.join('\n').trim();
    if (text) blocks.push({ kind: 'paragraph', text });
    paraLines = [];
  };

  const flushUl = () => {
    if (ulItems.length === 0) return;
    blocks.push({ kind: 'ul', items: ulItems });
    ulItems = [];
  };

  const flushOl = () => {
    if (olItems.length === 0) return;
    blocks.push({ kind: 'ol', items: olItems });
    olItems = [];
  };

  for (const line of lines) {
    if (line.trim() === '') {
      flushParagraph();
      flushUl();
      flushOl();
      continue;
    }

    const bulletMatch = line.match(BULLET_LINE_RE);
    if (bulletMatch) {
      flushParagraph();
      flushOl();
      ulItems.push(bulletMatch[1]);
      continue;
    }

    const orderedMatch = line.match(ORDERED_LINE_RE);
    if (orderedMatch) {
      flushParagraph();
      flushUl();
      olItems.push(orderedMatch[1]);
      continue;
    }

    flushUl();
    flushOl();
    paraLines.push(line);
  }

  flushParagraph();
  flushUl();
  flushOl();
  return blocks;
}

function FormattedBodyText({ value }: { value?: string | null }) {
  const cleaned = value?.trim() ?? '';
  if (!cleaned) {
    return (
      <p className="font-body text-[15px] sm:text-[16px] leading-[1.6] text-ink-subtle italic">
        {NOT_PROVIDED}
      </p>
    );
  }

  const blocks = parseStructuredText(cleaned);
  return (
    <div className="space-y-2.5 font-body text-[15px] sm:text-[16px] leading-[1.6] text-ink break-words">
      {blocks.map((block, idx) => {
        if (block.kind === 'ul') {
          return (
            <ul key={idx} className="list-disc pl-5 space-y-1.5">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="whitespace-pre-wrap">
                  {item}
                </li>
              ))}
            </ul>
          );
        }
        if (block.kind === 'ol') {
          return (
            <ol key={idx} className="list-decimal pl-5 space-y-1.5">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="whitespace-pre-wrap">
                  {item}
                </li>
              ))}
            </ol>
          );
        }
        return (
          <p key={idx} className="whitespace-pre-wrap">
            {block.text}
          </p>
        );
      })}
    </div>
  );
}

function DetailSection({
  heading,
  value,
  accentColor,
  icon,
  isFirst = false,
}: {
  heading: string;
  value?: string | null;
  accentColor: string;
  icon: string;
  isFirst?: boolean;
}) {
  return (
    <section className={isFirst ? 'pb-4' : 'py-4 border-t border-line'}>
      <h4
        className="font-label text-label-md font-semibold uppercase tracking-wide mb-2 inline-flex items-center gap-1.5"
        style={{ color: accentColor }}
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          {icon}
        </span>
        <span>{heading}</span>
      </h4>
      <FormattedBodyText value={value} />
    </section>
  );
}

export function IdeaDetailModal({
  idea,
  isOpen,
  isBlockedByChildModal = false,
  isLoadingDetails = false,
  detailError = null,
  onRetryDetails,
  sessionEmailLower,
  sessionUserName = 'Admin',
  canReview,
  canCreateIdea,
  onClose,
  onToggleLike,
  onRequestApprove,
  onRequestReason,
  onResubmit,
  onOpenProject,
  onArchive,
  onUnarchive,
  onIdeaStatusUpdated,
  onNotify,
}: IdeaDetailModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [activeTab, setActiveTab] = useState<SidePanelTab>('attachments');
  const [isExpanded, setIsExpanded] = useState(false);
  const [apiAttachments, setApiAttachments] = useState<AttachmentFile[]>([]);
  const [attachmentsStatus, setAttachmentsStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle');
  const [attachmentsError, setAttachmentsError] = useState<string | null>(null);
  const [attachmentsRetryToken, setAttachmentsRetryToken] = useState(0);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<AdminPreviewTarget | null>(null);

  const [apiComments, setApiComments] = useState<NonNullable<IdeaItem['comments']>>([]);
  const [commentsStatus, setCommentsStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle');
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [commentsRetryToken, setCommentsRetryToken] = useState(0);
  const [commentDraft, setCommentDraft] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [postCommentError, setPostCommentError] = useState<string | null>(null);
  const postingCommentRef = useRef(false);
  const commentsEndRef = useRef<HTMLDivElement>(null);

  const [historyData, setHistoryData] = useState<IdeaChangeRequestHistory | null>(null);
  const [historyStatus, setHistoryStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle');
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyRetryToken, setHistoryRetryToken] = useState(0);
  const [messageDraft, setMessageDraft] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [sendMessageError, setSendMessageError] = useState<string | null>(null);
  const sendingMessageRef = useRef(false);
  const messageTextareaRef = useRef<HTMLTextAreaElement>(null);
  const historyEndRef = useRef<HTMLDivElement>(null);
  const historyAbortRef = useRef<AbortController | null>(null);

  const [requestChangesOpen, setRequestChangesOpen] = useState(false);
  const [requestChangesMessage, setRequestChangesMessage] = useState('');
  const [requestChangesSubmitting, setRequestChangesSubmitting] = useState(false);
  const [requestChangesError, setRequestChangesError] = useState<string | null>(null);
  const requestChangesSubmittingRef = useRef(false);
  const requestChangesInputRef = useRef<HTMLTextAreaElement>(null);

  const [resolveConfirmOpen, setResolveConfirmOpen] = useState(false);
  const [resolveSubmitting, setResolveSubmitting] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const resolveSubmittingRef = useRef(false);
  const resolveCancelBtnRef = useRef<HTMLButtonElement>(null);

  const isApiIdea = Boolean(idea && idea.rawStage !== undefined);
  const activeIdeaId = idea?.id ?? null;

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab('attachments');
    setIsExpanded(false);
    setPreviewTarget(null);
    setDownloadError(null);
    setDownloadingKey(null);
    setCommentDraft('');
    setPostCommentError(null);
    setPostingComment(false);
    postingCommentRef.current = false;
    setMessageDraft('');
    setSendMessageError(null);
    setSendingMessage(false);
    sendingMessageRef.current = false;
    setRequestChangesOpen(false);
    setRequestChangesMessage('');
    setRequestChangesError(null);
    setRequestChangesSubmitting(false);
    requestChangesSubmittingRef.current = false;
    setResolveConfirmOpen(false);
    setResolveError(null);
    setResolveSubmitting(false);
    resolveSubmittingRef.current = false;
  }, [isOpen, activeIdeaId]);

  const loadHistory = (ideaId: string, options?: { silent?: boolean; scrollToBottom?: boolean }) => {
    historyAbortRef.current?.abort();
    const controller = new AbortController();
    historyAbortRef.current = controller;

    if (!options?.silent) {
      setHistoryStatus('loading');
      setHistoryError(null);
    }

    fetchIdeaHistory(ideaId, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        setHistoryData(res);
        setHistoryStatus('loaded');
        setHistoryError(null);
        if (options?.scrollToBottom) {
          window.requestAnimationFrame(() => {
            historyEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
          });
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || isAdminIdeasAbortError(err)) return;
        if (!options?.silent) {
          setHistoryError(
            err instanceof Error ? err.message : 'Unable to load change-request history.',
          );
          setHistoryStatus('error');
        }
      })
      .finally(() => {
        if (historyAbortRef.current === controller) {
          historyAbortRef.current = null;
        }
      });
  };

  useEffect(() => {
    if (!isOpen || !activeIdeaId || !isApiIdea) {
      historyAbortRef.current?.abort();
      historyAbortRef.current = null;
      setHistoryData(null);
      setHistoryStatus('idle');
      setHistoryError(null);
      return;
    }

    setHistoryData(null);
    loadHistory(activeIdeaId);

    return () => {
      historyAbortRef.current?.abort();
      historyAbortRef.current = null;
    };
  }, [isOpen, activeIdeaId, isApiIdea, historyRetryToken]);

  useEffect(() => {
    if (!isOpen || !activeIdeaId || !isApiIdea || activeTab !== 'history') return;
    if (historyStatus === 'idle') {
      loadHistory(activeIdeaId);
    } else if (historyStatus === 'loaded') {
      window.requestAnimationFrame(() => {
        historyEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
      });
    }
  }, [isOpen, activeIdeaId, isApiIdea, activeTab, historyStatus]);

  useEffect(() => {
    const el = messageTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [messageDraft, activeTab]);

  useEffect(() => {
    if (!requestChangesOpen) return;
    const frame = window.requestAnimationFrame(() => {
      requestChangesInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [requestChangesOpen]);

  useEffect(() => {
    if (!resolveConfirmOpen) return;
    const frame = window.requestAnimationFrame(() => {
      resolveCancelBtnRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [resolveConfirmOpen]);

  useEffect(() => {
    if (!isOpen || !activeIdeaId || !isApiIdea) {
      setApiComments([]);
      setCommentsStatus('idle');
      setCommentsError(null);
      return;
    }

    const controller = new AbortController();
    setApiComments([]);
    setCommentsStatus('loading');
    setCommentsError(null);

    fetchAdminIdeaComments(activeIdeaId, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        setApiComments(res.comments);
        setCommentsStatus('loaded');
      })
      .catch((err) => {
        if (controller.signal.aborted || isAdminIdeasAbortError(err)) return;
        setCommentsError(
          err instanceof Error ? err.message : 'Unable to load comments.',
        );
        setCommentsStatus('error');
      });

    return () => {
      controller.abort();
    };
  }, [isOpen, activeIdeaId, isApiIdea, commentsRetryToken]);

  useEffect(() => {
    if (!isOpen || !activeIdeaId || !isApiIdea) {
      setApiAttachments([]);
      setAttachmentsStatus('idle');
      setAttachmentsError(null);
      return;
    }

    let cancelled = false;
    setApiAttachments([]);
    setAttachmentsStatus('loading');
    setAttachmentsError(null);

    listFiles(activeIdeaId)
      .then((files) => {
        if (cancelled) return;
        setApiAttachments(files);
        setAttachmentsStatus('loaded');
      })
      .catch((err) => {
        if (cancelled) return;
        setAttachmentsError(
          err instanceof Error ? err.message : 'Unable to load attachments.',
        );
        setAttachmentsStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, activeIdeaId, isApiIdea, attachmentsRetryToken]);

  useEffect(() => {
    if (!isOpen) return;
    const frame = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, activeIdeaId]);

  useEffect(() => {
    if (!isOpen || isBlockedByChildModal || previewTarget || requestChangesOpen || resolveConfirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isBlockedByChildModal, previewTarget, requestChangesOpen, resolveConfirmOpen, onClose]);

  useEffect(() => {
    if (!requestChangesOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !requestChangesSubmittingRef.current) {
        e.preventDefault();
        setRequestChangesOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [requestChangesOpen]);

  useEffect(() => {
    if (!resolveConfirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !resolveSubmittingRef.current) {
        e.preventDefault();
        setResolveConfirmOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resolveConfirmOpen]);

  if (!isOpen || !idea) return null;

  const likedBy = Array.isArray(idea.likedBy) ? idea.likedBy : [];
  const likeCount = typeof idea.likeCount === 'number' ? idea.likeCount : likedBy.length;
  const isLiked =
    typeof idea.likedByMe === 'boolean'
      ? idea.likedByMe
      : Boolean(sessionEmailLower && likedBy.includes(sessionEmailLower));

  const trimmedEmail = idea.proposerEmail.trim().toLowerCase();
  const isOwner = Boolean(
    idea.isMine || (trimmedEmail && trimmedEmail === sessionEmailLower),
  );
  const restoredStatus = idea.archivedFromStatus || idea.status;
  const isApprovedLocked =
    idea.status === 'Approved' || restoredStatus === 'Approved';
  const canArchive = !idea.isArchived && (canReview || isOwner) && !isApprovedLocked;
  const canUnarchive =
    Boolean(idea.isArchived) && (canReview || (isOwner && !isApprovedLocked));

  const fullDescription = (idea.fullDescription ?? idea.summary ?? '').trim();
  const mockAttachments = idea.attachments ?? [];
  const displayedComments = isApiIdea ? apiComments : (idea.comments ?? []);
  const statusHistory = idea.statusHistory ?? [];
  const attachmentTabCount: number | null = isApiIdea
    ? attachmentsStatus === 'loaded'
      ? apiAttachments.length
      : null
    : mockAttachments.length;
  const commentTabCount: number | null = isApiIdea
    ? commentsStatus === 'loaded'
      ? apiComments.length
      : null
    : displayedComments.length;
  const historyTabCount: number | null = isApiIdea
    ? historyStatus === 'loaded' && historyData
      ? historyData.historyCount
      : null
    : statusHistory.length;
  const historyRounds = historyData?.requests ?? [];
  const latestRound = historyRounds.length > 0 ? historyRounds[historyRounds.length - 1] : null;
  const openRound = [...historyRounds].reverse().find((r) => r.status === 'OPEN') ?? null;
  const canReplyToHistory = Boolean(
    isApiIdea && openRound && !isApprovedLocked && !idea.isArchived,
  );
  const showSubmittedOnlyActions =
    !idea.isArchived && canReview && idea.status === 'Submitted';
  const showRejectButton =
    !idea.isArchived &&
    canReview &&
    (idea.status === 'Submitted' || idea.status === 'Changes Requested');

  const handleSendHistoryMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!isApiIdea || !openRound || sendingMessageRef.current || sendingMessage) return;
    const trimmed = messageDraft.trim();
    if (!trimmed) {
      setSendMessageError('Please enter a message.');
      return;
    }

    sendingMessageRef.current = true;
    setSendingMessage(true);
    setSendMessageError(null);
    try {
      const sent = await postChangeRequestMessage(idea.id, openRound.id, trimmed);
      setHistoryData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          historyCount: prev.historyCount + 1,
          requests: prev.requests.map((round) =>
            round.id === openRound.id
              ? {
                  ...round,
                  messages: round.messages.some((m) => m.id === sent.id)
                    ? round.messages
                    : [...round.messages, sent],
                }
              : round,
          ),
        };
      });
      setMessageDraft('');
      window.requestAnimationFrame(() => {
        if (messageTextareaRef.current) {
          messageTextareaRef.current.style.height = 'auto';
        }
        historyEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      });
      loadHistory(idea.id, { silent: true, scrollToBottom: true });
    } catch (err) {
      setSendMessageError(
        err instanceof Error ? err.message : 'Unable to send message.',
      );
    } finally {
      sendingMessageRef.current = false;
      setSendingMessage(false);
    }
  };

  const handleSubmitRequestChanges = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (requestChangesSubmittingRef.current || requestChangesSubmitting) return;
    const trimmed = requestChangesMessage.trim();
    if (!trimmed) {
      setRequestChangesError('Please enter the changes requested.');
      return;
    }

    requestChangesSubmittingRef.current = true;
    setRequestChangesSubmitting(true);
    setRequestChangesError(null);
    try {
      await createIdeaChangeRequest(idea.id, trimmed);
      onIdeaStatusUpdated?.(idea.id, 'Changes Requested', 'CHANGES_REQUESTED', trimmed);
      setRequestChangesOpen(false);
      setRequestChangesMessage('');
      setActiveTab('history');
      loadHistory(idea.id, { scrollToBottom: true });
      onNotify?.('Change request sent.', 'success');
    } catch (err) {
      setRequestChangesError(
        err instanceof Error ? err.message : 'Unable to create change request.',
      );
    } finally {
      requestChangesSubmittingRef.current = false;
      setRequestChangesSubmitting(false);
    }
  };

  const handleConfirmResolve = async () => {
    if (resolveSubmittingRef.current || resolveSubmitting) return;
    resolveSubmittingRef.current = true;
    setResolveSubmitting(true);
    setResolveError(null);
    try {
      await resolveAdminIdea(idea.id);
      onIdeaStatusUpdated?.(idea.id, 'Approved', 'APPROVED');
      setResolveConfirmOpen(false);
      onNotify?.('Idea resolved and marked as Approved.', 'success');
    } catch (err) {
      setResolveError(
        err instanceof Error ? err.message : 'Unable to resolve idea.',
      );
    } finally {
      resolveSubmittingRef.current = false;
      setResolveSubmitting(false);
    }
  };

  const handlePostComment = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!isApiIdea || postingCommentRef.current || postingComment) return;
    const trimmed = commentDraft.trim();
    if (!trimmed) {
      setPostCommentError('Please enter a comment.');
      return;
    }

    postingCommentRef.current = true;
    setPostingComment(true);
    setPostCommentError(null);
    try {
      const result = await postAdminIdeaComment(idea.id, trimmed, {
        authorName: sessionUserName,
        authorEmail: sessionEmailLower || undefined,
      });
      setApiComments((prev) => [...prev, result.comment]);
      setCommentsStatus('loaded');
      setCommentsError(null);
      setCommentDraft('');
      window.requestAnimationFrame(() => {
        commentsEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      });
    } catch (err) {
      setPostCommentError(
        err instanceof Error ? err.message : 'Unable to post comment.',
      );
    } finally {
      postingCommentRef.current = false;
      setPostingComment(false);
    }
  };

  const handleDownloadApiAttachment = async (file: AttachmentFile) => {
    const key = String(file.id);
    if (downloadingKey === key) return;
    setDownloadError(null);
    setDownloadingKey(key);
    try {
      await downloadFile(idea.id, file);
    } catch (err) {
      setDownloadError(
        err instanceof Error ? err.message : 'Unable to download the file.',
      );
    } finally {
      setDownloadingKey((curr) => (curr === key ? null : curr));
    }
  };

  return (
    <>
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ideaDetailModalTitle"
      className="fixed inset-0 z-50 bg-backdrop backdrop-blur-sm flex items-center justify-center p-0 lg:p-4"
      onClick={onClose}
    >
      <div
        className="pm-modal-surface w-full h-[100dvh] lg:w-[95vw] lg:max-w-[1400px] lg:h-[92vh] lg:rounded-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact One-Row Header */}
        <header className="shrink-0 flex items-center justify-between gap-3 px-4 py-2.5 lg:px-5 border-b border-line bg-surface">
          <div className="flex items-center gap-2.5 min-w-0">
            <h2
              id="ideaDetailModalTitle"
              className="font-headline text-title-md sm:text-headline-md text-ink truncate"
              title={idea.title || NOT_PROVIDED}
            >
              {idea.title || NOT_PROVIDED}
            </h2>
            <div className="shrink-0 flex items-center gap-1.5">
              <StatusChip tone={getStatusTone(idea.status)} label={idea.status} />
              {idea.isArchived && <StatusChip tone="hold" label="Archived" />}
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close idea details"
            className="shrink-0 inline-flex items-center justify-center min-w-[40px] min-h-[40px] lg:min-w-[34px] lg:min-h-[34px] rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors"
          >
            <span className="material-symbols-outlined text-[22px]">close</span>
          </button>
        </header>

        {/* Compact One-Row Submitter Strip (name, email, submission date, upvote count) */}
        <div
          aria-label="Submitter summary"
          className="shrink-0 flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-2 lg:px-5 border-b border-line bg-surface-subtle"
        >
          <div className="flex flex-wrap lg:flex-nowrap items-center gap-x-3 gap-y-1 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <Avatar name={idea.proposerName || '?'} size="xs" accent="neutral" />
              <span
                className={`font-label text-label-md font-semibold truncate ${
                  idea.proposerName?.trim() ? 'text-ink' : 'text-ink-subtle italic'
                }`}
              >
                {idea.proposerName?.trim() || NOT_PROVIDED}
              </span>
            </div>

            <span className="hidden sm:inline text-ink-subtle" aria-hidden="true">
              ·
            </span>

            <span
              className={`inline-flex items-center gap-1 font-body text-body-sm min-w-0 truncate ${
                idea.proposerEmail?.trim() ? 'text-ink-muted' : 'text-ink-subtle italic'
              }`}
              title={idea.proposerEmail?.trim() || NOT_PROVIDED}
            >
              <span className="material-symbols-outlined text-[15px] shrink-0" aria-hidden="true">
                mail
              </span>
              <span className="truncate">{idea.proposerEmail?.trim() || NOT_PROVIDED}</span>
            </span>

            <span className="hidden sm:inline text-ink-subtle" aria-hidden="true">
              ·
            </span>

            <span
              className={`inline-flex items-center gap-1 font-body text-body-sm tabular-nums whitespace-nowrap ${
                idea.createdAt?.trim() ? 'text-ink-muted' : 'text-ink-subtle italic'
              }`}
            >
              <span className="material-symbols-outlined text-[15px] shrink-0" aria-hidden="true">
                calendar_today
              </span>
              <span>{idea.createdAt?.trim() || NOT_PROVIDED}</span>
            </span>
          </div>

          <div className="shrink-0 flex items-center gap-2">
            <LikeButton
              liked={isLiked}
              count={likeCount}
              labelContext={idea.title}
              onToggle={onToggleLike ? () => onToggleLike(idea.id) : undefined}
              disabled={!onToggleLike}
              size="sm"
            />
          </div>
        </div>

        {/* Body: 2 Columns on Desktop (75% / 25%), Stacked Single Scroll on Mobile/Tablet */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden bg-surface-subtle">
          {/* Left Column: Idea Details Card (75% width desktop, 100% when expanded) */}
          <div
            className={`min-w-0 p-3 lg:p-3.5 flex flex-col lg:min-h-0 transition-[width] duration-150 ${
              isExpanded ? 'w-full lg:w-full' : 'w-full lg:w-3/4'
            }`}
          >
            <div className="pm-card bg-surface border border-line rounded-xl flex flex-col lg:flex-1 lg:min-h-0 overflow-hidden">
              <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2.5 lg:px-5 border-b border-line bg-surface">
                <h3 className="font-headline text-title-md text-ink">Idea Details</h3>
                <button
                  type="button"
                  onClick={() => setIsExpanded((prev) => !prev)}
                  aria-pressed={isExpanded}
                  aria-label={isExpanded ? 'Restore side panel' : 'Expand idea details'}
                  title={isExpanded ? 'Show side panel' : 'Expand to full width'}
                  className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink-muted hover:text-ink font-label text-label-sm font-medium transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {isExpanded ? 'close_fullscreen' : 'open_in_full'}
                  </span>
                  <span>{isExpanded ? 'Show Panel' : 'Expand'}</span>
                </button>
              </div>

              <div className="px-4 py-4 lg:px-6 lg:py-5 lg:flex-1 lg:min-h-0 lg:overflow-y-auto">
                {isLoadingDetails && (
                  <p
                    role="status"
                    className="mb-3 font-label text-label-sm text-ink-muted flex items-center gap-2"
                  >
                    <span
                      aria-hidden="true"
                      className="w-3.5 h-3.5 rounded-full border-2 border-brand border-t-transparent animate-spin"
                    />
                    <span>Loading full idea details...</span>
                  </p>
                )}

                {detailError && (
                  <div
                    role="alert"
                    className="mb-4 rounded-lg border border-risk-border bg-risk-bg px-3 py-2 text-body-sm text-risk-ink flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="min-w-0">{detailError}</span>
                    {onRetryDetails && (
                      <button
                        type="button"
                        onClick={onRetryDetails}
                        className="px-2.5 py-1 rounded-lg border border-risk-border bg-surface text-ink font-label text-label-sm font-semibold hover:bg-surface-subtle shrink-0"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}

                {idea.reviewReason && (
                  <div
                    className={`mb-4 pb-3 border-b text-body-sm ${
                      idea.status === 'Rejected'
                        ? 'border-breached-border text-breached-ink'
                        : 'border-risk-border text-risk-ink'
                    }`}
                  >
                    <p className="font-label text-label-sm font-semibold">
                      {idea.status === 'Rejected' ? 'Rejection Reason' : 'Changes Requested'}
                      {idea.reviewedBy ? ` · ${idea.reviewedBy}` : ''}
                      {idea.reviewedAt ? ` · ${idea.reviewedAt}` : ''}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">{idea.reviewReason}</p>
                  </div>
                )}

                {idea.status === 'Approved' && idea.assignedCaptainName && (
                  <div className="mb-4 pb-3 border-b border-brand/30 text-body-sm text-ink flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Assigned Captain: <strong>{idea.assignedCaptainName}</strong>
                    </span>
                    <span className="font-label text-label-sm text-brand-ink font-semibold">
                      Stage 1 · Initiation
                    </span>
                  </div>
                )}

                <DetailSection
                  heading="Full Description"
                  value={fullDescription}
                  accentColor="var(--tone-teal)"
                  icon="description"
                  isFirst
                />
                <DetailSection
                  heading="Problem Statement"
                  value={idea.problemStatement}
                  accentColor="var(--tone-amber)"
                  icon="report_problem"
                />
                <DetailSection
                  heading="Proposed Solution"
                  value={idea.proposedSolution}
                  accentColor="var(--tone-blue)"
                  icon="lightbulb"
                />
                <DetailSection
                  heading="Expected Benefits"
                  value={idea.expectedBenefits}
                  accentColor="var(--tone-green)"
                  icon="trending_up"
                />
              </div>
            </div>
          </div>

          {/* Right Column: Tabs for Attachments, Comments, Status History (25% desktop) */}
          {!isExpanded && (
            <aside
              aria-label="Idea attachments, comments, and history"
              className="w-full lg:w-1/4 lg:min-w-[260px] min-w-0 px-3 pb-3 lg:pt-3.5 lg:pr-3.5 lg:pl-0 flex flex-col lg:min-h-0"
            >
              <div className="pm-card bg-surface border border-line rounded-xl flex flex-col lg:flex-1 lg:min-h-0 overflow-hidden">
                <div
                  role="tablist"
                  aria-label="Idea side panel sections"
                  className="shrink-0 flex items-center border-b border-line bg-surface overflow-x-auto no-scrollbar"
                >
                  {(
                    [
                      { id: 'attachments', label: 'Attachments', count: attachmentTabCount },
                      { id: 'comments', label: 'Comments', count: commentTabCount },
                      { id: 'history', label: 'History', count: historyTabCount, ariaLabel: 'Change Request History' },
                    ] as const
                  ).map((tab) => {
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        id={`idea-detail-tab-${tab.id}`}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        aria-controls={`idea-detail-panel-${tab.id}`}
                        aria-label={'ariaLabel' in tab ? tab.ariaLabel : tab.label}
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2.5 border-b-2 font-label text-label-sm whitespace-nowrap transition-colors ${
                          active
                            ? 'border-brand text-brand-ink font-semibold bg-brand-tint/20'
                            : 'border-transparent text-ink-muted hover:text-ink hover:bg-surface-subtle'
                        }`}
                      >
                        <span>{tab.label}</span>
                        {tab.count !== null && (
                          <span className="tabular-nums text-[11px] opacity-80">
                            ({tab.count})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div
                  id={`idea-detail-panel-${activeTab}`}
                  role="tabpanel"
                  aria-labelledby={`idea-detail-tab-${activeTab}`}
                  className={
                    activeTab === 'comments' || activeTab === 'history'
                      ? 'flex-1 min-h-0 flex flex-col overflow-hidden max-h-[490px] lg:max-h-none'
                      : 'p-3 lg:flex-1 lg:min-h-0 lg:overflow-y-auto'
                  }
                >
                  {activeTab === 'attachments' && (
                    <div className="space-y-2.5">
                      {downloadError && (
                        <div
                          role="alert"
                          className="rounded-lg border border-breached-border bg-breached-bg px-3 py-2 text-[12px] text-breached-ink"
                        >
                          {downloadError}
                        </div>
                      )}

                      {isApiIdea && attachmentsStatus === 'loading' && (
                        <div
                          role="status"
                          className="py-6 flex flex-col items-center justify-center gap-2 font-body text-body-sm text-ink-muted"
                        >
                          <span
                            aria-hidden="true"
                            className="w-5 h-5 rounded-full border-2 border-brand border-t-transparent animate-spin"
                          />
                          <span>Loading attachments...</span>
                        </div>
                      )}

                      {isApiIdea && attachmentsStatus === 'error' && (
                        <div
                          role="alert"
                          className="rounded-xl border border-breached-border bg-breached-bg p-3.5 space-y-2.5 text-body-sm text-breached-ink"
                        >
                          <div className="flex items-start gap-2">
                            <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5" aria-hidden="true">
                              error
                            </span>
                            <span className="min-w-0 break-words">
                              {attachmentsError || 'Unable to load attachments.'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAttachmentsRetryToken((n) => n + 1)}
                            className="px-3 py-1.5 rounded-lg border border-breached-border bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-semibold transition-colors"
                          >
                            Retry
                          </button>
                        </div>
                      )}

                      {isApiIdea && attachmentsStatus === 'loaded' && apiAttachments.length === 0 && (
                        <p className="font-body text-body-sm text-ink-subtle py-4 text-center">
                          No attachments
                        </p>
                      )}

                      {isApiIdea && attachmentsStatus === 'loaded' && apiAttachments.length > 0 && (
                        <ul className="space-y-2">
                          {apiAttachments.map((file) => {
                            const meta = getAdminAttachmentFileMeta(file.name, file.type);
                            const sizeLabel = formatAdminAttachmentSize(file.sizeBytes);
                            const dateLabel = formatAdminAttachmentDate(file.uploadedAt);
                            const metaParts = [meta.label, sizeLabel, dateLabel].filter(Boolean);
                            const isDownloading = downloadingKey === String(file.id);

                            return (
                              <li
                                key={file.id}
                                className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl border border-line bg-surface-subtle/60"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    aria-hidden="true"
                                    className="w-9 h-9 rounded-lg inline-flex items-center justify-center shrink-0"
                                    style={{
                                      backgroundColor: `color-mix(in srgb, ${meta.color} 15%, transparent)`,
                                      border: `1px solid color-mix(in srgb, ${meta.color} 30%, transparent)`,
                                      color: meta.color,
                                    }}
                                  >
                                    <span className="material-symbols-outlined text-[18px]">
                                      {meta.icon}
                                    </span>
                                  </span>
                                  <div className="min-w-0">
                                    <p
                                      className="font-label text-label-sm font-semibold text-ink truncate"
                                      title={file.name}
                                    >
                                      {file.name}
                                    </p>
                                    {metaParts.length > 0 && (
                                      <p className="font-body text-[12px] text-ink-muted tabular-nums truncate">
                                        {metaParts.join(' · ')}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    title="View attachment"
                                    aria-label={`View ${file.name}`}
                                    onClick={() =>
                                      setPreviewTarget({
                                        name: file.name,
                                        type: file.type,
                                        sizeBytes: file.sizeBytes,
                                        uploadedAt: file.uploadedAt,
                                        loadBlob: (signal) =>
                                          fetchAttachmentBlob(idea.id, file.id, signal),
                                        onDownload: () => handleDownloadApiAttachment(file),
                                      })
                                    }
                                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink-muted hover:text-ink transition-colors"
                                  >
                                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                      visibility
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isDownloading}
                                    title="Download attachment"
                                    aria-label={`Download ${file.name}`}
                                    onClick={() => void handleDownloadApiAttachment(file)}
                                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink-muted hover:text-ink transition-colors disabled:opacity-50"
                                  >
                                    <span
                                      className={`material-symbols-outlined text-[17px] ${isDownloading ? 'animate-spin' : ''}`}
                                      aria-hidden="true"
                                    >
                                      {isDownloading ? 'progress_activity' : 'download'}
                                    </span>
                                  </button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      {!isApiIdea && mockAttachments.length === 0 && (
                        <p className="font-body text-body-sm text-ink-subtle py-4 text-center">
                          No attachments
                        </p>
                      )}

                      {!isApiIdea && mockAttachments.length > 0 && (
                        <ul className="space-y-2">
                          {mockAttachments.map((att) => {
                            const safeUrl = getSafeAttachmentUrl(att.url);
                            const meta = getAdminAttachmentFileMeta(att.name, att.type);
                            const sizeLabel = formatAdminAttachmentSize(att.sizeBytes);
                            const dateLabel = formatAdminAttachmentDate(att.uploadedAt);
                            const metaParts = [meta.label, sizeLabel, dateLabel].filter(Boolean);

                            return (
                              <li
                                key={att.id}
                                className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl border border-line bg-surface-subtle/60"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    aria-hidden="true"
                                    className="w-9 h-9 rounded-lg inline-flex items-center justify-center shrink-0"
                                    style={{
                                      backgroundColor: `color-mix(in srgb, ${meta.color} 15%, transparent)`,
                                      border: `1px solid color-mix(in srgb, ${meta.color} 30%, transparent)`,
                                      color: meta.color,
                                    }}
                                  >
                                    <span className="material-symbols-outlined text-[18px]">
                                      {meta.icon}
                                    </span>
                                  </span>
                                  <div className="min-w-0">
                                    <p
                                      className="font-label text-label-sm font-semibold text-ink truncate"
                                      title={att.name}
                                    >
                                      {att.name}
                                    </p>
                                    {metaParts.length > 0 && (
                                      <p className="font-body text-[12px] text-ink-muted tabular-nums truncate">
                                        {metaParts.join(' · ')}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    title="View attachment"
                                    aria-label={`View ${att.name}`}
                                    onClick={() =>
                                      setPreviewTarget({
                                        name: att.name,
                                        type: att.type,
                                        sizeBytes: att.sizeBytes,
                                        uploadedAt: att.uploadedAt,
                                        directUrl: safeUrl ?? undefined,
                                        onDownload: safeUrl
                                          ? () => {
                                              const link = document.createElement('a');
                                              link.href = safeUrl;
                                              link.download = att.name;
                                              link.click();
                                            }
                                          : undefined,
                                      })
                                    }
                                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink-muted hover:text-ink transition-colors"
                                  >
                                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                      visibility
                                    </span>
                                  </button>
                                  {safeUrl ? (
                                    <a
                                      href={safeUrl}
                                      download={att.name}
                                      title="Download attachment"
                                      aria-label={`Download ${att.name}`}
                                      className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink-muted hover:text-ink transition-colors"
                                    >
                                      <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                        download
                                      </span>
                                    </a>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled
                                      title="File link not provided"
                                      aria-label={`Download unavailable for ${att.name}`}
                                      className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-line bg-surface-subtle text-ink-subtle cursor-not-allowed"
                                    >
                                      <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                        download
                                      </span>
                                    </button>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  )}

                  {activeTab === 'comments' && (
                    <div className="flex-1 min-h-0 flex flex-col">
                      <div className="flex-1 min-h-0 overflow-y-auto p-3">
                        {isApiIdea && commentsStatus === 'loading' && (
                          <div
                            role="status"
                            className="py-6 flex flex-col items-center justify-center gap-2 font-body text-body-sm text-ink-muted"
                          >
                            <span
                              aria-hidden="true"
                              className="w-5 h-5 rounded-full border-2 border-brand border-t-transparent animate-spin"
                            />
                            <span>Loading comments...</span>
                          </div>
                        )}

                        {isApiIdea && commentsStatus === 'error' && (
                          <div
                            role="alert"
                            className="rounded-xl border border-breached-border bg-breached-bg p-3.5 space-y-2.5 text-body-sm text-breached-ink"
                          >
                            <div className="flex items-start gap-2">
                              <span
                                className="material-symbols-outlined text-[18px] shrink-0 mt-0.5"
                                aria-hidden="true"
                              >
                                error
                              </span>
                              <span className="min-w-0 break-words">
                                {commentsError || 'Unable to load comments.'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setCommentsRetryToken((n) => n + 1)}
                              className="px-3 py-1.5 rounded-lg border border-breached-border bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-semibold transition-colors"
                            >
                              Retry
                            </button>
                          </div>
                        )}

                        {(!isApiIdea || commentsStatus === 'loaded') &&
                          displayedComments.length === 0 && (
                            <p className="font-body text-body-sm text-ink-subtle py-4 text-center">
                              No comments yet
                            </p>
                          )}

                        {(!isApiIdea || commentsStatus === 'loaded') &&
                          displayedComments.length > 0 && (
                            <ul className="divide-y divide-line">
                              {displayedComments.map((comment) => (
                                <li
                                  key={comment.id}
                                  className="py-2.5 first:pt-0 last:pb-0 space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <Avatar
                                        name={comment.authorName}
                                        size="xs"
                                        accent="neutral"
                                      />
                                      <span className="font-label text-label-sm font-semibold text-ink truncate">
                                        {comment.authorName}
                                      </span>
                                    </div>
                                    <span className="font-label text-[11px] text-ink-muted tabular-nums shrink-0">
                                      {comment.createdAt || NOT_PROVIDED}
                                    </span>
                                  </div>
                                  <p className="font-body text-body-sm text-ink whitespace-pre-wrap break-words leading-relaxed">
                                    {comment.body}
                                  </p>
                                </li>
                              ))}
                            </ul>
                          )}
                        <div ref={commentsEndRef} />
                      </div>

                      {isApiIdea && (
                        <form
                          onSubmit={(e) => void handlePostComment(e)}
                          className="shrink-0 p-2.5 border-t border-line bg-surface space-y-2"
                        >
                          {postCommentError && (
                            <p role="alert" className="font-body text-[12px] text-breached-ink">
                              {postCommentError}
                            </p>
                          )}
                          <textarea
                            rows={2}
                            value={commentDraft}
                            disabled={postingComment}
                            onChange={(e) => {
                              setCommentDraft(e.target.value);
                              if (postCommentError) setPostCommentError(null);
                            }}
                            onKeyDown={(e) => {
                              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                e.preventDefault();
                                void handlePostComment();
                              }
                            }}
                            placeholder="Write a comment..."
                            aria-label="Write a comment"
                            className="w-full px-2.5 py-2 rounded-lg border border-line bg-surface-subtle text-body-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none resize-none disabled:opacity-60"
                          />
                          <div className="flex items-center justify-end">
                            <button
                              type="submit"
                              disabled={!commentDraft.trim() || postingComment}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {postingComment ? (
                                <>
                                  <span
                                    aria-hidden="true"
                                    className="w-3.5 h-3.5 rounded-full border-2 border-brand-on border-t-transparent animate-spin"
                                  />
                                  <span>Posting...</span>
                                </>
                              ) : (
                                <>
                                  <span
                                    className="material-symbols-outlined text-[15px]"
                                    aria-hidden="true"
                                  >
                                    send
                                  </span>
                                  <span>Post Comment</span>
                                </>
                              )}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}

                  {activeTab === 'history' && (
                    !isApiIdea ? (
                      <div className="flex-1 min-h-0 overflow-y-auto p-3">
                        {statusHistory.length === 0 ? (
                          <p className="font-body text-body-sm text-ink-subtle py-6 text-center">
                            No change-request conversations yet.
                          </p>
                        ) : (
                          <ol className="divide-y divide-line">
                            {statusHistory.map((entry) => (
                              <li key={entry.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <StatusChip tone={getStatusTone(entry.status)} label={entry.status} />
                                  <span className="font-label text-[11px] text-ink-muted tabular-nums shrink-0">
                                    {entry.timestamp || NOT_PROVIDED}
                                  </span>
                                </div>
                                <p className="font-label text-label-sm font-medium text-ink">
                                  {entry.actorName || NOT_PROVIDED}
                                </p>
                                {entry.note && (
                                  <p className="font-body text-body-sm text-ink-muted whitespace-pre-wrap break-words">
                                    {entry.note}
                                  </p>
                                )}
                              </li>
                            ))}
                          </ol>
                        )}
                      </div>
                    ) : (
                      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                        {/* Pinned round summary header */}
                        {historyStatus === 'loaded' && latestRound && (
                          <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-2 border-b border-line bg-surface-subtle/80">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-label text-[12px] font-semibold text-ink truncate">
                                Change Request #{latestRound.requestNumber}
                              </span>
                              <span className="font-label text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-brand-tint text-brand-ink shrink-0">
                                Latest
                              </span>
                            </div>
                            <div className="shrink-0 flex items-center gap-1.5">
                              <StatusChip
                                tone={getChangeRequestStatusTone(latestRound.status)}
                                label={latestRound.status}
                              />
                              <span className="font-label text-[11px] text-ink-muted tabular-nums">
                                {historyRounds.length} {historyRounds.length === 1 ? 'round' : 'rounds'}
                              </span>
                            </div>
                          </div>
                        )}

                        {/* Independently scrolling conversation thread */}
                        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-4">
                          {historyStatus === 'loading' && (
                            <div
                              role="status"
                              className="py-8 flex flex-col items-center justify-center gap-2 font-body text-body-sm text-ink-muted"
                            >
                              <span
                                aria-hidden="true"
                                className="w-5 h-5 rounded-full border-2 border-brand border-t-transparent animate-spin"
                              />
                              <span>Loading history...</span>
                            </div>
                          )}

                          {historyStatus === 'error' && (
                            <div
                              role="alert"
                              className="rounded-xl border border-breached-border bg-breached-bg p-3.5 space-y-2.5 text-body-sm text-breached-ink"
                            >
                              <div className="flex items-start gap-2">
                                <span
                                  className="material-symbols-outlined text-[18px] shrink-0 mt-0.5"
                                  aria-hidden="true"
                                >
                                  error
                                </span>
                                <span className="min-w-0 break-words">
                                  {historyError || 'Unable to load change-request history.'}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setHistoryRetryToken((n) => n + 1)}
                                className="px-3 py-1.5 rounded-lg border border-breached-border bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-semibold transition-colors"
                              >
                                Retry
                              </button>
                            </div>
                          )}

                          {historyStatus === 'loaded' && historyRounds.length === 0 && (
                            <p className="font-body text-body-sm text-ink-subtle py-8 text-center">
                              No change-request conversations yet.
                            </p>
                          )}

                          {historyStatus === 'loaded' && historyRounds.length > 0 && (
                            <div className="space-y-4">
                              {historyRounds.map((round, idx) => {
                                const isLatest = idx === historyRounds.length - 1;
                                return (
                                  <section
                                    key={round.id}
                                    aria-label={`Change Request #${round.requestNumber}`}
                                    className={`rounded-xl border p-2.5 space-y-2.5 ${
                                      isLatest
                                        ? 'border-brand/45 bg-brand-tint/10'
                                        : 'border-line bg-surface-subtle/30'
                                    }`}
                                  >
                                    <header className="flex items-center justify-between gap-2 pb-1.5 border-b border-line/70">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <span className="font-label text-[12px] font-semibold text-ink truncate">
                                          Change Request #{round.requestNumber}
                                        </span>
                                        {isLatest && (
                                          <span className="font-label text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-brand-tint text-brand-ink shrink-0">
                                            Latest
                                          </span>
                                        )}
                                      </div>
                                      <StatusChip
                                        tone={getChangeRequestStatusTone(round.status)}
                                        label={round.status}
                                      />
                                    </header>

                                    {round.messages.length === 0 ? (
                                      <p className="font-body text-[12px] text-ink-subtle italic py-1 text-center">
                                        No messages in this round yet.
                                      </p>
                                    ) : (
                                      <div className="space-y-2">
                                        {round.messages.map((msg) => {
                                          const isMine = msg.isMine;
                                          const timeLabel = formatHistoryTimestamp(msg.createdAt);
                                          return (
                                            <div
                                              key={msg.id}
                                              className={`flex flex-col ${
                                                isMine ? 'items-end' : 'items-start'
                                              }`}
                                            >
                                              <div
                                                className={`max-w-[85%] rounded-xl px-2.5 py-2 space-y-1 ${
                                                  isMine
                                                    ? 'bg-brand-tint border border-brand/35 text-ink rounded-br-sm'
                                                    : 'bg-surface-subtle border border-line text-ink rounded-bl-sm'
                                                }`}
                                              >
                                                <div className="flex items-center justify-between gap-2">
                                                  <span className="font-label text-[11px] font-semibold text-ink truncate">
                                                    {msg.senderName}
                                                  </span>
                                                  {timeLabel && (
                                                    <span className="font-label text-[10px] text-ink-muted tabular-nums shrink-0">
                                                      {timeLabel}
                                                    </span>
                                                  )}
                                                </div>
                                                {msg.messageType === 'REQUEST' && (
                                                  <span className="inline-block font-label text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-risk-bg border border-risk-border text-risk-ink">
                                                    Change Request
                                                  </span>
                                                )}
                                                <p className="font-body text-[13px] leading-snug text-ink whitespace-pre-wrap break-words">
                                                  {msg.message}
                                                </p>
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </section>
                                );
                              })}
                            </div>
                          )}
                          <div ref={historyEndRef} />
                        </div>

                        {/* Fixed bottom composer or read-only banner */}
                        {historyStatus === 'loaded' && canReplyToHistory && (
                          <form
                            onSubmit={(e) => void handleSendHistoryMessage(e)}
                            className="shrink-0 p-2.5 border-t border-line bg-surface space-y-1.5"
                          >
                            {sendMessageError && (
                              <p role="alert" className="font-body text-[12px] text-breached-ink">
                                {sendMessageError}
                              </p>
                            )}
                            <div className="flex items-end gap-2">
                              <textarea
                                ref={messageTextareaRef}
                                rows={1}
                                value={messageDraft}
                                disabled={sendingMessage}
                                onChange={(e) => {
                                  setMessageDraft(e.target.value);
                                  if (sendMessageError) setSendMessageError(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    void handleSendHistoryMessage();
                                  }
                                }}
                                placeholder="Type a message..."
                                aria-label="Type a message"
                                className="flex-1 min-w-0 max-h-[112px] px-2.5 py-2 rounded-lg border border-line bg-surface-subtle text-body-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none resize-none overflow-y-auto disabled:opacity-60"
                              />
                              <button
                                type="submit"
                                disabled={!messageDraft.trim() || sendingMessage}
                                aria-label="Send message"
                                className="shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-lg bg-brand hover:bg-brand-hover text-brand-on transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                <span
                                  aria-hidden="true"
                                  className={`material-symbols-outlined text-[18px] ${
                                    sendingMessage ? 'animate-spin' : ''
                                  }`}
                                >
                                  {sendingMessage ? 'progress_activity' : 'send'}
                                </span>
                              </button>
                            </div>
                          </form>
                        )}

                        {historyStatus === 'loaded' && !canReplyToHistory && historyRounds.length > 0 && (
                          <div className="shrink-0 px-3 py-2 border-t border-line bg-surface-subtle/60 text-center font-label text-[11px] text-ink-muted">
                            {isApprovedLocked
                              ? 'This idea is approved. Conversation is read-only.'
                              : idea.isArchived
                                ? 'This idea is archived. Conversation is read-only.'
                                : latestRound?.status === 'CLOSED'
                                  ? 'This change request is closed. Conversation is read-only.'
                                  : 'This change request is resolved. Conversation is read-only.'}
                          </div>
                        )}
                      </div>
                    )
                  )}
                </div>
              </div>
            </aside>
          )}
        </div>

        {/* Compact Fixed Footer */}
        <footer className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 lg:px-5 border-t border-line bg-surface">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-medium transition-colors whitespace-nowrap"
          >
            Close
          </button>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {showSubmittedOnlyActions && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (isApiIdea) {
                      setResolveError(null);
                      setResolveConfirmOpen(true);
                    } else {
                      onRequestApprove(idea);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px]">check_circle</span>
                  <span>Resolve</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isApiIdea) {
                      setRequestChangesMessage('');
                      setRequestChangesError(null);
                      setRequestChangesOpen(true);
                    } else {
                      onRequestReason(idea, 'Changes Requested');
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg border border-risk-border text-risk-ink hover:bg-risk-bg font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Request Changes
                </button>
              </>
            )}

            {showRejectButton && (
              <button
                type="button"
                onClick={() => onRequestReason(idea, 'Rejected')}
                className="px-3 py-1.5 rounded-lg border border-breached-border text-breached-ink hover:bg-breached-bg font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
              >
                Reject
              </button>
            )}

            {canCreateIdea && !idea.isArchived && idea.status === 'Changes Requested' && (
              <button
                type="button"
                onClick={() => onResubmit(idea.id)}
                className="px-3 py-1.5 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
              >
                Resubmit Idea
              </button>
            )}

            {idea.status === 'Approved' && idea.promotedProjectId && (
              <button
                type="button"
                onClick={() => onOpenProject(idea.promotedProjectId!)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
              >
                <span>Open Project</span>
                <span className="material-symbols-outlined text-body-md">arrow_forward</span>
              </button>
            )}

            {canArchive && (
              <button
                type="button"
                onClick={() => onArchive(idea.id)}
                className="px-2.5 py-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle font-label text-label-sm transition-colors whitespace-nowrap"
              >
                Archive
              </button>
            )}

            {canUnarchive && (
              <button
                type="button"
                onClick={() => onUnarchive(idea.id)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]">unarchive</span>
                <span>Unarchive</span>
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>

    <AdminAttachmentPreviewModal
      target={previewTarget}
      onClose={() => setPreviewTarget(null)}
    />

    {requestChangesOpen && (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="requestChangesDialogTitle"
        className="fixed inset-0 z-[60] bg-backdrop backdrop-blur-sm flex items-center justify-center p-4"
        onClick={() => {
          if (!requestChangesSubmittingRef.current) setRequestChangesOpen(false);
        }}
      >
        <form
          onSubmit={(e) => void handleSubmitRequestChanges(e)}
          onClick={(e) => e.stopPropagation()}
          className="pm-modal-surface w-full max-w-md rounded-xl border border-line bg-surface p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3
                id="requestChangesDialogTitle"
                className="font-headline text-title-md text-ink"
              >
                Request Changes
              </h3>
              <p className="font-body text-body-sm text-ink-muted truncate mt-0.5">
                {idea.title}
              </p>
            </div>
            <button
              type="button"
              disabled={requestChangesSubmitting}
              onClick={() => setRequestChangesOpen(false)}
              aria-label="Close request changes dialog"
              className="shrink-0 w-8 h-8 inline-flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="requestChangesMessageInput"
              className="block font-label text-label-sm font-semibold text-ink"
            >
              Message to submitter
            </label>
            <textarea
              ref={requestChangesInputRef}
              id="requestChangesMessageInput"
              rows={4}
              value={requestChangesMessage}
              disabled={requestChangesSubmitting}
              onChange={(e) => {
                setRequestChangesMessage(e.target.value);
                if (requestChangesError) setRequestChangesError(null);
              }}
              placeholder="Describe the changes or clarifications needed..."
              className="w-full px-3 py-2 rounded-lg border border-line bg-surface-subtle text-body-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none resize-y disabled:opacity-60"
            />
            {requestChangesError && (
              <p role="alert" className="font-body text-[12px] text-breached-ink">
                {requestChangesError}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={requestChangesSubmitting}
              onClick={() => setRequestChangesOpen(false)}
              className="px-3.5 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-medium transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!requestChangesMessage.trim() || requestChangesSubmitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-risk-border bg-risk-bg text-risk-ink hover:opacity-90 font-label text-label-sm font-semibold transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {requestChangesSubmitting && (
                <span
                  aria-hidden="true"
                  className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin"
                />
              )}
              <span>{requestChangesSubmitting ? 'Sending...' : 'Send Change Request'}</span>
            </button>
          </div>
        </form>
      </div>
    )}

    {resolveConfirmOpen && (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="resolveConfirmDialogTitle"
        className="fixed inset-0 z-[60] bg-backdrop backdrop-blur-sm flex items-center justify-center p-4"
        onClick={() => {
          if (!resolveSubmittingRef.current) setResolveConfirmOpen(false);
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="pm-modal-surface w-full max-w-md rounded-xl border border-line bg-surface p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3
                id="resolveConfirmDialogTitle"
                className="font-headline text-title-md text-ink"
              >
                Resolve Idea
              </h3>
              <p className="font-body text-body-sm text-ink-muted truncate mt-0.5">
                {idea.title}
              </p>
            </div>
            <button
              type="button"
              disabled={resolveSubmitting}
              onClick={() => setResolveConfirmOpen(false)}
              aria-label="Close resolve dialog"
              className="shrink-0 w-8 h-8 inline-flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          <p className="font-body text-body-sm text-ink leading-relaxed">
            This will mark the idea as <strong>Approved</strong>. It will not create a project automatically.
          </p>

          {resolveError && (
            <p role="alert" className="font-body text-[12px] text-breached-ink">
              {resolveError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              ref={resolveCancelBtnRef}
              type="button"
              disabled={resolveSubmitting}
              onClick={() => setResolveConfirmOpen(false)}
              className="px-3.5 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-medium transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={resolveSubmitting}
              onClick={() => void handleConfirmResolve()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {resolveSubmitting && (
                <span
                  aria-hidden="true"
                  className="w-3.5 h-3.5 rounded-full border-2 border-brand-on border-t-transparent animate-spin"
                />
              )}
              <span>{resolveSubmitting ? 'Resolving...' : 'Confirm Resolve'}</span>
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
