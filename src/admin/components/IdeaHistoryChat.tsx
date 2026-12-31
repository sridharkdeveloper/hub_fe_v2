import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ChangeRequestStatus,
  IdeaChangeRequestHistory,
  IdeaChangeRequestMessage,
  IdeaStatusHistoryEntry,
} from '../types';
import { Avatar, StatusChip, type StatusTone } from './DesignPrimitives';

interface IdeaHistoryChatProps {
  isApiIdea: boolean;
  isApprovedLocked: boolean;
  isArchived: boolean;
  historyData: IdeaChangeRequestHistory | null;
  historyStatus: 'idle' | 'loading' | 'loaded' | 'error';
  historyError: string | null;
  onRetry: () => void;
  onSendMessage: (changeRequestId: string, message: string) => Promise<void>;
  scrollSignal: number;
  legacyStatusHistory?: IdeaStatusHistoryEntry[];
  getIdeaStatusTone: (status: IdeaStatusHistoryEntry['status']) => StatusTone;
}

const URL_RE = /(https?:\/\/[^\s<]+)/g;
const LONG_MESSAGE_LINE_THRESHOLD = 8;
const LONG_MESSAGE_CHAR_THRESHOLD = 520;

function getRoundStatusTone(status: ChangeRequestStatus): StatusTone {
  if (status === 'RESOLVED') return 'done';
  if (status === 'CLOSED') return 'hold';
  return 'risk';
}

function formatDateOnly(raw?: string | null): string {
  const cleaned = raw?.trim() ?? '';
  if (!cleaned) return '';
  const parsed = Date.parse(cleaned);
  if (!Number.isFinite(parsed)) return cleaned;
  try {
    return new Date(parsed).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return cleaned;
  }
}

function formatMessageDateTime(raw?: string | null): string {
  const cleaned = raw?.trim() ?? '';
  if (!cleaned) return '';
  const parsed = Date.parse(cleaned);
  if (!Number.isFinite(parsed)) return cleaned;
  try {
    return new Date(parsed).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return cleaned;
  }
}

