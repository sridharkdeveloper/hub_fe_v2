import { useEffect, useRef, useState } from 'react';
import {
  Dropdown,
  findDuplicateDropdownNames,
  type DropdownOption,
} from '../../shared/components/Dropdown';
import { STAGES } from '../data/seedData';
import {
  Project,
  ProjectDocument,
  ProjectMember,
  ProjectStatus,
  ProjectSubstage,
  RoleSession,
  StageDefinition,
  StageId,
  SubstageStatus,
} from '../types';
import {
  areAllSubstagesApproved,
  canApproveStageGate,
  canRequestSubstageRework,
  getActiveProjectCountsByEmail,
  getCaptain,
  getCurrentStageSubstages,
  getNextSubstageTransition,
  getProjectSlaMetrics,
  getSubstageDisplayStatus,
  isCaptainOwnWork,
} from '../utils/workflow';
import {
  Avatar,
  ProgressBar,
  StageStepper,
  StatusChip,
  StatusTone,
} from './DesignPrimitives';
import { LikeButton } from './LikeButton';
import { OnHoldModal, ReasonModal } from './ProjectModals';

interface ProjectInspectorProps {
  project: Project;
  allProjects: Project[];
  stages?: StageDefinition[];
  documents: ProjectDocument[];
  session: RoleSession;
  onClose: () => void;
  onEditProject: () => void;
  onToggleLike?: () => void;
  onAddMember: () => void;
  onMakeCaptain: (memberId: string) => void;
  onRemoveMember: (member: ProjectMember) => void;
  onArchiveProject: () => void;
  onRestoreArchivedProject?: () => void;
  onSetProjectStatus: (
    nextStatus: ProjectStatus,
    details?: { reason?: string; resumeDate?: string },
  ) => void;
  onTransitionSubstage: (
    stageId: StageId,
    substageId: string,
    nextStatus: SubstageStatus,
    comment?: string,
  ) => void;
  onAssignSubstageMember: (
    stageId: StageId,
    substageId: string,
    member: ProjectMember | null,
  ) => void;
  onApproveStageGate: () => void;
  onAdvanceApprovedStage: () => void;
  onAdminOverrideStage: (targetStage: StageId, reason: string) => void;
  onOpenDocumentsTab: () => void;
  canExecuteAdminActions?: boolean;
}

