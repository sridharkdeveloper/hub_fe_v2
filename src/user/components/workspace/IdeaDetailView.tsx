import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { getUserPermissions } from '../../../shared/auth/permissions';
import { isAbortError } from '../../api/apiClient';
import type { AuthUser } from '../../api/authApi';
import { isUsingMock, workspaceService } from '../../services/workspaceService';
import {
  IDEA_LIFECYCLE_STAGES,
  type IdeaComment,
  type IdeaItem,
  type IdeaStage,
  type SuggestionDecision,
} from '../../types/workspace';
import { Button } from '../ui/Button';
import { Textarea } from '../ui/FormControls';
import { useToast } from '../ui/Toast';
import { AttachmentsPanel } from './AttachmentsPanel';
import { ErrorStateView } from './ScreenStateView';
import {
  classifyScreenError,
  formatAuthorShort,
  formatBytes,
  getInitials,
  type ScreenErrorInfo,
} from './workspaceUtils';

interface IdeaDetailViewProps {
  user: AuthUser;
  ideaId: string;
  initialIdea?: IdeaItem | null;
  refreshToken?: number;
  scrollToComments?: boolean;
  onScrolledToComments?: () => void;
  onBack: () => void;
  onIdeaUpdated: (updated: IdeaItem) => void;
  onIdeaSubmitted?: (updated: IdeaItem) => void;
  onIdeaDeleted: (ideaId: string) => void;
  onEditIdea: (idea: IdeaItem, options?: { missingFieldsMessage?: string }) => void;
  onOpenProject: (projectId: string) => void;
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

function getIdeaStatusTone(status: IdeaItem['status']): string {
  switch (status) {
    case 'Pending Approval':
      return 'var(--tone-blue)';
    case 'Approved by Admin':
      return 'var(--tone-cyan)';
    case 'On Progress':
      return 'var(--tone-amber)';
    case 'Launched':
      return 'var(--tone-green)';
    case 'Changes Requested':
      return 'var(--tone-amber)';
    case 'Rejected':
      return 'var(--tone-red)';
    case 'Draft':
    default:
      return 'var(--tone-grey)';
  }
}

function getStageIcon(stage: IdeaStage): string {
  switch (stage) {
    case 'Pending Approval':
      return 'schedule';
    case 'Approved by Admin':
      return 'verified';
    case 'On Progress':
      return 'trending_up';
    case 'Launched':
    default:
      return 'rocket_launch';
  }
}

function getShortStageLabel(stage: IdeaStage): string {
  switch (stage) {
    case 'Pending Approval':
      return 'Pending';
    case 'Approved by Admin':
      return 'Approved';
    case 'On Progress':
      return 'In Progress';
    case 'Launched':
    default:
      return 'Launched';
  }
}

function getStatusBadgeStyle(status: IdeaItem['status']): CSSProperties {
  const tone = getIdeaStatusTone(status);
  return {
    backgroundColor: `color-mix(in srgb, ${tone} 15%, transparent)`,
    borderColor: `color-mix(in srgb, ${tone} 34%, transparent)`,
    color: tone,
  };
}

function SectionIconTile({ icon, tone }: { icon: string; tone: string }) {
  return (
    <span
      aria-hidden="true"
      className="w-7 h-7 md:w-9 md:h-9 rounded-[0.625rem] inline-flex items-center justify-center shrink-0"
      style={{
        backgroundColor: `color-mix(in srgb, ${tone} 16%, transparent)`,
        border: `1px solid color-mix(in srgb, ${tone} 32%, transparent)`,
        color: tone,
      }}
    >
      <span className="material-symbols-outlined text-[1rem] md:text-[1.1875rem]">{icon}</span>
    </span>
  );
}

function TintedAvatar({
  name,
  size = 'md',
}: {
  name: string;
  size?: 'sm' | 'md';
}) {
  const tone = getAuthorAvatarTone(name);
  const sizeClass = size === 'sm' ? 'w-7 h-7 text-[0.6875rem]' : 'w-8 h-8 text-[0.75rem]';
  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} rounded-full border font-bold inline-flex items-center justify-center shrink-0`}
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

export function IdeaDetailView({
  user,
  ideaId,
  initialIdea = null,
  refreshToken = 0,
  scrollToComments = false,
  onScrolledToComments,
  onBack,
  onIdeaUpdated,
  onIdeaSubmitted,
  onIdeaDeleted,
  onEditIdea,
  onOpenProject,
}: IdeaDetailViewProps) {
  const { showToast } = useToast();
  const canCreateIdea = getUserPermissions(user).canCreateIdea;
  const userId = String(user.id);
  const userEmailLower = user.email.trim().toLowerCase();

  const [idea, setIdea] = useState<IdeaItem | null>(
    initialIdea && String(initialIdea.id) === String(ideaId) ? initialIdea : null,
  );
  const [detailLoading, setDetailLoading] = useState(true);
  const [detailError, setDetailError] = useState<ScreenErrorInfo | null>(null);

  const [comments, setComments] = useState<IdeaComment[]>(
    initialIdea && String(initialIdea.id) === String(ideaId) ? initialIdea.comments : [],
  );
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentsError, setCommentsError] = useState<ScreenErrorInfo | null>(null);

  const [postBody, setPostBody] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentBody, setEditingCommentBody] = useState('');
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [confirmDeleteIdeaOpen, setConfirmDeleteIdeaOpen] = useState(false);
  const [isDeletingIdea, setIsDeletingIdea] = useState(false);
  const [isSubmittingDraft, setIsSubmittingDraft] = useState(false);
  const [submitError, setSubmitError] = useState<ScreenErrorInfo | null>(null);
  const [isLiking, setIsLiking] = useState(false);
  const [actionError, setActionError] = useState<ScreenErrorInfo | null>(null);
  const [jumpingLike, setJumpingLike] = useState(false);
  const [openCommentMenuId, setOpenCommentMenuId] = useState<string | null>(null);
  const [isScrolledDown, setIsScrolledDown] = useState(false);
  const [isPostBtnVisible, setIsPostBtnVisible] = useState(false);
  const [pendingDiscardAction, setPendingDiscardAction] = useState<
    | { kind: 'back' }
    | { kind: 'cancel-edit' }
    | { kind: 'start-edit'; entry: IdeaComment }
    | null
  >(null);

  const isLikingRef = useRef(false);
  const ideaRef = useRef<IdeaItem | null>(idea);
  const commentsRef = useRef<IdeaComment[]>(comments);
  const detailAbortRef = useRef<AbortController | null>(null);
  const commentsAbortRef = useRef<AbortController | null>(null);
  const commentsSectionRef = useRef<HTMLDivElement | null>(null);
  const topRef = useRef<HTMLDivElement | null>(null);
  const lastRefreshTokenRef = useRef(refreshToken);
  const commentMenuRef = useRef<HTMLDivElement | null>(null);
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const postCommentWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    ideaRef.current = idea;
  }, [idea]);

  useEffect(() => {
    commentsRef.current = comments;
  }, [comments]);

  const fetchIdeaDetail = useCallback(async () => {
    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;

    setDetailLoading(true);
    setDetailError(null);

    try {
      const fresh = await workspaceService.getIdeaById(user, ideaId, controller.signal);
      if (controller.signal.aborted) return;
      const existingComments = commentsRef.current;
      const prevIdea = ideaRef.current;
      const merged: IdeaItem = {
        ...fresh,
        comments:
          fresh.comments.length > 0
            ? fresh.comments
            : prevIdea && String(prevIdea.id) === String(fresh.id)
              ? existingComments
              : [],
      };
      ideaRef.current = merged;
      setIdea(merged);
      onIdeaUpdated(merged);
    } catch (err) {
      if (controller.signal.aborted || isAbortError(err)) return;
      setDetailError(classifyScreenError(err));
    } finally {
      if (!controller.signal.aborted) {
        setDetailLoading(false);
      }
    }
  }, [user, ideaId, onIdeaUpdated]);

  const fetchComments = useCallback(async () => {
    commentsAbortRef.current?.abort();
    const controller = new AbortController();
    commentsAbortRef.current = controller;

    setCommentsLoading(true);
    setCommentsError(null);

    try {
      const result = await workspaceService.getIdeaComments(user, ideaId, controller.signal);
      if (controller.signal.aborted) return;
      commentsRef.current = result.comments;
      setComments(result.comments);
      const nextCount =
        result.commentCount ??
        Math.max(ideaRef.current?.commentCount ?? 0, result.comments.length);
      const prevIdea = ideaRef.current;
      if (prevIdea && String(prevIdea.id) === String(ideaId)) {
        const next: IdeaItem = {
          ...prevIdea,
          comments: result.comments,
          commentCount: nextCount,
        };
        ideaRef.current = next;
        setIdea(next);
        onIdeaUpdated(next);
      }
    } catch (err) {
      if (controller.signal.aborted || isAbortError(err)) return;
      setCommentsError(classifyScreenError(err));
    } finally {
      if (!controller.signal.aborted) {
        setCommentsLoading(false);
      }
    }
  }, [user, ideaId, onIdeaUpdated]);

  useEffect(() => {
    const matchedInitial =
      initialIdea && String(initialIdea.id) === String(ideaId) ? initialIdea : null;
    setIdea(matchedInitial);
    setComments(matchedInitial ? matchedInitial.comments : []);
    setEditingCommentId(null);
    setEditingCommentBody('');
    setDeletingCommentId(null);
    setOpenCommentMenuId(null);
    setConfirmDeleteIdeaOpen(false);
    setIsDeletingIdea(false);
    setPostBody('');
    setActionError(null);

    fetchIdeaDetail();
    fetchComments();

    return () => {
      detailAbortRef.current?.abort();
      commentsAbortRef.current?.abort();
    };
    // Intentionally reset only when ideaId changes, not when initialIdea updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ideaId, fetchIdeaDetail, fetchComments]);

  useEffect(() => {
    if (lastRefreshTokenRef.current === refreshToken) return;
    lastRefreshTokenRef.current = refreshToken;
    fetchIdeaDetail();
  }, [refreshToken, fetchIdeaDetail]);

  useEffect(() => {
    if (!confirmDeleteIdeaOpen && !pendingDiscardAction) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isDeletingIdea) {
        if (pendingDiscardAction) {
          setPendingDiscardAction(null);
        } else {
          setConfirmDeleteIdeaOpen(false);
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [confirmDeleteIdeaOpen, pendingDiscardAction, isDeletingIdea]);

  const editingOriginalComment = editingCommentId
    ? comments.find((entry) => entry.id === editingCommentId) ?? null
    : null;
  const isEditingCommentDirty = Boolean(
    editingCommentId &&
      editingOriginalComment &&
      editingCommentBody !== editingOriginalComment.body,
  );
  const hasUnsavedCommentChanges = Boolean(postBody.trim()) || isEditingCommentDirty;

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
  }, [postBody, idea?.id]);

  useEffect(() => {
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
  }, [idea?.id]);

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
  }, [idea?.id, idea?.status, commentsLoading]);

  useEffect(() => {
    if (!scrollToComments || !idea) return;
    if (!commentsSectionRef.current) {
      if (!detailLoading) {
        onScrolledToComments?.();
      }
      return;
    }
    const frameId = requestAnimationFrame(() => {
      commentsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      onScrolledToComments?.();
    });
    return () => cancelAnimationFrame(frameId);
  }, [scrollToComments, ideaId, idea, detailLoading, onScrolledToComments]);

  const handleToggleLike = async () => {
    const current = ideaRef.current;
    if (!current || isLikingRef.current) return;
    isLikingRef.current = true;
    setIsLiking(true);
    setActionError(null);
    try {
      const result = await workspaceService.toggleIdeaLikeState(user, current.id);
      const latest = ideaRef.current ?? current;
      const withoutMe = latest.likedByUserIds.filter((id) => String(id) !== userId);
      const next: IdeaItem = {
        ...latest,
        likesCount: result.likesCount,
        likedByUserIds: result.liked ? [...withoutMe, userId] : withoutMe,
      };
      ideaRef.current = next;
      setIdea(next);
      onIdeaUpdated(next);
      if (result.liked) {
        setJumpingLike(false);
        requestAnimationFrame(() => setJumpingLike(true));
      }
    } catch (err) {
      setActionError(classifyScreenError(err));
    } finally {
      isLikingRef.current = false;
      setIsLiking(false);
    }
  };

  const handleJoinCollaboration = async () => {
    const current = ideaRef.current;
    if (!current) return;
    setIsMutating(true);
    setActionError(null);
    try {
      const updated = await workspaceService.joinIdeaCollaboration(user, current.id);
      const merged: IdeaItem = {
        ...updated,
        comments: updated.comments.length > 0 ? updated.comments : commentsRef.current,
      };
      ideaRef.current = merged;
      setIdea(merged);
      onIdeaUpdated(merged);
    } catch (err) {
      setActionError(classifyScreenError(err));
    } finally {
      setIsMutating(false);
    }
  };

  const handleLeaveCollaboration = async () => {
    const current = ideaRef.current;
    if (!current) return;
    setIsMutating(true);
    setActionError(null);
    try {
      const updated = await workspaceService.leaveIdeaCollaboration(user, current.id);
      const merged: IdeaItem = {
        ...updated,
        comments: updated.comments.length > 0 ? updated.comments : commentsRef.current,
      };
      ideaRef.current = merged;
      setIdea(merged);
      onIdeaUpdated(merged);
    } catch (err) {
      setActionError(classifyScreenError(err));
    } finally {
      setIsMutating(false);
    }
  };

  const handleStartEditComment = (entry: IdeaComment) => {
    if (editingCommentId && editingCommentId !== entry.id && isEditingCommentDirty) {
      setOpenCommentMenuId(null);
      setPendingDiscardAction({ kind: 'start-edit', entry });
      return;
    }
    setDeletingCommentId(null);
    setOpenCommentMenuId(null);
    setEditingCommentId(entry.id);
    setEditingCommentBody(entry.body);
    setActionError(null);
  };

  const handleCancelEditComment = () => {
    if (isEditingCommentDirty) {
      setPendingDiscardAction({ kind: 'cancel-edit' });
      return;
    }
    setEditingCommentId(null);
    setEditingCommentBody('');
  };

  const handleRequestBack = () => {
    if (hasUnsavedCommentChanges) {
      setPendingDiscardAction({ kind: 'back' });
      return;
    }
    onBack();
  };

  const handleConfirmDiscardCommentChanges = () => {
    const action = pendingDiscardAction;
    setPendingDiscardAction(null);
    if (!action) return;
    if (action.kind === 'back') {
      onBack();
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
      setEditingCommentId(action.entry.id);
      setEditingCommentBody(action.entry.body);
      setActionError(null);
    }
  };

  const handleSaveEditComment = async (e: FormEvent, commentId: string) => {
    e.preventDefault();
    const current = ideaRef.current;
    const trimmed = editingCommentBody.trim();
    if (!current || !trimmed) return;

    setIsMutating(true);
    setActionError(null);
    try {
      const result = await workspaceService.editIdeaComment(
        user,
        current.id,
        commentId,
        trimmed,
      );
      const nextComments = commentsRef.current.map((c) =>
        c.id === commentId ? result.comment : c,
      );
      commentsRef.current = nextComments;
      setComments(nextComments);
      const latestIdea = ideaRef.current ?? current;
      const nextIdea: IdeaItem = {
        ...latestIdea,
        comments: nextComments,
        commentCount: result.commentCount ?? latestIdea.commentCount ?? nextComments.length,
      };
      ideaRef.current = nextIdea;
      setIdea(nextIdea);
      onIdeaUpdated(nextIdea);
      handleCancelEditComment();
      showToast('Comment updated');
    } catch (err) {
      setActionError(classifyScreenError(err));
    } finally {
      setIsMutating(false);
    }
  };

  const handleConfirmDeleteComment = async (commentId: string) => {
    const current = ideaRef.current;
    if (!current) return;
    setIsMutating(true);
    setActionError(null);
    try {
      const result = await workspaceService.removeIdeaComment(user, current.id, commentId);
      const nextComments = commentsRef.current.filter((c) => c.id !== commentId);
      commentsRef.current = nextComments;
      setComments(nextComments);
      const latestIdea = ideaRef.current ?? current;
      const nextIdea: IdeaItem = {
        ...latestIdea,
        comments: nextComments,
        commentCount:
          result.commentCount ?? Math.max((latestIdea.commentCount ?? 1) - 1, 0),
      };
      ideaRef.current = nextIdea;
      setIdea(nextIdea);
      onIdeaUpdated(nextIdea);
      setDeletingCommentId(null);
      if (editingCommentId === commentId) {
        handleCancelEditComment();
      }
      showToast('Comment deleted');
    } catch (err) {
      setActionError(classifyScreenError(err));
    } finally {
      setIsMutating(false);
    }
  };

  const handleSubmitThreadPost = async (e: FormEvent) => {
    e.preventDefault();
    const current = ideaRef.current;
    const trimmed = postBody.trim();
    if (!current || !trimmed) return;

    setIsMutating(true);
    setActionError(null);
    try {
      const result = await workspaceService.postIdeaComment(user, current.id, trimmed);
      const nextComments = [...commentsRef.current, result.comment];
      commentsRef.current = nextComments;
      setComments(nextComments);
      const latestIdea = ideaRef.current ?? current;
      const nextIdea: IdeaItem = {
        ...latestIdea,
        comments: nextComments,
        commentCount:
          result.commentCount ?? (latestIdea.commentCount ?? nextComments.length - 1) + 1,
      };
      ideaRef.current = nextIdea;
      setIdea(nextIdea);
      onIdeaUpdated(nextIdea);
      setPostBody('');
      showToast('Comment posted');
    } catch (err) {
      setActionError(classifyScreenError(err));
    } finally {
      setIsMutating(false);
    }
  };

  const handleDecideSuggestion = async (
    commentId: string,
    decision: SuggestionDecision,
  ) => {
    const current = ideaRef.current;
    if (!current) return;
    setIsMutating(true);
    setActionError(null);
    try {
      const updated = await workspaceService.decideIdeaSuggestion(user, {
        ideaId: current.id,
        commentId,
        decision,
      });
      setIdea(updated);
      setComments(updated.comments);
      onIdeaUpdated(updated);
    } catch (err) {
      setActionError(classifyScreenError(err));
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteIdea = async () => {
    const current = ideaRef.current;
    if (!current || isDeletingIdea) return;
    setIsDeletingIdea(true);
    setIsMutating(true);
    setActionError(null);
    setSubmitError(null);
    try {
      await workspaceService.deleteIdea(user, current.id);
      setConfirmDeleteIdeaOpen(false);
      onIdeaDeleted(current.id);
    } catch (err) {
      setConfirmDeleteIdeaOpen(false);
      setActionError(classifyScreenError(err));
    } finally {
      setIsDeletingIdea(false);
      setIsMutating(false);
    }
  };

  const handleSubmitDraft = async () => {
    if (!canCreateIdea) return;
    const current = ideaRef.current;
    if (!current || current.status !== 'Draft' || isSubmittingDraft || isDeletingIdea) return;

    const missingFields: string[] = [];
    if (!current.title.trim()) missingFields.push('title');
    if (!current.problem.trim()) missingFields.push('problem');
    if (!current.proposedSolution.trim()) missingFields.push('proposed solution');
    if (!current.benefit.trim()) missingFields.push('expected benefit');

    if (missingFields.length > 0) {
      setSubmitError(null);
      onEditIdea(current, {
        missingFieldsMessage: `Please complete the missing field${missingFields.length === 1 ? '' : 's'} (${missingFields.join(', ')}) before submitting this idea.`,
      });
      return;
    }

    setIsSubmittingDraft(true);
    setIsMutating(true);
    setActionError(null);
    setSubmitError(null);

    try {
      const updated = await workspaceService.updateIdea(user, current.id, {
        title: current.title.trim(),
        problem: current.problem.trim(),
        proposedSolution: current.proposedSolution.trim(),
        benefit: current.benefit.trim(),
        submit: true,
      });
      const merged: IdeaItem = {
        ...updated,
        comments: updated.comments.length > 0 ? updated.comments : commentsRef.current,
      };
      ideaRef.current = merged;
      setIdea(merged);
      onIdeaUpdated(merged);
      onIdeaSubmitted?.(merged);
      showToast('Idea submitted for approval');
    } catch (err) {
      setSubmitError(classifyScreenError(err));
    } finally {
      setIsSubmittingDraft(false);
      setIsMutating(false);
    }
  };

  if (!idea) {
    return (
      <div className="w-full max-w-[1280px] mx-auto flex flex-col gap-5 sm:gap-6 min-w-0">
        <div className="flex items-center justify-between gap-3 flex-wrap min-w-0">
          <Button
            variant="outline"
            onClick={onBack}
            className="!h-11 !min-h-[2.75rem] px-4 rounded-[0.75rem] bg-[var(--surface)] text-[var(--text)] border-[var(--border)] shadow-[var(--shadow-card)] hover:bg-[var(--surface-hover)] hover:border-[var(--border-strong)] shrink-0"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem] text-[var(--text-muted)]">
              arrow_back
            </span>
            <span>Back to All Ideas</span>
          </Button>
        </div>
        {detailError ? (
          <ErrorStateView error={detailError} onRetry={fetchIdeaDetail} />
        ) : (
          <div
            role="status"
            aria-live="polite"
            aria-label="Loading idea details..."
            className="flex flex-col gap-5 animate-pulse"
          >
            <div className="rounded-[1.25rem] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-card)] overflow-hidden">
              <div className="h-[3px] w-full bg-[var(--border)]" />
              <div className="p-5 sm:p-6 flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-28 rounded-full bg-[var(--surface-subtle)]" />
                  <div className="h-4 w-36 rounded bg-[var(--surface-subtle)]" />
                </div>
                <div className="h-8 w-2/3 rounded bg-[var(--surface-subtle)]" />
              </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 flex flex-col gap-4">
                <div className="h-32 rounded-[1rem] bg-[var(--surface)] border border-[var(--border)]" />
                <div className="h-32 rounded-[1rem] bg-[var(--surface)] border border-[var(--border)]" />
                <div className="h-28 rounded-[1rem] bg-[var(--surface)] border border-[var(--border)]" />
              </div>
              <div className="h-64 rounded-[1rem] bg-[var(--surface)] border border-[var(--border)]" />
            </div>
          </div>
        )}
      </div>
    );
  }

  const isOwner =
    Boolean(idea.isMine) ||
    String(idea.authorId) === userId ||
    (Boolean(idea.authorEmail) && idea.authorEmail.trim().toLowerCase() === userEmailLower);
  const isCollaborator =
    typeof idea.isCollaborator === 'boolean'
      ? idea.isCollaborator
      : idea.collaborators.some(
          (c) =>
            String(c.userId) === userId ||
            (Boolean(c.email) && c.email.trim().toLowerCase() === userEmailLower),
        );
  const collaboratorCount = idea.collaboratorCount ?? idea.collaborators.length;
  const likedByMe = idea.likedByUserIds.includes(userId);

  const stageIndex = IDEA_LIFECYCLE_STAGES.findIndex((s) => s.stage === idea.status);
  const isOutcome = idea.status === 'Changes Requested' || idea.status === 'Rejected';
  const isDraft = idea.status === 'Draft';
  const isCollaborationOpen = idea.status === 'Approved by Admin';
  const isCollaborationClosed = idea.status === 'On Progress' || idea.status === 'Launched';

  const canEdit =
    canCreateIdea &&
    isOwner &&
    (idea.status === 'Draft' ||
      idea.status === 'Pending Approval' ||
      idea.status === 'Changes Requested');
  const canDelete =
    canCreateIdea &&
    isOwner &&
    (idea.status === 'Draft' ||
      idea.status === 'Pending Approval' ||
      idea.status === 'Changes Requested' ||
      idea.status === 'Rejected');
  // TODO: require collaborator membership again once the join API exists.
  const canPostToThread = !isCollaborationClosed && !isDraft;

  const statusTone = getIdeaStatusTone(idea.status);
  const shortAuthor = formatAuthorShort(idea.authorEmail, idea.authorName, user);

  const handleScrollToTop = () => {
    const mainEl = topRef.current?.closest('main');
    if (mainEl && mainEl.scrollTop > 0) {
      mainEl.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const showFloatingTop =
    isScrolledDown && !isPostBtnVisible && !confirmDeleteIdeaOpen && !pendingDiscardAction;

  return (
    <div ref={topRef} className="w-full max-w-[1280px] mx-auto flex flex-col gap-3 md:gap-6 min-w-0">
      {/* Mobile Action Row (< 768px): back arrow + "All Ideas" left; Edit/Delete icons right */}
      <div className="flex md:hidden flex-col gap-2 min-w-0">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <button
            type="button"
            onClick={handleRequestBack}
            className="min-h-[2.75rem] px-3 rounded-[0.75rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-card)] inline-flex items-center gap-1.5 text-[0.875rem] font-semibold hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] shrink-0 cursor-pointer"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem] text-[var(--text-muted)]">
              arrow_back
            </span>
            <span>All Ideas</span>
          </button>

          {(canEdit || canDelete) && (
            <div className="flex items-center gap-1.5 shrink-0">
              {canEdit && (
                <button
                  type="button"
                  disabled={isMutating || isSubmittingDraft || isDeletingIdea}
                  aria-label="Edit idea"
                  title="Edit idea"
                  onClick={() => {
                    setSubmitError(null);
                    onEditIdea(idea);
                  }}
                  className="w-11 h-11 inline-flex items-center justify-center rounded-[0.75rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] shadow-[var(--shadow-card)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50 disabled:pointer-events-none shrink-0 cursor-pointer"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[1.1875rem]">
                    edit
                  </span>
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  disabled={isMutating || isSubmittingDraft || isDeletingIdea}
                  aria-label={isDeletingIdea ? 'Deleting idea' : 'Delete idea'}
                  title="Delete idea"
                  onClick={() => setConfirmDeleteIdeaOpen(true)}
                  className="w-11 h-11 inline-flex items-center justify-center rounded-[0.75rem] border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)] shadow-[var(--shadow-card)] hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--danger-text)]/40 disabled:opacity-50 disabled:pointer-events-none shrink-0 cursor-pointer"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[1.1875rem]">
                    delete
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        {idea.linkedProjectId && (idea.status === 'On Progress' || idea.status === 'Launched') && (
          <Button
            fullWidth
            onClick={() => onOpenProject(idea.linkedProjectId!)}
            className="!h-11 !min-h-[2.75rem] px-4 rounded-[0.75rem] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on)] font-semibold shadow-[var(--shadow-card)]"
          >
            <span>Open project</span>
            <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem]">
              arrow_forward
            </span>
          </Button>
        )}

        {canEdit && isDraft && (
          <Button
            fullWidth
            disabled={isMutating || isSubmittingDraft || isDeletingIdea}
            onClick={handleSubmitDraft}
            className="!h-11 !min-h-[2.75rem] px-4 rounded-[0.75rem] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on)] font-semibold shadow-[var(--shadow-card)]"
          >
            <span
              aria-hidden="true"
              className={`material-symbols-outlined text-[1.125rem] ${
                isSubmittingDraft ? 'animate-spin' : ''
              }`}
            >
              {isSubmittingDraft ? 'progress_activity' : 'send'}
            </span>
            <span>{isSubmittingDraft ? 'Submitting...' : 'Submit Idea'}</span>
          </Button>
        )}
      </div>

      {/* Top Bar (768px+) — matched to All Ideas header action button styling */}
      <div className="hidden md:flex items-center justify-between gap-3 flex-wrap min-w-0">
        <Button
          variant="outline"
          onClick={handleRequestBack}
          className="!h-11 !min-h-[2.75rem] px-4 rounded-[0.75rem] bg-[var(--surface)] text-[var(--text)] border-[var(--border)] shadow-[var(--shadow-card)] hover:bg-[var(--surface-hover)] hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--page-bg)] shrink-0"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem] text-[var(--text-muted)]">
            arrow_back
          </span>
          <span>Back to All Ideas</span>
        </Button>

        <div className="flex items-center gap-2 flex-wrap">
          {idea.linkedProjectId && (idea.status === 'On Progress' || idea.status === 'Launched') && (
            <Button
              onClick={() => onOpenProject(idea.linkedProjectId!)}
              className="!h-11 !min-h-[2.75rem] px-4 rounded-[0.75rem] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on)] font-semibold shadow-[var(--shadow-card)]"
            >
              <span>Open project</span>
              <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem]">
                arrow_forward
              </span>
            </Button>
          )}
          {canEdit && isDraft && (
            <Button
              disabled={isMutating || isSubmittingDraft || isDeletingIdea}
              onClick={handleSubmitDraft}
              className="!h-11 !min-h-[2.75rem] px-4 rounded-[0.75rem] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on)] font-semibold shadow-[var(--shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--page-bg)]"
            >
              <span
                aria-hidden="true"
                className={`material-symbols-outlined text-[1.125rem] ${
                  isSubmittingDraft ? 'animate-spin' : ''
                }`}
              >
                {isSubmittingDraft ? 'progress_activity' : 'send'}
              </span>
              <span>{isSubmittingDraft ? 'Submitting...' : 'Submit Idea'}</span>
            </Button>
          )}
          {canEdit && (
            <Button
              variant="outline"
              disabled={isMutating || isSubmittingDraft || isDeletingIdea}
              onClick={() => {
                setSubmitError(null);
                onEditIdea(idea);
              }}
              className="!h-11 !min-h-[2.75rem] px-4 rounded-[0.75rem] bg-[var(--surface)] text-[var(--text)] border-[var(--border)] shadow-[var(--shadow-card)] hover:bg-[var(--surface-hover)] hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--page-bg)]"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem] text-[var(--text-muted)]">
                edit
              </span>
              <span>Edit</span>
            </Button>
          )}
          {canDelete && (
            <Button
              variant="danger"
              disabled={isMutating || isSubmittingDraft || isDeletingIdea}
              onClick={() => setConfirmDeleteIdeaOpen(true)}
              className="!h-11 !min-h-[2.75rem] px-4 rounded-[0.75rem] bg-[var(--danger-bg)] border-[var(--danger-border)] text-[var(--danger-text)] shadow-[var(--shadow-card)] hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--danger-text)]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--page-bg)]"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem]">
                delete
              </span>
              <span>{isDeletingIdea ? 'Deleting...' : 'Delete'}</span>
            </Button>
          )}
        </div>
      </div>

      {detailError && (
        <ErrorStateView error={detailError} onRetry={fetchIdeaDetail} />
      )}

      {submitError && (
        <div
          role="alert"
          className="rounded-[0.875rem] bg-[var(--danger-bg)] border border-[var(--danger-border)] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[1.25rem] text-[var(--danger-text)] shrink-0 mt-0.5"
            >
              error
            </span>
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="font-body text-[0.875rem] font-semibold text-[var(--danger-text)]">
                Could not submit idea
              </span>
              <p className="font-body text-[0.875rem] text-[var(--text)] break-words leading-relaxed">
                {submitError.message}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {canEdit && (
              <Button
                variant="outline"
                onClick={() => {
                  setSubmitError(null);
                  onEditIdea(idea);
                }}
                className="!h-9 !min-h-[2.25rem] px-3 rounded-[0.625rem] bg-[var(--surface)] text-[var(--text)] border-[var(--border)] text-[0.8125rem]"
              >
                Edit draft
              </Button>
            )}
            <button
              type="button"
              onClick={() => setSubmitError(null)}
              aria-label="Dismiss error"
              className="w-9 h-9 inline-flex items-center justify-center rounded-[0.625rem] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)]/70 transition-colors cursor-pointer"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem]">
                close
              </span>
            </button>
          </div>
        </div>
      )}

      {actionError && (
        <ErrorStateView error={actionError} onRetry={() => setActionError(null)} />
      )}

      {/* Header Card — soft gradient, dot pattern, 3px status-colored top accent, avatar, date, bold title */}
      <section className="page-header-panel relative overflow-hidden rounded-[1.25rem] border border-[var(--border)] shadow-[var(--shadow-card)] min-w-0">
        <div
          aria-hidden="true"
          className="h-[3px] w-full shrink-0"
          style={{ backgroundColor: statusTone }}
        />

        <div
          aria-hidden="true"
          className="page-header-dots hidden sm:block pointer-events-none absolute inset-y-0 right-0 w-[32%] max-w-[20rem]"
        />

        <div className="relative z-10 p-3.5 md:p-6 flex flex-col gap-2.5 md:gap-3.5 min-w-0">
          {/* Desktop header meta row (768px+) */}
          <div className="hidden md:flex items-center gap-2.5 flex-wrap min-w-0">
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[0.75rem] font-semibold border whitespace-nowrap"
              style={getStatusBadgeStyle(idea.status)}
            >
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: statusTone }}
              />
              <span>{idea.status}</span>
            </span>

            {isDraft && (
              <span className="inline-flex items-center gap-1 text-[0.75rem] font-medium text-[var(--text-muted)]">
                <span aria-hidden="true" className="material-symbols-outlined text-[0.9375rem]">
                  lock
                </span>
                <span>Visible only to you</span>
              </span>
            )}

            <span aria-hidden="true" className="text-[var(--border-strong)]">
              ·
            </span>

            <div className="inline-flex items-center gap-2 min-w-0">
              <TintedAvatar name={shortAuthor} size="sm" />
              <span className="text-[0.8125rem] font-semibold text-[var(--text)] truncate">
                {shortAuthor}
              </span>
            </div>

            <span aria-hidden="true" className="text-[var(--border-strong)]">
              ·
            </span>

            <span className="inline-flex items-center gap-1 text-[0.8125rem] text-[var(--text-muted)] tabular-nums">
              <span aria-hidden="true" className="material-symbols-outlined text-[0.9375rem]">
                calendar_today
              </span>
              <span>Updated {idea.updatedAt}</span>
            </span>
          </div>

          {/* Mobile status row (< 768px) */}
          <div className="flex md:hidden items-center gap-2 flex-wrap min-w-0">
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[0.75rem] font-semibold border whitespace-nowrap"
              style={getStatusBadgeStyle(idea.status)}
            >
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: statusTone }}
              />
              <span>{idea.status}</span>
            </span>

            {isDraft && (
              <span className="inline-flex items-center gap-1 text-[0.75rem] font-medium text-[var(--text-muted)]">
                <span aria-hidden="true" className="material-symbols-outlined text-[0.9375rem]">
                  lock
                </span>
                <span>Visible only to you</span>
              </span>
            )}
          </div>

          <h1 className="font-display text-[1.25rem] md:text-[clamp(1.375rem,2vw+0.7rem,1.875rem)] leading-[1.25] md:leading-[1.2] font-extrabold tracking-[-0.02em] text-[var(--text)] text-balance break-words max-w-4xl">
            {idea.title}
          </h1>

          {/* Mobile muted author + date line (< 768px, no separator dots) */}
          <div className="flex md:hidden items-center gap-2 min-w-0 text-[0.75rem] text-[var(--text-muted)]">
            <TintedAvatar name={shortAuthor} size="sm" />
            <span className="font-medium truncate min-w-0">{shortAuthor}</span>
            <span className="shrink-0 tabular-nums whitespace-nowrap">
              Updated {idea.updatedAt}
            </span>
          </div>

          {/* Mobile Like button at bottom right (< 768px) */}
          <div className="flex md:hidden justify-end pt-0.5">
            <button
              type="button"
              disabled={isLiking}
              onClick={handleToggleLike}
              aria-pressed={likedByMe}
              aria-label={
                likedByMe
                  ? `Unlike idea (${idea.likesCount} likes)`
                  : `Like idea (${idea.likesCount} likes)`
              }
              style={
                likedByMe
                  ? {
                      backgroundColor: 'color-mix(in srgb, var(--tone-teal) 15%, transparent)',
                      borderColor: 'color-mix(in srgb, var(--tone-teal) 48%, transparent)',
                      color: 'var(--tone-teal)',
                    }
                  : undefined
              }
              className={`min-h-[2.75rem] inline-flex items-center justify-center gap-1.5 px-3.5 rounded-[0.75rem] border font-body text-[0.875rem] font-semibold transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone-teal)] active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none shrink-0 ${
                likedByMe
                  ? 'hover:brightness-95'
                  : 'bg-[var(--surface-subtle)] border-[var(--border)] text-[var(--text)] hover:border-[var(--tone-teal)] hover:text-[var(--tone-teal)]'
              }`}
            >
              <span
                onAnimationEnd={() => setJumpingLike(false)}
                className={`material-symbols-outlined text-[1.125rem] ${
                  jumpingLike ? 'animate-like-jump' : ''
                }`}
                style={likedByMe ? { fontVariationSettings: "'FILL' 1" } : undefined}
              >
                thumb_up
              </span>
              <span className="tabular-nums">{idea.likesCount}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Connected Lifecycle Stepper Card */}
      <section
        aria-label="Idea lifecycle stages"
        className="rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-card)] p-3.5 md:p-5 flex flex-col gap-2.5 md:gap-3 min-w-0"
      >
        {/* Mobile Horizontal 4-Step Stepper (< 768px) */}
        <div className="flex flex-col gap-2.5 md:hidden min-w-0">
          <div className="flex items-start min-w-0">
            {IDEA_LIFECYCLE_STAGES.map((item, idx) => {
              const isCompleted = stageIndex > idx;
              const isCurrent = stageIndex === idx;
              const isLast = idx === IDEA_LIFECYCLE_STAGES.length - 1;
              const tone = getIdeaStatusTone(item.stage);
              const icon = getStageIcon(item.stage);
              const lineCompleted = stageIndex > idx;

              return (
                <div
                  key={item.stage}
                  className="relative flex flex-col items-center text-center flex-1 gap-1.5 min-w-0 px-0.5"
                >
                  {!isLast && (
                    <div
                      aria-hidden="true"
                      className="absolute top-[1rem] left-[calc(50%+1.125rem)] right-[calc(-50%+1.125rem)] h-[2px] -translate-y-1/2 rounded-full"
                      style={{
                        backgroundColor: lineCompleted ? tone : 'var(--border)',
                      }}
                    />
                  )}
                  <span
                    aria-current={isCurrent ? 'step' : undefined}
                    className="relative z-10 w-8 h-8 rounded-[0.625rem] inline-flex items-center justify-center shrink-0 transition-shadow"
                    style={
                      isCompleted
                        ? {
                            backgroundColor: tone,
                            color: 'var(--surface)',
                          }
                        : isCurrent
                          ? {
                              backgroundColor: `color-mix(in srgb, ${tone} 18%, var(--surface))`,
                              border: `2px solid ${tone}`,
                              color: tone,
                              boxShadow: `0 0 0 3px color-mix(in srgb, ${tone} 18%, transparent)`,
                            }
                          : {
                              backgroundColor: 'var(--surface-subtle)',
                              border: '1px solid var(--border)',
                              color: 'var(--text-muted)',
                            }
                    }
                  >
                    <span
                      aria-hidden="true"
                      className="material-symbols-outlined text-[1rem]"
                    >
                      {isCompleted ? 'check' : icon}
                    </span>
                  </span>
                  <span
                    className={`text-[0.6875rem] leading-tight break-words ${
                      isCurrent ? 'font-bold' : 'font-semibold'
                    }`}
                    style={{
                      color: isCurrent
                        ? tone
                        : isCompleted
                          ? 'var(--text)'
                          : 'var(--text-muted)',
                    }}
                  >
                    {getShortStageLabel(item.stage)}
                  </span>
                </div>
              );
            })}
          </div>

          {stageIndex >= 0 && (
            <p className="text-[0.75rem] text-[var(--text-muted)] leading-snug pt-2 border-t border-[var(--border)]">
              {IDEA_LIFECYCLE_STAGES[stageIndex].description}
            </p>
          )}
        </div>

        {/* Desktop Lifecycle Stepper (768px+) */}
        <div className="hidden md:flex md:flex-row md:items-start gap-0 min-w-0">
          {IDEA_LIFECYCLE_STAGES.map((item, idx) => {
            const isCompleted = stageIndex > idx;
            const isCurrent = stageIndex === idx;
            const isLast = idx === IDEA_LIFECYCLE_STAGES.length - 1;
            const tone = getIdeaStatusTone(item.stage);
            const icon = getStageIcon(item.stage);
            const lineCompleted = stageIndex > idx;

            return (
              <div
                key={item.stage}
                className={`relative flex md:flex-col md:items-center md:text-center flex-1 gap-3 md:gap-2.5 min-w-0 ${
                  isLast ? '' : 'pb-5 md:pb-0'
                }`}
              >
                {/* Horizontal connector right half (desktop) */}
                {!isLast && (
                  <div
                    aria-hidden="true"
                    className="hidden md:block absolute top-[1.25rem] left-[calc(50%+1.5rem)] right-[calc(-50%+1.5rem)] h-[2px] -translate-y-1/2 rounded-full"
                    style={{
                      backgroundColor: lineCompleted ? tone : 'var(--border)',
                    }}
                  />
                )}

                {/* Icon Node */}
                <span
                  aria-current={isCurrent ? 'step' : undefined}
                  className="relative z-10 w-10 h-10 rounded-[0.75rem] inline-flex items-center justify-center shrink-0 transition-shadow"
                  style={
                    isCompleted
                      ? {
                          backgroundColor: tone,
                          color: 'var(--surface)',
                          boxShadow: `0 4px 12px -4px color-mix(in srgb, ${tone} 55%, transparent)`,
                        }
                      : isCurrent
                        ? {
                            backgroundColor: `color-mix(in srgb, ${tone} 18%, var(--surface))`,
                            border: `2px solid ${tone}`,
                            color: tone,
                            boxShadow: `0 0 0 4px color-mix(in srgb, ${tone} 18%, transparent), 0 6px 18px -4px color-mix(in srgb, ${tone} 42%, transparent)`,
                          }
                        : {
                            backgroundColor: 'var(--surface-subtle)',
                            border: '1px solid var(--border)',
                            color: 'var(--text-muted)',
                          }
                  }
                >
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined text-[1.25rem]"
                  >
                    {isCompleted ? 'check' : icon}
                  </span>
                </span>

                {/* Label & Description */}
                <div className="flex flex-col gap-0.5 pt-0.5 md:pt-0 md:px-2 min-w-0">
                  <span
                    className="text-[0.875rem] font-bold leading-tight break-words"
                    style={{
                      color: isCurrent
                        ? tone
                        : isCompleted
                          ? 'var(--text)'
                          : 'var(--text-muted)',
                    }}
                  >
                    {item.stage}
                  </span>
                  <span className="text-[0.75rem] text-[var(--text-muted)] leading-snug">
                    {item.description}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {isOutcome && (
          <p className="text-[0.75rem] text-[var(--text-muted)] pt-2 border-t border-[var(--border)]">
            This idea has a separate review outcome below and is not currently advancing through the lifecycle steps.
          </p>
        )}
      </section>

      {/* Separate Outcome Banner (NOT part of the stepper) */}
      {isOutcome && (
        <div
          role="status"
          className={`rounded-[1rem] p-3.5 md:p-5 flex flex-col gap-1.5 md:gap-2 border shadow-[var(--shadow-card)] ${
            idea.status === 'Rejected'
              ? 'bg-[var(--danger-bg)] border-[var(--danger-border)]'
              : 'bg-[var(--warning-bg)] border-[var(--warning-border)]'
          }`}
        >
          <div className="flex items-center gap-2 md:gap-2.5 flex-wrap">
            <span
              aria-hidden="true"
              className={`material-symbols-outlined text-[1.125rem] md:text-[1.25rem] ${
                idea.status === 'Rejected'
                  ? 'text-[var(--danger-text)]'
                  : 'text-[var(--warning-text)]'
              }`}
            >
              {idea.status === 'Rejected' ? 'cancel' : 'rate_review'}
            </span>
            <span
              className={`text-[0.875rem] md:text-[0.9375rem] font-bold ${
                idea.status === 'Rejected'
                  ? 'text-[var(--danger-text)]'
                  : 'text-[var(--warning-text)]'
              }`}
            >
              Outcome: {idea.status}
            </span>
          </div>
          {idea.adminReason ? (
            <p className="font-body text-[0.875rem] md:text-[0.9375rem] text-[var(--text)] break-words leading-[1.55] md:leading-relaxed">
              <span className="font-semibold">Admin reason:</span> {idea.adminReason}
            </p>
          ) : (
            <p className="font-body text-[0.8125rem] md:text-[0.875rem] text-[var(--text-muted)]">
              No additional reason provided by admin.
            </p>
          )}
        </div>
      )}

      {/* Main Content: Desktop 2 columns (2/3 left + 1/3 sticky right), Mobile 1 column */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 md:gap-6 items-start min-w-0">
        {/* Left Column (~2/3): Problem, Solution, Benefit, Attachments, Discussion */}
        <div className="lg:col-span-2 flex flex-col gap-3 md:gap-5 min-w-0">
          {/* Problem Card (Red) */}
          <section className="rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-card)] p-3.5 md:p-5 flex flex-col gap-2 md:gap-3 min-w-0">
            <div className="flex items-center gap-2 md:gap-3">
              <SectionIconTile icon="report_problem" tone="var(--tone-red)" />
              <h2 className="font-headline text-[0.9375rem] md:text-[1rem] font-bold text-[var(--text)]">
                Problem
              </h2>
            </div>
            <p className="font-body text-[0.875rem] md:text-[0.9375rem] text-[var(--text)] leading-[1.55] md:leading-[1.65] whitespace-pre-line break-words">
              {idea.problem}
            </p>
          </section>

          {/* Proposed Solution Card (Teal) */}
          <section className="rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-card)] p-3.5 md:p-5 flex flex-col gap-2 md:gap-3 min-w-0">
            <div className="flex items-center gap-2 md:gap-3">
              <SectionIconTile icon="lightbulb" tone="var(--tone-teal)" />
              <h2 className="font-headline text-[0.9375rem] md:text-[1rem] font-bold text-[var(--text)]">
                Proposed solution
              </h2>
            </div>
            <p className="font-body text-[0.875rem] md:text-[0.9375rem] text-[var(--text)] leading-[1.55] md:leading-[1.65] whitespace-pre-line break-words">
              {idea.proposedSolution}
            </p>
          </section>

          {/* Expected Benefit Card (Green) */}
          <section className="rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-card)] p-3.5 md:p-5 flex flex-col gap-2 md:gap-3 min-w-0">
            <div className="flex items-center gap-2 md:gap-3">
              <SectionIconTile icon="trending_up" tone="var(--tone-green)" />
              <h2 className="font-headline text-[0.9375rem] md:text-[1rem] font-bold text-[var(--text)]">
                Expected benefit
              </h2>
            </div>
            <p
              className="font-body text-[0.875rem] md:text-[0.9375rem] font-medium leading-[1.55] md:leading-[1.65] whitespace-pre-line break-words"
              style={{ color: 'var(--tone-green)' }}
            >
              {idea.benefit}
            </p>
          </section>

          {/* Attachments Card (Violet) */}
          <AttachmentsPanel
            ideaId={idea.id}
            canEdit={canEdit}
            canDelete={isOwner}
            compactMobile
          />

          {/* Discussion Card (Blue) */}
          {!isDraft && (
            <section
              ref={commentsSectionRef}
              id="comments"
              className="rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-card)] p-3.5 md:p-5 flex flex-col gap-3 md:gap-4 min-w-0 scroll-mt-24"
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2 md:gap-3 min-w-0">
                  <SectionIconTile icon="forum" tone="var(--tone-blue)" />
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <h2 className="font-headline text-[0.9375rem] md:text-[1rem] font-bold text-[var(--text)]">
                      Discussion
                    </h2>
                    <span
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-[0.75rem] font-semibold tabular-nums border"
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--tone-blue) 12%, transparent)',
                        borderColor: 'color-mix(in srgb, var(--tone-blue) 28%, transparent)',
                        color: 'var(--tone-blue)',
                      }}
                    >
                      {comments.length}
                    </span>
                  </div>
                </div>
              </div>

              {commentsError && (
                <ErrorStateView error={commentsError} onRetry={fetchComments} />
              )}

              {commentsLoading ? (
                <div
                  role="status"
                  aria-live="polite"
                  aria-label="Loading comments..."
                  className="flex items-center gap-2 py-4 font-body text-[0.875rem] text-[var(--text-muted)]"
                >
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined text-[1.125rem] animate-spin"
                    style={{ color: 'var(--tone-blue)' }}
                  >
                    progress_activity
                  </span>
                  <span>Loading comments...</span>
                </div>
              ) : comments.length === 0 && !commentsError ? (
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
                    Share feedback, questions, or suggestions to start the conversation.
                  </p>
                </div>
              ) : comments.length > 0 ? (
                <ul className="flex flex-col gap-2.5 md:gap-3">
                  {comments.map((entry) => {
                    const isSuggestion = entry.postType === 'suggestion';
                    const authorLabel = formatAuthorShort(
                      entry.authorEmail,
                      entry.authorName,
                      user,
                    );
                    const isCommentAuthor =
                      String(entry.authorId) === userId ||
                      (Boolean(entry.authorEmail) &&
                        entry.authorEmail.trim().toLowerCase() === userEmailLower);
                    const canEditEntry = isCommentAuthor && !isCollaborationClosed;
                    const isEditingThis = editingCommentId === entry.id;
                    const isConfirmingDelete = deletingCommentId === entry.id;
                    const isCommentMenuOpen = openCommentMenuId === entry.id;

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
                        className={`rounded-[0.875rem] border p-3 md:p-4 flex flex-col gap-2 md:gap-2.5 min-w-0 ${
                          isCommentAuthor
                            ? ''
                            : 'bg-[var(--surface-subtle)] border-[var(--border)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 md:gap-2 flex-nowrap md:flex-wrap md:items-start min-w-0">
                          <div className="flex items-center gap-1.5 md:gap-2.5 min-w-0 flex-1 md:flex-initial">
                            <TintedAvatar name={authorLabel} size="sm" />
                            <div className="flex items-center gap-1 md:gap-1.5 flex-nowrap md:flex-wrap text-[0.75rem] md:text-[0.8125rem] min-w-0">
                              <span className="font-semibold text-[var(--text)] truncate md:overflow-visible md:whitespace-normal min-w-0">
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
                              <span className="text-[var(--text-muted)] tabular-nums shrink-0 whitespace-nowrap">
                                {entry.createdAt}
                              </span>
                              {entry.updatedAt && (
                                <>
                                  <span aria-hidden="true" className="hidden md:inline text-[var(--text-muted)]">
                                    ·
                                  </span>
                                  <span className="text-[var(--text-muted)] italic text-[0.6875rem] md:text-[0.8125rem] shrink-0 whitespace-nowrap">
                                    edited
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Mobile comment "more" menu (< 768px) */}
                          {canEditEntry && !isEditingThis && !isConfirmingDelete && (
                            <div
                              ref={isCommentMenuOpen ? commentMenuRef : undefined}
                              className="relative md:hidden shrink-0 -mr-2"
                            >
                              <button
                                type="button"
                                disabled={isMutating}
                                aria-haspopup="menu"
                                aria-expanded={isCommentMenuOpen}
                                aria-label={`More actions for ${isSuggestion ? 'suggestion' : 'comment'}`}
                                onClick={() =>
                                  setOpenCommentMenuId(isCommentMenuOpen ? null : entry.id)
                                }
                                className="w-11 h-11 inline-flex items-center justify-center rounded-[0.625rem] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)]/70 transition-colors disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40"
                              >
                                <span aria-hidden="true" className="material-symbols-outlined text-[1.1875rem]">
                                  more_vert
                                </span>
                              </button>

                              {isCommentMenuOpen && (
                                <div
                                  role="menu"
                                  aria-label={`Actions for ${isSuggestion ? 'suggestion' : 'comment'}`}
                                  className="absolute right-0 top-[calc(100%+0.25rem)] z-40 min-w-[9.5rem] rounded-[0.75rem] bg-[var(--surface)] border border-[var(--border)] shadow-[0_14px_32px_-8px_rgba(15,23,42,0.35)] p-1.5 flex flex-col gap-0.5"
                                >
                                  <button
                                    type="button"
                                    role="menuitem"
                                    disabled={isMutating}
                                    onClick={() => {
                                      setOpenCommentMenuId(null);
                                      handleStartEditComment(entry);
                                    }}
                                    className="w-full min-h-[2.75rem] px-3 rounded-[0.5rem] inline-flex items-center gap-2.5 text-[0.875rem] font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] text-left cursor-pointer disabled:opacity-50"
                                  >
                                    <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem] text-[var(--tone-teal)]">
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
                                      setActionError(null);
                                      setDeletingCommentId(entry.id);
                                    }}
                                    className="w-full min-h-[2.75rem] px-3 rounded-[0.5rem] inline-flex items-center gap-2.5 text-[0.875rem] font-medium text-[var(--danger-text)] hover:bg-[var(--danger-bg)] text-left cursor-pointer disabled:opacity-50"
                                  >
                                    <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem]">
                                      delete
                                    </span>
                                    <span>Delete</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Desktop chips & inline actions (768px+) */}
                          <div className="hidden md:flex items-center gap-1.5 flex-wrap shrink-0">
                            <span
                              className="px-2 py-0.5 rounded-full text-[0.7rem] font-semibold border"
                              style={
                                isSuggestion
                                  ? {
                                      backgroundColor:
                                        'color-mix(in srgb, var(--tone-teal) 15%, transparent)',
                                      borderColor:
                                        'color-mix(in srgb, var(--tone-teal) 32%, transparent)',
                                      color: 'var(--tone-teal)',
                                    }
                                  : {
                                      backgroundColor: 'var(--surface)',
                                      borderColor: 'var(--border)',
                                      color: 'var(--text-muted)',
                                    }
                              }
                            >
                              {isSuggestion ? 'Suggestion' : 'Comment'}
                            </span>

                            {entry.suggestionDecision && (
                              <span
                                className="px-2 py-0.5 rounded-full text-[0.7rem] font-semibold"
                                style={
                                  entry.suggestionDecision === 'Accepted'
                                    ? {
                                        backgroundColor: 'var(--accent)',
                                        color: 'var(--accent-on)',
                                      }
                                    : {
                                        backgroundColor: 'var(--surface-hover)',
                                        color: 'var(--text)',
                                      }
                                }
                              >
                                {entry.suggestionDecision}
                              </span>
                            )}

                            {canEditEntry && !isEditingThis && !isConfirmingDelete && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleStartEditComment(entry)}
                                  disabled={isMutating}
                                  title={`Edit ${isSuggestion ? 'suggestion' : 'comment'}`}
                                  aria-label={`Edit ${isSuggestion ? 'suggestion' : 'comment'}`}
                                  className="w-7 h-7 inline-flex items-center justify-center rounded-[0.4375rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--tone-teal)] hover:border-[var(--tone-teal)] hover:bg-[color-mix(in_srgb,var(--tone-teal)_12%,transparent)] transition-colors disabled:opacity-50"
                                >
                                  <span aria-hidden="true" className="material-symbols-outlined text-[0.95rem]">
                                    edit
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActionError(null);
                                    setDeletingCommentId(entry.id);
                                  }}
                                  disabled={isMutating}
                                  title={`Delete ${isSuggestion ? 'suggestion' : 'comment'}`}
                                  aria-label={`Delete ${isSuggestion ? 'suggestion' : 'comment'}`}
                                  className="w-7 h-7 inline-flex items-center justify-center rounded-[0.4375rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--danger-text)] hover:border-[var(--danger-border)] hover:bg-[var(--danger-bg)] transition-colors disabled:opacity-50"
                                >
                                  <span aria-hidden="true" className="material-symbols-outlined text-[0.95rem]">
                                    delete
                                  </span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Mobile chips (< 768px): hidden when only "Comment" */}
                        {(isSuggestion || entry.suggestionDecision) && (
                          <div className="flex md:hidden items-center gap-1.5 flex-wrap">
                            {isSuggestion && (
                              <span
                                className="px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold border"
                                style={{
                                  backgroundColor:
                                    'color-mix(in srgb, var(--tone-teal) 15%, transparent)',
                                  borderColor:
                                    'color-mix(in srgb, var(--tone-teal) 32%, transparent)',
                                  color: 'var(--tone-teal)',
                                }}
                              >
                                Suggestion
                              </span>
                            )}
                            {entry.suggestionDecision && (
                              <span
                                className="px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold"
                                style={
                                  entry.suggestionDecision === 'Accepted'
                                    ? {
                                        backgroundColor: 'var(--accent)',
                                        color: 'var(--accent-on)',
                                      }
                                    : {
                                        backgroundColor: 'var(--surface-hover)',
                                        color: 'var(--text)',
                                      }
                                }
                              >
                                {entry.suggestionDecision}
                              </span>
                            )}
                          </div>
                        )}

                        {isConfirmingDelete && (
                          <div
                            role="alertdialog"
                            aria-label={`Confirm delete ${isSuggestion ? 'suggestion' : 'comment'}`}
                            className="rounded-[0.625rem] bg-[var(--danger-bg)] border border-[var(--danger-border)] px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap"
                          >
                            <span className="inline-flex items-center gap-1.5 font-body text-[0.8125rem] font-medium text-[var(--danger-text)]">
                              <span
                                aria-hidden="true"
                                className="material-symbols-outlined text-[1rem] shrink-0"
                              >
                                error
                              </span>
                              <span>
                                Delete this {isSuggestion ? 'suggestion' : 'comment'}? This cannot be undone.
                              </span>
                            </span>
                            <div className="flex items-center gap-2 shrink-0 w-full md:w-auto justify-end">
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => setDeletingCommentId(null)}
                                className="min-h-[2.75rem] md:min-h-0 h-11 md:h-8 inline-flex items-center justify-center px-3 rounded-[0.5rem] border border-[var(--border)] bg-[var(--surface)] font-body text-[0.8125rem] font-semibold text-[var(--text)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 transition-colors disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => handleConfirmDeleteComment(entry.id)}
                                className="min-h-[2.75rem] md:min-h-0 h-11 md:h-8 inline-flex items-center justify-center gap-1.5 px-3 rounded-[0.5rem] bg-light-error text-light-on-error font-body text-[0.8125rem] font-semibold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-error/40 transition-opacity disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {isMutating && (
                                  <span
                                    aria-hidden="true"
                                    className="material-symbols-outlined text-[0.95rem] animate-spin"
                                  >
                                    progress_activity
                                  </span>
                                )}
                                <span>{isMutating ? 'Deleting...' : 'Confirm delete'}</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {isEditingThis ? (
                          <form
                            onSubmit={(e) => handleSaveEditComment(e, entry.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                e.preventDefault();
                                handleCancelEditComment();
                              }
                            }}
                            className="flex flex-col gap-2.5 pt-1"
                          >
                            <Textarea
                              label={`Edit ${isSuggestion ? 'suggestion' : 'comment'}`}
                              rows={3}
                              autoFocus
                              value={editingCommentBody}
                              onChange={(e) => setEditingCommentBody(e.target.value)}
                              placeholder={
                                isSuggestion
                                  ? 'Update your suggestion...'
                                  : 'Update your comment...'
                              }
                            />

                            <div className="flex items-center justify-end gap-2 flex-wrap pt-0.5">
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={handleCancelEditComment}
                                className="min-h-[2.75rem] md:min-h-0 h-11 md:h-8 inline-flex items-center justify-center px-3 rounded-[0.5rem] border border-[var(--border)] bg-[var(--surface)] font-body text-[0.8125rem] font-semibold text-[var(--text)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 transition-colors disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={isMutating || !editingCommentBody.trim()}
                                className="min-h-[2.75rem] md:min-h-0 h-11 md:h-8 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-[0.5rem] bg-[var(--accent)] text-[var(--accent-on)] font-body text-[0.8125rem] font-semibold hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 transition-colors disabled:bg-[var(--surface-hover)] disabled:text-[var(--text-muted)] disabled:pointer-events-none whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {isMutating && (
                                  <span
                                    aria-hidden="true"
                                    className="material-symbols-outlined text-[0.95rem] animate-spin"
                                  >
                                    progress_activity
                                  </span>
                                )}
                                <span>{isMutating ? 'Saving...' : 'Save changes'}</span>
                              </button>
                            </div>
                          </form>
                        ) : (
                          <>
                            {entry.body && (
                              <p className="font-body text-[0.875rem] md:text-[0.9rem] text-[var(--text)] leading-[1.55] md:leading-[1.6] break-words whitespace-pre-line">
                                {entry.body}
                              </p>
                            )}

                            {entry.attachments && entry.attachments.length > 0 && (
                              <ul className="flex flex-wrap gap-2">
                                {entry.attachments.map((att) => (
                                  <li
                                    key={att.id}
                                    className="inline-flex items-center gap-1.5 rounded-[0.5rem] bg-[var(--surface)] border border-[var(--border)] px-2.5 py-1 text-[0.75rem] text-[var(--text)] max-w-full"
                                  >
                                    <span
                                      aria-hidden="true"
                                      className="material-symbols-outlined text-[0.9rem] shrink-0"
                                      style={{ color: 'var(--tone-violet)' }}
                                    >
                                      attach_file
                                    </span>
                                    <span className="truncate font-medium">{att.name}</span>
                                    <span className="text-[var(--text-muted)] tabular-nums shrink-0">
                                      ({formatBytes(att.sizeBytes)})
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </>
                        )}

                        {/* Idea owner decision buttons for suggestions while collaboration is open */}
                        {isSuggestion && isOwner && isCollaborationOpen && !isEditingThis && (
                          <div className="flex items-center gap-2 pt-2 border-t border-[var(--border)] flex-wrap">
                            <span className="text-[0.75rem] font-medium text-[var(--text-muted)] mr-1">
                              Owner decision:
                            </span>
                            <Button
                              variant={entry.suggestionDecision === 'Accepted' ? 'primary' : 'outline'}
                              disabled={isMutating}
                              onClick={() => handleDecideSuggestion(entry.id, 'Accepted')}
                              className="!min-h-[2.75rem] !h-11 md:!min-h-[2rem] md:!h-8 px-3 py-1 text-[0.8125rem] rounded-[0.5rem]"
                            >
                              Accepted
                            </Button>
                            <Button
                              variant={entry.suggestionDecision === 'Not now' ? 'primary' : 'outline'}
                              disabled={isMutating}
                              onClick={() => handleDecideSuggestion(entry.id, 'Not now')}
                              className="!min-h-[2.75rem] !h-11 md:!min-h-[2rem] md:!h-8 px-3 py-1 text-[0.8125rem] rounded-[0.5rem]"
                            >
                              Not now
                            </Button>
                            {isUsingMock('decideIdeaSuggestion') && (
                              <span
                                role="note"
                                className="inline-flex items-center gap-1 text-[0.75rem] text-[var(--text-muted)]"
                              >
                                <span aria-hidden="true" className="material-symbols-outlined text-[0.95rem]">
                                  info
                                </span>
                                <span>Preview only — live API pending</span>
                              </span>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : null}

              {/* Thread Composer */}
              {canPostToThread ? (
                <form
                  onSubmit={handleSubmitThreadPost}
                  className="flex flex-col gap-2.5 md:gap-3 pt-3 border-t border-[var(--border)]"
                >
                  <Textarea
                    ref={composerTextareaRef}
                    label="Add a comment"
                    rows={1}
                    value={postBody}
                    onChange={(e) => setPostBody(e.target.value)}
                    placeholder="Write feedback or questions for the author and collaborators..."
                    className="!min-h-[2.75rem] max-h-[10rem] overflow-y-auto resize-none md:!min-h-[7rem] md:max-h-none md:resize-y"
                  />

                  <div className="flex items-center justify-end md:justify-between gap-3 flex-wrap">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleScrollToTop}
                      className="hidden md:inline-flex !h-10 !min-h-[2.5rem] px-3.5 rounded-[0.625rem] bg-[var(--surface)] text-[var(--text)] border-[var(--border)] hover:bg-[var(--surface-hover)] shrink-0"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[1.0625rem] text-[var(--text-muted)]">
                        arrow_upward
                      </span>
                      <span>Back to top</span>
                    </Button>
                    <div ref={postCommentWrapRef} className="w-full md:w-auto">
                      <Button
                        type="submit"
                        disabled={isMutating || !postBody.trim()}
                        className="w-full md:w-auto !h-11 !min-h-[2.75rem] md:!h-10 md:!min-h-[2.5rem] px-5 rounded-[0.625rem] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on)] font-semibold shadow-[var(--shadow-card)] disabled:bg-[var(--surface-hover)] disabled:text-[var(--text-muted)] disabled:shadow-none shrink-0"
                      >
                        <span aria-hidden="true" className="material-symbols-outlined text-[1.0625rem]">
                          {isMutating ? 'progress_activity' : 'send'}
                        </span>
                        <span>{isMutating ? 'Posting...' : 'Post comment'}</span>
                      </Button>
                    </div>
                  </div>
                </form>
              ) : isCollaborationOpen && !isOwner && !isCollaborator ? (
                <div className="rounded-[0.75rem] bg-[var(--surface-subtle)] border border-[var(--border)] p-3.5 md:p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <p className="text-[0.875rem] text-[var(--text-muted)]">
                    Join as a collaborator to post comments, share suggestions, and attach files.
                  </p>
                  <Button
                    disabled={isMutating}
                    onClick={handleJoinCollaboration}
                    className="!h-11 !min-h-[2.75rem] md:!h-10 md:!min-h-[2.5rem] px-4 rounded-[0.625rem] shrink-0"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[1.0625rem]">
                      person_add
                    </span>
                    <span>Join as collaborator</span>
                  </Button>
                </div>
              ) : null}
            </section>
          )}
        </div>

        {/* Right Column (~1/3, sticky on desktop): Like, Status, Author, Updated date, Collaborators */}
        <aside
          className={`lg:col-span-1 lg:sticky lg:top-6 lg:self-start flex-col gap-3 md:gap-5 min-w-0 ${
            isDraft ? 'hidden md:flex' : 'flex'
          }`}
        >
          {/* Summary & Like Card (hidden on mobile; shown in title card instead) */}
          <div className="hidden md:flex rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-card)] p-4 sm:p-5 flex-col gap-4 min-w-0">
            <button
              type="button"
              disabled={isLiking}
              onClick={handleToggleLike}
              aria-pressed={likedByMe}
              style={
                likedByMe
                  ? {
                      backgroundColor: 'color-mix(in srgb, var(--tone-teal) 15%, transparent)',
                      borderColor: 'color-mix(in srgb, var(--tone-teal) 48%, transparent)',
                      color: 'var(--tone-teal)',
                    }
                  : undefined
              }
              className={`w-full h-11 inline-flex items-center justify-center gap-2 px-4 rounded-[0.75rem] border font-body text-[0.9375rem] font-semibold transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone-teal)] active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none ${
                likedByMe
                  ? 'hover:brightness-95'
                  : 'bg-[var(--surface-subtle)] border-[var(--border)] text-[var(--text)] hover:border-[var(--tone-teal)] hover:text-[var(--tone-teal)] hover:bg-[color-mix(in_srgb,var(--tone-teal)_10%,transparent)]'
              }`}
            >
              <span
                onAnimationEnd={() => setJumpingLike(false)}
                className={`material-symbols-outlined text-[1.125rem] ${
                  jumpingLike ? 'animate-like-jump' : ''
                }`}
                style={likedByMe ? { fontVariationSettings: "'FILL' 1" } : undefined}
              >
                thumb_up
              </span>
              <span>{likedByMe ? 'Liked' : 'Like idea'}</span>
              <span
                aria-hidden="true"
                className="h-4 w-px opacity-40"
                style={{ backgroundColor: likedByMe ? 'var(--tone-teal)' : 'var(--border-strong)' }}
              />
              <span className="tabular-nums">{idea.likesCount}</span>
            </button>

            <dl className="flex flex-col gap-3 pt-1 border-t border-[var(--border)] text-[0.875rem]">
              <div className="flex items-center justify-between gap-3 pt-2">
                <dt className="text-[var(--text-muted)] font-medium">Status</dt>
                <dd>
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[0.75rem] font-semibold border whitespace-nowrap"
                    style={getStatusBadgeStyle(idea.status)}
                  >
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: statusTone }}
                    />
                    <span>{idea.status}</span>
                  </span>
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--text-muted)] font-medium">Author</dt>
                <dd className="inline-flex items-center gap-2 min-w-0">
                  <TintedAvatar name={shortAuthor} size="sm" />
                  <span className="font-semibold text-[var(--text)] truncate">{shortAuthor}</span>
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--text-muted)] font-medium">Updated</dt>
                <dd className="font-medium text-[var(--text)] tabular-nums">{idea.updatedAt}</dd>
              </div>
            </dl>
          </div>

          {/* Collaborators Card */}
          {!isDraft && (
            <div className="rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-card)] p-3.5 md:p-5 flex flex-col gap-2.5 md:gap-3.5 min-w-0">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 md:gap-2.5 min-w-0">
                  <SectionIconTile icon="groups" tone="var(--tone-cyan)" />
                  <h2 className="font-headline text-[0.9375rem] font-bold text-[var(--text)] truncate">
                    Collaborators
                  </h2>
                </div>
                <span
                  className="inline-flex items-center px-2 py-0.5 rounded-full text-[0.75rem] font-semibold tabular-nums border shrink-0"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--tone-cyan) 12%, transparent)',
                    borderColor: 'color-mix(in srgb, var(--tone-cyan) 28%, transparent)',
                    color: 'var(--tone-cyan)',
                  }}
                >
                  {collaboratorCount}
                </span>
              </div>

              <p className="text-[0.8125rem] text-[var(--text-muted)] leading-relaxed">
                Collaborators are not project team members; the captain chooses the team later.
              </p>

              {isCollaborationClosed && (
                <div className="rounded-[0.625rem] bg-[var(--surface-subtle)] border border-[var(--border)] px-3 py-2 flex items-start gap-2 text-[0.8125rem] text-[var(--text-muted)]">
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined text-[1.0625rem] shrink-0 mt-0.5"
                    style={{ color: 'var(--tone-teal)' }}
                  >
                    lock
                  </span>
                  <span>
                    Collaboration closed when this idea moved to{' '}
                    <strong className="text-[var(--text)]">{idea.status}</strong>. The discussion thread stays readable.
                  </span>
                </div>
              )}

              {idea.collaborators.length === 0 ? (
                <>
                  <p className="md:hidden text-[0.8125rem] text-[var(--text-muted)]">
                    No collaborators yet
                  </p>
                  <div className="hidden md:flex rounded-[0.75rem] bg-[var(--surface-subtle)] border border-[var(--border)] px-3.5 py-5 flex-col items-center justify-center gap-1 text-center">
                    <span
                      aria-hidden="true"
                      className="w-9 h-9 rounded-[0.625rem] inline-flex items-center justify-center mb-0.5"
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--tone-cyan) 14%, transparent)',
                        color: 'var(--tone-cyan)',
                      }}
                    >
                      <span className="material-symbols-outlined text-[1.125rem]">group_add</span>
                    </span>
                    <p className="text-[0.8125rem] font-semibold text-[var(--text)]">
                      No collaborators yet
                    </p>
                    <p className="text-[0.75rem] text-[var(--text-muted)]">
                      {isCollaborationOpen
                        ? 'Be the first to join and contribute suggestions.'
                        : 'No collaborators joined this idea.'}
                    </p>
                  </div>
                </>
              ) : (
                <ul className="flex flex-col gap-2">
                  {idea.collaborators.map((collab) => {
                    const collabLabel = formatAuthorShort(collab.email, collab.name, user);
                    return (
                      <li
                        key={collab.userId}
                        title={collab.email ? `${collab.name} (${collab.email})` : collab.name}
                        className="flex items-center gap-2.5 rounded-[0.625rem] bg-[var(--surface-subtle)] border border-[var(--border)] px-2.5 py-2 min-w-0"
                      >
                        <TintedAvatar name={collabLabel} size="sm" />
                        <span className="text-[0.8125rem] font-semibold text-[var(--text)] truncate">
                          {collabLabel}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}

              {isCollaborationOpen && !isOwner && (
                <div className="pt-1">
                  {isCollaborator ? (
                    <Button
                      variant="outline"
                      fullWidth
                      disabled={isMutating}
                      onClick={handleLeaveCollaboration}
                      className="!h-11 !min-h-[2.75rem] md:!h-10 md:!min-h-[2.5rem] rounded-[0.625rem]"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[1.0625rem]">
                        person_remove
                      </span>
                      <span>Leave collaboration</span>
                    </Button>
                  ) : (
                    <Button
                      fullWidth
                      disabled={isMutating}
                      onClick={handleJoinCollaboration}
                      className="!h-11 !min-h-[2.75rem] md:!h-10 md:!min-h-[2.5rem] rounded-[0.625rem] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on)] font-semibold"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[1.0625rem]">
                        person_add
                      </span>
                      <span>Join as collaborator</span>
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {!canPostToThread && (
        <div className="hidden md:flex justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={handleScrollToTop}
            className="!h-10 !min-h-[2.5rem] px-3.5 rounded-[0.625rem] bg-[var(--surface)] text-[var(--text)] border-[var(--border)] hover:bg-[var(--surface-hover)] shrink-0"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[1.0625rem] text-[var(--text-muted)]">
              arrow_upward
            </span>
            <span>Back to top</span>
          </Button>
        </div>
      )}

      {/* Mobile Floating Back to Top (< 768px): appears after scrolling and hides when Post comment is visible */}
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

      {confirmDeleteIdeaOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[rgba(15,23,42,0.52)] backdrop-blur-[2px]"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isDeletingIdea) {
              setConfirmDeleteIdeaOpen(false);
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-idea-dialog-title"
            className="w-full max-w-[26rem] rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.35)] p-5 flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1">
              <h3
                id="delete-idea-dialog-title"
                className="font-display text-[1.125rem] font-bold text-[var(--text)]"
              >
                Delete this idea?
              </h3>
              <p className="font-body text-[0.875rem] text-[var(--text-muted)] break-words">
                This will permanently delete &ldquo;{idea.title}&rdquo;. This action cannot be
                undone.
              </p>
            </div>
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              <Button
                variant="outline"
                disabled={isDeletingIdea}
                onClick={() => setConfirmDeleteIdeaOpen(false)}
                className="!h-10 !min-h-[2.5rem] rounded-[0.625rem]"
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={isDeletingIdea}
                onClick={handleDeleteIdea}
                className="!h-10 !min-h-[2.5rem] rounded-[0.625rem] bg-[var(--danger-bg)] border-[var(--danger-border)] text-[var(--danger-text)]"
              >
                {isDeletingIdea ? 'Deleting...' : 'Delete'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {pendingDiscardAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[rgba(15,23,42,0.52)] backdrop-blur-[2px]"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setPendingDiscardAction(null);
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="discard-idea-comment-title"
            className="w-full max-w-[26rem] rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.35)] p-5 flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1">
              <h3
                id="discard-idea-comment-title"
                className="font-display text-[1.125rem] font-bold text-[var(--text)]"
              >
                Discard unsaved changes?
              </h3>
              <p className="font-body text-[0.875rem] text-[var(--text-muted)] break-words">
                Your comment text hasn&apos;t been saved yet. If you leave now, those changes will
                be lost.
              </p>
            </div>
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              <Button
                variant="outline"
                onClick={() => setPendingDiscardAction(null)}
                className="!h-11 sm:!h-10 !min-h-[2.75rem] sm:!min-h-[2.5rem] rounded-[0.625rem]"
              >
                Keep editing
              </Button>
              <Button
                variant="danger"
                onClick={handleConfirmDiscardCommentChanges}
                className="!h-11 sm:!h-10 !min-h-[2.75rem] sm:!min-h-[2.5rem] rounded-[0.625rem] bg-[var(--danger-bg)] border-[var(--danger-border)] text-[var(--danger-text)]"
              >
                Discard changes
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}