function getDateKey(raw?: string | null): string {
  const cleaned = raw?.trim() ?? '';
  if (!cleaned) return '';
  const parsed = Date.parse(cleaned);
  if (!Number.isFinite(parsed)) return '';
  const d = new Date(parsed);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function getDateSeparatorLabel(raw?: string | null): string {
  const cleaned = raw?.trim() ?? '';
  if (!cleaned) return '';
  const parsed = Date.parse(cleaned);
  if (!Number.isFinite(parsed)) return cleaned;
  const target = new Date(parsed);
  const now = new Date();
  const isSameDay =
    target.getFullYear() === now.getFullYear() &&
    target.getMonth() === now.getMonth() &&
    target.getDate() === now.getDate();
  if (isSameDay) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    target.getFullYear() === yesterday.getFullYear() &&
    target.getMonth() === yesterday.getMonth() &&
    target.getDate() === yesterday.getDate();
  if (isYesterday) return 'Yesterday';
  return formatDateOnly(cleaned);
}

function formatRoleLabel(role?: string, isMine?: boolean): string | null {
  const normalized = (role ?? '').trim().toUpperCase();
  if (normalized === 'ADMIN' || normalized === 'SUPER_ADMIN') return 'Admin';
  if (normalized === 'SUBMITTER' || normalized === 'USER' || normalized === 'AUTHOR') {
    return 'Submitter';
  }
  if (normalized) {
    return normalized.charAt(0) + normalized.slice(1).toLowerCase().replace(/_/g, ' ');
  }
  return isMine ? 'Admin' : null;
}

function isAdminMessage(msg: IdeaChangeRequestMessage): boolean {
  const normalized = (msg.senderRole ?? '').trim().toUpperCase();
  if (normalized === 'ADMIN' || normalized === 'SUPER_ADMIN') return true;
  if (normalized === 'SUBMITTER' || normalized === 'USER' || normalized === 'AUTHOR') {
    return false;
  }
  return msg.isMine;
}

function renderTextWithLinks(text: string) {
  const parts = text.split(URL_RE);
  return parts.map((part, idx) => {
    if (/^https?:\/\//i.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-brand-ink underline underline-offset-2 hover:opacity-80 break-all"
        >
          {part}
        </a>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function isLongMessage(text: string): boolean {
  const lineCount = text.split(/\r?\n/).length;
  return lineCount > LONG_MESSAGE_LINE_THRESHOLD || text.length > LONG_MESSAGE_CHAR_THRESHOLD;
}

function MessageItem({ message }: { message: IdeaChangeRequestMessage }) {
  const [expanded, setExpanded] = useState(false);
  const long = useMemo(() => isLongMessage(message.message), [message.message]);
  const adminRole = isAdminMessage(message);
  const roleLabel = formatRoleLabel(message.senderRole, message.isMine);
  const dateTimeLabel = formatMessageDateTime(message.createdAt);
  const isOriginalRequest = message.messageType === 'REQUEST';

  return (
    <article
      className={`w-full rounded-lg border border-line border-l-[3px] px-3.5 py-3 space-y-2 transition-colors ${
        adminRole
          ? 'border-l-brand bg-brand-tint/10'
          : 'border-l-ink-subtle/70 bg-surface'
      }`}
    >
      <header className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1">
        <div className="flex items-center gap-2 min-w-0">
          <Avatar
            name={message.senderName || '?'}
            size="xs"
            accent={adminRole ? 'admin' : 'neutral'}
          />
          <span className="font-label text-label-sm font-semibold text-ink truncate">
            {message.senderName}
          </span>
          {roleLabel && (
            <span
              className={`font-label text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded shrink-0 ${
                adminRole
                  ? 'bg-brand-tint text-brand-ink'
                  : 'bg-surface-subtle text-ink-muted border border-line'
              }`}
            >
              {roleLabel}
            </span>
          )}
          {isOriginalRequest && (
            <span className="font-label text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-risk-bg border border-risk-border text-risk-ink shrink-0">
              Original Request
            </span>
          )}
        </div>
        {dateTimeLabel && (
          <time
            dateTime={message.createdAt}
            className="font-label text-[11px] text-ink-muted tabular-nums shrink-0"
          >
            {dateTimeLabel}
          </time>
        )}
      </header>

      <div className="pl-7 space-y-1.5 min-w-0">
        <div
          className={`font-body text-body-sm leading-[1.6] text-ink whitespace-pre-wrap break-words ${
            long && !expanded ? 'line-clamp-[8]' : ''
          }`}
        >
          {renderTextWithLinks(message.message)}
        </div>
        {long && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="font-label text-[12px] font-semibold text-brand-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded"
          >
            {expanded ? 'Show less' : 'Show more'}
          </button>
        )}
      </div>
    </article>
  );
}

export function IdeaHistoryChat({
  isApiIdea,
  isApprovedLocked,
  isArchived,
  historyData,
  historyStatus,
  historyError,
  onRetry,
  onSendMessage,
  scrollSignal,
  legacyStatusHistory = [],
  getIdeaStatusTone,
}: IdeaHistoryChatProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [expandedRoundIds, setExpandedRoundIds] = useState<Record<string, boolean>>({});
  const sendingRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const rounds = historyData?.requests ?? [];
  const latestRound = rounds.length > 0 ? rounds[rounds.length - 1] : null;
  const openRound = [...rounds].reverse().find((r) => r.status === 'OPEN') ?? null;
  const canReply = Boolean(isApiIdea && openRound && !isApprovedLocked && !isArchived);

  // Reset composer when switching ideas.
  useEffect(() => {
    setDraft('');
    setSendError(null);
    setSending(false);
    sendingRef.current = false;
  }, [historyData?.ideaId]);

  // Default: older requests collapsed, latest request expanded.
  useEffect(() => {
    if (!latestRound) return;
    setExpandedRoundIds((prev) => {
      if (prev[latestRound.id] !== undefined) return prev;
      return { [latestRound.id]: true };
    });
  }, [historyData?.ideaId, latestRound?.id]);

  // Auto-grow reply textarea from 3 lines up to ~10 lines (240px), then scroll.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(Math.max(el.scrollHeight, 76), 240);
    el.style.height = `${nextHeight}px`;
  }, [draft, canReply]);

  // Scroll to latest message when opened, after sending, or when a new request is created.
  useEffect(() => {
    if (historyStatus !== 'loaded') return;
    const frame = window.requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({
        behavior: scrollSignal > 0 ? 'smooth' : 'auto',
        block: 'end',
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [scrollSignal, historyStatus, historyData?.historyCount]);

  const toggleRound = (roundId: string) => {
    setExpandedRoundIds((prev) => ({
      ...prev,
      [roundId]: !prev[roundId],
    }));
  };

  if (!isApiIdea) {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-4">
        {legacyStatusHistory.length === 0 ? (
          <p className="font-body text-body-sm text-ink-subtle py-10 text-center">
            No change-request conversations yet.
          </p>
        ) : (
          <ol className="divide-y divide-line">
            {legacyStatusHistory.map((entry) => (
              <li key={entry.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <StatusChip tone={getIdeaStatusTone(entry.status)} label={entry.status} />
                  <span className="font-label text-[11px] text-ink-muted tabular-nums shrink-0">
                    {entry.timestamp || ''}
                  </span>
                </div>
                <p className="font-label text-label-sm font-medium text-ink">
                  {entry.actorName || 'Unknown'}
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
    );
  }

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!openRound || !canReply || sendingRef.current || sending) return;
    const trimmed = draft.trim();
    if (!trimmed) {
      setSendError('Please enter a message before sending.');
      return;
    }

    sendingRef.current = true;
    setSending(true);
    setSendError(null);
    try {
      await onSendMessage(openRound.id, trimmed);
      setDraft('');
      setExpandedRoundIds((prev) => ({ ...prev, [openRound.id]: true }));
      if (textareaRef.current) {
        textareaRef.current.style.height = '76px';
      }
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Scrollable full-width thread area — one header per request, no duplicate banner */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 py-3 space-y-4">
        {(historyStatus === 'idle' || historyStatus === 'loading') && (
          <div
            role="status"
            className="py-10 flex flex-col items-center justify-center gap-2 font-body text-body-sm text-ink-muted"
          >
            <span
              aria-hidden="true"
              className="w-5 h-5 rounded-full border-2 border-brand border-t-transparent animate-spin"
            />
            <span>Loading change requests...</span>
          </div>
        )}

        {historyStatus === 'error' && (
          <div
            role="alert"
            className="rounded-xl border border-breached-border bg-breached-bg p-4 space-y-2.5 text-body-sm text-breached-ink"
          >
            <div className="flex items-start gap-2">
              <span
                className="material-symbols-outlined text-[18px] shrink-0 mt-0.5"
                aria-hidden="true"
              >
                error
              </span>
              <span className="min-w-0 break-words">
                {historyError || 'Unable to load change requests.'}
              </span>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="px-3 py-1.5 rounded-lg border border-breached-border bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              Retry
            </button>
          </div>
        )}

        {historyStatus === 'loaded' && rounds.length === 0 && (
          <div className="h-full min-h-[200px] flex flex-col items-center justify-center gap-2 px-4 text-center">
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[32px] text-ink-subtle"
            >
              forum
            </span>
            <p className="font-body text-body-sm text-ink-subtle">
              No change-request conversations yet.
            </p>
          </div>
        )}

        {historyStatus === 'loaded' && rounds.length > 0 && (
          <div className="space-y-3">
            {rounds.map((round, idx) => {
              const isLatest = idx === rounds.length - 1;
              const isOpen = expandedRoundIds[round.id] ?? isLatest;
              const openedDate = formatDateOnly(round.createdAt);
              const messageCount = round.messages.length;

              return (
                <section
                  key={round.id}
                  aria-label={`Change Request #${round.requestNumber}`}
                  className="rounded-xl border border-line bg-surface-subtle/30 overflow-hidden"
                >
                  {/* Single compact collapsible header per request */}
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleRound(round.id)}
                    className="w-full flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-3.5 py-2.5 bg-surface-subtle/70 hover:bg-surface-subtle transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`material-symbols-outlined text-[18px] text-ink-muted transition-transform shrink-0 ${
                          isOpen ? 'rotate-90' : ''
                        }`}
                      >
                        chevron_right
                      </span>
                      <span className="font-label text-label-sm font-semibold text-ink whitespace-nowrap">
                        Change Request #{round.requestNumber}
                      </span>
                      <StatusChip
                        tone={getRoundStatusTone(round.status)}
                        label={round.status}
                      />
                      {isLatest && (
                        <span className="font-label text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-brand-tint text-brand-ink shrink-0">
                          Latest
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 font-label text-[11px] text-ink-muted min-w-0 pl-6 sm:pl-0">
                      <span className="truncate">
                        Opened by <strong className="font-medium text-ink">{round.createdBy.name}</strong>
                        {openedDate ? ` · ${openedDate}` : ''}
                      </span>
                      {!isOpen && (
                        <span className="shrink-0 tabular-nums text-ink-subtle">
                          · {messageCount} {messageCount === 1 ? 'message' : 'messages'}
                        </span>
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="p-3 space-y-2.5 border-t border-line bg-surface-subtle/15">
                      {round.messages.length === 0 ? (
                        <p className="font-body text-[12px] text-ink-subtle italic py-2 text-center">
                          No messages in this request yet.
                        </p>
                      ) : (
                        round.messages.map((msg, msgIdx) => {
                          const currentKey = getDateKey(msg.createdAt);
                          const prevKey =
                            msgIdx > 0 ? getDateKey(round.messages[msgIdx - 1].createdAt) : '';
                          const showDateSeparator = Boolean(currentKey && currentKey !== prevKey);

                          return (
                            <Fragment key={msg.id}>
                              {showDateSeparator && (
                                <div
                                  role="separator"
                                  aria-label={getDateSeparatorLabel(msg.createdAt)}
                                  className="flex items-center gap-2 py-1"
                                >
                                  <span className="flex-1 h-px bg-line" aria-hidden="true" />
                                  <span className="font-label text-[11px] font-medium text-ink-muted px-2">
                                    {getDateSeparatorLabel(msg.createdAt)}
                                  </span>
                                  <span className="flex-1 h-px bg-line" aria-hidden="true" />
                                </div>
                              )}
                              <MessageItem message={msg} />
                            </Fragment>
                          );
                        })
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Pinned full-width reply box (3 lines growing to ~10 lines) or read-only bar */}
      {historyStatus === 'loaded' && canReply && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="shrink-0 px-4 py-3 border-t border-line bg-surface space-y-2"
        >
          {sendError && (
            <div
              role="alert"
              className="flex items-start gap-1.5 rounded-lg border border-breached-border bg-breached-bg px-2.5 py-1.5 font-body text-[12px] text-breached-ink"
            >
              <span
                className="material-symbols-outlined text-[15px] shrink-0 mt-0.5"
                aria-hidden="true"
              >
                error
              </span>
              <span className="min-w-0 break-words">{sendError}</span>
            </div>
          )}

          <textarea
            ref={textareaRef}
            rows={3}
            value={draft}
            disabled={sending}
            onChange={(e) => {
              setDraft(e.target.value);
              if (sendError) setSendError(null);
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            placeholder="Write a reply..."
            aria-label="Reply to change request"
            className="w-full min-h-[76px] max-h-[240px] px-3 py-2 rounded-lg border border-line bg-surface-subtle text-body-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25 resize-none overflow-y-auto disabled:opacity-60"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-label text-[11px] text-ink-muted">
              Press <kbd className="px-1 py-0.5 rounded border border-line bg-surface-subtle font-mono text-[10px]">Ctrl/⌘ + Enter</kbd> to send · Enter for new line
            </span>
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              {sending ? (
                <>
                  <span
                    aria-hidden="true"
                    className="w-3.5 h-3.5 rounded-full border-2 border-brand-on border-t-transparent animate-spin"
                  />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    send
                  </span>
                  <span>Send Reply</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {historyStatus === 'loaded' && !canReply && rounds.length > 0 && (
        <div className="shrink-0 px-4 py-2.5 border-t border-line bg-surface-subtle/60 flex items-center justify-center gap-1.5 font-label text-[12px] text-ink-muted">
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
            lock
          </span>
          <span>
            {isApprovedLocked
              ? 'This idea is approved. Conversation is read-only.'
              : isArchived
                ? 'This idea is archived. Conversation is read-only.'
                : latestRound?.status === 'CLOSED'
                  ? 'This change request is closed. Conversation is read-only.'
                  : 'This change request is resolved. Conversation is read-only.'}
          </span>
        </div>
      )}
    </div>
  );
}
