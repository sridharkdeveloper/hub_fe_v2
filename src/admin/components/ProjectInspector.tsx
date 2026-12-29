import { useState } from 'react';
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
}: ProjectInspectorProps) {
  const [onHoldOpen, setOnHoldOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);
  const [reworkTarget, setReworkTarget] = useState<ProjectSubstage | null>(null);

  const captain = getCaptain(project);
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

  return (
    <div className="pm-card p-3.5 lg:p-5 space-y-4 lg:space-y-5 min-w-0">
      {/* Sticky Header */}
      <div className="sticky top-[calc(3.75rem+env(safe-area-inset-top))] lg:top-0 z-20 -mx-3.5 lg:-mx-5 -mt-3.5 lg:-mt-5 px-3.5 lg:px-5 py-3 bg-surface/95 backdrop-blur-sm border-b border-line rounded-t-[var(--radius-md)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0">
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

          <button
            type="button"
            onClick={onEditProject}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]">edit</span>
            <span>Edit</span>
          </button>

          {!project.isArchived ? (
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
          )}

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

      {project.description && (
        <p className="font-body text-body-md text-ink-muted">{project.description}</p>
      )}

      {/* Project Lifecycle Status Controls */}
      <div className="rounded-xl border border-line bg-surface-subtle/50 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="font-label text-label-md text-ink">
            Project Execution Status: <strong className="text-brand-ink">{project.status}</strong>
          </p>
          {project.status === 'On Hold' && (
            <p className="font-body text-body-sm text-risk-ink">
              Reason: {project.onHoldReason} · Target Resume: {project.resumeDate} (SLA timer paused)
            </p>
          )}
          {project.status === 'Cancelled' && (
            <p className="font-body text-body-sm text-breached-ink">
              Cancelled Reason: {project.cancelledReason}
            </p>
          )}
          {project.status === 'Active' && (
            <p className="font-body text-body-sm text-ink-muted tabular-nums">
              Stage started {project.stageStartedAt} · SLA {sla.slaDays} working days · Remaining:{' '}
              {sla.isLate ? `Overdue by ${sla.overdueWorkingDays}d` : `${sla.remainingWorkingDays}d`}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {project.status !== 'Active' && (
            <button
              type="button"
              onClick={() => onSetProjectStatus('Active')}
              className="px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
            >
              Resume Active
            </button>
          )}
          {project.status === 'Active' && (
            <button
              type="button"
              onClick={() => setOnHoldOpen(true)}
              className="px-3 py-1.5 rounded-lg border border-risk-border bg-risk-bg hover:opacity-90 text-risk-ink font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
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
                className="px-3 py-1.5 rounded-lg bg-done-bg border border-done-border text-done-ink font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
              >
                Mark Completed
              </button>
            )}
          {project.status !== 'Cancelled' && project.status !== 'Completed' && (
            <button
              type="button"
              onClick={() => setCancelModalOpen(true)}
              className="px-3 py-1.5 rounded-lg border border-breached-border text-breached-ink hover:bg-breached-bg font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
            >
              Cancel Project
            </button>
          )}
        </div>
      </div>

      {/* Captain Spotlight */}
      <div className="rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-brand/35 bg-brand-tint/40">
        <div className="flex items-center gap-3.5 min-w-0">
          <Avatar
            name={captain ? captain.name : '?'}
            size="lg"
            accent={captain ? 'admin' : 'neutral'}
          />
          <div className="min-w-0">
            <p className="font-label text-label-sm font-semibold text-brand-ink uppercase tracking-wide">
              Project Captain (1 per project)
            </p>
            <p className="font-headline text-title-md text-ink mt-0.5 truncate">
              {captain ? captain.name : 'No Captain Assigned'}
            </p>
            <p className="font-body text-body-sm text-ink-muted truncate">
              {captain
                ? `${captain.functionalTeam} · ${captain.role} · ${captain.email}`
                : 'Select "Make Captain" on any project member below.'}
            </p>
          </div>
        </div>
        <div className="text-left sm:text-right shrink-0 space-y-0.5">
          <p className="font-label text-label-sm text-ink-muted">
            Stage Owner: <strong className="text-brand-ink">{stageDef?.defaultOwner}</strong>
          </p>
          <p className="font-label text-label-sm text-ink-muted">
            Gate Approver: <strong className="text-ink">{stageDef?.gate}</strong>
          </p>
        </div>
      </div>

      {/* Stage Pipeline Progress */}
      <div className="bg-surface-subtle/50 rounded-xl border border-line p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-label text-label-md font-semibold text-ink tabular-nums">
              Stage {stageStep} of {stages.length}: {project.currentStage}
            </p>
            <p className="font-body text-body-sm text-ink-muted">{stageDef?.description}</p>
          </div>
          <span className="font-headline text-label-lg font-bold text-brand-ink tabular-nums">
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
              className={`rounded-xl border p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${gateContainerClass}`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className={`material-symbols-outlined text-[20px] mt-0.5 shrink-0 ${gateIconColor}`}
                  aria-hidden="true"
                >
                  {gateIcon}
                </span>
                <div className="space-y-0.5 min-w-0">
                  <p className="font-label text-label-md text-ink">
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
                  <p className="font-body text-label-sm text-ink-muted">
                    {isApproved
                      ? `Approved by ${project.gateApprovedBy} on ${project.gateApprovedAt}`
                      : gateCheck.allowed
                        ? 'All substages are approved. Approve gate sign-off to unlock advancement.'
                        : gateCheck.reason}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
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

                {session.role === 'Admin' && (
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-headline text-title-md text-ink tabular-nums">
              {project.currentStage} Substages (
              {substages.filter((s) => s.status === 'Approved').length}/{substages.length})
            </h3>
            <p className="font-body text-label-sm text-ink-muted">
              Flow: Not Started → In Progress → Bug Me Validation (if documented) → Captain/Admin
              Review → Approved. Rework returns to In Progress with a comment.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenDocumentsTab}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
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
              <div key={sub.id} className="p-4 space-y-2.5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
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

                    <div className="flex flex-wrap items-center gap-3 text-label-sm font-body text-ink-muted">
                      <span>Owner team: {sub.ownerTeam}</span>
                      <label className="inline-flex items-center gap-1.5">
                        <span>Assignee:</span>
                        <select
                          aria-label={`Assignee for ${sub.title}`}
                          value={sub.assignedToEmail || ''}
                          onChange={(e) => {
                            const member =
                              project.members.find((m) => m.email === e.target.value) || null;
                            onAssignSubstageMember(project.currentStage, sub.id, member);
                          }}
                          className="px-2 py-0.5 rounded-lg border border-line bg-surface text-label-sm text-ink focus:border-brand focus:outline-none"
                        >
                          <option value="">Unassigned</option>
                          {project.members.map((m) => (
                            <option key={m.id} value={m.email}>
                              {m.name} ({m.functionalTeam}
                              {m.isCaptain ? ' · Captain' : ''})
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                        className="px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover disabled:bg-surface-subtle disabled:text-ink-subtle text-brand-on font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                      >
                        {transition.actionLabel}
                      </button>
                    )}

                    {canRework && (
                      <button
                        type="button"
                        onClick={() => setReworkTarget(sub)}
                        className="px-3 py-1.5 rounded-lg border border-risk-border text-risk-ink hover:bg-risk-bg font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                      >
                        Rework
                      </button>
                    )}
                  </div>
                </div>

                {transition.blockedReason && sub.status !== 'Approved' && (
                  <p className="font-body text-label-sm text-risk-ink">{transition.blockedReason}</p>
                )}

                {sub.reworkComment && (
                  <div className="rounded-lg border border-risk-border bg-risk-bg px-3 py-2 text-label-sm text-risk-ink">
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
          <button
            type="button"
            onClick={onAddMember}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-md font-semibold transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-body-lg">person_add</span>
            <span>Add Project Member</span>
          </button>
        </div>

        {project.members.length === 0 ? (
          <div className="border border-dashed border-line rounded-xl p-6 text-center text-body-sm text-ink-muted">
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
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      name={member.name}
                      size="lg"
                      accent={member.isCaptain ? 'captain' : isOverloaded ? 'risk' : 'neutral'}
                    />
                    <div className="min-w-0">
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
                      <p className="font-body text-body-sm text-ink-muted truncate">
                        {member.role} · {member.email}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!member.isCaptain && (
                      <button
                        type="button"
                        onClick={() => onMakeCaptain(member.id)}
                        className="px-3 py-1.5 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                      >
                        Make Captain
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemoveMember(member)}
                      className="px-3 py-1.5 rounded-lg border border-line text-ink-muted hover:text-breached-ink hover:bg-breached-bg font-label text-label-sm transition-colors"
                    >
                      Unassign
                    </button>
                  </div>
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
