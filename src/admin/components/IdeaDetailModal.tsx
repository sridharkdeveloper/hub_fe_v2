import { useEffect, useRef } from 'react';
import type { IdeaItem, IdeaStatus } from '../types';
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
}

const NOT_PROVIDED = 'Not provided';

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return NOT_PROVIDED;
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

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

function FieldBlock({ label, value }: { label: string; value?: string | null }) {
  const cleaned = value?.trim() ?? '';
  return (
    <div className="space-y-1">
      <h4 className="font-label text-label-sm font-semibold text-ink-muted">{label}</h4>
      <p
        className={`font-body text-body-sm whitespace-pre-wrap break-words ${
          cleaned ? 'text-ink' : 'text-ink-subtle italic'
        }`}
      >
        {cleaned || NOT_PROVIDED}
      </p>
    </div>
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
}: IdeaDetailModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const frame = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, idea?.id]);

  useEffect(() => {
    if (!isOpen || isBlockedByChildModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isBlockedByChildModal, onClose]);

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

  const displayTeam = idea.rawStage !== undefined ? idea.authorTeam : idea.proposerTeam;
  const teamDeptText = [displayTeam, idea.proposerDepartment?.trim()]
    .filter(Boolean)
    .join(' / ');

  const fullDescription = (idea.fullDescription ?? idea.summary ?? '').trim();
  const tags = idea.tags ?? [];
  const attachments = idea.attachments ?? [];
  const comments = idea.comments ?? [];
  const statusHistory = idea.statusHistory ?? [];
  const showReviewButtons =
    !idea.isArchived &&
    canReview &&
    (idea.status === 'Submitted' || idea.status === 'Changes Requested');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ideaDetailModalTitle"
      className="fixed inset-0 z-50 bg-backdrop backdrop-blur-sm flex items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="pm-modal-surface w-full h-[100dvh] sm:h-auto sm:max-h-[90dvh] sm:max-w-3xl sm:rounded-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed Header */}
        <header className="shrink-0 flex items-start justify-between gap-3 px-4 py-4 sm:px-6 border-b border-line bg-surface">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip tone={getStatusTone(idea.status)} label={idea.status} />
              {idea.isArchived && <StatusChip tone="hold" label="Archived" />}
            </div>
            <h2
              id="ideaDetailModalTitle"
              className="font-headline text-headline-md text-ink break-words"
            >
              {idea.title || NOT_PROVIDED}
            </h2>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close idea details"
            className="shrink-0 inline-flex items-center justify-center min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors"
          >
            <span className="material-symbols-outlined text-headline-md">close</span>
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-6 space-y-6">
          {isLoadingDetails && (
            <p
              role="status"
              className="font-label text-label-sm text-ink-muted flex items-center gap-2"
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
              className="rounded-xl border border-risk-border bg-risk-bg px-3.5 py-2.5 text-body-sm text-risk-ink flex flex-wrap items-center justify-between gap-2"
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
              className={`rounded-xl border p-3.5 text-body-sm ${
                idea.status === 'Rejected'
                  ? 'border-breached-border bg-breached-bg text-breached-ink'
                  : 'border-risk-border bg-risk-bg text-risk-ink'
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
            <div className="rounded-xl border border-brand/35 bg-brand-tint/45 px-3.5 py-2.5 text-body-sm text-ink flex flex-wrap items-center justify-between gap-2">
              <span>
                Assigned Captain: <strong>{idea.assignedCaptainName}</strong>
              </span>
              <span className="font-label text-label-sm text-brand-ink font-semibold">
                Stage 1 · Initiation
              </span>
            </div>
          )}

          {/* Submitter */}
          <section aria-label="Submitter" className="space-y-3">
            <h3 className="font-headline text-title-md text-ink">Submitter</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-surface-subtle border border-line">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar name={idea.proposerName || '?'} size="md" accent="neutral" />
                <div className="min-w-0">
                  <p className="font-label text-label-sm text-ink-muted">Name</p>
                  <p
                    className={`font-body text-body-sm font-medium truncate ${
                      idea.proposerName?.trim() ? 'text-ink' : 'text-ink-subtle italic'
                    }`}
                  >
                    {idea.proposerName?.trim() || NOT_PROVIDED}
                  </p>
                </div>
              </div>
              <FieldBlock label="Email" value={idea.proposerEmail} />
              <FieldBlock label="Team / Department" value={teamDeptText} />
              <FieldBlock label="Submission Date" value={idea.createdAt} />
            </div>
          </section>

          {/* Idea Details */}
          <section aria-label="Idea details" className="space-y-4">
            <h3 className="font-headline text-title-md text-ink">Idea Details</h3>
            <div className="space-y-4 p-4 rounded-xl bg-surface border border-line">
              <FieldBlock label="Full Description" value={fullDescription} />
              <FieldBlock label="Problem Statement" value={idea.problemStatement} />
              <FieldBlock label="Proposed Solution" value={idea.proposedSolution} />
              <FieldBlock label="Expected Benefits" value={idea.expectedBenefits} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-line">
                <FieldBlock label="Category" value={idea.domain} />
                <div className="space-y-1.5">
                  <h4 className="font-label text-label-sm font-semibold text-ink-muted">Tags</h4>
                  {tags.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {tags.map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-md border border-line bg-surface-subtle font-label text-label-sm text-ink"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="font-body text-body-sm text-ink-subtle italic">{NOT_PROVIDED}</p>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Attachments */}
          <section aria-label="Attachments" className="space-y-3">
            <h3 className="font-headline text-title-md text-ink">
              Attachments
              {attachments.length > 0
                ? ` (${attachments.length})`
                : idea.fileCount
                  ? ` (${idea.fileCount})`
                  : ''}
            </h3>
            {attachments.length === 0 ? (
              <p className="font-body text-body-sm text-ink-subtle italic px-4 py-3 rounded-xl bg-surface-subtle border border-line">
                {idea.fileCount
                  ? `${idea.fileCount} ${idea.fileCount === 1 ? 'file' : 'files'} attached — details ${NOT_PROVIDED.toLowerCase()}.`
                  : NOT_PROVIDED}
              </p>
            ) : (
              <ul className="divide-y divide-line rounded-xl border border-line bg-surface overflow-hidden">
                {attachments.map((att) => {
                  const safeUrl = getSafeAttachmentUrl(att.url);
                  return (
                    <li
                      key={att.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className="material-symbols-outlined text-[20px] text-ink-muted shrink-0 mt-0.5"
                          aria-hidden="true"
                        >
                          attach_file
                        </span>
                        <div className="min-w-0">
                          <p className="font-label text-label-md font-medium text-ink break-words">
                            {att.name || NOT_PROVIDED}
                          </p>
                          <p className="font-body text-label-sm text-ink-muted tabular-nums">
                            {att.type || NOT_PROVIDED} · {formatFileSize(att.sizeBytes)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {safeUrl ? (
                          <>
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-medium transition-colors"
                            >
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                visibility
                              </span>
                              <span>View</span>
                            </a>
                            <a
                              href={safeUrl}
                              download={att.name}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold transition-colors"
                            >
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                download
                              </span>
                              <span>Download</span>
                            </a>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled
                              title="File link not provided"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line bg-surface-subtle text-ink-subtle font-label text-label-sm cursor-not-allowed"
                            >
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                visibility
                              </span>
                              <span>View</span>
                            </button>
                            <button
                              type="button"
                              disabled
                              title="File link not provided"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line bg-surface-subtle text-ink-subtle font-label text-label-sm cursor-not-allowed"
                            >
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                download
                              </span>
                              <span>Download</span>
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Activity */}
          <section aria-label="Activity" className="space-y-4">
            <h3 className="font-headline text-title-md text-ink">Activity</h3>

            <div className="p-4 rounded-xl bg-surface-subtle border border-line flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="font-label text-label-sm font-semibold text-ink-muted">
                  Upvotes
                </span>
                <LikeButton
                  liked={isLiked}
                  count={likeCount}
                  labelContext={idea.title}
                  onToggle={onToggleLike ? () => onToggleLike(idea.id) : undefined}
                  disabled={!onToggleLike}
                  size="sm"
                />
              </div>
              <span className="font-label text-label-sm text-ink-muted tabular-nums">
                {comments.length > 0 ? comments.length : (idea.commentCount ?? 0)}{' '}
                {(comments.length > 0 ? comments.length : (idea.commentCount ?? 0)) === 1
                  ? 'comment'
                  : 'comments'}
              </span>
            </div>

            <div className="space-y-2.5">
              <h4 className="font-label text-label-sm font-semibold text-ink-muted">Comments</h4>
              {comments.length === 0 ? (
                <p className="font-body text-body-sm text-ink-subtle italic px-4 py-3 rounded-xl bg-surface-subtle border border-line">
                  {idea.commentCount
                    ? `${idea.commentCount} ${idea.commentCount === 1 ? 'comment' : 'comments'} — details ${NOT_PROVIDED.toLowerCase()}.`
                    : NOT_PROVIDED}
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {comments.map((comment) => (
                    <li
                      key={comment.id}
                      className="p-3.5 rounded-xl bg-surface border border-line space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar name={comment.authorName} size="xs" accent="neutral" />
                          <span className="font-label text-label-sm font-semibold text-ink truncate">
                            {comment.authorName}
                          </span>
                        </div>
                        <span className="font-label text-label-sm text-ink-muted tabular-nums">
                          {comment.createdAt || NOT_PROVIDED}
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-ink whitespace-pre-wrap break-words">
                        {comment.body}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2.5">
              <h4 className="font-label text-label-sm font-semibold text-ink-muted">
                Status History
              </h4>
              {statusHistory.length === 0 ? (
                <p className="font-body text-body-sm text-ink-subtle italic px-4 py-3 rounded-xl bg-surface-subtle border border-line">
                  {NOT_PROVIDED}
                </p>
              ) : (
                <ol className="divide-y divide-line rounded-xl border border-line bg-surface">
                  {statusHistory.map((entry) => (
                    <li key={entry.id} className="p-3.5 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusChip tone={getStatusTone(entry.status)} label={entry.status} />
                          <span className="font-label text-label-sm font-medium text-ink">
                            {entry.actorName || NOT_PROVIDED}
                          </span>
                        </div>
                        <span className="font-label text-label-sm text-ink-muted tabular-nums">
                          {entry.timestamp || NOT_PROVIDED}
                        </span>
                      </div>
                      {entry.note && (
                        <p className="font-body text-body-sm text-ink-muted whitespace-pre-wrap">
                          {entry.note}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>
        </div>

        {/* Fixed Footer */}
        <footer className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 px-4 py-3.5 sm:px-6 border-t border-line bg-surface">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-medium transition-colors whitespace-nowrap"
          >
            Close
          </button>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {showReviewButtons && (
              <>
                <button
                  type="button"
                  onClick={() => onRequestApprove(idea)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px]">check_circle</span>
                  <span>Approve</span>
                </button>
                <button
                  type="button"
                  onClick={() => onRequestReason(idea, 'Changes Requested')}
                  className="px-3 py-2 rounded-lg border border-risk-border text-risk-ink hover:bg-risk-bg font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Request Changes
                </button>
                <button
                  type="button"
                  onClick={() => onRequestReason(idea, 'Rejected')}
                  className="px-3 py-2 rounded-lg border border-breached-border text-breached-ink hover:bg-breached-bg font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Reject
                </button>
              </>
            )}

            {canCreateIdea && !idea.isArchived && idea.status === 'Changes Requested' && (
              <button
                type="button"
                onClick={() => onResubmit(idea.id)}
                className="px-3 py-2 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
              >
                Resubmit Idea
              </button>
            )}

            {idea.status === 'Approved' && idea.promotedProjectId && (
              <button
                type="button"
                onClick={() => onOpenProject(idea.promotedProjectId!)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
              >
                <span>Open Project</span>
                <span className="material-symbols-outlined text-body-md">arrow_forward</span>
              </button>
            )}

            {canArchive && (
              <button
                type="button"
                onClick={() => onArchive(idea.id)}
                className="px-3 py-2 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle font-label text-label-sm transition-colors whitespace-nowrap"
              >
                Archive
              </button>
            )}

            {canUnarchive && (
              <button
                type="button"
                onClick={() => onUnarchive(idea.id)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]">unarchive</span>
                <span>Unarchive</span>
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
