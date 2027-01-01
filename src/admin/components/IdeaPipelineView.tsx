import { PageHeader } from './PageHeader';
import React, { useCallback, useRef, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Dropdown } from '../../shared/components/Dropdown';
import { buildAdminIdeaChangeRequestsPath, ROUTES } from '../../shared/routing/routes';
import {
  DirectoryEmployee,
  FunctionalTeamId,
  IdeaItem,
  IdeaStatus,
  RoleSession,
} from '../types';
import {
  ALLOWED_EMAIL_DOMAINS,
  FUNCTIONAL_TEAMS,
  getAllowedDomainError,
} from '../utils/workflow';
import { EmptyState, StatusChip, StatusTone } from './DesignPrimitives';
import { LikeButton } from './LikeButton';
import { isDevRoleSwitcherEnabled } from '../../shared/auth/permissions';
import { ApproveIdeaModal, ReasonModal } from './ProjectModals';
import { ConfirmDialogModal } from './DialogModals';
import { IdeaDetailModal } from './IdeaDetailModal';
import { RequestChangesModal } from './RequestChangesModal';
import { fetchAdminIdeaApprovalDetail, isAbortError } from '../services/adminIdeasService';

interface IdeaPipelineViewProps {
  ideas: IdeaItem[];
  employees: DirectoryEmployee[];
  projects: import('../types').Project[];
  allowedDomains?: string[];
  session: RoleSession;
  canCreateIdea?: boolean;
  canExecuteAdminActions?: boolean;
  resetSignal?: number;
  onSubmitIdea: (idea: Omit<IdeaItem, 'id' | 'status' | 'votes' | 'likedBy' | 'createdAt'>) => void;
  onReviewWithReason: (
    ideaId: string,
    status: Extract<IdeaStatus, 'Changes Requested' | 'Rejected'>,
    reason: string,
  ) => void;
  onResubmitIdea: (ideaId: string) => void;
  onApproveIdea: (idea: IdeaItem, captain: DirectoryEmployee) => void;
  onArchiveIdea: (ideaId: string) => void;
  onUnarchiveIdea: (ideaId: string) => void;
  onToggleLike?: (ideaId: string) => void;
  onIdeaStatusUpdated?: (
    ideaId: string,
    status: IdeaStatus,
    rawStage: string,
    reviewReason?: string,
  ) => void;
  onNotify?: (message: string, tone?: 'success' | 'error' | 'warning' | 'info') => void;
  onOpenProject: (projectId: string) => void;
  focusedIdeaId?: string | null;
  onClearFocusedIdea?: () => void;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

const STATUS_FILTERS: ('All' | IdeaStatus)[] = [
  'All',
  'Submitted',
  'Changes Requested',
  'Rejected',
  'Approved',
];

export function IdeaPipelineView({
  ideas,
  employees,
  projects,
  allowedDomains = [...ALLOWED_EMAIL_DOMAINS],
  session,
  canCreateIdea = false,
  canExecuteAdminActions = true,
  resetSignal = 0,
  onSubmitIdea,
  onReviewWithReason,
  onResubmitIdea,
  onApproveIdea,
  onArchiveIdea,
  onUnarchiveIdea,
  onToggleLike,
  onIdeaStatusUpdated,
  onNotify,
  onOpenProject,
  focusedIdeaId = null,
  onClearFocusedIdea,
  isLoading = false,
  error = null,
  onRetry,
}: IdeaPipelineViewProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | IdeaStatus>('All');
  const filterBarRef = useRef<HTMLDivElement>(null);

  // A summary card opens its ideas: filter the list and bring it into view.
  const showIdeas = (status: IdeaStatus) => {
    setSearchQuery('');
    setStatusFilter(status);
    requestAnimationFrame(() => {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      filterBarRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    });
  };
  const [showArchived, setShowArchived] = useState(false);

  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [domain, setDomain] = useState('Applied AI');
  const [proposerName, setProposerName] = useState(session.userName);
  const [proposerDepartment, setProposerDepartment] = useState('AI Innovation');
  const [proposerEmail, setProposerEmail] = useState(session.userEmail);
  const [proposerTeam, setProposerTeam] = useState<FunctionalTeamId>(session.functionalTeam || 'Spark Me');
  const [emailError, setEmailError] = useState<string | null>(null);

  const [reasonTarget, setReasonTarget] = useState<{
    idea: IdeaItem;
    status: Extract<IdeaStatus, 'Changes Requested' | 'Rejected'>;
  } | null>(null);
  const [requestChangesTarget, setRequestChangesTarget] = useState<IdeaItem | null>(null);
  const [approveTarget, setApproveTarget] = useState<IdeaItem | null>(null);
  const [selectedIdeaId, setSelectedIdeaId] = useState<string | null>(null);
  const [detailCache, setDetailCache] = useState<Record<string, Partial<IdeaItem>>>({});
  const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailRetryToken, setDetailRetryToken] = useState(0);
  const lastTriggerIdeaIdRef = useRef<string | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);

  const openIdeaDetail = useCallback((ideaId: string) => {
    lastTriggerIdeaIdRef.current = ideaId;
    setDetailError(null);
    setSelectedIdeaId(ideaId);
  }, []);

  const closeIdeaDetail = useCallback(() => {
    detailAbortRef.current?.abort();
    detailAbortRef.current = null;
    setDetailLoadingId(null);
    setDetailError(null);
    setSelectedIdeaId(null);
    const triggerId = lastTriggerIdeaIdRef.current;
    if (triggerId) {
      window.requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>(`[data-idea-id="${triggerId}"]`);
        el?.focus({ preventScroll: true });
      });
    }
  }, []);

  const baseSelectedIdea = selectedIdeaId
    ? ideas.find((i) => i.id === selectedIdeaId) ?? null
    : null;
  const selectedIdeaRawStage = baseSelectedIdea?.rawStage;
  const hasCachedDetail = Boolean(selectedIdeaId && detailCache[selectedIdeaId]);

  const selectedIdea: IdeaItem | null = baseSelectedIdea
    ? (() => {
        const cached = detailCache[baseSelectedIdea.id];
        if (!cached) return baseSelectedIdea;
        return {
          ...baseSelectedIdea,
          ...cached,
          status: baseSelectedIdea.status,
          rawStage: baseSelectedIdea.rawStage,
          isArchived: baseSelectedIdea.isArchived,
          archivedFromStatus: baseSelectedIdea.archivedFromStatus,
          reviewReason: baseSelectedIdea.reviewReason ?? cached.reviewReason,
          reviewedBy: baseSelectedIdea.reviewedBy ?? cached.reviewedBy,
          reviewedAt: baseSelectedIdea.reviewedAt ?? cached.reviewedAt,
          assignedCaptainName:
            baseSelectedIdea.assignedCaptainName ?? cached.assignedCaptainName,
          assignedCaptainEmail:
            baseSelectedIdea.assignedCaptainEmail ?? cached.assignedCaptainEmail,
          promotedProjectId:
            baseSelectedIdea.promotedProjectId ?? cached.promotedProjectId,
          votes: baseSelectedIdea.votes,
          likedBy: baseSelectedIdea.likedBy,
          likeCount: baseSelectedIdea.likeCount ?? cached.likeCount,
          likedByMe: baseSelectedIdea.likedByMe ?? cached.likedByMe,
          proposerEmail: baseSelectedIdea.proposerEmail || cached.proposerEmail || '',
          proposerDepartment:
            baseSelectedIdea.proposerDepartment || cached.proposerDepartment || '',
          domain: baseSelectedIdea.domain || cached.domain || '',
          authorTeam: baseSelectedIdea.authorTeam ?? cached.authorTeam,
          proposerTeam: baseSelectedIdea.authorTeam
            ? baseSelectedIdea.proposerTeam
            : (cached.proposerTeam ?? baseSelectedIdea.proposerTeam),
        };
      })()
    : null;

  useEffect(() => {
    if (!selectedIdeaId || selectedIdeaRawStage === undefined || hasCachedDetail) {
      setDetailLoadingId(null);
      return;
    }

    const controller = new AbortController();
    detailAbortRef.current = controller;
    setDetailLoadingId(selectedIdeaId);
    setDetailError(null);

    fetchAdminIdeaApprovalDetail(selectedIdeaId, { signal: controller.signal })
      .then((detail) => {
        if (controller.signal.aborted) return;
        setDetailCache((prev) => ({ ...prev, [selectedIdeaId]: detail }));
        setDetailLoadingId(null);
      })
      .catch((err) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        setDetailError(err instanceof Error ? err.message : 'Unable to load idea details.');
        setDetailLoadingId(null);
      });

    return () => {
      controller.abort();
      if (detailAbortRef.current === controller) {
        detailAbortRef.current = null;
      }
    };
  }, [selectedIdeaId, selectedIdeaRawStage, hasCachedDetail, detailRetryToken]);

  const defaultTeam: FunctionalTeamId = session.functionalTeam || 'Spark Me';
  const isSubmitDirty = Boolean(
    title.trim() ||
      summary.trim() ||
      domain !== 'Applied AI' ||
      proposerName !== session.userName ||
      proposerDepartment !== 'AI Innovation' ||
      proposerEmail !== session.userEmail ||
      proposerTeam !== defaultTeam,
  );

  const resetSubmitForm = useCallback(() => {
    setTitle('');
    setSummary('');
    setDomain('Applied AI');
    setProposerName(session.userName);
    setProposerDepartment('AI Innovation');
    setProposerEmail(session.userEmail);
    setProposerTeam(defaultTeam);
    setEmailError(null);
  }, [session.userName, session.userEmail, defaultTeam]);

  const requestCloseSubmitModal = useCallback(() => {
    if (isSubmitDirty) {
      setConfirmDiscardOpen(true);
    } else {
      setSubmitModalOpen(false);
    }
  }, [isSubmitDirty]);

  const handleConfirmDiscardIdea = () => {
    resetSubmitForm();
    setConfirmDiscardOpen(false);
    setSubmitModalOpen(false);
  };

  useEffect(() => {
    if (!submitModalOpen || !isSubmitDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [submitModalOpen, isSubmitDirty]);

  useEffect(() => {
    if (!submitModalOpen || confirmDiscardOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestCloseSubmitModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [submitModalOpen, confirmDiscardOpen, requestCloseSubmitModal]);

  useEffect(() => {
    if (!resetSignal) return;
    setSearchQuery('');
    setStatusFilter('All');
    setShowArchived(false);
    setSubmitModalOpen(false);
    setConfirmDiscardOpen(false);
    setReasonTarget(null);
    setApproveTarget(null);
    detailAbortRef.current?.abort();
    detailAbortRef.current = null;
    setSelectedIdeaId(null);
    setDetailLoadingId(null);
    setDetailError(null);
  }, [resetSignal]);

  useEffect(() => {
    if (!focusedIdeaId) return;
    setStatusFilter('All');
    setSearchQuery('');
    setShowArchived(false);
    const frame = window.requestAnimationFrame(() => {
      const targetEl = document.querySelector<HTMLElement>(`[data-idea-id="${focusedIdeaId}"]`);
      targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusedIdeaId]);

  useEffect(() => {
    const state = location.state as { reopenIdeaId?: string } | null;
    const reopenId = state?.reopenIdeaId;
    if (!reopenId) return;
    setDetailError(null);
    lastTriggerIdeaIdRef.current = reopenId;
    setSelectedIdeaId(reopenId);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, location.pathname, navigate]);

  const visibleIdeas = ideas.filter((i) => (showArchived ? Boolean(i.isArchived) : !i.isArchived));
  const archivedCount = ideas.filter((i) => Boolean(i.isArchived)).length;

  useEffect(() => {
    if (archivedCount === 0 && showArchived) {
      setShowArchived(false);
    }
  }, [archivedCount, showArchived]);

  const q = searchQuery.trim().toLowerCase();
  const filteredIdeas = visibleIdeas.filter((idea) => {
    const matchesStatus = statusFilter === 'All' || idea.status === statusFilter;
    const teamText = idea.rawStage !== undefined ? (idea.authorTeam ?? '') : idea.proposerTeam;
    const collabMatch = (idea.collaborators ?? []).some((c) =>
      c.name.toLowerCase().includes(q),
    );
    const matchesQuery =
      !q ||
      idea.title.toLowerCase().includes(q) ||
      idea.summary.toLowerCase().includes(q) ||
      idea.domain.toLowerCase().includes(q) ||
      idea.proposerName.toLowerCase().includes(q) ||
      teamText.toLowerCase().includes(q) ||
      (idea.rawStage?.toLowerCase().includes(q) ?? false) ||
      collabMatch;
    return matchesStatus && matchesQuery;
  });

  const nonArchivedIdeas = ideas.filter((i) => !i.isArchived);
  const awaitingDecision = nonArchivedIdeas.filter((i) => i.status === 'Submitted').length;
  const changesRequestedCount = nonArchivedIdeas.filter(
    (i) => i.status === 'Changes Requested',
  ).length;
  const approvedCount = nonArchivedIdeas.filter((i) => i.status === 'Approved').length;
  const hasCountsReady = !(isLoading && ideas.length === 0) && !(error && ideas.length === 0);

  const canReview = session.role === 'Admin' && canExecuteAdminActions;
  const sessionEmailLower = session.userEmail.trim().toLowerCase();

  const openSubmitModal = () => {
    if (!canCreateIdea) return;
    setProposerName(session.userName);
    setProposerEmail(session.userEmail);
    setProposerTeam(session.functionalTeam || 'Spark Me');
    setEmailError(null);
    setSubmitModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateIdea) return;
    if (!title.trim() || !summary.trim() || !proposerName.trim()) return;
    const err = getAllowedDomainError(proposerEmail, allowedDomains);
    if (err) {
      setEmailError(err);
      return;
    }
    setEmailError(null);
    onSubmitIdea({
      title: title.trim(),
      summary: summary.trim(),
      domain: domain.trim() || 'Applied AI',
      proposerName: proposerName.trim(),
      proposerDepartment: proposerDepartment.trim() || 'AI Innovation',
      proposerEmail: proposerEmail.trim().toLowerCase(),
      proposerTeam,
    });
    resetSubmitForm();
    setConfirmDiscardOpen(false);
    setSubmitModalOpen(false);
  };

  return (
    <div className="space-y-3 lg:space-y-4">
      {/* Header */}
      <PageHeader
        icon="lightbulb"
        title="Idea Approvals"
        subtitle={<>Intake ideas from {allowedDomains.join(' and ')} teams, enforce decision reasons, and
            launch approved projects.</>}
      >
          <div className="relative">
            <span className="material-symbols-outlined text-body-lg text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ideas or owners..."
              aria-label="Search ideas or owners"
              className="pl-9 pr-4 py-2 w-full sm:w-64 rounded-lg bg-surface border border-line text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
            />
          </div>

          {canCreateIdea && (
            <button
              type="button"
              onClick={openSubmitModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-lg font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-body-lg">add</span>
              <span>Submit Idea</span>
            </button>
          )}
      </PageHeader>

      {/* KPI Strip */}
      <section aria-label="Idea approval metrics" className="grid grid-cols-3 gap-2 sm:gap-4 metric-strip">
        <button
          type="button"
          onClick={() => showIdeas('Submitted')}
          aria-pressed={statusFilter === 'Submitted'}
          className="pm-card pm-card-interactive cursor-pointer text-left p-5 flex items-center justify-between aria-pressed:border-brand aria-pressed:ring-2 aria-pressed:ring-brand/30"
        >
          <div>
            <p className="font-label text-label-md text-ink-muted">Awaiting Approval</p>
            {isLoading && ideas.length === 0 ? (
              <div
                aria-hidden="true"
                className="h-8 w-12 rounded-md bg-surface-subtle animate-pulse mt-1"
              />
            ) : (
              <p className="font-headline text-headline-lg text-ink tabular-nums mt-1">
                {hasCountsReady ? awaitingDecision : '—'}
              </p>
            )}
          </div>
          <div className="w-11 h-11 rounded-lg bg-track-bg border border-track-border text-track-ink flex items-center justify-center">
            <span className="material-symbols-outlined text-headline-md">pending_actions</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => showIdeas('Changes Requested')}
          aria-pressed={statusFilter === 'Changes Requested'}
          className="pm-card pm-card-interactive cursor-pointer text-left p-5 flex items-center justify-between aria-pressed:border-brand aria-pressed:ring-2 aria-pressed:ring-brand/30"
        >
          <div>
            <p className="font-label text-label-md text-ink-muted">Changes Requested</p>
            {isLoading && ideas.length === 0 ? (
              <div
                aria-hidden="true"
                className="h-8 w-12 rounded-md bg-surface-subtle animate-pulse mt-1"
              />
            ) : (
              <p className="font-headline text-headline-lg text-ink tabular-nums mt-1">
                {hasCountsReady ? changesRequestedCount : '—'}
              </p>
            )}
          </div>
          <div className="w-11 h-11 rounded-lg bg-risk-bg border border-risk-border text-risk-ink flex items-center justify-center">
            <span className="material-symbols-outlined text-headline-md">rate_review</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => showIdeas('Approved')}
          aria-pressed={statusFilter === 'Approved'}
          className="pm-card pm-card-interactive cursor-pointer text-left p-5 flex items-center justify-between aria-pressed:border-brand aria-pressed:ring-2 aria-pressed:ring-brand/30"
        >
          <div>
            <p className="font-label text-label-md text-ink-muted">Approved &amp; Promoted</p>
            {isLoading && ideas.length === 0 ? (
              <div
                aria-hidden="true"
                className="h-8 w-12 rounded-md bg-surface-subtle animate-pulse mt-1"
              />
            ) : (
              <p className="font-headline text-headline-lg text-ink tabular-nums mt-1">
                {hasCountsReady ? approvedCount : '—'}
              </p>
            )}
          </div>
          <div className="w-11 h-11 rounded-lg bg-done-bg border border-done-border text-done-ink flex items-center justify-center">
            <span className="material-symbols-outlined text-headline-md">rocket_launch</span>
          </div>
        </button>
      </section>

      {/* Status Filter Bar */}
      <div ref={filterBarRef} className="scroll-mt-20 flex flex-wrap items-center justify-between gap-3">
        <div
          className="segmented-tabs"
          role="tablist"
          aria-label="Filter ideas by status"
        >
          {STATUS_FILTERS.map((status) => {
            const active = statusFilter === status;
            const count =
              status === 'All'
                ? visibleIdeas.length
                : visibleIdeas.filter((i) => i.status === status).length;
            return (
              <button
                key={status}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setStatusFilter(status);
                  onClearFocusedIdea?.();
                }}
                className={`px-3.5 py-2 rounded-lg font-label text-label-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-nav-active-bg text-nav-active-ink border border-brand/45 font-semibold'
                    : 'bg-surface border border-line text-ink-muted hover:text-ink'
                }`}
              >
                {status} ({hasCountsReady ? count : '—'})
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          {archivedCount > 0 && (
            <button
              type="button"
              onClick={() => setShowArchived((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-label text-label-sm transition-colors whitespace-nowrap ${
                showArchived
                  ? 'bg-nav-active-bg text-nav-active-ink border-brand/45 font-semibold'
                  : 'border-line bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">inventory_2</span>
              <span>{showArchived ? 'Viewing Archived' : `Archived (${archivedCount})`}</span>
            </button>
          )}
          <span className="font-label text-label-sm text-ink-muted tabular-nums">
            {isLoading && ideas.length === 0
              ? 'Loading...'
              : error && ideas.length === 0
                ? '—'
                : `${filteredIdeas.length} ${filteredIdeas.length === 1 ? 'idea' : 'ideas'}`}
          </span>
        </div>
      </div>

      {import.meta.env.DEV && isDevRoleSwitcherEnabled() && !canReview && !showArchived && (
        <div className="rounded-xl border border-line bg-surface px-4 py-2.5 flex items-center gap-2 text-body-sm text-ink-muted">
          <span className="material-symbols-outlined text-[18px] text-brand-ink">info</span>
          <span>
            Viewing as <strong>{session.role}</strong>. Switch to <strong>Admin</strong> in the
            sidebar to approve, request changes, or reject ideas.
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-breached-border bg-breached-bg px-4 py-3 text-body-sm text-breached-ink flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="material-symbols-outlined text-body-lg shrink-0 mt-0.5">
              error
            </span>
            <span>{error}</span>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-3 py-1.5 rounded-lg border border-breached-border bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-semibold shrink-0 self-start sm:self-center transition-colors"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Ideas Grid */}
      {isLoading && ideas.length === 0 ? (
        <div
          role="status"
          aria-label="Loading ideas"
          className="grid grid-cols-1 lg:grid-cols-2 gap-3"
        >
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="pm-card p-4 space-y-3 animate-pulse">
              <div className="flex items-center justify-between gap-2">
                <div className="h-5 w-40 rounded bg-surface-subtle" />
                <div className="h-7 w-12 rounded-lg bg-surface-subtle" />
              </div>
              <div className="h-5 w-3/4 rounded bg-surface-subtle" />
              <div className="space-y-1.5">
                <div className="h-3.5 w-full rounded bg-surface-subtle" />
                <div className="h-3.5 w-5/6 rounded bg-surface-subtle" />
              </div>
              <div className="pt-3 border-t border-line flex items-center justify-between">
                <div className="h-4 w-32 rounded bg-surface-subtle" />
                <div className="h-7 w-24 rounded-lg bg-surface-subtle" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredIdeas.length === 0 ? (
        error ? null : (
          <EmptyState
            icon="lightbulb"
            title="No ideas in this view"
            description={
              canCreateIdea
                ? 'Submit a new AI initiative idea or clear your active filter.'
                : 'No ideas match your active filter.'
            }
            actionLabel={
              statusFilter !== 'All' || searchQuery || showArchived
                ? 'Reset Filters'
                : canCreateIdea
                  ? 'Submit Idea'
                  : undefined
            }
            onAction={
              statusFilter !== 'All' || searchQuery || showArchived
                ? () => {
                    setStatusFilter('All');
                    setSearchQuery('');
                    setShowArchived(false);
                  }
                : canCreateIdea
                  ? openSubmitModal
                  : undefined
            }
          />
        )
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {filteredIdeas.map((idea) => {
            const likedBy = Array.isArray(idea.likedBy) ? idea.likedBy : [];
            const likeCount =
              typeof idea.likeCount === 'number' ? idea.likeCount : likedBy.length;
            const isLiked =
              typeof idea.likedByMe === 'boolean'
                ? idea.likedByMe
                : Boolean(sessionEmailLower && likedBy.includes(sessionEmailLower));
            const trimmedEmail = idea.proposerEmail.trim().toLowerCase();
            const isOwner = Boolean(
              idea.isMine || (trimmedEmail && trimmedEmail === sessionEmailLower),
            );
            const isAdmin = canReview;
            const restoredStatus = idea.archivedFromStatus || idea.status;
            const isApprovedLocked =
              idea.status === 'Approved' || restoredStatus === 'Approved';
            const canArchive = !idea.isArchived && (isAdmin || isOwner) && !isApprovedLocked;
            const canUnarchive =
              Boolean(idea.isArchived) &&
              (isAdmin || (isOwner && !isApprovedLocked));

            const displayTeam =
              idea.rawStage !== undefined ? idea.authorTeam : idea.proposerTeam;
            const hasApiMeta =
              idea.commentCount !== undefined ||
              idea.fileCount !== undefined ||
              idea.collaboratorCount !== undefined ||
              idea.collaborationOpen;

            const ideaTone: StatusTone =
              idea.status === 'Approved'
                ? 'done'
                : idea.status === 'Changes Requested'
                  ? 'risk'
                  : idea.status === 'Rejected'
                    ? 'breached'
                    : 'track';

            return (
              <article
                key={idea.id}
                data-idea-id={idea.id}
                tabIndex={0}
                role="button"
                aria-label={`View details for ${idea.title}`}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('button, a')) return;
                  openIdeaDetail(idea.id);
                }}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openIdeaDetail(idea.id);
                  }
                }}
                className={`pm-card pm-card-interactive cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 p-4 flex flex-col justify-between gap-3 ${
                  focusedIdeaId === idea.id ? 'border-brand ring-2 ring-brand/40' : ''
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-label-sm font-label text-ink-muted">
                        <StatusChip tone={ideaTone} label={idea.status} />
                        {idea.isArchived && <StatusChip tone="hold" label="Archived" />}
                        {idea.domain && <span>{idea.domain}</span>}
                        {idea.domain && (displayTeam || idea.createdAt) && (
                          <span aria-hidden="true">·</span>
                        )}
                        {displayTeam && <span>{displayTeam}</span>}
                        {displayTeam && idea.createdAt && <span aria-hidden="true">·</span>}
                        {idea.createdAt && <span className="tabular-nums">{idea.createdAt}</span>}
                      </div>
                      <h2 className="font-headline text-title-md text-ink pt-0.5">{idea.title}</h2>
                    </div>

                    <LikeButton
                      liked={isLiked}
                      count={likeCount}
                      labelContext={idea.title}
                      onToggle={onToggleLike ? () => onToggleLike(idea.id) : undefined}
                      disabled={!onToggleLike}
                      size="sm"
                    />
                  </div>

                  <p className="font-body text-body-sm text-ink-muted">{idea.summary}</p>

                  {hasApiMeta && (
                    <div className="flex flex-wrap items-center gap-3 font-label text-label-sm text-ink-muted tabular-nums">
                      {idea.commentCount !== undefined && (
                        <span className="inline-flex items-center gap-1">
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            chat_bubble
                          </span>
                          <span>{idea.commentCount}</span>
                        </span>
                      )}
                      {idea.fileCount !== undefined && (
                        <span className="inline-flex items-center gap-1">
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            attach_file
                          </span>
                          <span>{idea.fileCount}</span>
                        </span>
                      )}
                      {idea.collaboratorCount !== undefined && (
                        <span className="inline-flex items-center gap-1">
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            group
                          </span>
                          <span>
                            {idea.collaboratorCount}{' '}
                            {idea.collaboratorCount === 1 ? 'collaborator' : 'collaborators'}
                          </span>
                        </span>
                      )}
                      {idea.collaborationOpen && (
                        <span className="inline-flex items-center gap-1 text-brand-ink font-medium">
                          Collaboration open
                        </span>
                      )}
                    </div>
                  )}

                  {idea.reviewReason && (
                    <div
                      className={`rounded-xl border p-3 text-body-sm ${
                        idea.status === 'Rejected'
                          ? 'border-breached-border bg-breached-bg text-breached-ink'
                          : 'border-risk-border bg-risk-bg text-risk-ink'
                      }`}
                    >
                      <p className="font-label text-label-sm font-semibold">
                        {idea.status === 'Rejected' ? 'Rejection Reason' : 'Changes Requested'}
                        {idea.reviewedBy ? ` · ${idea.reviewedBy}` : ''}
                      </p>
                      <p className="mt-0.5">{idea.reviewReason}</p>
                    </div>
                  )}

                  {idea.status === 'Approved' && idea.assignedCaptainName && (
                    <div className="rounded-xl border border-brand/35 bg-brand-tint/45 px-3 py-2 text-body-sm text-ink flex items-center justify-between gap-2">
                      <span>
                        Assigned Captain: <strong>{idea.assignedCaptainName}</strong>
                      </span>
                      <span className="font-label text-label-sm text-brand-ink font-semibold">
                        Stage 1 · Initiation
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-3">
                  <p className="font-body text-body-sm text-ink-muted">
                    Owner: <strong className="text-ink font-medium">{idea.proposerName}</strong>
                    {idea.proposerEmail && (
                      <>
                        {' '}
                        · <span className="text-[12px]">{idea.proposerEmail}</span>
                      </>
                    )}
                  </p>

                  <div
                    className="flex flex-wrap items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {!idea.isArchived &&
                      canReview &&
                      (idea.status === 'Submitted' || idea.status === 'Changes Requested') && (
                        <>
                          <button
                            type="button"
                            onClick={() => setApproveTarget(idea)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                          >
                            <span className="material-symbols-outlined text-[16px]">
                              check_circle
                            </span>
                            <span>Approve</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (idea.rawStage !== undefined) {
                                setRequestChangesTarget(idea);
                              } else {
                                setReasonTarget({ idea, status: 'Changes Requested' });
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg border border-risk-border text-risk-ink hover:bg-risk-bg font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                          >
                            Request Changes
                          </button>

                          <button
                            type="button"
                            onClick={() => setReasonTarget({ idea, status: 'Rejected' })}
                            className="px-3 py-1.5 rounded-lg border border-breached-border text-breached-ink hover:bg-breached-bg font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                          >
                            Reject
                          </button>
                        </>
                      )}

                    {canCreateIdea && !idea.isArchived && idea.status === 'Changes Requested' && (
                      <button
                        type="button"
                        onClick={() => onResubmitIdea(idea.id)}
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
                        onClick={() => onArchiveIdea(idea.id)}
                        className="px-2.5 py-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle font-label text-label-sm transition-colors whitespace-nowrap"
                      >
                        Archive
                      </button>
                    )}

                    {canUnarchive && (
                      <button
                        type="button"
                        onClick={() => onUnarchiveIdea(idea.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                      >
                        <span className="material-symbols-outlined text-[16px]">unarchive</span>
                        <span>Unarchive</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Submit Idea Modal */}
      {canCreateIdea && submitModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ideaModalTitle"
          className="fixed inset-0 z-50 bg-backdrop backdrop-blur-sm flex items-center justify-center p-4"
          onClick={requestCloseSubmitModal}
        >
          <div
            className="pm-modal-surface rounded-xl w-full max-w-lg p-6 space-y-5 max-h-[90dvh] overflow-y-auto no-scrollbar"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 id="ideaModalTitle" className="font-headline text-headline-md text-ink">
                Submit AI Idea
              </h2>
              <button
                type="button"
                onClick={requestCloseSubmitModal}
                aria-label="Close modal"
                className="inline-flex items-center justify-center min-h-[2.75rem] min-w-[2.75rem] p-1.5 rounded-lg text-ink-muted hover:bg-surface-subtle"
              >
                <span className="material-symbols-outlined text-headline-md">close</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block font-label text-label-md text-ink mb-1.5">
                  Idea Title
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Automated Contract Clause Checker"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-label text-label-md text-ink mb-1.5">
                  Problem &amp; AI Approach
                </label>
                <textarea
                  rows={3}
                  required
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Describe the workflow bottleneck and measurable outcome..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-md text-ink mb-1.5">
                    Target Domain
                  </label>
                  <input
                    type="text"
                    value={domain}
                    onChange={(e) => setDomain(e.target.value)}
                    placeholder="e.g., Legal Ops"
                    className="w-full px-3.5 py-2 rounded-lg border border-line bg-surface text-body-md text-ink focus:border-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ideaTeamSelect" className="block font-label text-label-md text-ink mb-1.5">
                    Functional Team
                  </label>
                  <Dropdown
                    id="ideaTeamSelect"
                    size="md"
                    value={proposerTeam}
                    onChange={(next) => setProposerTeam(next as FunctionalTeamId)}
                    options={FUNCTIONAL_TEAMS.map((ft) => ({
                      value: ft.id,
                      label: ft.id,
                      secondaryText: ft.responsibility,
                    }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-md text-ink mb-1.5">
                    Submitter Name
                  </label>
                  <input
                    type="text"
                    required
                    value={proposerName}
                    onChange={(e) => setProposerName(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-line bg-surface text-body-md text-ink focus:border-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-md text-ink mb-1.5">
                    Department
                  </label>
                  <input
                    type="text"
                    value={proposerDepartment}
                    onChange={(e) => setProposerDepartment(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-line bg-surface text-body-md text-ink focus:border-brand focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-label text-label-md text-ink mb-1.5">
                  Verified Work Email ({allowedDomains.join(' / ')})
                </label>
                <input
                  type="email"
                  required
                  value={proposerEmail}
                  onChange={(e) => {
                    setProposerEmail(e.target.value);
                    setEmailError(null);
                  }}
                  placeholder="name@liminalityglobal.com"
                  className="w-full px-3.5 py-2 rounded-lg border border-line bg-surface text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
                />
                {emailError && (
                  <p role="alert" className="text-body-sm text-breached-ink mt-1">
                    {emailError}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={requestCloseSubmitModal}
                  className="px-4 py-2.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-lg font-semibold"
                >
                  Submit Idea
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialogModal
        isOpen={confirmDiscardOpen}
        title="Discard unsaved idea?"
        message="You have unsaved changes in this idea proposal. Closing now will discard them."
        confirmLabel="Discard"
        cancelLabel="Keep Editing"
        onConfirm={handleConfirmDiscardIdea}
        onCancel={() => setConfirmDiscardOpen(false)}
      />

      <IdeaDetailModal
        idea={selectedIdea}
        isOpen={Boolean(selectedIdea)}
        isBlockedByChildModal={Boolean(reasonTarget || requestChangesTarget || approveTarget)}
        isLoadingDetails={Boolean(selectedIdeaId && detailLoadingId === selectedIdeaId)}
        detailError={selectedIdeaId && !hasCachedDetail ? detailError : null}
        onRetryDetails={() => setDetailRetryToken((n) => n + 1)}
        sessionEmailLower={sessionEmailLower}
        sessionUserName={session.userName}
        canReview={canReview}
        canCreateIdea={canCreateIdea}
        onClose={closeIdeaDetail}
        onToggleLike={onToggleLike}
        onRequestApprove={(idea) => setApproveTarget(idea)}
        onRequestReason={(idea, status) => setReasonTarget({ idea, status })}
        onResubmit={onResubmitIdea}
        onOpenProject={onOpenProject}
        onArchive={onArchiveIdea}
        onUnarchive={onUnarchiveIdea}
        onOpenChangeRequests={(idea) =>
          navigate(buildAdminIdeaChangeRequestsPath(idea.id), {
            state: { idea, returnTo: ROUTES.admin.ideaApprovals },
          })
        }
        onIdeaStatusUpdated={onIdeaStatusUpdated}
        onNotify={onNotify}
      />

      <ReasonModal
        isOpen={Boolean(reasonTarget)}
        title={
          reasonTarget?.status === 'Rejected'
            ? 'Reject Idea Proposal'
            : 'Request Changes on Idea'
        }
        subtitle={reasonTarget?.idea.title}
        label={
          reasonTarget?.status === 'Rejected'
            ? 'Reason for rejection'
            : 'Changes requested'
        }
        placeholder={
          reasonTarget?.status === 'Rejected'
            ? 'Explain why this proposal is not moving forward...'
            : 'Specify what needs clarification before approval...'
        }
        confirmLabel={
          reasonTarget?.status === 'Rejected' ? 'Confirm Reject' : 'Send Change Request'
        }
        tone={reasonTarget?.status === 'Rejected' ? 'danger' : 'primary'}
        onClose={() => setReasonTarget(null)}
        onConfirm={(reason) => {
          if (!reasonTarget) return;
          onReviewWithReason(reasonTarget.idea.id, reasonTarget.status, reason);
        }}
      />

      <ApproveIdeaModal
        isOpen={Boolean(approveTarget)}
        idea={approveTarget}
        employees={employees}
        projects={projects}
        onClose={() => setApproveTarget(null)}
        onConfirm={(idea, captain) => onApproveIdea(idea, captain)}
      />

      <RequestChangesModal
        isOpen={Boolean(requestChangesTarget)}
        idea={requestChangesTarget}
        fallbackSenderName={session.userName}
        onClose={() => setRequestChangesTarget(null)}
        onSuccess={(_created, message) => {
          if (!requestChangesTarget) return;
          onIdeaStatusUpdated?.(
            requestChangesTarget.id,
            'Changes Requested',
            'CHANGES_REQUESTED',
            message,
          );
          onNotify?.('Change request sent.', 'success');
        }}
      />
    </div>
  );
}
