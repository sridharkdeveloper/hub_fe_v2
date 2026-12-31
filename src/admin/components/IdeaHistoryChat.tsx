import { useEffect, useRef, useState } from 'react';
import type {
  ChangeRequestStatus,
  IdeaChangeRequestHistory,
  IdeaStatusHistoryEntry,
} from '../types';
import { StatusChip, type StatusTone } from './DesignPrimitives';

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

function getRoundStatusTone(status: ChangeRequestStatus): StatusTone {
  if (status === 'RESOLVED') return 'done';
  if (status === 'CLOSED') return 'hold';
  return 'risk';
}

function formatMessageTime(raw?: string | null): string {
  const cleaned = raw?.trim() ?? '';
  if (!cleaned) return '';
  const parsed = Date.parse(cleaned);
  if (!Number.isFinite(parsed)) return cleaned;
  try {
    return new Date(parsed).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return cleaned;
  }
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
  const sendingRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const rounds = historyData?.requests ?? [];
  const latestRound = rounds.length > 0 ? rounds[rounds.length - 1] : null;
  const openRound = [...rounds].reverse().find((r) => r.status === 'OPEN') ?? null;
  const canReply = Boolean(isApiIdea && openRound && !isApprovedLocked && !isArchived);

  useEffect(() => {
    setDraft('');
    setSendError(null);
    setSending(false);
    sendingRef.current = false;
  }, [historyData?.ideaId]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 104)}px`;
  }, [draft, canReply]);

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

  if (!isApiIdea) {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3">
        {legacyStatusHistory.length === 0 ? (
          <p className="font-body text-body-sm text-ink-subtle py-8 text-center">
            No change-request conversations yet.
          </p>
        ) : (
          <ol className="divide-y divide-line">
            {legacyStatusHistory.map((entry) => (
              <li key={entry.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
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
      setSendError('Please enter a message.');
      return;
    }

    sendingRef.current = true;
    setSending(true);
    setSendError(null);
    try {
      await onSendMessage(openRound.id, trimmed);
      setDraft('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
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
      {/* 1. Pinned round summary header */}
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
              tone={getRoundStatusTone(latestRound.status)}
              label={latestRound.status}
            />
            {rounds.length > 1 && (
              <span className="font-label text-[11px] text-ink-muted tabular-nums">
                {rounds.length} rounds
              </span>
            )}
          </div>
        </div>
      )}

      {/* 2. Independently scrolling messages area */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 py-2.5 space-y-3">
        {(historyStatus === 'idle' || historyStatus === 'loading') && (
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
              onClick={onRetry}
              className="px-3 py-1.5 rounded-lg border border-breached-border bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-semibold transition-colors"
            >
              Retry
            </button>
          </div>
        )}

        {historyStatus === 'loaded' && rounds.length === 0 && (
          <div className="h-full min-h-[180px] flex items-center justify-center px-4">
            <p className="font-body text-body-sm text-ink-subtle text-center">
              No change-request conversations yet.
            </p>
          </div>
        )}

        {historyStatus === 'loaded' && rounds.length > 0 && (
          <div className="space-y-3">
            {rounds.map((round, idx) => {
              const isLatest = idx === rounds.length - 1;
              return (
                <section
                  key={round.id}
                  aria-label={`Change Request #${round.requestNumber}`}
                  className={idx > 0 ? 'pt-2 border-t border-line/80 space-y-2' : 'space-y-2'}
                >
                  {/* Compact round separator header */}
                  <div
                    className={`flex items-center justify-between gap-2 px-2 py-1 rounded-md ${
                      isLatest
                        ? 'bg-brand-tint/20 border-l-2 border-brand'
                        : 'bg-surface-subtle/60 border-l-2 border-line'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-label text-[11px] font-semibold text-ink truncate">
                        Change Request #{round.requestNumber}
                      </span>
                      {isLatest && (
                        <span className="font-label text-[9px] font-bold uppercase tracking-wider px-1 py-0.5 rounded bg-brand-tint text-brand-ink shrink-0">
                          Latest
                        </span>
                      )}
                    </div>
                    <StatusChip
                      tone={getRoundStatusTone(round.status)}
                      label={round.status}
                    />
                  </div>

                  {round.messages.length === 0 ? (
                    <p className="font-body text-[12px] text-ink-subtle italic py-1 text-center">
                      No messages in this round yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {round.messages.map((msg) => {
                        const isMine = msg.isMine;
                        const timeLabel = formatMessageTime(msg.createdAt);
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                          >
                            <div
                              className={`max-w-[85%] rounded-xl px-2.5 py-1.5 space-y-1 ${
                                isMine
                                  ? 'bg-brand-tint border border-brand/35 text-ink rounded-br-sm'
                                  : 'bg-surface-subtle border border-line text-ink rounded-bl-sm'
                              }`}
                            >
                              <div className="flex items-baseline justify-between gap-2">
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
                                <span className="inline-block font-label text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-risk-bg border border-risk-border text-risk-ink">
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
        <div ref={messagesEndRef} />
      </div>

      {/* 3. Fixed message composer (or read-only indicator) */}
      {historyStatus === 'loaded' && canReply && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="shrink-0 p-2 border-t border-line bg-surface space-y-1.5"
        >
          {sendError && (
            <p role="alert" className="font-body text-[11px] text-breached-ink px-0.5">
              {sendError}
            </p>
          )}
          <div className="flex items-end gap-1.5">
            <textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              disabled={sending}
              onChange={(e) => {
                setDraft(e.target.value);
                if (sendError) setSendError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
              placeholder="Type a message..."
              aria-label="Type a message"
              className="flex-1 min-w-0 max-h-[104px] px-2.5 py-1.5 rounded-lg border border-line bg-surface-subtle text-body-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none resize-none overflow-y-auto disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              aria-label="Send message"
              title="Send message"
              className="shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-lg bg-brand hover:bg-brand-hover text-brand-on transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span
                aria-hidden="true"
                className={`material-symbols-outlined text-[17px] ${sending ? 'animate-spin' : ''}`}
              >
                {sending ? 'progress_activity' : 'send'}
              </span>
            </button>
          </div>
        </form>
      )}

      {historyStatus === 'loaded' && !canReply && rounds.length > 0 && (
        <div className="shrink-0 px-3 py-2 border-t border-line bg-surface-subtle/60 text-center font-label text-[11px] text-ink-muted">
          {isApprovedLocked
            ? 'This idea is approved. Conversation is read-only.'
            : isArchived
              ? 'This idea is archived. Conversation is read-only.'
              : latestRound?.status === 'CLOSED'
                ? 'This change request is closed. Conversation is read-only.'
                : 'This change request is resolved. Conversation is read-only.'}
        </div>
      )}
    </div>
  );
}
