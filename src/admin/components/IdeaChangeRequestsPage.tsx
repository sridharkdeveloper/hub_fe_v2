import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ROUTES } from '../../shared/routing/routes';
import {
  fetchAdminIdeaDetail,
  fetchIdeaHistory,
  isAbortError as isAdminIdeasAbortError,
  postChangeRequestMessage,
} from '../services/adminIdeasService';
import type {
  ChangeRequestStatus,
  IdeaChangeRequestHistory,
  IdeaChangeRequestMessage,
  IdeaChangeRequestRound,
  IdeaItem,
  IdeaStatus,
} from '../types';
import { Avatar, StatusChip, type StatusTone } from './DesignPrimitives';

interface IdeaChangeRequestsPageProps {
  ideas: IdeaItem[];
  sessionEmailLower: string;
  sessionUserName: string;
  canReview: boolean;
  onNotify?: (message: string, tone?: 'success' | 'error' | 'warning' | 'info') => void;
}

interface LocationState {
  idea?: IdeaItem;
  returnTo?: string;
}

interface FlattenedItem {
  kind: 'date' | 'round' | 'message';
  key: string;
  label?: string;
  round?: IdeaChangeRequestRound;
  message?: IdeaChangeRequestMessage;
  roundId?: string;
  isFirstInRound?: boolean;
  showGroupHeader?: boolean;
  isGroupFirst?: boolean;
  isPending?: boolean;
}

