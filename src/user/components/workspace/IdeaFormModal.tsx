import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import { ApiClientError } from '../../api/apiClient';
import type { AuthUser } from '../../api/authApi';
import { MAX_FILES, uploadFile, validateFile } from '../../services/attachmentService';
import { mapBackendStatusToIdeaStatus } from '../../services/httpWorkspaceService';
import { workspaceService } from '../../services/workspaceService';
import type { IdeaAttachment, IdeaItem, MatchingIdea } from '../../types/workspace';
import { Button } from '../ui/Button';
import { Input, Textarea } from '../ui/FormControls';
import {
  classifyScreenError,
  formatBytes,
  getIdeaStatusBadgeClass,
  handleSessionReauth,
} from './workspaceUtils';
import { AttachmentPreviewModal, type PreviewTarget } from './AttachmentPreviewModal';

interface IdeaFormModalProps {
  open: boolean;
  user: AuthUser;
  editingIdea?: IdeaItem | null;
  initialError?: string;
  onClose: () => void;
  onSaved: (saved: IdeaItem, meta?: { failedUploads?: string[] }) => void;
  onViewIdea?: (ideaId: string) => void;
}

interface DuplicateNoticeState {
  decision: 'SUGGEST_COLLABORATION' | 'STRONG_DUPLICATE_WARNING' | 'EXACT_DUPLICATE';
  message: string;
  matchingIdeas: MatchingIdea[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractExistingIdeaFromConflict(err: ApiClientError): MatchingIdea[] {
  const candidates: unknown[] = [];
  if (isRecord(err.details)) {
    if (Array.isArray(err.details.matchingIdeas)) {
      candidates.push(...err.details.matchingIdeas);
    } else if (Array.isArray(err.details.similarIdeas)) {
      candidates.push(...err.details.similarIdeas);
    } else if (Array.isArray(err.details.existingIdeas)) {
      candidates.push(...err.details.existingIdeas);
    } else if (isRecord(err.details.existingIdea)) {
      candidates.push(err.details.existingIdea);
    } else if (isRecord(err.details.idea)) {
      candidates.push(err.details.idea);
    } else if (
      'id' in err.details ||
      'ideaId' in err.details ||
      'idea_id' in err.details ||
      'title' in err.details
    ) {
      candidates.push(err.details);
    }
  } else if (isRecord(err.data)) {
    if (isRecord(err.data.existingIdea)) {
      candidates.push(err.data.existingIdea);
    } else if (isRecord(err.data.idea)) {
      candidates.push(err.data.idea);
    } else if (isRecord(err.data.data)) {
      candidates.push(err.data.data);
    } else if (Array.isArray(err.data.matchingIdeas)) {
      candidates.push(...err.data.matchingIdeas);
    } else if (Array.isArray(err.data.similarIdeas)) {
      candidates.push(...err.data.similarIdeas);
    } else if (Array.isArray(err.data.existingIdeas)) {
      candidates.push(...err.data.existingIdeas);
    }
  }

  return candidates
    .filter(isRecord)
    .map((item) => {
      const id = String(item.id ?? item.ideaId ?? item.idea_id ?? '');
      const title =
        typeof item.title === 'string' && item.title.trim()
          ? item.title.trim()
          : 'Existing idea';
      const rawStatus =
        typeof item.status === 'string'
          ? item.status
          : typeof item.stage === 'string'
            ? item.stage
            : undefined;
      const authorObj = isRecord(item.author) ? item.author : null;
      const authorName =
        typeof item.authorName === 'string' && item.authorName.trim()
          ? item.authorName
          : typeof item.author_name === 'string' && item.author_name.trim()
            ? item.author_name
            : typeof authorObj?.userName === 'string' && authorObj.userName.trim()
              ? authorObj.userName
              : typeof authorObj?.name === 'string' && authorObj.name.trim()
                ? authorObj.name
                : 'Team member';
      const sim = isRecord(item.similarity) ? item.similarity : null;
      const percentage =
        typeof sim?.percentage === 'number'
          ? sim.percentage
          : typeof item.similarityPercentage === 'number'
            ? item.similarityPercentage
            : undefined;
      return {
        id,
        title,
        status: mapBackendStatusToIdeaStatus(rawStatus),
        rawStatus,
        authorName,
        similarityPercentage: percentage,
      };
    })
    .filter((item) => Boolean(item.id) || Boolean(item.title));
}

const TITLE_MAX_LENGTH = 120;
const EDIT_TITLE_MAX_LENGTH = 255;
const BENEFIT_MAX_LENGTH = 180;

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getAttachmentIcon(type: string, name: string): string {
  const lowerType = type.toLowerCase();
  const lowerName = name.toLowerCase();
  if (lowerType.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/.test(lowerName)) {
    return 'image';
  }
  if (lowerType.includes('pdf') || lowerName.endsWith('.pdf')) {
    return 'picture_as_pdf';
  }
  if (
    lowerType.includes('sheet') ||
    lowerType.includes('excel') ||
    /\.(csv|xlsx?|tsv)$/.test(lowerName)
  ) {
    return 'table_chart';
  }
  if (lowerType.includes('presentation') || /\.(pptx?|key)$/.test(lowerName)) {
    return 'slideshow';
  }
  if (/\.(zip|tar|gz|rar)$/.test(lowerName)) {
    return 'folder_zip';
  }
  return 'description';
}

export function IdeaFormModal({
  open,
  user,
  editingIdea = null,
  initialError,
  onClose,
  onSaved,
  onViewIdea,
}: IdeaFormModalProps) {
  const titleId = useId();
  const subtitleId = useId();
  const confirmTitleId = useId();
  const fileInputId = useId();

  const panelRef = useRef<HTMLDivElement | null>(null);
  const confirmDialogRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const problemTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const solutionTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const benefitInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const keepEditingBtnRef = useRef<HTMLButtonElement | null>(null);
  const duplicateNoticeRef = useRef<HTMLDivElement | null>(null);
  const formErrorRef = useRef<HTMLDivElement | null>(null);
  // True while the user is away reviewing a matching idea, so the form is not cleared
  const keepDraftRef = useRef(false);

  const [title, setTitle] = useState('');
  const [problem, setProblem] = useState('');
  const [proposedSolution, setProposedSolution] = useState('');
  const [benefit, setBenefit] = useState('');
  const [attachments, setAttachments] = useState<IdeaAttachment[]>([]);
  const [attachmentError, setAttachmentError] = useState('');
  const fileMapRef = useRef(new Map<string, File>());
  const [isDragging, setIsDragging] = useState(false);

  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    title?: string;
    problem?: string;
    proposedSolution?: string;
    benefit?: string;
  }>({});
  const [needsReauth, setNeedsReauth] = useState(false);
  const [duplicateNotice, setDuplicateNotice] = useState<DuplicateNoticeState | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [savingMode, setSavingMode] = useState<'draft' | 'submit' | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(null);

  useEffect(() => {
    if (!open) return;
    const resumeDraft = keepDraftRef.current && !editingIdea;
    keepDraftRef.current = false;
    if (resumeDraft) return;
    if (editingIdea) {
      setTitle(editingIdea.title);
      setProblem(editingIdea.problem);
      setProposedSolution(editingIdea.proposedSolution);
      setBenefit(editingIdea.benefit);
      setAttachments(editingIdea.attachments);
    } else {
      setTitle('');
      setProblem('');
      setProposedSolution('');
      setBenefit('');
      setAttachments([]);
    }
    setIsDragging(false);
    setAttachmentError('');
    setFormError(initialError ?? '');
    setFieldErrors(
      initialError && editingIdea
        ? {
            title: editingIdea.title.trim() ? undefined : 'Enter a short, clear title.',
            problem: editingIdea.problem.trim() ? undefined : 'Describe the current problem.',
            proposedSolution: editingIdea.proposedSolution.trim()
              ? undefined
              : 'Outline your proposed solution.',
            benefit: editingIdea.benefit.trim()
              ? undefined
              : 'Share the expected impact or benefit.',
          }
        : {},
    );
    setNeedsReauth(false);
    setDuplicateNotice(null);
    setSavingMode(null);
    setConfirmDiscardOpen(false);
    setPreviewTarget(null);
  }, [open, editingIdea, initialError]);

  // Auto-grow problem and solution textareas smoothly without jarring resize handles
  useEffect(() => {
    if (!open) return;
    const resize = (el: HTMLTextAreaElement | null) => {
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${Math.max(el.scrollHeight, 108)}px`;
    };
    resize(problemTextareaRef.current);
  }, [problem, open]);

  useEffect(() => {
    if (!open) return;
    const el = solutionTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 108)}px`;
  }, [proposedSolution, open]);

  const isDirty = editingIdea
    ? title !== editingIdea.title ||
      problem !== editingIdea.problem ||
      proposedSolution !== editingIdea.proposedSolution ||
      benefit !== editingIdea.benefit
    : Boolean(
        title.trim() ||
          problem.trim() ||
          proposedSolution.trim() ||
          benefit.trim() ||
          attachments.length > 0,
      );

  const requestClose = useCallback(() => {
    if (isSaving) return;
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  }, [isDirty, isSaving, onClose]);

  const handleConfirmDiscard = () => {
    setConfirmDiscardOpen(false);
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

  // Scroll down to the duplicate / similar-idea warning whenever one is returned
  useEffect(() => {
    if (!duplicateNotice) return;
    const frame = window.requestAnimationFrame(() => {
      const el = duplicateNoticeRef.current;
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [duplicateNotice]);

  useEffect(() => {
    if (!formError) return;
    const frame = window.requestAnimationFrame(() => {
      formErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [formError]);

  // Lock background page scroll and restore focus to trigger element on close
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

  // Escape handling & keyboard focus trap
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (previewTarget) {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          setPreviewTarget(null);
        }
        return;
      }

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

  const appendFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;

    const picked = Array.from(fileList);
    const problems = picked.map(validateFile).filter((msg): msg is string => Boolean(msg));
    const remainingSlots = Math.max(MAX_FILES - attachments.length, 0);
    const validCandidates = picked.filter((file) => !validateFile(file));
    const valid = validCandidates.slice(0, remainingSlots);

    const errorParts: string[] = [];
    if (problems.length > 0) {
      errorParts.push(problems.join(' '));
    }
    if (valid.length < validCandidates.length) {
      errorParts.push(`Only ${MAX_FILES} files are allowed.`);
    }
    setAttachmentError(errorParts.join(' '));

    if (valid.length === 0) return;

    const today = new Date().toISOString().slice(0, 10);
    const added: IdeaAttachment[] = valid.map((file, idx) => {
      const id = `att-${Date.now()}-${idx}`;
      fileMapRef.current.set(id, file);
      return { id, name: file.name, sizeBytes: file.size, type: file.type, uploadedAt: today };
    });

    setAttachments((prev) => [...prev, ...added]);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    appendFiles(e.target.files);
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
    appendFiles(e.dataTransfer.files);
  };

  const handleRemoveAttachment = (id: string) => {
    fileMapRef.current.delete(id);
    setAttachmentError('');
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = async (submit: boolean) => {
    const isEditingDraft = editingIdea?.status === 'Draft';
    const isDraftSave = !submit && (!editingIdea || isEditingDraft);

    const cleanTitle = title.trim();
    const cleanProblem = problem.trim();
    const cleanSolution = proposedSolution.trim();
    const cleanBenefit = benefit.trim();

    if (isDraftSave) {
      if (!cleanTitle) {
        setFieldErrors({ title: 'Enter a short, clear title.' });
        setFormError('Please enter a title to save a draft.');
        titleInputRef.current?.focus();
        return;
      }
    } else if (!cleanTitle || !cleanProblem || !cleanSolution || !cleanBenefit) {
      const nextErrors = {
        title: cleanTitle ? undefined : 'Enter a short, clear title.',
        problem: cleanProblem ? undefined : 'Describe the current problem.',
        proposedSolution: cleanSolution ? undefined : 'Outline your proposed solution.',
        benefit: cleanBenefit ? undefined : 'Share the expected impact or benefit.',
      };
      setFieldErrors(nextErrors);
      setFormError('Please fill in title, problem, proposed solution, and benefit.');

      if (!cleanTitle) titleInputRef.current?.focus();
      else if (!cleanProblem) problemTextareaRef.current?.focus();
      else if (!cleanSolution) solutionTextareaRef.current?.focus();
      else if (!cleanBenefit) benefitInputRef.current?.focus();
      return;
    }

    const maxTitleLength = editingIdea ? EDIT_TITLE_MAX_LENGTH : TITLE_MAX_LENGTH;
    if (cleanTitle.length > maxTitleLength) {
      setFieldErrors({
        title: `Title must be ${maxTitleLength} characters or fewer.`,
      });
      setFormError(`Title must be ${maxTitleLength} characters or fewer.`);
      titleInputRef.current?.focus();
      return;
    }

    setIsSaving(true);
    setSavingMode(submit ? 'submit' : 'draft');
    setFormError('');
    setFieldErrors({});
    setNeedsReauth(false);
    setDuplicateNotice(null);

    try {
      // New ideas (both drafts and submissions) use POST /api/auth/ideas with submit flag
      if (!editingIdea) {
        const result = await workspaceService.createIdea(user, {
          title: cleanTitle,
          problem: cleanProblem,
          proposedSolution: cleanSolution,
          benefit: cleanBenefit,
          submit,
        });

        if (result.decision === 'SUGGEST_COLLABORATION') {
          setDuplicateNotice({
            decision: 'SUGGEST_COLLABORATION',
            message:
              result.message ||
              'Similar ideas already exist. Consider collaborating with their authors before submitting a new idea.',
            matchingIdeas: result.matchingIdeas ?? [],
          });
          return;
        }

        if (result.decision === 'STRONG_DUPLICATE_WARNING') {
          setDuplicateNotice({
            decision: 'STRONG_DUPLICATE_WARNING',
            message:
              result.message ||
              'A very similar idea already exists in the hub. Please review the matches below before resubmitting.',
            matchingIdeas: result.matchingIdeas ?? [],
          });
          return;
        }

        if (result.idea && result.idea.id) {
          const failed: string[] = [];
          for (const item of attachments) {
            const file = fileMapRef.current.get(item.id);
            if (!file) continue;
            try {
              await uploadFile(result.idea.id, file);
            } catch (err) {
              failed.push(`${file.name}: ${err instanceof Error ? err.message : 'upload failed'}`);
            }
          }
          onSaved(result.idea, failed.length > 0 ? { failedUploads: failed } : undefined);
          onClose();
          return;
        }

        setFormError(result.message || 'Could not save your idea. Please try again.');
        return;
      }

      // Editing an existing idea uses PUT /api/auth/idea/:ideaid
      // Drafts pass submit: false for "Save draft" and submit: true for "Submit idea"
      const updated = await workspaceService.updateIdea(user, editingIdea.id, {
        title: cleanTitle,
        problem: cleanProblem,
        proposedSolution: cleanSolution,
        benefit: cleanBenefit,
        ...(isEditingDraft ? { submit } : {}),
      });
      onSaved(updated);
      onClose();
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        (err.status === 409 ||
          err.code === 'DUPLICATE_IDEA' ||
          err.code === 'SIMILAR_IDEA')
      ) {
        const isSimilar = err.code === 'SIMILAR_IDEA';
        setDuplicateNotice({
          decision: isSimilar ? 'STRONG_DUPLICATE_WARNING' : 'EXACT_DUPLICATE',
          message:
            err.message ||
            (isSimilar
              ? 'A similar idea already exists. Please review it before submitting.'
              : 'This idea already exists. Please review the existing idea instead of submitting a duplicate.'),
          matchingIdeas: extractExistingIdeaFromConflict(err),
        });
        return;
      }
      const info = classifyScreenError(err);
      setFormError(info.message);
      setNeedsReauth(info.kind === 'unauthorized');
    } finally {
      setIsSaving(false);
      setSavingMode(null);
    }
  };

  if (!open) return null;

  const activeTitleMaxLength = editingIdea ? EDIT_TITLE_MAX_LENGTH : TITLE_MAX_LENGTH;

  const modalTitle = editingIdea
    ? editingIdea.status === 'Draft'
      ? 'Edit draft idea'
      : 'Edit idea'
    : 'Share Idea';

  const modalSubtitle = editingIdea
    ? editingIdea.status === 'Draft'
      ? 'Finish refining your proposal before submitting it for admin approval.'
      : editingIdea.status === 'Changes Requested'
        ? 'Address the feedback below and save your updated proposal.'
        : 'Update your proposal details and save your changes.'
    : 'Pitch a workflow improvement, tool, or AI capability for team review.';

  const checklist = [
    { key: 'title', label: 'Idea title', done: Boolean(title.trim()) },
    { key: 'problem', label: 'Problem statement', done: Boolean(problem.trim()) },
    { key: 'solution', label: 'Proposed solution', done: Boolean(proposedSolution.trim()) },
    { key: 'benefit', label: 'Expected benefit', done: Boolean(benefit.trim()) },
  ];
  const completedCount = checklist.filter((item) => item.done).length;
  const totalRequired = checklist.length;
  const progressPercent = Math.round((completedCount / totalRequired) * 100);
  const allComplete = completedCount === totalRequired;
  const totalAttachmentBytes = attachments.reduce((sum, item) => sum + item.sizeBytes, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-5 lg:p-6 bg-[rgba(15,23,42,0.5)] backdrop-blur-[2px]"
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
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitleId}
        className="relative flex flex-col w-full h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[90dvh] sm:max-w-[780px] lg:max-w-[980px] rounded-t-[1rem] sm:rounded-[1.125rem] bg-light-surface border border-light-outline-variant/75 shadow-[0_28px_70px_-18px_rgba(15,23,42,0.32)] overflow-hidden"
      >
        {/* Sticky Header */}
        <header className="shrink-0 flex items-center justify-between gap-4 px-5 py-4 sm:px-7 sm:py-5 border-b border-light-outline-variant/60 bg-light-surface">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div
              aria-hidden="true"
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-[0.75rem] bg-cyan-primary/12 border border-cyan-primary/20 text-cyan-link inline-flex items-center justify-center shrink-0"
            >
              <span className="material-symbols-outlined text-[1.375rem]">
                {editingIdea ? 'edit_note' : 'lightbulb'}
              </span>
            </div>
            <div className="flex flex-col gap-0.5 min-w-0">
              <h2
                id={titleId}
                className="font-display text-[1.25rem] sm:text-[1.375rem] leading-[1.2] font-bold text-light-on-surface"
              >
                {modalTitle}
              </h2>
              <p
                id={subtitleId}
                className="font-body text-[0.8125rem] sm:text-[0.875rem] text-light-on-surface-variant truncate"
              >
                {modalSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={requestClose}
            aria-label={`Close ${modalTitle} dialog`}
            className="min-w-[2.75rem] min-h-[2.75rem] -mr-2 inline-flex items-center justify-center rounded-[0.625rem] text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cyan-primary/25 transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-[1.375rem]">close</span>
          </button>
        </header>

        {/* Scrollable Body (the only region that scrolls) */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6 [scrollbar-width:thin] [scrollbar-color:rgba(100,116,139,0.28)_transparent]">
          {editingIdea?.adminReason && (
            <div className="mb-5 rounded-[0.75rem] bg-light-error-container/30 border border-light-error/35 px-4 py-3 flex items-start gap-3">
              <span
                aria-hidden="true"
                className="material-symbols-outlined text-[1.125rem] text-light-error shrink-0 mt-0.5"
              >
                feedback
              </span>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-body text-[0.8125rem] font-semibold text-light-error">
                  Reviewer feedback ({editingIdea.status})
                </span>
                <p className="font-body text-[0.875rem] text-light-on-surface break-words leading-relaxed">
                  {editingIdea.adminReason}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.55fr)_minmax(280px,0.9fr)] gap-6 lg:gap-8 items-start">
            {/* Primary Composer Column */}
            <div className="flex flex-col gap-5 min-w-0">
              <Input
                ref={titleInputRef}
                label="Idea title"
                type="text"
                required
                aria-required="true"
                maxLength={activeTitleMaxLength}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setFormError('');
                  if (duplicateNotice) setDuplicateNotice(null);
                  if (fieldErrors.title) {
                    setFieldErrors((prev) => ({ ...prev, title: undefined }));
                  }
                }}
                error={fieldErrors.title}
                placeholder="e.g., Automated Support Escalation Summarizer"
                rightLabelAction={
                  <span
                    className="font-body text-[0.75rem] text-light-on-surface-variant tabular-nums"
                    aria-live="polite"
                  >
                    {title.length}/{activeTitleMaxLength}
                  </span>
                }
              />

              <Textarea
                ref={problemTextareaRef}
                label="Problem"
                rows={4}
                required
                aria-required="true"
                value={problem}
                onChange={(e) => {
                  setProblem(e.target.value);
                  setFormError('');
                  if (duplicateNotice) setDuplicateNotice(null);
                  if (fieldErrors.problem) {
                    setFieldErrors((prev) => ({ ...prev, problem: undefined }));
                  }
                }}
                error={fieldErrors.problem}
                hint="Describe the manual effort, bottleneck, or recurring pain point today."
                placeholder="Teams spend hours every week sorting incoming escalations and summarizing threads before triage..."
                className="min-h-[6.75rem] resize-none overflow-hidden leading-relaxed"
                rightLabelAction={
                  <span
                    className="font-body text-[0.75rem] text-light-on-surface-variant tabular-nums"
                    aria-live="polite"
                  >
                    {problem.length} chars
                  </span>
                }
              />

              <Textarea
                ref={solutionTextareaRef}
                label="Proposed solution"
                rows={4}
                required
                aria-required="true"
                value={proposedSolution}
                onChange={(e) => {
                  setProposedSolution(e.target.value);
                  setFormError('');
                  if (duplicateNotice) setDuplicateNotice(null);
                  if (fieldErrors.proposedSolution) {
                    setFieldErrors((prev) => ({ ...prev, proposedSolution: undefined }));
                  }
                }}
                error={fieldErrors.proposedSolution}
                hint="Explain how the workflow, automation, or AI capability addresses the problem."
                placeholder="Build a summarization step that pulls ticket context, identifies urgency, and posts a concise brief in the team channel..."
                className="min-h-[6.75rem] resize-none overflow-hidden leading-relaxed"
                rightLabelAction={
                  <span
                    className="font-body text-[0.75rem] text-light-on-surface-variant tabular-nums"
                    aria-live="polite"
                  >
                    {proposedSolution.length} chars
                  </span>
                }
              />

              <Input
                ref={benefitInputRef}
                label="Expected benefit"
                type="text"
                leadingIcon="trending_up"
                required
                aria-required="true"
                maxLength={BENEFIT_MAX_LENGTH}
                value={benefit}
                onChange={(e) => {
                  setBenefit(e.target.value);
                  setFormError('');
                  if (duplicateNotice) setDuplicateNotice(null);
                  if (fieldErrors.benefit) {
                    setFieldErrors((prev) => ({ ...prev, benefit: undefined }));
                  }
                }}
                error={fieldErrors.benefit}
                hint="Quantify impact where possible—hours saved, faster turnaround, or fewer errors."
                placeholder="e.g., Saves 6 hours/week per squad and cuts triage latency by 40%"
                rightLabelAction={
                  <span
                    className="font-body text-[0.75rem] text-light-on-surface-variant tabular-nums"
                    aria-live="polite"
                  >
                    {benefit.length}/{BENEFIT_MAX_LENGTH}
                  </span>
                }
              />
            </div>

            {/* Secondary Context & Attachments Rail */}
            <aside className="flex flex-col gap-6 pt-5 border-t border-light-outline-variant/50 lg:pt-0 lg:border-t-0 lg:pl-7 lg:border-l lg:border-light-outline-variant/50 min-w-0">
              {/* Attachments Drop Zone (hidden while editing an existing idea) */}
              {!editingIdea && (
                <div className="flex flex-col gap-2.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={fileInputId}
                      className="font-body text-[0.875rem] sm:text-[0.9375rem] font-semibold text-light-on-surface"
                    >
                      Attachments
                    </label>
                    <span className="font-body text-[0.75rem] text-light-on-surface-variant tabular-nums">
                      {attachments.length > 0
                        ? `${attachments.length} file${attachments.length === 1 ? '' : 's'} · ${formatBytes(totalAttachmentBytes)}`
                        : 'Optional'}
                    </span>
                  </div>

                  <input
                    ref={fileInputRef}
                    id={fileInputId}
                    type="file"
                    multiple
                    onChange={handleFileChange}
                    className="sr-only"
                  />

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
                    className={`rounded-[0.75rem] border-2 border-dashed px-4 py-5 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cyan-primary/25 ${
                      isDragging
                        ? 'border-cyan-primary bg-cyan-primary/10'
                        : 'border-light-outline-variant bg-light-surface-container-low/55 hover:border-cyan-primary/70 hover:bg-light-surface-container-low'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-9 h-9 rounded-full bg-light-surface border border-light-outline-variant/60 text-cyan-link inline-flex items-center justify-center mb-0.5"
                    >
                      <span className="material-symbols-outlined text-[1.25rem]">cloud_upload</span>
                    </span>
                    <span className="font-body text-[0.875rem] font-semibold text-light-on-surface">
                      Drop files or{' '}
                      <span className="text-cyan-link underline underline-offset-2">browse</span>
                    </span>
                    <span className="font-body text-[0.75rem] text-light-on-surface-variant">
                      Specs, screenshots, PDFs, or spreadsheets
                    </span>
                  </div>

                  {attachmentError && (
                    <div
                      role="alert"
                      className="rounded-[0.625rem] bg-light-error-container/30 border border-light-error/35 px-3 py-2 flex items-start justify-between gap-2 text-[0.8125rem] text-light-error"
                    >
                      <span className="flex items-start gap-1.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className="material-symbols-outlined text-[1rem] shrink-0 mt-0.5"
                        >
                          error
                        </span>
                        <span className="break-words">{attachmentError}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setAttachmentError('')}
                        aria-label="Dismiss attachment error"
                        className="min-w-[2.25rem] min-h-[2.25rem] -my-1 -mr-1.5 inline-flex items-center justify-center rounded-[0.5rem] hover:bg-light-error/10 transition-colors shrink-0"
                      >
                        <span className="material-symbols-outlined text-[1rem]">close</span>
                      </button>
                    </div>
                  )}

                  {attachments.length > 0 && (
                    <ul className="flex flex-col divide-y divide-light-outline-variant/40 border-y border-light-outline-variant/40">
                      {attachments.map((att) => (
                        <li
                          key={att.id}
                          className="flex items-center justify-between gap-2 py-2.5 text-[0.8125rem] min-w-0"
                        >
                          <span className="inline-flex items-center gap-2.5 min-w-0">
                            <span
                              aria-hidden="true"
                              className="material-symbols-outlined text-[1.125rem] text-cyan-link shrink-0"
                            >
                              {getAttachmentIcon(att.type, att.name)}
                            </span>
                            <span className="flex flex-col min-w-0">
                              <span className="truncate font-medium text-light-on-surface">
                                {att.name}
                              </span>
                              <span className="text-[0.75rem] text-light-on-surface-variant tabular-nums">
                                {formatBytes(att.sizeBytes)}
                              </span>
                            </span>
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0">
                            {fileMapRef.current.has(att.id) && (
                              <button
                                type="button"
                                onClick={() => {
                                  const file = fileMapRef.current.get(att.id);
                                  if (!file) return;
                                  setPreviewTarget({
                                    name: file.name,
                                    type: file.type,
                                    sizeBytes: file.size,
                                    loadBlob: async () => file,
                                  });
                                }}
                                title="Preview file"
                                aria-label={`Preview ${att.name}`}
                                className="min-w-[2.75rem] min-h-[2.75rem] sm:min-w-[2.25rem] sm:min-h-[2.25rem] inline-flex items-center justify-center rounded-[0.5rem] text-light-on-surface-variant hover:text-cyan-link hover:bg-cyan-primary/10 transition-colors shrink-0"
                              >
                                <span className="material-symbols-outlined text-[1rem]">visibility</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveAttachment(att.id)}
                              aria-label={`Remove ${att.name}`}
                              className="min-w-[2.75rem] min-h-[2.75rem] sm:min-w-[2.25rem] sm:min-h-[2.25rem] inline-flex items-center justify-center rounded-[0.5rem] text-light-on-surface-variant hover:text-light-error hover:bg-light-error/10 transition-colors shrink-0"
                            >
                              <span className="material-symbols-outlined text-[1rem]">close</span>
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Live Proposal Readiness Checklist */}
              <div
                className={`flex flex-col gap-3 ${
                  editingIdea ? '' : 'pt-5 border-t border-light-outline-variant/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-body text-[0.875rem] font-semibold text-light-on-surface">
                    Proposal readiness
                  </span>
                  <span className="font-body text-[0.75rem] font-medium text-light-on-surface-variant tabular-nums">
                    {completedCount} of {totalRequired}
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-valuenow={progressPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Required fields completed"
                  className="h-1.5 w-full rounded-full bg-light-surface-container-low overflow-hidden"
                >
                  <div
                    className="h-full rounded-full bg-cyan-primary transition-all duration-200 ease-out"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>

                <ul className="flex flex-col gap-2">
                  {checklist.map((item) => (
                    <li
                      key={item.key}
                      className={`flex items-center gap-2 font-body text-[0.8125rem] ${
                        item.done ? 'text-light-on-surface font-medium' : 'text-light-on-surface-variant'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`material-symbols-outlined text-[1.0625rem] shrink-0 ${
                          item.done ? 'text-cyan-link' : 'text-light-outline'
                        }`}
                      >
                        {item.done ? 'check_circle' : 'radio_button_unchecked'}
                      </span>
                      <span>{item.label}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Compact Review Lifecycle Guide */}
              <div className="flex flex-col gap-3 pt-5 border-t border-light-outline-variant/50">
                <span className="font-body text-[0.875rem] font-semibold text-light-on-surface">
                  What happens next
                </span>
                <ol className="flex flex-col gap-2.5 text-[0.8125rem] text-light-on-surface-variant font-body">
                  <li className="flex items-start gap-2.5">
                    <span className="font-semibold text-light-on-surface tabular-nums shrink-0 w-4">
                      1.
                    </span>
                    <span>
                      <strong className="font-semibold text-light-on-surface">Save draft</strong>{' '}
                      stays private so you can keep refining it.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-semibold text-light-on-surface tabular-nums shrink-0 w-4">
                      2.
                    </span>
                    <span>
                      <strong className="font-semibold text-light-on-surface">Pending Approval</strong>{' '}
                      queues your idea for admin review.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-semibold text-light-on-surface tabular-nums shrink-0 w-4">
                      3.
                    </span>
                    <span>
                      <strong className="font-semibold text-light-on-surface">Approved by Admin</strong>{' '}
                      opens the idea for team collaboration.
                    </span>
                  </li>
                </ol>
              </div>
            </aside>
          </div>

          {duplicateNotice && (
            <div
              ref={duplicateNoticeRef}
              tabIndex={-1}
              role="alert"
              className={`mt-5 rounded-[0.75rem] border p-4 flex flex-col gap-3 ${
                duplicateNotice.decision === 'EXACT_DUPLICATE'
                  ? 'bg-light-error-container/30 border-light-error/35'
                  : duplicateNotice.decision === 'STRONG_DUPLICATE_WARNING'
                    ? 'bg-warning/15 border-warning/40'
                    : 'bg-cyan-primary/10 border-cyan-primary/35'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className={`material-symbols-outlined text-[1.25rem] shrink-0 mt-0.5 ${
                    duplicateNotice.decision === 'EXACT_DUPLICATE'
                      ? 'text-light-error'
                      : duplicateNotice.decision === 'STRONG_DUPLICATE_WARNING'
                        ? 'text-[var(--warning-text)]'
                        : 'text-cyan-link'
                  }`}
                >
                  {duplicateNotice.decision === 'EXACT_DUPLICATE'
                    ? 'block'
                    : duplicateNotice.decision === 'STRONG_DUPLICATE_WARNING'
                      ? 'warning'
                      : 'group_add'}
                </span>
                <div className="flex flex-col gap-0.5 min-w-0">
                  <h3
                    className={`font-body text-[0.9375rem] font-bold ${
                      duplicateNotice.decision === 'EXACT_DUPLICATE'
                        ? 'text-light-error'
                        : duplicateNotice.decision === 'STRONG_DUPLICATE_WARNING'
                          ? 'text-[var(--warning-text)]'
                          : 'text-cyan-deep'
                    }`}
                  >
                    {duplicateNotice.decision === 'EXACT_DUPLICATE'
                      ? 'Duplicate idea detected'
                      : duplicateNotice.decision === 'STRONG_DUPLICATE_WARNING'
                        ? 'Very similar idea found'
                        : 'Collaboration suggested'}
                  </h3>
                  <p className="font-body text-[0.875rem] text-light-on-surface leading-relaxed">
                    {duplicateNotice.message}
                  </p>
                </div>
              </div>

              {duplicateNotice.matchingIdeas.length > 0 && (
                <ul className="flex flex-col gap-2">
                  {duplicateNotice.matchingIdeas.map((match, idx) => (
                    <li
                      key={match.id || `match-${idx}`}
                      className="rounded-[0.625rem] bg-light-surface border border-light-outline-variant/70 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="flex flex-col gap-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-[0.375rem] text-[0.75rem] font-semibold ${getIdeaStatusBadgeClass(
                              match.status,
                            )}`}
                          >
                            {match.status}
                          </span>
                          {typeof match.similarityPercentage === 'number' && (
                            <span className="text-[0.75rem] font-semibold text-light-on-surface-variant tabular-nums">
                              {Math.round(match.similarityPercentage)}% match
                            </span>
                          )}
                        </div>
                        <span className="font-body text-[0.875rem] font-semibold text-light-on-surface truncate">
                          {match.title}
                        </span>
                        <span className="font-body text-[0.75rem] text-light-on-surface-variant">
                          By {match.authorName}
                        </span>
                      </div>

                      {match.id && onViewIdea && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            keepDraftRef.current = true;
                            onViewIdea(match.id);
                          }}
                          className="min-h-[2.25rem] sm:min-h-[2.25rem] px-3 py-1 text-[0.8125rem] shrink-0"
                        >
                          <span>
                            {duplicateNotice.decision === 'EXACT_DUPLICATE'
                              ? 'View existing idea'
                              : duplicateNotice.decision === 'STRONG_DUPLICATE_WARNING'
                                ? 'Review idea'
                                : match.status === 'Approved by Admin'
                                  ? 'Collaborate'
                                  : 'View idea'}
                          </span>
                          <span className="material-symbols-outlined text-[0.95rem]">
                            arrow_forward
                          </span>
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {formError && (
            <div
              ref={formErrorRef}
              role="alert"
              className="mt-5 rounded-[0.625rem] bg-light-error-container/30 border border-light-error/35 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 text-[0.875rem] text-light-error">
                <span aria-hidden="true" className="material-symbols-outlined text-[1.125rem] shrink-0">
                  error
                </span>
                <span>{formError}</span>
              </div>
              {needsReauth && (
                <Button variant="outline" onClick={handleSessionReauth}>
                  Log in again
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer (always inside viewport bounds) */}
        <footer className="shrink-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 px-5 py-3.5 sm:px-7 sm:py-4 border-t border-light-outline-variant/60 bg-light-surface">
          <div className="hidden sm:flex items-center gap-2 font-body text-[0.8125rem] text-light-on-surface-variant min-w-0">
            <span
              aria-hidden="true"
              className={`material-symbols-outlined text-[1rem] shrink-0 ${
                allComplete ? 'text-cyan-link' : 'text-light-on-surface-variant'
              }`}
            >
              {allComplete ? 'task_alt' : 'edit'}
            </span>
            <span className="truncate tabular-nums">
              {allComplete
                ? editingIdea && editingIdea.status !== 'Draft'
                  ? 'Ready to save changes'
                  : 'Ready to submit for approval'
                : `${completedCount}/${totalRequired} required fields completed`}
            </span>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 shrink-0">
            <Button
              variant="outline"
              onClick={requestClose}
              disabled={isSaving}
              className="min-h-[2.75rem]"
            >
              Cancel
            </Button>
            {(!editingIdea || editingIdea.status === 'Draft') && (
              <Button
                variant="outline"
                onClick={() => handleSubmit(false)}
                disabled={isSaving}
                className="min-h-[2.75rem]"
              >
                {savingMode === 'draft' && (
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined text-[1rem] animate-spin"
                  >
                    progress_activity
                  </span>
                )}
                <span>{savingMode === 'draft' ? 'Saving...' : 'Save draft'}</span>
              </Button>
            )}
            <Button
              onClick={() => handleSubmit(true)}
              disabled={isSaving}
              className="min-h-[2.75rem] sm:min-h-[2.75rem]"
            >
              {savingMode === 'submit' && (
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined text-[1rem] animate-spin"
                >
                  progress_activity
                </span>
              )}
              <span>
                {editingIdea && editingIdea.status !== 'Draft'
                  ? savingMode === 'submit'
                    ? 'Saving...'
                    : 'Save changes'
                  : savingMode === 'submit'
                    ? 'Submitting...'
                    : 'Submit idea'}
              </span>
            </Button>
          </div>
        </footer>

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
              className="w-full max-w-[24rem] rounded-[1rem] bg-light-surface border border-light-outline-variant/80 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.35)] p-5 flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1">
                <h3
                  id={confirmTitleId}
                  className="font-display text-[1.125rem] font-bold text-light-on-surface"
                >
                  Discard changes?
                </h3>
                <p className="font-body text-[0.875rem] text-light-on-surface-variant">
                  Your unsaved edits to this idea will be lost.
                </p>
              </div>
              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
                <button
                  ref={keepEditingBtnRef}
                  type="button"
                  onClick={() => setConfirmDiscardOpen(false)}
                  className="min-h-[2.75rem] px-4 py-2 rounded-[0.625rem] border border-light-outline-variant bg-light-surface text-[0.9375rem] font-semibold text-light-on-surface hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cyan-primary/20 transition-colors"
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