export function ProjectInspector({
  project,
  allProjects,
  stages = STAGES,
  documents,
  session,
  onClose,
  onEditProject,
  onToggleLike,
  onAddMember,
  onMakeCaptain,
  onRemoveMember,
  onArchiveProject,
  onRestoreArchivedProject,
  onSetProjectStatus,
  onTransitionSubstage,
  onAssignSubstageMember,
  onApproveStageGate,
  onAdvanceApprovedStage,
  onAdminOverrideStage,
  onOpenDocumentsTab,
  canExecuteAdminActions = session.role === 'Admin',
}: ProjectInspectorProps) {
  const [onHoldOpen, setOnHoldOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);
  const [reworkTarget, setReworkTarget] = useState<ProjectSubstage | null>(null);
  const [mobileActionsOpen, setMobileActionsOpen] = useState(false);
  const [mobileAdminControlsOpen, setMobileAdminControlsOpen] = useState(false);
  const mobileActionsRef = useRef<HTMLDivElement>(null);
  const mobileActionsBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileActionsOpen) return;
    const onEvent = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key === 'Escape') {
          setMobileActionsOpen(false);
          mobileActionsBtnRef.current?.focus();
        }
      } else if (!mobileActionsRef.current?.contains(e.target as Node)) {
        setMobileActionsOpen(false);
      }
    };
    document.addEventListener('pointerdown', onEvent);
    document.addEventListener('keydown', onEvent);
    return () => {
      document.removeEventListener('pointerdown', onEvent);
      document.removeEventListener('keydown', onEvent);
    };
  }, [mobileActionsOpen]);

  useEffect(() => {
    setMobileActionsOpen(false);
    setMobileAdminControlsOpen(false);
  }, [project.id, project.currentStage]);

  const canAdminAct = session.role === 'Admin' && canExecuteAdminActions;
  const captain = getCaptain(project);
  const isProjectCaptain = Boolean(
    captain && captain.email.trim().toLowerCase() === session.userEmail.trim().toLowerCase(),
  );
  const canControlLifecycle = canAdminAct || isProjectCaptain;
  const stageIndex = Math.max(0, stages.findIndex((s) => s.id === project.currentStage));
  const stageDef = stages[stageIndex];
  const stageStep = stageIndex + 1;
  const progressPercent = Math.round((stageStep / stages.length) * 100);
  const sla = getProjectSlaMetrics(project, stages);
  const substages = getCurrentStageSubstages(project);
  const allSubsApproved = areAllSubstagesApproved(project);
  const gateCheck = canApproveStageGate(project, stageDef, session);
  const canAdvanceStage =
    project.status === 'Active' &&
    allSubsApproved &&
    project.gateStatus === 'Approved' &&
    stageIndex < stages.length - 1;

  const likedBy = Array.isArray(project.likedBy) ? project.likedBy : [];
  const isLiked = likedBy.includes(session.userEmail.trim().toLowerCase());

  const activeCountMap = getActiveProjectCountsByEmail(allProjects);
  const projectDocs = documents.filter((d) => d.projectId === project.id && !d.isArchived);

  const slaTone: StatusTone =
    sla.health === 'Late'
      ? 'breached'
      : sla.health === 'At Risk'
        ? 'risk'
        : sla.health === 'Paused'
          ? 'hold'
          : sla.health === 'Completed'
            ? 'done'
            : 'track';

  const slaLabel = `${project.status} · ${
    sla.health === 'Late'
      ? `Late (+${sla.overdueWorkingDays}d)`
      : sla.health === 'Paused'
        ? `SLA Paused (${sla.elapsedWorkingDays}/${sla.slaDays}d)`
        : `${sla.elapsedWorkingDays}/${sla.slaDays} working days`
  }`;

  const mobileSlaLabel =
    sla.health === 'Late'
      ? `Late +${sla.overdueWorkingDays}d`
      : sla.health === 'Paused'
        ? `Paused ${sla.elapsedWorkingDays}/${sla.slaDays}d`
        : sla.health === 'Completed'
          ? 'Completed'
          : sla.health === 'Cancelled'
            ? 'Cancelled'
            : `${sla.elapsedWorkingDays}/${sla.slaDays}d SLA`;

  return (
    <div className="pm-card p-4 md:p-3.5 lg:p-5 space-y-4 lg:space-y-5 min-w-0">
      {/* Sticky Header */}
      <div className="sticky top-[calc(3.75rem+env(safe-area-inset-top))] lg:top-0 z-20 -mx-4 md:-mx-3.5 lg:-mx-5 -mt-4 md:-mt-3.5 lg:-mt-5 px-4 md:px-3.5 lg:px-5 py-2.5 md:py-3 bg-surface/95 backdrop-blur-sm border-b border-line rounded-t-[var(--radius-md)]">
        {/* Mobile (< md) compact 2-row header */}
        <div className="md:hidden space-y-2 min-w-0">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <h2 className="font-headline text-title-md text-ink leading-snug line-clamp-2 flex-1 min-w-0">
              {project.name}
            </h2>

            <div className="flex items-center gap-1.5 shrink-0">
              {canAdminAct && (
                <button
                  type="button"
                  onClick={onEditProject}
                  className="min-h-[44px] inline-flex items-center gap-1 px-3 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">edit</span>
                  <span>Edit</span>
                </button>
              )}

              <div ref={mobileActionsRef} className="relative">
                <button
                  ref={mobileActionsBtnRef}
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={mobileActionsOpen}
                  aria-label="More project actions"
                  onClick={() => setMobileActionsOpen((v) => !v)}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink-muted hover:text-ink transition-colors"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    more_vert
                  </span>
                </button>

                {mobileActionsOpen && (
                  <div
                    role="menu"
                    aria-label="More project actions"
                    className="absolute right-0 top-full mt-1.5 w-56 pm-modal-surface rounded-xl p-1.5 z-40 space-y-1"
                  >
                    <div className="px-2.5 py-1.5 border-b border-line font-label text-[12px] text-ink-muted tabular-nums">
                      {project.status} · {project.members.length}{' '}
                      {project.members.length === 1 ? 'member' : 'members'}
                    </div>

                    {onToggleLike && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onToggleLike();
                          setMobileActionsOpen(false);
                        }}
                        className="w-full min-h-[44px] flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left font-label text-label-sm text-ink hover:bg-surface-subtle transition-colors"
                      >
                        <span className="inline-flex items-center gap-2">
                          <span
                            className={`material-symbols-outlined text-[18px] ${
                              isLiked ? 'text-brand-ink material-symbols-filled' : 'text-ink-muted'
                            }`}
                            aria-hidden="true"
                          >
                            favorite
                          </span>
                          <span>{isLiked ? 'Liked project' : 'Like project'}</span>
                        </span>
                        <span className="text-ink-muted tabular-nums">{likedBy.length}</span>
                      </button>
                    )}

                    {canAdminAct && (!project.isArchived ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMobileActionsOpen(false);
                          onArchiveProject();
                        }}
                        className="w-full min-h-[44px] flex items-center gap-2 px-2.5 py-2 rounded-lg text-left font-label text-label-sm text-ink hover:bg-surface-subtle transition-colors"
                      >
                        <span className="material-symbols-outlined text-[18px] text-ink-muted" aria-hidden="true">
                          inventory_2
                        </span>
                        <span>Archive project</span>
                      </button>
                    ) : (
                      onRestoreArchivedProject && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMobileActionsOpen(false);
                            onRestoreArchivedProject();
                          }}
                          className="w-full min-h-[44px] flex items-center gap-2 px-2.5 py-2 rounded-lg text-left font-label text-label-sm text-brand-ink font-semibold hover:bg-brand-tint transition-colors"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            unarchive
                          </span>
                          <span>Restore project</span>
                        </button>
                      )
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close project inspector"
                className="min-h-[44px] min-w-[44px] p-2 flex items-center justify-center rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink-muted hover:text-ink transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <StatusChip
              tone="brand"
              label={`S${stageStep} · ${project.currentStage}`}
              size="sm"
            />
            <StatusChip tone={slaTone} label={mobileSlaLabel} size="sm" />
            {project.isArchived && <StatusChip tone="hold" label="Archived" size="sm" />}
          </div>
        </div>

        {/* Tablet & Desktop (md+) header — preserved */}
        <div className="hidden md:flex md:flex-row md:items-center justify-between gap-2.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h2 className="font-headline text-headline-md text-ink truncate">{project.name}</h2>
            <StatusChip
              tone="brand"
              label={`Stage ${stageStep}: ${project.currentStage}`}
              size="md"
            />
            <StatusChip tone={slaTone} label={slaLabel} size="md" />
            {project.isArchived && <StatusChip tone="hold" label="Archived" size="md" />}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onToggleLike && (
              <LikeButton
                liked={isLiked}
                count={likedBy.length}
                labelContext={project.name}
                onToggle={onToggleLike}
                size="md"
              />
            )}

            {canAdminAct && (
              <button
                type="button"
                onClick={onEditProject}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm transition-colors whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px]">edit</span>
                <span>Edit</span>
              </button>
            )}

            {canAdminAct && (!project.isArchived ? (
              <button
                type="button"
                onClick={onArchiveProject}
                title="Archive project (never hard deleted)"
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink-muted hover:text-ink font-label text-label-sm transition-colors whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px]">inventory_2</span>
                <span>Archive</span>
              </button>
            ) : (
              onRestoreArchivedProject && (
                <button
                  type="button"
                  onClick={onRestoreArchivedProject}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[18px]">unarchive</span>
                  <span>Restore</span>
                </button>
              )
            ))}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close project inspector"
              className="min-h-[44px] min-w-[44px] p-2 flex items-center justify-center rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink-muted hover:text-ink transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        </div>
      </div>

      {project.description && (
        <p className="font-body text-[14px] leading-[1.48] md:text-body-md text-ink-muted">
          {project.description}
        </p>
      )}

      {/* Project Lifecycle Status Controls */}
      <div className="rounded-xl border border-line bg-surface-subtle/50 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3.5 md:gap-3">
        <div className="space-y-1 md:space-y-0.5">
          <p className="font-label text-[14px] leading-[1.45] md:text-label-md text-ink">
            Project Execution Status: <strong className="text-brand-ink">{project.status}</strong>
          </p>
          {project.status === 'On Hold' && (
            <p className="font-body text-[14px] leading-[1.48] md:text-body-sm text-risk-ink">
              Reason: {project.onHoldReason} · Target Resume: {project.resumeDate} (SLA timer paused)
            </p>
          )}
          {project.status === 'Cancelled' && (
            <p className="font-body text-[14px] leading-[1.48] md:text-body-sm text-breached-ink">
              Cancelled Reason: {project.cancelledReason}
            </p>
          )}
          {project.status === 'Active' && (
            <p className="font-body text-[14px] leading-[1.48] md:text-body-sm text-ink-muted tabular-nums">
              Stage started {project.stageStartedAt} · SLA {sla.slaDays} working days · Remaining:{' '}
              {sla.isLate ? `Overdue by ${sla.overdueWorkingDays}d` : `${sla.remainingWorkingDays}d`}
            </p>
          )}
        </div>

        {canControlLifecycle && (
          <div className="flex flex-wrap items-center gap-2.5 md:gap-2 shrink-0">
            {project.status !== 'Active' && (
              <button
                type="button"
                onClick={() => onSetProjectStatus('Active')}
                className="min-h-[44px] md:min-h-0 px-3.5 md:px-3 py-2 md:py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
              >
                Resume Active
              </button>
            )}
            {project.status === 'Active' && (
              <button
                type="button"
                onClick={() => setOnHoldOpen(true)}
                className="min-h-[44px] md:min-h-0 px-3.5 md:px-3 py-2 md:py-1.5 rounded-lg border border-risk-border bg-risk-bg hover:opacity-90 text-risk-ink font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
              >
                Put On Hold
              </button>
            )}
            {project.status !== 'Completed' &&
              stageIndex === stages.length - 1 &&
              allSubsApproved &&
              project.gateStatus === 'Approved' && (
                <button
                  type="button"
                  onClick={() => onSetProjectStatus('Completed')}
                  className="min-h-[44px] md:min-h-0 px-3.5 md:px-3 py-2 md:py-1.5 rounded-lg bg-done-bg border border-done-border text-done-ink font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Mark Completed
                </button>
              )}
            {canAdminAct && project.status !== 'Cancelled' && project.status !== 'Completed' && (
              <button
                type="button"
                onClick={() => setCancelModalOpen(true)}
                className="min-h-[44px] md:min-h-0 px-3.5 md:px-3 py-2 md:py-1.5 rounded-lg border border-breached-border text-breached-ink hover:bg-breached-bg font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
              >
                Cancel Project
              </button>
            )}
          </div>
        )}
      </div>

      {/* Captain Spotlight */}
      <div className="rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-brand/35 bg-brand-tint/40">
        <div className="flex items-start md:items-center gap-3.5 min-w-0">
          <Avatar
            name={captain ? captain.name : '?'}
            size="lg"
            accent={captain ? 'admin' : 'neutral'}
          />
          <div className="min-w-0 flex-1 space-y-1 md:space-y-0">
            <p className="font-label text-label-sm font-semibold text-brand-ink uppercase tracking-wide">
              Project Captain (1 per project)
            </p>
            <p className="font-headline text-title-md text-ink mt-0.5 truncate">
              {captain ? captain.name : 'No Captain Assigned'}
            </p>
            {/* Mobile (< md): stacked role/team and single-line ellipsis email */}
            <div className="md:hidden space-y-0.5 pt-0.5 min-w-0">
              <p className="font-body text-[14px] leading-[1.45] text-ink-muted">
                {captain
                  ? `${captain.functionalTeam} · ${captain.role}`
                  : 'Select "Make Captain" on any project member below.'}
              </p>
              {captain && (
                <p className="font-body text-[13px] leading-[1.45] text-ink-subtle truncate">
                  {captain.email}
                </p>
              )}
            </div>
            {/* Tablet & Desktop (md+) — preserved */}
            <p className="hidden md:block font-body text-body-sm text-ink-muted truncate">
              {captain
                ? `${captain.functionalTeam} · ${captain.role} · ${captain.email}`
                : 'Select "Make Captain" on any project member below.'}
            </p>
          </div>
        </div>
        <div className="pt-3 border-t border-brand/20 md:pt-0 md:border-t-0 grid grid-cols-2 md:block gap-3 md:gap-0 text-left md:text-right shrink-0 md:space-y-0.5">
          <p className="font-label text-[13px] leading-[1.45] md:text-label-sm text-ink-muted flex flex-col md:block">
            <span>Stage Owner{': '}</span>
            <strong className="text-brand-ink">{stageDef?.defaultOwner}</strong>
          </p>
          <p className="font-label text-[13px] leading-[1.45] md:text-label-sm text-ink-muted flex flex-col md:block">
            <span>Gate Approver{': '}</span>
            <strong className="text-ink">{stageDef?.gate}</strong>
          </p>
        </div>
      </div>

      {/* Stage Pipeline Progress */}
      <div className="bg-surface-subtle/50 rounded-xl border border-line p-4 space-y-4 md:space-y-3.5">
        <div className="flex flex-wrap items-start md:items-center justify-between gap-2">
          <div className="space-y-0.5 min-w-0 flex-1">
            <p className="font-label text-[15px] md:text-label-md font-semibold text-ink tabular-nums">
              Stage {stageStep} of {stages.length}: {project.currentStage}
            </p>
            <p className="font-body text-[14px] leading-[1.48] md:text-body-sm text-ink-muted">
              {stageDef?.description}
            </p>
          </div>
          <span className="font-headline text-label-lg font-bold text-brand-ink tabular-nums shrink-0">
            {progressPercent}%
          </span>
        </div>

        <ProgressBar
          value={stageStep}
          max={stages.length}
          tone="brand"
          height="md"
          ariaLabel={`Project progress ${progressPercent}%`}
        />

        <StageStepper stages={stages} currentStageId={project.currentStage} />

        {/* Stage Gate & Gated Advance + Admin Override */}
        {(() => {
          const isApproved = project.gateStatus === 'Approved';
          const isReadyForApproval = project.gateStatus === 'Pending' && gateCheck.allowed;
          const gateContainerClass = isApproved
            ? 'bg-done-bg/70 border-done-border'
            : isReadyForApproval
              ? 'bg-brand-tint/60 border-brand/45'
              : 'bg-surface border-line';
          const gateIcon = isApproved
            ? 'check_circle'
            : isReadyForApproval
              ? 'verified_user'
              : 'lock';
          const gateIconColor = isApproved
            ? 'text-done-ink'
            : isReadyForApproval
              ? 'text-brand-ink'
              : 'text-ink-muted';

          return (
            <div
              className={`rounded-xl border p-4 md:p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 md:gap-3 ${gateContainerClass}`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className={`material-symbols-outlined text-[20px] mt-0.5 shrink-0 ${gateIconColor}`}
                  aria-hidden="true"
                >
                  {gateIcon}
                </span>
                <div className="space-y-1 md:space-y-0.5 min-w-0">
                  <p className="font-label text-[15px] md:text-label-md text-ink">
                    Stage Gate ({stageDef?.gate ?? 'Admin'} Approval):{' '}
                    <span
                      className={
                        isApproved
                          ? 'text-done-ink font-semibold'
                          : isReadyForApproval
                            ? 'text-brand-ink font-semibold'
                            : 'text-ink-muted font-semibold'
                      }
                    >
                      {project.gateStatus}
                    </span>
                  </p>
                  <p className="font-body text-[14px] leading-[1.48] md:text-label-sm text-ink-muted">
                    {isApproved
                      ? `Approved by ${project.gateApprovedBy} on ${project.gateApprovedAt}`
                      : gateCheck.allowed
                        ? 'All substages are approved. Approve gate sign-off to unlock advancement.'
                        : gateCheck.reason}
                  </p>
                </div>
              </div>

              {/* Mobile (< md) separated primary vs secondary/admin action hierarchy */}
              <div className="md:hidden flex flex-col gap-3 w-full">
                {project.gateStatus === 'Pending' && (
                  <button
                    type="button"
                    disabled={!gateCheck.allowed}
                    onClick={onApproveStageGate}
                    className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-label text-label-md font-semibold transition-colors ${
                      gateCheck.allowed
                        ? 'bg-brand hover:bg-brand-hover text-brand-on shadow-xs'
                        : 'bg-surface-subtle text-ink-subtle border border-line'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {gateCheck.allowed ? 'verified_user' : 'lock'}
                    </span>
                    <span>1. Approve Gate ({stageDef?.gate ?? 'Admin'})</span>
                  </button>
                )}

                {stageIndex < stages.length - 1 && (
                  <button
                    type="button"
                    disabled={!canAdvanceStage}
                    onClick={onAdvanceApprovedStage}
                    title={
                      canAdvanceStage
                        ? `Advance to ${stages[stageIndex + 1]?.id}`
                        : 'Requires all substages Approved + Stage Gate Approved'
                    }
                    className={`w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg font-label text-label-md font-semibold transition-colors ${
                      canAdvanceStage
                        ? 'bg-brand hover:bg-brand-hover text-brand-on shadow-xs'
                        : 'border border-line bg-transparent text-ink-subtle'
                    }`}
                  >
                    <span>2. Advance to {stages[stageIndex + 1]?.id}</span>
                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                      arrow_forward
                    </span>
                  </button>
                )}

                {canAdminAct && (
                  <div className="pt-2.5 mt-0.5 border-t border-line/70 space-y-2.5">
                    <button
                      type="button"
                      aria-expanded={mobileAdminControlsOpen}
                      onClick={() => setMobileAdminControlsOpen((v) => !v)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle/60 font-label text-label-sm font-medium inline-flex items-center justify-between gap-2 transition-colors"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          admin_panel_settings
                        </span>
                        <span>Admin stage controls</span>
                      </span>
                      <span
                        className={`material-symbols-outlined text-[18px] transition-transform duration-150 ${
                          mobileAdminControlsOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      >
                        expand_more
                      </span>
                    </button>
                    {mobileAdminControlsOpen && (
                      <button
                        type="button"
                        onClick={() => setOverrideModalOpen(true)}
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-risk-border/70 bg-surface hover:bg-risk-bg/40 text-ink font-label text-label-sm font-semibold transition-colors"
                      >
                        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                          admin_panel_settings
                        </span>
                        <span>Admin Override</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Tablet & Desktop (md+) stage gate actions — preserved */}
              <div className="hidden md:flex md:flex-wrap md:items-center md:gap-2 shrink-0">
                {project.gateStatus === 'Pending' && (
                  <button
                    type="button"
                    disabled={!gateCheck.allowed}
                    onClick={onApproveStageGate}
                    className={`px-3.5 py-2 rounded-lg font-label text-label-sm font-semibold transition-colors whitespace-nowrap ${
                      gateCheck.allowed
                        ? 'bg-brand hover:bg-brand-hover text-brand-on'
                        : 'bg-surface-subtle text-ink-subtle border border-line'
                    }`}
                  >
                    1. Approve Gate ({stageDef?.gate ?? 'Admin'})
                  </button>
                )}

                {stageIndex < stages.length - 1 && (
                  <button
                    type="button"
                    disabled={!canAdvanceStage}
                    onClick={onAdvanceApprovedStage}
                    title={
                      canAdvanceStage
                        ? `Advance to ${stages[stageIndex + 1]?.id}`
                        : 'Requires all substages Approved + Stage Gate Approved'
                    }
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:bg-surface-subtle disabled:text-ink-subtle disabled:border disabled:border-line text-brand-on font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    <span>2. Advance to {stages[stageIndex + 1]?.id}</span>
                    <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                  </button>
                )}

                {canAdminAct && (
                  <div className="sm:pl-2 sm:border-l sm:border-line">
                    <button
                      type="button"
                      onClick={() => setOverrideModalOpen(true)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm transition-colors whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        admin_panel_settings
                      </span>
                      <span>Admin Override</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Current Stage Substages Workflow */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5 md:gap-2">
          <div className="space-y-1 md:space-y-0">
            <h3 className="font-headline text-title-md text-ink tabular-nums">
              {project.currentStage} Substages (
              {substages.filter((s) => s.status === 'Approved').length}/{substages.length})
            </h3>
            <p className="font-body text-[14px] leading-[1.48] md:text-label-sm text-ink-muted">
              Flow: Not Started → In Progress → Bug Me Validation (if documented) → Captain/Admin
              Review → Approved. Rework returns to In Progress with a comment.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenDocumentsTab}
            className="min-h-[44px] md:min-h-0 inline-flex items-center gap-1.5 px-3.5 md:px-3 py-2 md:py-1.5 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[16px]">description</span>
            <span>Documents ({projectDocs.length})</span>
          </button>
        </div>

        <div className="border border-line rounded-xl divide-y divide-line">
          {substages.map((sub) => {
            const transition = getNextSubstageTransition(sub, project, session);
            const canRework = canRequestSubstageRework(sub, project, session);
            const captainOwn = isCaptainOwnWork(sub, project);
            const displayStatus = getSubstageDisplayStatus(sub, project);
            const linkedDoc = sub.documentId
              ? documents.find((d) => d.id === sub.documentId)
              : undefined;

            const subTone: StatusTone =
              sub.status === 'Approved'
                ? 'done'
                : sub.status === 'Captain Review'
                  ? 'brand'
                  : sub.status === 'Bug Me Validation'
                    ? 'risk'
                    : sub.status === 'In Progress'
                      ? 'track'
                      : 'hold';

            return (
              <div key={sub.id} className="p-4 space-y-3 md:space-y-2.5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1.5 md:space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-label text-label-lg font-semibold text-ink">{sub.title}</p>
                      <StatusChip tone={subTone} label={displayStatus} />
                      {captainOwn && (
                        <StatusChip tone="hold" label="Captain's own work · Admin review" />
                      )}
                      {linkedDoc && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-subtle border border-line font-label text-label-sm text-brand-ink">
                          <span className="material-symbols-outlined text-[13px]">description</span>
                          <span>
                            {linkedDoc.title} ({linkedDoc.validationStatus})
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[14px] leading-[1.45] md:text-label-sm font-body text-ink-muted">
                      <span>Owner team: {sub.ownerTeam}</span>
                      <div className="inline-flex flex-wrap items-center gap-1.5 min-w-0">
                        <span>Assignee:</span>
                        <Dropdown
                          size="xs"
                          searchable
                          searchPlaceholder="Search project members..."
                          ariaLabel={`Assignee for ${sub.title}`}
                          disabled={!canControlLifecycle}
                          value={sub.assignedToEmail || ''}
                          onChange={(nextEmail) => {
                            const member =
                              project.members.find((m) => m.email === nextEmail) || null;
                            onAssignSubstageMember(project.currentStage, sub.id, member);
                          }}
                          className="min-w-[12.5rem] sm:min-w-[14rem]"
                          options={(() => {
                            const dupNames = findDuplicateDropdownNames(
                              project.members.map((m) => m.name),
                            );
                            const opts: DropdownOption[] = [
                              {
                                value: '',
                                label: 'Unassigned',
                                secondaryText: 'Leave substage unassigned',
                                avatarName: '?',
                                avatarMuted: true,
                                isPlaceholder: true,
                              },
                            ];
                            for (const m of project.members) {
                              opts.push({
                                value: m.email,
                                label: m.name,
                                secondaryText: `${m.functionalTeam}${m.isCaptain ? ' · Captain' : ''}`,
                                tertiaryText: dupNames.has(m.name.trim().toLowerCase())
                                  ? m.email
                                  : undefined,
                                avatarName: m.name,
                                keywords: `${m.email} ${m.functionalTeam} ${m.isCaptain ? 'captain' : ''}`,
                              });
                            }
                            return opts;
                          })()}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 md:gap-2 shrink-0">
                    {transition.nextStatus && transition.actionLabel && (
                      <button
                        type="button"
                        disabled={Boolean(transition.blockedReason)}
                        title={transition.blockedReason || transition.actionLabel}
                        onClick={() =>
                          onTransitionSubstage(
                            project.currentStage,
                            sub.id,
                            transition.nextStatus!,
                          )
                        }
                        className="min-h-[44px] md:min-h-0 px-3.5 md:px-3 py-2 md:py-1.5 rounded-lg bg-brand hover:bg-brand-hover disabled:bg-surface-subtle disabled:text-ink-subtle text-brand-on font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                      >
                        {transition.actionLabel}
                      </button>
                    )}

                    {canRework && (
                      <button
                        type="button"
                        onClick={() => setReworkTarget(sub)}
                        className="min-h-[44px] md:min-h-0 px-3.5 md:px-3 py-2 md:py-1.5 rounded-lg border border-risk-border text-risk-ink hover:bg-risk-bg font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                      >
                        Rework
                      </button>
                    )}
                  </div>
                </div>

                {transition.blockedReason && sub.status !== 'Approved' && (
                  <p className="font-body text-[14px] leading-[1.48] md:text-label-sm text-risk-ink">
                    {transition.blockedReason}
                  </p>
                )}

                {sub.reworkComment && (
                  <div className="rounded-lg border border-risk-border bg-risk-bg px-3 py-2 text-[14px] leading-[1.48] md:text-label-sm text-risk-ink">
                    <strong>Rework note:</strong> {sub.reworkComment}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Project Members Roster */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-headline text-title-md text-ink tabular-nums">
            Project Team Roster ({project.members.length})
          </h3>
          {canAdminAct && (
            <button
              type="button"
              onClick={onAddMember}
              className="min-h-[44px] md:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-md font-semibold transition-colors whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-body-lg">person_add</span>
              <span>Add Project Member</span>
            </button>
          )}
        </div>

        {project.members.length === 0 ? (
          <div className="border border-dashed border-line rounded-xl p-6 text-center text-[14px] md:text-body-sm text-ink-muted">
            No members assigned to this project yet.
          </div>
        ) : (
          <div className="border border-line rounded-xl divide-y divide-line">
            {project.members.map((member) => {
              const activeCount = activeCountMap.get(member.email.toLowerCase())?.length ?? 0;
              const isOverloaded = activeCount > 2;
              return (
                <div
                  key={member.id}
                  className="p-4 md:p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="flex items-start md:items-center gap-3 min-w-0">
                    <Avatar
                      name={member.name}
                      size="lg"
                      accent={member.isCaptain ? 'captain' : isOverloaded ? 'risk' : 'neutral'}
                    />
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-label text-label-lg font-semibold text-ink">
                          {member.name}
                        </p>
                        <StatusChip tone="neutral" label={member.functionalTeam} />
                        {member.isCaptain && (
                          <StatusChip tone="brand" icon="workspace_premium" label="Captain" />
                        )}
                        {isOverloaded && (
                          <StatusChip
                            tone="breached"
                            icon="warning"
                            label={`${activeCount} active (>2)`}
                          />
                        )}
                      </div>
                      <p className="md:hidden font-body text-[14px] leading-[1.45] text-ink-muted">
                        {member.role}
                      </p>
                      <p className="md:hidden font-body text-[13px] leading-[1.45] text-ink-subtle truncate">
                        {member.email}
                      </p>
                      <p className="hidden md:block font-body text-body-sm text-ink-muted truncate">
                        {member.role} · {member.email}
                      </p>
                    </div>
                  </div>

                  {canAdminAct && (
                    <div className="flex items-center gap-2.5 md:gap-2 shrink-0">
                      {!member.isCaptain && (
                        <button
                          type="button"
                          onClick={() => onMakeCaptain(member.id)}
                          className="min-h-[44px] md:min-h-0 px-3.5 md:px-3 py-2 md:py-1.5 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                        >
                          Make Captain
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveMember(member)}
                        className="min-h-[44px] md:min-h-0 px-3.5 md:px-3 py-2 md:py-1.5 rounded-lg border border-line text-ink-muted hover:text-breached-ink hover:bg-breached-bg font-label text-label-sm transition-colors"
                      >
                        Unassign
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Admin Stage Override Audit Log */}
      {project.overrideLog.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-line">
          <h3 className="font-headline text-label-lg text-ink">
            Admin Override History ({project.overrideLog.length})
          </h3>
          <div className="divide-y divide-line border border-line rounded-xl">
            {project.overrideLog.map((entry) => (
              <div key={entry.id} className="p-3 text-body-sm space-y-0.5">
                <p className="font-label text-ink font-semibold">
                  {entry.fromStage} → {entry.toStage} · by {entry.overriddenBy} ({entry.timestamp})
                </p>
                <p className="text-ink-muted">Reason: {entry.reason}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modals */}
      <OnHoldModal
        isOpen={onHoldOpen}
        projectName={project.name}
        onClose={() => setOnHoldOpen(false)}
        onConfirm={(reason, resumeDate) =>
          onSetProjectStatus('On Hold', { reason, resumeDate })
        }
      />

      <ReasonModal
        isOpen={cancelModalOpen}
        title="Cancel Project"
        subtitle={project.name}
        label="Cancellation reason"
        placeholder="Explain why this project is being cancelled..."
        confirmLabel="Confirm Cancellation"
        tone="danger"
        onClose={() => setCancelModalOpen(false)}
        onConfirm={(reason) => onSetProjectStatus('Cancelled', { reason })}
      />

      <ReasonModal
        isOpen={overrideModalOpen}
        title="Admin Stage Override"
        subtitle={`Move "${project.name}" directly to another lifecycle stage`}
        label="Override justification"
        placeholder="Explain why workflow gating is being overridden..."
        confirmLabel="Apply Stage Override"
        stages={stages}
        currentStageId={project.currentStage}
        onClose={() => setOverrideModalOpen(false)}
        onConfirm={(reason, targetStage) => {
          if (targetStage && targetStage !== project.currentStage) {
            onAdminOverrideStage(targetStage, reason);
          }
        }}
      />

      <ReasonModal
        isOpen={Boolean(reworkTarget)}
        title="Send Substage Back for Rework"
        subtitle={reworkTarget?.title}
        label="Rework instructions"
        placeholder="Describe what must be updated before resubmitting..."
        confirmLabel="Return to In Progress"
        onClose={() => setReworkTarget(null)}
        onConfirm={(comment) => {
          if (!reworkTarget) return;
          onTransitionSubstage(
            project.currentStage,
            reworkTarget.id,
            'In Progress',
            comment,
          );
        }}
      />
    </div>
  );
}