const URL_RE = /(https?:\/\/[^\s<>"{}|\\^`[\]]+)/gi;
const LONG_MESSAGE_LINES = 10;
const LONG_MESSAGE_CHARS = 650;
const COMPOSER_MIN_HEIGHT_PX = 42;
const COMPOSER_MAX_HEIGHT_PX = 144;
const NOT_PROVIDED = 'Not provided';

function getIdeaStatusTone(status: IdeaStatus): StatusTone {
  if (status === 'Approved') return 'done';
  if (status === 'Changes Requested') return 'risk';
  if (status === 'Rejected') return 'breached';
  return 'track';
}

function getRoundStatusMeta(status: ChangeRequestStatus): { label: string; dotClass: string; chipClass: string } {
  if (status === 'RESOLVED') {
    return {
      label: 'Resolved',
      dotClass: 'bg-done-dot',
      chipClass: 'bg-done-bg border-done-border text-done-ink',
    };
  }
  if (status === 'CLOSED') {
    return {
      label: 'Closed',
      dotClass: 'bg-hold-dot',
      chipClass: 'bg-hold-bg border-hold-border text-hold-ink',
    };
  }
  return {
    label: 'Open',
    dotClass: 'bg-risk-dot',
    chipClass: 'bg-risk-bg border-risk-border text-risk-ink',
  };
}

function getDateKey(raw?: string): string {
  if (!raw) return 'unknown';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw.slice(0, 10) || 'unknown';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateChip(raw?: string): string {
  if (!raw) return '';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;

  const now = new Date();
  const todayKey = getDateKey(now.toISOString());
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = getDateKey(yesterday.toISOString());
  const targetKey = getDateKey(raw);

  if (targetKey === todayKey) return 'Today';
  if (targetKey === yesterdayKey) return 'Yesterday';

  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

function formatBubbleTime(raw?: string): string {
  if (!raw) return '';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed);
}

function renderSafeLinkedText(text: string): React.ReactNode {
  const parts = text.split(URL_RE);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (/^https?:\/\//i.test(part)) {
      let trailing = '';
      let href = part;
      while (/[.,;:!?)]$/.test(href)) {
        trailing = href.slice(-1) + trailing;
        href = href.slice(0, -1);
      }
      return (
        <span key={idx}>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-current/60 underline-offset-2 hover:decoration-current break-words [overflow-wrap:anywhere]"
          >
            {href}
          </a>
          {trailing}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function isVeryLongMessage(text: string): boolean {
  const lines = text.split(/\r?\n/).length;
  return lines > LONG_MESSAGE_LINES || text.length > LONG_MESSAGE_CHARS;
}

function isDesktopEnterToSend(): boolean {
  if (typeof window === 'undefined') return true;
  const finePointer = window.matchMedia?.('(pointer: fine)').matches ?? true;
  return finePointer && window.innerWidth >= 640;
}

function ChatBubble({
  message,
  isFirstInRound,
  showGroupHeader,
  isGroupFirst,
  isPending,
}: {
  message: IdeaChangeRequestMessage;
  isFirstInRound: boolean;
  showGroupHeader: boolean;
  isGroupFirst: boolean;
  isPending?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const long = useMemo(() => isVeryLongMessage(message.message), [message.message]);
  const isMine = message.isMine;
  const isRequestLabel = message.messageType === 'REQUEST' || isFirstInRound;
  const timeLabel = formatBubbleTime(message.createdAt);

  return (
    <div
      className={`flex items-start gap-2 w-full ${
        isMine ? 'justify-end' : 'justify-start'
      } ${isGroupFirst ? 'mt-3.5' : 'mt-1'}`}
    >
      {!isMine && (
        <div className="w-7 shrink-0 pt-0.5">
          {showGroupHeader ? (
            <Avatar name={message.senderName || '?'} size="xs" accent="neutral" />
          ) : null}
        </div>
      )}

      <div
        className={`flex flex-col min-w-0 max-w-[85%] sm:max-w-[70%] ${
          isMine ? 'items-end' : 'items-start'
        }`}
      >
        {!isMine && showGroupHeader && (
          <span className="font-label text-[11px] font-semibold text-ink-muted mb-1 px-1">
            {message.senderName || 'Participant'}
          </span>
        )}

        <div
          className={`relative rounded-2xl px-3.5 py-2 shadow-[var(--token-shadow-card)] transition-opacity ${
            isPending ? 'opacity-75' : 'opacity-100'
          } ${
            isMine
              ? `bg-brand-tint border border-brand/25 text-brand-tint-ink ${
                  isGroupFirst ? 'rounded-tr-[4px]' : ''
                }`
              : `bg-surface border border-line text-ink ${
                  isGroupFirst ? 'rounded-tl-[4px]' : ''
                }`
          }`}
        >
          {/* Subtle WhatsApp-style corner tail on first bubble of each group */}
          {isGroupFirst && (
            <span
              aria-hidden="true"
              className={`absolute top-0 w-2.5 h-2.5 ${
                isMine
                  ? '-right-[6px] bg-brand-tint border-t border-r border-brand/25 [clip-path:polygon(0_0,100%_0,0_100%)]'
                  : '-left-[6px] bg-surface border-t border-l border-line [clip-path:polygon(0_0,100%_0,100%_100%)]'
              }`}
            />
          )}

          {isRequestLabel && (
            <div className="mb-1.5 flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-risk-bg border border-risk-border text-risk-ink font-label text-[10px] font-semibold uppercase tracking-wide">
                <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                  rate_review
                </span>
                <span>Change request</span>
              </span>
            </div>
          )}

          <div
            className={`font-body text-[14.5px] leading-[1.52] whitespace-pre-wrap break-words [overflow-wrap:anywhere] ${
              long && !expanded ? 'line-clamp-[10]' : ''
            }`}
          >
            {renderSafeLinkedText(message.message)}
          </div>

          {long && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className={`mt-1 font-label text-[12px] font-semibold hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 rounded ${
                isMine ? 'text-brand-ink' : 'text-brand-ink'
              }`}
            >
              {expanded ? 'Show less' : 'Read more'}
            </button>
          )}

          <div
            className={`mt-1 flex items-center justify-end gap-1.5 text-[10.5px] leading-none tabular-nums select-none ${
              isMine ? 'text-brand-tint-ink/70' : 'text-ink-subtle'
            }`}
          >
            {isPending ? (
              <span className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-full border-[1.5px] border-current border-t-transparent animate-spin"
                />
                <span>Sending...</span>
              </span>
            ) : timeLabel ? (
              <time dateTime={message.createdAt}>{timeLabel}</time>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function ChatLoadingSkeleton() {
  return (
    <div role="status" aria-label="Loading conversation" className="space-y-4 py-4 animate-pulse">
      <div className="flex justify-center">
        <div className="h-6 w-24 rounded-full bg-surface-hover" />
      </div>
      <div className="flex justify-center">
        <div className="h-6 w-44 rounded-full bg-surface-hover" />
      </div>
      <div className="flex items-start gap-2">
        <div className="w-7 h-7 rounded-full bg-surface-hover shrink-0" />
        <div className="h-20 w-[62%] max-w-[380px] rounded-2xl rounded-tl-[4px] bg-surface border border-line" />
      </div>
      <div className="flex justify-end">
        <div className="h-14 w-[48%] max-w-[300px] rounded-2xl rounded-tr-[4px] bg-brand-tint/60 border border-brand/15" />
      </div>
      <div className="flex items-start gap-2">
        <div className="w-7 h-7 rounded-full bg-surface-hover shrink-0" />
        <div className="h-16 w-[55%] max-w-[340px] rounded-2xl rounded-tl-[4px] bg-surface border border-line" />
      </div>
    </div>
  );
}

function DetailInfoSection({
  heading,
  value,
  accentColor,
  icon,
}: {
  heading: string;
  value?: string | null;
  accentColor: string;
  icon: string;
}) {
  const cleaned = value?.trim() ?? '';
  return (
    <section className="py-4 first:pt-0 border-t border-line first:border-t-0">
      <h3
        className="font-label text-label-sm font-semibold uppercase tracking-wide mb-1.5 inline-flex items-center gap-1.5"
        style={{ color: accentColor }}
      >
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          {icon}
        </span>
        <span>{heading}</span>
      </h3>
      <p
        className={`font-body text-body-sm leading-relaxed whitespace-pre-wrap break-words ${
          cleaned ? 'text-ink' : 'text-ink-subtle italic'
        }`}
      >
        {cleaned || NOT_PROVIDED}
      </p>
    </section>
  );
}

export function IdeaChangeRequestsPage({
  ideas,
  sessionEmailLower,
  sessionUserName,
  canReview,
  onNotify,
}: IdeaChangeRequestsPageProps) {
  const { ideaId: rawIdeaId } = useParams<{ ideaId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? null;

  const ideaId = rawIdeaId ? decodeURIComponent(rawIdeaId) : '';

  const [detailPatch, setDetailPatch] = useState<Partial<IdeaItem> | null>(null);
  const [historyData, setHistoryData] = useState<IdeaChangeRequestHistory | null>(null);
  const [historyStatus, setHistoryStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [pendingMessage, setPendingMessage] = useState<IdeaChangeRequestMessage | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [lastFailedText, setLastFailedText] = useState<string | null>(null);

  const [infoOpen, setInfoOpen] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const sendingRef = useRef(false);
  const didInitialScrollRef = useRef(false);

  const baseIdea = useMemo<IdeaItem | null>(() => {
    const fromList = ideas.find((item) => item.id === ideaId) ?? null;
    const fromState = state?.idea && state.idea.id === ideaId ? state.idea : null;
    if (!fromList && !fromState && !detailPatch) return null;
    return {
      ...(fromState ?? ({} as IdeaItem)),
      ...(fromList ?? ({} as IdeaItem)),
      ...(detailPatch ?? {}),
      id: ideaId,
      title: detailPatch?.title ?? fromList?.title ?? fromState?.title ?? 'Idea',
      summary: detailPatch?.summary ?? fromList?.summary ?? fromState?.summary ?? '',
      domain: detailPatch?.domain ?? fromList?.domain ?? fromState?.domain ?? '',
      proposerName:
        detailPatch?.proposerName ?? fromList?.proposerName ?? fromState?.proposerName ?? '',
      proposerDepartment:
        detailPatch?.proposerDepartment ??
        fromList?.proposerDepartment ??
        fromState?.proposerDepartment ??
        '',
      proposerEmail:
        detailPatch?.proposerEmail || fromList?.proposerEmail || fromState?.proposerEmail || '',
      proposerTeam:
        detailPatch?.proposerTeam ?? fromList?.proposerTeam ?? fromState?.proposerTeam ?? 'Spark Me',
      status: fromList?.status ?? fromState?.status ?? 'Changes Requested',
      votes: fromList?.votes ?? fromState?.votes ?? 0,
      likedBy: fromList?.likedBy ?? fromState?.likedBy ?? [],
      createdAt: fromList?.createdAt ?? fromState?.createdAt ?? '',
    };
  }, [ideas, state?.idea, detailPatch, ideaId]);

  const isOwner = Boolean(
    baseIdea &&
      (baseIdea.isMine ||
        (baseIdea.proposerEmail?.trim().toLowerCase() &&
          baseIdea.proposerEmail.trim().toLowerCase() === sessionEmailLower)),
  );
  const canAccess = canReview || isOwner;

  useEffect(() => {
    if (!ideaId) return;
    didInitialScrollRef.current = false;
    const controller = new AbortController();
    setHistoryStatus('loading');
    setHistoryError(null);

    fetchIdeaHistory(ideaId, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        setHistoryData(res);
        setHistoryStatus('loaded');
      })
      .catch((err) => {
        if (controller.signal.aborted || isAdminIdeasAbortError(err)) return;
        setHistoryError(
          err instanceof Error ? err.message : 'Unable to load change requests.',
        );
        setHistoryStatus('error');
      });

    fetchAdminIdeaDetail(ideaId, { signal: controller.signal })
      .then((patch) => {
        if (controller.signal.aborted) return;
        setDetailPatch(patch);
      })
      .catch(() => {
        // Non-blocking fallback: header/info drawer still shows whatever idea snapshot exists.
      });

    return () => controller.abort();
  }, [ideaId, retryToken]);

  // Auto-grow composer textarea from 1 to 6 lines
  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const next = Math.max(
      COMPOSER_MIN_HEIGHT_PX,
      Math.min(el.scrollHeight, COMPOSER_MAX_HEIGHT_PX),
    );
    el.style.height = `${next}px`;
    el.style.overflowY = el.scrollHeight > COMPOSER_MAX_HEIGHT_PX ? 'auto' : 'hidden';
  }, [draft]);

  // Close info drawer with Escape
  useEffect(() => {
    if (!infoOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setInfoOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [infoOpen]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const container = scrollContainerRef.current;
    if (container) {
      container.scrollTo({ top: container.scrollHeight, behavior });
    } else {
      messagesEndRef.current?.scrollIntoView({ behavior, block: 'end' });
    }
  }, []);

  const requests = historyData?.requests ?? [];
  const latestRound = requests.length > 0 ? requests[requests.length - 1] : null;

  // Determine read-only status and reason
  const readOnlyReason = useMemo(() => {
    if (!canAccess) return 'You do not have permission to reply in this conversation.';
    if (baseIdea?.isArchived) return 'This idea is archived. Replies are disabled.';
    if (baseIdea?.status === 'Approved') return 'This idea is approved. Conversation is read-only.';
    if (latestRound && latestRound.status !== 'OPEN') {
      return `Change Request #${latestRound.requestNumber} is ${latestRound.status.toLowerCase()}. Replies are disabled.`;
    }
    if (!latestRound) return 'No open change request is available for replies.';
    return null;
  }, [canAccess, baseIdea?.isArchived, baseIdea?.status, latestRound]);

  // Other participant's name & avatar for the header
  const otherParticipant = useMemo(() => {
    const allMessages = requests.flatMap((r) => r.messages);
    const otherMsg = [...allMessages].reverse().find((m) => !m.isMine && m.senderName?.trim());
    if (otherMsg) {
      return {
        name: otherMsg.senderName.trim(),
        role: otherMsg.senderRole?.trim() || '',
      };
    }
    if (canReview) {
      return {
        name: baseIdea?.proposerName?.trim() || 'Submitter',
        role: 'Submitter',
      };
    }
    const creatorName = latestRound?.createdBy?.name?.trim();
    return {
      name: creatorName || 'Admin',
      role: 'Admin',
    };
  }, [requests, canReview, baseIdea?.proposerName, latestRound?.createdBy?.name]);

  // Build grouped timeline items (date chips, round chips, grouped messages)
  const timelineItems = useMemo<FlattenedItem[]>(() => {
    const items: FlattenedItem[] = [];
    let lastDateKey = '';

    for (const round of requests) {
      const roundDateKey = getDateKey(round.createdAt);
      if (roundDateKey !== 'unknown' && roundDateKey !== lastDateKey && round.messages.length === 0) {
        items.push({
          kind: 'date',
          key: `date-round-${round.id}`,
          label: formatDateChip(round.createdAt),
        });
        lastDateKey = roundDateKey;
      }

      const roundMeta = getRoundStatusMeta(round.status);
      items.push({
        kind: 'round',
        key: `round-${round.id}`,
        label: `Change Request #${round.requestNumber} · ${roundMeta.label}`,
        round,
      });

      const msgs =
        pendingMessage && latestRound && round.id === latestRound.id
          ? [...round.messages, pendingMessage]
          : round.messages;

      let prevSenderKey = '';
      msgs.forEach((msg, idx) => {
        const msgDateKey = getDateKey(msg.createdAt);
        if (msgDateKey !== 'unknown' && msgDateKey !== lastDateKey) {
          items.push({
            kind: 'date',
            key: `date-${round.id}-${msg.id}`,
            label: formatDateChip(msg.createdAt),
          });
          lastDateKey = msgDateKey;
          prevSenderKey = '';
        }

        const senderKey = `${msg.isMine ? 'mine' : 'other'}:${msg.senderName}`;
        const isGroupFirst = idx === 0 || senderKey !== prevSenderKey;
        const isPending = Boolean(pendingMessage && msg.id === pendingMessage.id);

        items.push({
          kind: 'message',
          key: msg.id,
          message: msg,
          roundId: round.id,
          isFirstInRound: idx === 0,
          showGroupHeader: isGroupFirst,
          isGroupFirst,
          isPending,
        });
        prevSenderKey = senderKey;
      });
    }

    return items;
  }, [requests, pendingMessage, latestRound]);

  // Open scrolled directly to the latest message
  useEffect(() => {
    if (historyStatus !== 'loaded' || requests.length === 0) return;
    if (!didInitialScrollRef.current) {
      didInitialScrollRef.current = true;
      window.requestAnimationFrame(() => scrollToBottom('auto'));
    }
  }, [historyStatus, requests.length, scrollToBottom]);

  // Scroll to bottom when pending bubble appears
  useEffect(() => {
    if (!pendingMessage) return;
    window.requestAnimationFrame(() => scrollToBottom('smooth'));
  }, [pendingMessage, scrollToBottom]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 160);
  };

  const handleBack = () => {
    const target = state?.returnTo || ROUTES.admin.ideaApprovals;
    navigate(target, {
      state: ideaId ? { reopenIdeaId: ideaId } : undefined,
    });
  };

  const submitMessage = async (textToSend: string) => {
    if (!latestRound || readOnlyReason || sendingRef.current) return;
    const trimmed = textToSend.trim();
    if (!trimmed) return;

    sendingRef.current = true;
    setSending(true);
    setSendError(null);
    setLastFailedText(null);

    const tempId = `pending-${Date.now()}`;
    const optimistic: IdeaChangeRequestMessage = {
      id: tempId,
      senderName: sessionUserName,
      senderRole: canReview ? 'ADMIN' : 'USER',
      messageType: 'MESSAGE',
      message: trimmed,
      createdAt: new Date().toISOString(),
      isMine: true,
    };
    setPendingMessage(optimistic);
    setDraft('');

    try {
      const sent = await postChangeRequestMessage(ideaId, latestRound.id, trimmed, {
        messageType: 'MESSAGE',
        fallbackSenderName: sessionUserName,
      });

      setHistoryData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          historyCount: prev.historyCount + 1,
          requests: prev.requests.map((r) =>
            r.id === latestRound.id
              ? {
                  ...r,
                  messages: r.messages.some((m) => m.id === sent.id)
                    ? r.messages
                    : [...r.messages, sent],
                }
              : r,
          ),
        };
      });
      setPendingMessage(null);
      window.requestAnimationFrame(() => scrollToBottom('smooth'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send message.';
      setPendingMessage(null);
      setSendError(msg);
      setLastFailedText(trimmed);
      // Keep the user's text in the composer so nothing is lost.
      setDraft((curr) => (curr.trim() ? curr : trimmed));
      onNotify?.(msg, 'error');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      if (isDesktopEnterToSend()) {
        e.preventDefault();
        if (draft.trim() && !sendingRef.current && !readOnlyReason) {
          void submitMessage(draft);
        }
      }
    }
  };

  const fullDescription = (baseIdea?.fullDescription ?? baseIdea?.summary ?? '').trim();

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-canvas text-ink">
      {/* Zone 1: Fixed Header */}
      <header className="shrink-0 z-20 border-b border-line bg-surface shadow-[var(--token-shadow-card)]">
        <div className="max-w-[1160px] mx-auto flex items-center justify-between gap-2.5 sm:gap-4 px-3 sm:px-5 py-2.5">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Back to idea details"
              title="Back to idea"
              className="shrink-0 w-9 h-9 inline-flex items-center justify-center rounded-full text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
            >
              <span className="material-symbols-outlined text-[21px]" aria-hidden="true">
                arrow_back
              </span>
            </button>

            <Avatar
              name={otherParticipant.name}
              size="sm"
              accent={canReview ? 'neutral' : 'admin'}
            />

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-headline text-[15px] sm:text-title-md text-ink font-semibold truncate">
                  {otherParticipant.name}
                </span>
                {otherParticipant.role && (
                  <span className="hidden md:inline-block font-label text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-surface-subtle border border-line text-ink-muted shrink-0">
                    {otherParticipant.role}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 min-w-0 mt-0.5">
                <p
                  className="font-body text-[12px] sm:text-body-sm text-ink-muted truncate"
                  title={baseIdea?.title || 'Idea'}
                >
                  {baseIdea?.title || 'Loading idea...'}
                </p>
                {baseIdea?.status && (
                  <span className="sm:hidden shrink-0">
                    <StatusChip tone={getIdeaStatusTone(baseIdea.status)} label={baseIdea.status} />
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="shrink-0 flex items-center gap-2 sm:gap-2.5">
            {baseIdea?.status && (
              <div className="hidden sm:flex items-center">
                <StatusChip tone={getIdeaStatusTone(baseIdea.status)} label={baseIdea.status} />
              </div>
            )}
            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              aria-label="Open idea details"
              aria-expanded={infoOpen}
              title="Idea details"
              className={`w-9 h-9 inline-flex items-center justify-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 ${
                infoOpen
                  ? 'border-brand/40 bg-brand-tint text-brand-ink'
                  : 'border-line bg-surface hover:bg-surface-subtle text-ink-muted hover:text-ink'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                info
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Zone 2: Scrollable Messages Area with subtle background pattern */}
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6"
          style={{
            backgroundImage:
              'radial-gradient(color-mix(in srgb, var(--token-ink) 6%, transparent) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        >
          <div className="max-w-[900px] mx-auto w-full py-5 pb-6 flex flex-col">
            {historyStatus === 'loading' && <ChatLoadingSkeleton />}

            {historyStatus === 'error' && (
              <div
                role="alert"
                className="my-10 mx-auto max-w-md w-full rounded-2xl border border-breached-border bg-surface p-6 text-center space-y-3 shadow-[var(--token-shadow-card)]"
              >
                <div className="w-11 h-11 mx-auto rounded-full bg-breached-bg border border-breached-border text-breached-ink inline-flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    error
                  </span>
                </div>
                <div className="space-y-1">
                  <h2 className="font-headline text-title-md text-ink">
                    Couldn&apos;t load conversation
                  </h2>
                  <p className="font-body text-body-sm text-ink-muted">
                    {historyError || 'Something went wrong while loading change requests.'}
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleBack}
                    className="px-4 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-medium transition-colors"
                  >
                    Back to idea
                  </button>
                  <button
                    type="button"
                    onClick={() => setRetryToken((n) => n + 1)}
                    className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-sm font-semibold transition-colors"
                  >
                    Retry
                  </button>
                </div>
              </div>
            )}

            {historyStatus === 'loaded' && requests.length === 0 && (
              <div className="my-12 mx-auto max-w-md w-full rounded-2xl border border-line bg-surface p-7 text-center space-y-3 shadow-[var(--token-shadow-card)]">
                <div className="w-12 h-12 mx-auto rounded-full bg-surface-subtle border border-line text-ink-muted inline-flex items-center justify-center">
                  <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                    chat_bubble_outline
                  </span>
                </div>
                <h2 className="font-headline text-title-md text-ink">No change requests yet</h2>
                <p className="font-body text-body-sm text-ink-muted">
                  {canReview
                    ? "You haven't requested any changes for this idea."
                    : 'No changes have been requested for your idea.'}
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={handleBack}
                    className="px-4 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-medium transition-colors"
                  >
                    Back to idea
                  </button>
                </div>
              </div>
            )}

            {historyStatus === 'loaded' &&
              timelineItems.map((item) => {
                if (item.kind === 'date' && item.label) {
                  return (
                    <div key={item.key} className="my-3 flex justify-center">
                      <span className="px-3 py-1 rounded-full bg-surface/95 border border-line text-ink-muted font-label text-[11px] font-medium shadow-[var(--token-shadow-card)] backdrop-blur-sm">
                        {item.label}
                      </span>
                    </div>
                  );
                }

                if (item.kind === 'round' && item.round && item.label) {
                  const meta = getRoundStatusMeta(item.round.status);
                  return (
                    <div key={item.key} className="my-3.5 flex justify-center">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border font-label text-[11px] font-semibold shadow-[var(--token-shadow-card)] ${meta.chipClass}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`}
                        />
                        <span>{item.label}</span>
                      </span>
                    </div>
                  );
                }

                if (item.kind === 'message' && item.message) {
                  return (
                    <ChatBubble
                      key={item.key}
                      message={item.message}
                      isFirstInRound={Boolean(item.isFirstInRound)}
                      showGroupHeader={Boolean(item.showGroupHeader)}
                      isGroupFirst={Boolean(item.isGroupFirst)}
                      isPending={item.isPending}
                    />
                  );
                }

                return null;
              })}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Floating scroll-to-bottom button */}
        {showScrollBottom && (
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            aria-label="Scroll to latest message"
            title="Scroll to bottom"
            className="fixed sm:absolute bottom-24 sm:bottom-4 right-4 sm:right-6 z-10 w-10 h-10 rounded-full border border-line bg-surface hover:bg-surface-subtle text-ink shadow-[var(--token-shadow-lift)] inline-flex items-center justify-center transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              arrow_downward
            </span>
          </button>
        )}
      </div>

      {/* Zone 3: Fixed Composer */}
      <footer className="shrink-0 z-20 border-t border-line bg-surface px-3 sm:px-6 py-2.5 sm:py-3">
        <div className="max-w-[900px] mx-auto w-full">
          {readOnlyReason ? (
            <div className="flex items-center justify-center gap-2 py-2 px-3.5 rounded-full bg-surface-subtle border border-line text-ink-muted font-body text-body-sm">
              <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                lock
              </span>
              <span className="text-center">{readOnlyReason}</span>
            </div>
          ) : (
            <div className="space-y-2">
              {sendError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-breached-border bg-breached-bg px-3 py-2 text-[12.5px] text-breached-ink"
                >
                  <span className="min-w-0 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                      error
                    </span>
                    <span className="break-words">{sendError}</span>
                  </span>
                  {lastFailedText && (
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => void submitMessage(draft.trim() || lastFailedText)}
                      className="shrink-0 px-2.5 py-1 rounded-lg border border-breached-border bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-semibold transition-colors disabled:opacity-50"
                    >
                      Retry
                    </button>
                  )}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitMessage(draft);
                }}
                className="flex items-end gap-2.5"
              >
                <div className="flex-1 min-w-0 flex items-end rounded-[22px] border border-line bg-surface-subtle focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20 transition-all px-4 py-1">
                  <textarea
                    ref={composerRef}
                    rows={1}
                    value={draft}
                    disabled={sending}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      if (sendError) setSendError(null);
                    }}
                    onKeyDown={handleComposerKeyDown}
                    placeholder="Write a message..."
                    aria-label="Write a message"
                    className="w-full py-1.5 bg-transparent text-[14.5px] leading-[1.45] text-ink placeholder:text-ink-subtle focus:outline-none resize-none disabled:opacity-60"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!draft.trim() || sending}
                  aria-label="Send message"
                  title="Send message"
                  className="shrink-0 w-10 h-10 rounded-full bg-brand hover:bg-brand-hover text-brand-on inline-flex items-center justify-center shadow-[var(--token-shadow-card)] transition-colors disabled:opacity-45 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
                >
                  {sending ? (
                    <span
                      aria-hidden="true"
                      className="w-4 h-4 rounded-full border-2 border-brand-on border-t-transparent animate-spin"
                    />
                  ) : (
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      send
                    </span>
                  )}
                </button>
              </form>
            </div>
          )}
        </div>
      </footer>

      {/* Slide-over Idea Details Drawer */}
      {infoOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="chatIdeaInfoDrawerTitle"
          className="fixed inset-0 z-50 flex justify-end bg-backdrop backdrop-blur-[2px] transition-opacity"
          onClick={() => setInfoOpen(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="h-full w-full max-w-[440px] bg-surface border-l border-line shadow-[var(--token-shadow-modal)] flex flex-col overflow-hidden"
          >
            <header className="shrink-0 flex items-start justify-between gap-3 px-5 py-4 border-b border-line bg-surface">
              <div className="min-w-0 space-y-1.5">
                <h2
                  id="chatIdeaInfoDrawerTitle"
                  className="font-headline text-title-md text-ink break-words"
                >
                  {baseIdea?.title || 'Idea Details'}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  {baseIdea?.status && (
                    <StatusChip
                      tone={getIdeaStatusTone(baseIdea.status)}
                      label={baseIdea.status}
                    />
                  )}
                  {baseIdea?.isArchived && <StatusChip tone="hold" label="Archived" />}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInfoOpen(false)}
                aria-label="Close idea details drawer"
                className="shrink-0 w-8 h-8 inline-flex items-center justify-center rounded-full text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <div className="shrink-0 px-5 py-3 border-b border-line bg-surface-subtle space-y-1.5 text-body-sm">
              <div className="flex items-center gap-2 text-ink">
                <Avatar name={baseIdea?.proposerName || '?'} size="xs" accent="neutral" />
                <span className="font-label text-label-sm font-semibold truncate">
                  {baseIdea?.proposerName?.trim() || NOT_PROVIDED}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-muted">
                <span className="inline-flex items-center gap-1 min-w-0 truncate">
                  <span className="material-symbols-outlined text-[14px] shrink-0" aria-hidden="true">
                    mail
                  </span>
                  <span className={baseIdea?.proposerEmail?.trim() ? 'truncate' : 'italic'}>
                    {baseIdea?.proposerEmail?.trim() || NOT_PROVIDED}
                  </span>
                </span>
                {baseIdea?.createdAt?.trim() && (
                  <span className="inline-flex items-center gap-1 tabular-nums whitespace-nowrap">
                    <span className="material-symbols-outlined text-[14px] shrink-0" aria-hidden="true">
                      calendar_today
                    </span>
                    <span>{baseIdea.createdAt.trim()}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">
              <DetailInfoSection
                heading="Full Description"
                value={fullDescription}
                accentColor="var(--tone-teal)"
                icon="description"
              />
              <DetailInfoSection
                heading="Problem Statement"
                value={baseIdea?.problemStatement}
                accentColor="var(--tone-amber)"
                icon="report_problem"
              />
              <DetailInfoSection
                heading="Proposed Solution"
                value={baseIdea?.proposedSolution}
                accentColor="var(--tone-blue)"
                icon="lightbulb"
              />
              <DetailInfoSection
                heading="Expected Benefits"
                value={baseIdea?.expectedBenefits}
                accentColor="var(--tone-green)"
                icon="trending_up"
              />
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
