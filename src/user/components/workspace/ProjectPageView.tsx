import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { getProjectPermissions, getUserPermissions } from '../../../shared/auth/permissions';
import { ProjectMemberRoute } from '../../../shared/routing/RouteGuards';
import type { AuthUser } from '../../api/authApi';
import { isUsingMock, workspaceService } from '../../services/workspaceService';
import type {
  ProjectItem,
  ProjectRole,
  ProjectStageNumber,
  ProjectSubstage,
  TeamDirectoryMember,
} from '../../types/workspace';
import { PROJECT_STAGES } from '../../types/workspace';
import { Button } from '../ui/Button';
import { Input, Select, Textarea } from '../ui/FormControls';
import { Modal } from '../ui/Modal';
import { findDuplicateDropdownNames, type DropdownOption } from '../../../shared/components/Dropdown';
import { EmptyStateView, ErrorStateView, LoadingStateView } from './ScreenStateView';
import {
  classifyScreenError,
  formatBytes,
  getHealthTone,
  getProjectStatusTextColor,
  getStageMeta,
  getSubstageStatusTextColor,
  handleSessionReauth,
  type ScreenErrorInfo,
} from './workspaceUtils';

interface ProjectPageViewProps {
  user: AuthUser;
  projectId: string;
  focusSubstageId?: string | null;
  onBack: () => void;
  onProjectUpdated: (updated: ProjectItem) => void;
}

type ProjectSectionTab =
  | 'substages'
  | 'timeline'
  | 'team'
  | 'comments'
  | 'files'
  | 'activity';

function sameEmail(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function ProjectPageView({
  user,
  projectId,
  focusSubstageId = null,
  onBack,
  onProjectUpdated,
}: ProjectPageViewProps) {
  const [project, setProject] = useState<ProjectItem | null>(null);
  const [directory, setDirectory] = useState<TeamDirectoryMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<ScreenErrorInfo | null>(null);
  const [mutationError, setMutationError] = useState<ScreenErrorInfo | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [activeTab, setActiveTab] = useState<ProjectSectionTab>('substages');

  // Stage move & hold states (Captain)
  const [selectedStage, setSelectedStage] = useState<ProjectStageNumber>(1);
  const [holdModalOpen, setHoldModalOpen] = useState(false);
  const [holdReason, setHoldReason] = useState('');

  // Assign substage modal/form states (Captain)
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [subStageNum, setSubStageNum] = useState<ProjectStageNumber>(1);
  const [subTitle, setSubTitle] = useState('');
  const [subDesc, setSubDesc] = useState('');
  const [subAssigneeEmail, setSubAssigneeEmail] = useState('');
  const [subEta, setSubEta] = useState('');
  const [subRequiresDoc, setSubRequiresDoc] = useState(false);

  // Assignee submit work state
  const [submittingSubstageId, setSubmittingSubstageId] = useState<string | null>(
    focusSubstageId,
  );
  const [workComment, setWorkComment] = useState('');
  const [workFile, setWorkFile] = useState<{
    id: string;
    name: string;
    sizeBytes: number;
    type: string;
  } | null>(null);
  const [workValidationError, setWorkValidationError] = useState('');

  // Captain review state
  const [reviewingSubstageId, setReviewingSubstageId] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewValidationError, setReviewValidationError] = useState('');

  // Team management state (Captain)
  const [selectedDirEmail, setSelectedDirEmail] = useState('');
  const [customMemberName, setCustomMemberName] = useState('');
  const [customMemberEmail, setCustomMemberEmail] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<ProjectRole>('Assignee');

  // Comment state
  const [projectComment, setProjectComment] = useState('');

  const loadProject = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [loaded, dir] = await Promise.all([
        workspaceService.getProjectById(user, projectId),
        workspaceService.getTeamDirectory(user),
      ]);
      setProject(loaded);
      setDirectory(dir);
      setSelectedStage(loaded.stage);
      setSubStageNum(loaded.stage);
      if (loaded.team[0]) {
        setSubAssigneeEmail(loaded.team[0].email);
      }
    } catch (err) {
      setLoadError(classifyScreenError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProject();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, user.id]);

  useEffect(() => {
    if (focusSubstageId) {
      setActiveTab('substages');
      setSubmittingSubstageId(focusSubstageId);
    }
  }, [focusSubstageId]);

  const applyProjectUpdate = (updated: ProjectItem) => {
    setProject(updated);
    setSelectedStage(updated.stage);
    onProjectUpdated(updated);
  };

  if (loading && !project) {
    return <LoadingStateView label="Loading project workspace..." rows={3} />;
  }

  if (loadError) {
    return (
      <div className="flex flex-col gap-4">
        <div>
          <Button variant="outline" onClick={onBack}>
            <span className="material-symbols-outlined text-[1rem]">arrow_back</span>
            <span>Back</span>
          </Button>
        </div>
        <ErrorStateView
          error={loadError}
          onRetry={loadProject}
          onBack={onBack}
          backLabel="Return to dashboard"
        />
      </div>
    );
  }

  if (!project) {
    return (
      <EmptyStateView
        icon="folder_off"
        title="Project not found"
        description="This project could not be located."
        actionLabel="Go back"
        onAction={onBack}
      />
    );
  }

  const projectPerms = getProjectPermissions(project, user);
  const userPerms = getUserPermissions(user);
  const isCaptain = projectPerms.canManageProjectAsCaptain;
  const canParticipate = projectPerms.canParticipateInProject;
  const myTeamMember = project.team.find((m) => sameEmail(m.email, user.email));
  const userRole: ProjectRole | 'Admin (Read-Only)' | 'Viewer' = isCaptain
    ? 'Captain'
    : myTeamMember?.role ?? (userPerms.isAdmin ? 'Admin (Read-Only)' : 'Viewer');

  if (!projectPerms.canViewProject) {
    return (
      <ProjectMemberRoute
        project={project}
        user={user}
        renderForbidden={() => (
          <div className="flex flex-col gap-4">
            <div>
              <Button variant="outline" onClick={onBack}>
                <span className="material-symbols-outlined text-[1rem]">arrow_back</span>
                <span>Back to Projects</span>
              </Button>
            </div>
            <EmptyStateView
              icon="lock"
              title="Project access restricted"
              description="Only members assigned to this project (and Admins) can view or participate in its workspace."
              actionLabel="Back to Projects"
              onAction={onBack}
            />
          </div>
        )}
      >
        {null}
      </ProjectMemberRoute>
    );
  }

  const stageMeta = getStageMeta(project.stage);
  const healthTone = getHealthTone(project.health);
  const todayIso = new Date().toISOString().slice(0, 10);

  const handleMoveStage = async () => {
    if (!isCaptain || selectedStage === project.stage) return;
    setIsSaving(true);
    setMutationError(null);
    try {
      const updated = await workspaceService.moveProjectStage(user, project.id, selectedStage);
      applyProjectUpdate(updated);
    } catch (err) {
      setMutationError(classifyScreenError(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleHoldProject = async (e: FormEvent) => {
    e.preventDefault();
    if (!isCaptain || !holdReason.trim()) return;
    setIsSaving(true);
    setMutationError(null);
    try {
      const updated = await workspaceService.holdProject(user, project.id, holdReason);
      applyProjectUpdate(updated);
      setHoldReason('');
      setHoldModalOpen(false);
    } catch (err) {
      setMutationError(classifyScreenError(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleResumeProject = async () => {
    if (!isCaptain) return;
    setIsSaving(true);
    setMutationError(null);
    try {
      const updated = await workspaceService.resumeProject(user, project.id);
      applyProjectUpdate(updated);
    } catch (err) {
      setMutationError(classifyScreenError(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleAssignSubstage = async (e: FormEvent) => {
    e.preventDefault();
    if (!isCaptain) return;
    setIsSaving(true);
    setMutationError(null);
    try {
      const updated = await workspaceService.assignProjectSubstage(user, {
        projectId: project.id,
        stageNumber: subStageNum,
        title: subTitle,
        description: subDesc,
        assigneeEmail: subAssigneeEmail,
        eta: subEta,
        requiresDocument: subRequiresDoc,
      });
      applyProjectUpdate(updated);
      setAssignModalOpen(false);
      setSubTitle('');
      setSubDesc('');
      setSubEta('');
      setSubRequiresDoc(false);
    } catch (err) {
      setMutationError(classifyScreenError(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubstageFilePick = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    setWorkFile({
      id: `pf-${Date.now()}`,
      name: picked.name,
      sizeBytes: picked.size,
      type: picked.type || 'application/octet-stream',
    });
    setWorkValidationError('');
    e.target.value = '';
  };

  const handleSubmitWork = async (e: FormEvent, substage: ProjectSubstage) => {
    e.preventDefault();
    const cleanComment = workComment.trim();
    if (substage.requiresDocument && !workFile) {
      setWorkValidationError(
        'A required document must be attached before submitting this substage.',
      );
      return;
    }
    if (!workFile && !cleanComment) {
      setWorkValidationError(
        'Please attach a document or write a work comment before submitting.',
      );
      return;
    }

    setIsSaving(true);
    setMutationError(null);
    setWorkValidationError('');
    try {
      const updated = await workspaceService.submitSubstageWork(user, {
        projectId: project.id,
        substageId: substage.id,
        comment: cleanComment,
        document: workFile ?? undefined,
      });
      applyProjectUpdate(updated);
      setSubmittingSubstageId(null);
      setWorkComment('');
      setWorkFile(null);
    } catch (err) {
      const info = classifyScreenError(err);
      if (info.status === 422) {
        setWorkValidationError(info.message);
      } else {
        setMutationError(info);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleReviewSubstage = async (
    substageId: string,
    decision: 'approve' | 'return',
  ) => {
    if (!isCaptain) return;
    if (decision === 'return' && !reviewNote.trim()) {
      setReviewValidationError('Please include a note explaining what changes are required.');
      return;
    }
    setIsSaving(true);
    setMutationError(null);
    setReviewValidationError('');
    try {
      const updated = await workspaceService.reviewSubstage(user, {
        projectId: project.id,
        substageId,
        decision,
        note: reviewNote,
      });
      applyProjectUpdate(updated);
      setReviewingSubstageId(null);
      setReviewNote('');
    } catch (err) {
      const info = classifyScreenError(err);
      if (info.status === 422) {
        setReviewValidationError(info.message);
      } else {
        setMutationError(info);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddDirectoryMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!isCaptain) return;
    const dirMatch = directory.find((d) => d.email === selectedDirEmail);
    const name = dirMatch ? dirMatch.name : customMemberName.trim();
    const email = dirMatch ? dirMatch.email : customMemberEmail.trim();
    if (!name || !email) return;

    setIsSaving(true);
    setMutationError(null);
    try {
      const updated = await workspaceService.addProjectTeamMember(user, project.id, {
        name,
        email,
        role: newMemberRole,
      });
      applyProjectUpdate(updated);
      setSelectedDirEmail('');
      setCustomMemberName('');
      setCustomMemberEmail('');
    } catch (err) {
      setMutationError(classifyScreenError(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveMember = async (email: string) => {
    if (!isCaptain) return;
    setIsSaving(true);
    setMutationError(null);
    try {
      const updated = await workspaceService.removeProjectTeamMember(user, project.id, email);
      applyProjectUpdate(updated);
    } catch (err) {
      setMutationError(classifyScreenError(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddProjectComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!canParticipate || !projectComment.trim()) return;
    setIsSaving(true);
    setMutationError(null);
    try {
      const updated = await workspaceService.addProjectComment(
        user,
        project.id,
        projectComment,
      );
      applyProjectUpdate(updated);
      setProjectComment('');
    } catch (err) {
      setMutationError(classifyScreenError(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDirectFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    if (!canParticipate) return;
    const file = e.target.files?.[0];
    if (!file) return;
    setIsSaving(true);
    setMutationError(null);
    try {
      const updated = await workspaceService.uploadProjectFile(user, project.id, {
        name: file.name,
        sizeBytes: file.size,
        type: file.type || 'application/octet-stream',
        stageNumber: project.stage,
      });
      applyProjectUpdate(updated);
    } catch (err) {
      setMutationError(classifyScreenError(err));
    } finally {
      setIsSaving(false);
      e.target.value = '';
    }
  };

  const availableDirectory = directory.filter(
    (d) => !project.team.some((m) => sameEmail(m.email, d.email)),
  );

  return (
    <div className="flex flex-col gap-5 sm:gap-6 min-w-0">
      {/* Top Breadcrumb & Back */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Button variant="outline" onClick={onBack}>
          <span className="material-symbols-outlined text-[1rem]">arrow_back</span>
          <span>Back</span>
        </Button>

        <span className="text-body-sm text-light-on-surface-variant">
          Your role: <strong className="text-light-on-surface">{userRole}</strong>
        </span>
      </div>

      {isUsingMock('getProjectById') && (
        <div
          role="note"
          className="rounded-[0.75rem] bg-[var(--surface-subtle)] border border-[var(--border)] px-3.5 py-2.5 flex items-start gap-2.5 text-[0.8125rem] text-[var(--text-muted)]"
        >
          <span
            aria-hidden="true"
            className="material-symbols-outlined text-[1.125rem] shrink-0 mt-0.5 text-[var(--text-muted)]"
          >
            info
          </span>
          <span>
            Showing preview project data while live project APIs are pending. Updates on this page
            stay local for preview only and won&apos;t persist after refresh.
          </span>
        </div>
      )}

      {/* Project Summary Header */}
      <section className="rounded-[0.875rem] bg-light-surface border border-light-outline-variant/70 p-5 sm:p-6 flex flex-col gap-4 min-w-0">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="flex flex-col gap-2 min-w-0 max-w-3xl">
            <div className="flex items-center gap-2 text-body-sm flex-wrap">
              <span
                className={`font-semibold ${
                  project.status === 'On Hold'
                    ? 'text-[var(--warning-text)]'
                    : getProjectStatusTextColor(project.status)
                }`}
              >
                {project.status}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={`inline-flex items-center gap-1.5 font-medium ${
                  project.health === 'At Risk'
                    ? 'text-[var(--warning-text)]'
                    : healthTone.textClass
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${healthTone.dotClass}`} aria-hidden="true" />
                <span>{project.health}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums text-light-on-surface-variant">
                Stage {project.stage}/8 ({stageMeta.label})
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums text-light-on-surface-variant">
                ETA {project.eta}
              </span>
            </div>

            <h1 className="font-display text-headline-lg text-light-on-surface text-balance">
              {project.title}
            </h1>

            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              {project.summary}
            </p>

            <p className="font-body text-body-sm text-light-on-surface-variant">
              Captain: <strong className="text-light-on-surface">{project.captainName}</strong>
              {' · '}Started <span className="tabular-nums">{project.startDate}</span>
              {' · '}
              <span className="tabular-nums">{project.team.length} team member(s)</span>
            </p>
          </div>

          {/* Captain Stage & Hold/Resume Controls */}
          {isCaptain && (
            <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                <Select
                  aria-label="Select project stage"
                  value={String(selectedStage)}
                  onChange={(e) =>
                    setSelectedStage(Number(e.target.value) as ProjectStageNumber)
                  }
                  wrapperClassName="sm:w-[15.5rem]"
                  options={PROJECT_STAGES.map((s) => ({
                    value: String(s.stage),
                    label: `${s.stage}. ${s.label}`,
                    secondaryText: `Stage ${s.stage} · ${s.shortLabel}`,
                  }))}
                />
                <Button
                  variant="outline"
                  disabled={isSaving || selectedStage === project.stage}
                  onClick={handleMoveStage}
                >
                  Move stage
                </Button>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                {project.status === 'On Hold' ? (
                  <Button disabled={isSaving} onClick={handleResumeProject}>
                    <span className="material-symbols-outlined text-[1rem]">play_arrow</span>
                    <span>Resume project</span>
                  </Button>
                ) : (
                  project.status !== 'Launched' && (
                    <Button
                      variant="outline"
                      disabled={isSaving}
                      onClick={() => setHoldModalOpen(true)}
                    >
                      <span className="material-symbols-outlined text-[1rem]">pause</span>
                      <span>Put on hold</span>
                    </Button>
                  )
                )}
              </div>
            </div>
          )}
        </div>

        {project.status === 'On Hold' && project.holdReason && (
          <div className="rounded-[0.625rem] bg-light-error-container/30 border border-light-error/30 p-3.5 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex flex-col gap-0.5">
              <span className="text-[0.8125rem] font-semibold text-light-error">
                Project on hold
              </span>
              <p className="text-body-sm text-light-on-surface">{project.holdReason}</p>
            </div>
          </div>
        )}

        {/* 8-Stage Status Bar (responsive 360px -> 1920px) */}
        <div className="pt-3 border-t border-light-outline-variant/50 flex flex-col gap-2.5">
          <div className="flex items-center justify-between text-[0.8125rem] text-light-on-surface-variant">
            <span className="font-semibold text-light-on-surface">8-Stage Delivery Pipeline</span>
            <span className="tabular-nums">
              {project.stage} of 8 ({Math.round((project.stage / 8) * 100)}%)
            </span>
          </div>

          <ol className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {PROJECT_STAGES.map((stage) => {
              const isCompleted =
                stage.stage < project.stage ||
                (project.status === 'Launched' && stage.stage === 8);
              const isCurrent =
                stage.stage === project.stage && project.status !== 'Launched';

              return (
                <li
                  key={stage.stage}
                  className={`rounded-[0.625rem] border p-2.5 flex flex-col gap-1 min-w-0 ${
                    isCurrent
                      ? 'border-cyan-primary bg-cyan-ice/25'
                      : isCompleted
                        ? 'border-cyan-primary/40 bg-light-surface-container-low'
                        : 'border-light-outline-variant/50 bg-light-surface'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[0.75rem] tabular-nums">
                    <span
                      className={`font-bold ${
                        isCurrent || isCompleted
                          ? 'text-cyan-deep'
                          : 'text-light-on-surface-variant'
                      }`}
                    >
                      Stage {stage.stage}
                    </span>
                    <span className="material-symbols-outlined text-[0.95rem] text-cyan-link">
                      {isCompleted ? 'check_circle' : isCurrent ? 'radio_button_checked' : 'circle'}
                    </span>
                  </div>
                  <span
                    className={`text-[0.8125rem] leading-tight line-clamp-2 ${
                      isCurrent
                        ? 'font-semibold text-light-on-surface'
                        : isCompleted
                          ? 'font-medium text-light-on-surface'
                          : 'text-light-on-surface-variant'
                    }`}
                  >
                    {stage.label}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {mutationError && (
        <div
          role="alert"
          className="rounded-[0.75rem] bg-light-error-container/35 border border-light-error/35 p-4 flex items-center justify-between gap-3 flex-wrap"
        >
          <span className="text-body-sm text-light-error">{mutationError.message}</span>
          {mutationError.kind === 'unauthorized' && (
            <Button variant="outline" onClick={handleSessionReauth}>
              Log in again
            </Button>
          )}
        </div>
      )}

      {/* Section Navigation Bar */}
      <div className="flex items-center gap-1 p-1 bg-light-surface border border-light-outline-variant/60 rounded-[0.625rem] overflow-x-auto lg:flex-wrap min-w-0">
        {(
          [
            ['substages', `Substages (${project.substages.length})`],
            ['timeline', `Timeline (${project.timeline.length})`],
            ['team', `Team (${project.team.length})`],
            ['comments', `Comments (${project.comments.length})`],
            ['files', `Files (${project.files.length})`],
            ['activity', `Activity (${project.activity.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`min-h-[2.75rem] px-3.5 py-1.5 rounded-[0.5rem] text-[0.9375rem] font-medium tabular-nums whitespace-nowrap shrink-0 transition-colors ${
              activeTab === key
                ? 'bg-cyan-primary text-cyan-on-primary font-semibold'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 1. SUBSTAGES */}
      {activeTab === 'substages' && (
        <section className="flex flex-col gap-4 min-w-0">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Substages &amp; Deliverables
              </h2>
              <p className="text-body-sm text-light-on-surface-variant">
                Assignees submit work with a required document or comment; captains approve or return submissions.
              </p>
            </div>
            {isCaptain && (
              <Button onClick={() => setAssignModalOpen(true)}>
                <span className="material-symbols-outlined text-[1.125rem]">assignment_add</span>
                <span>Assign substage</span>
              </Button>
            )}
          </div>

          {project.substages.length === 0 ? (
            <EmptyStateView
              icon="checklist"
              title="No substages assigned yet"
              description={
                isCaptain
                  ? 'Assign a substage with an assignee and ETA to track deliverables.'
                  : 'The project captain has not assigned substages yet.'
              }
              actionLabel={isCaptain ? 'Assign substage' : undefined}
              onAction={isCaptain ? () => setAssignModalOpen(true) : undefined}
            />
          ) : (
            <div className="flex flex-col gap-3.5">
              {project.substages.map((sub) => {
                const isAssignee = sameEmail(sub.assigneeEmail, user.email);
                const canSubmitWork =
                  (isAssignee || isCaptain) &&
                  (sub.status === 'Pending' ||
                    sub.status === 'In Progress' ||
                    sub.status === 'Returned');
                const canReviewWork = isCaptain && sub.status === 'Submitted';
                const isLate =
                  (sub.status === 'Pending' || sub.status === 'In Progress') &&
                  sub.eta < todayIso;
                const isSubmittingThis = submittingSubstageId === sub.id;
                const isReviewingThis = reviewingSubstageId === sub.id;
                const isFocused = focusSubstageId === sub.id;

                return (
                  <article
                    key={sub.id}
                    className={`rounded-[0.75rem] bg-light-surface border p-4 sm:p-5 flex flex-col gap-3.5 min-w-0 ${
                      isFocused
                        ? 'border-cyan-primary shadow-[0_0_0_3px_rgba(0,200,179,0.16)]'
                        : 'border-light-outline-variant/70'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex flex-col gap-1 min-w-0">
                        <div className="flex items-center gap-2 text-[0.8125rem] text-light-on-surface-variant flex-wrap">
                          <span className={`font-semibold ${getSubstageStatusTextColor(sub.status)}`}>
                            {sub.status}
                          </span>
                          {isLate && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-light-error">Late</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">Stage {sub.stageNumber}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">ETA {sub.eta}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {sub.requiresDocument
                              ? 'Document required'
                              : 'Document or comment'}
                          </span>
                        </div>

                        <h3 className="font-headline text-title-md text-light-on-surface break-words">
                          {sub.title}
                        </h3>

                        {sub.description && (
                          <p className="font-body text-body-sm text-light-on-surface-variant break-words">
                            {sub.description}
                          </p>
                        )}

                        <p className="text-[0.8125rem] text-light-on-surface-variant">
                          Assignee: <strong className="text-light-on-surface">{sub.assigneeName}</strong>
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        {canSubmitWork && (
                          <Button
                            variant={isSubmittingThis ? 'outline' : 'primary'}
                            onClick={() => {
                              setSubmittingSubstageId(isSubmittingThis ? null : sub.id);
                              setWorkValidationError('');
                              setWorkComment('');
                              setWorkFile(null);
                            }}
                          >
                            {isSubmittingThis
                              ? 'Cancel'
                              : sub.status === 'Returned'
                                ? 'Resubmit work'
                                : 'Submit work'}
                          </Button>
                        )}

                        {canReviewWork && (
                          <Button
                            onClick={() => {
                              setReviewingSubstageId(isReviewingThis ? null : sub.id);
                              setReviewValidationError('');
                              setReviewNote('');
                            }}
                          >
                            {isReviewingThis ? 'Close review' : 'Review submission'}
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Existing submission summary */}
                    {(sub.submissionComment || sub.submittedDocument) && (
                      <div className="rounded-[0.625rem] bg-light-surface-container-low border border-light-outline-variant/60 p-3 flex flex-col gap-1.5 text-body-sm">
                        <span className="font-semibold text-light-on-surface">
                          Submitted work {sub.submittedAt ? `· ${sub.submittedAt}` : ''}
                        </span>
                        {sub.submissionComment && (
                          <p className="text-light-on-surface break-words">
                            {sub.submissionComment}
                          </p>
                        )}
                        {sub.submittedDocument && (
                          <p className="inline-flex items-center gap-1.5 text-cyan-deep font-medium">
                            <span className="material-symbols-outlined text-[1rem]">description</span>
                            <span>
                              {sub.submittedDocument.name} ({formatBytes(sub.submittedDocument.sizeBytes)})
                            </span>
                          </p>
                        )}
                      </div>
                    )}

                    {/* Review feedback */}
                    {sub.reviewNote && (
                      <div
                        className={`rounded-[0.625rem] border p-3 text-body-sm ${
                          sub.status === 'Returned'
                            ? 'bg-light-error-container/30 border-light-error/30 text-light-error'
                            : 'bg-cyan-ice/20 border-cyan-primary/30 text-cyan-deep'
                        }`}
                      >
                        <span className="font-semibold">
                          Captain review ({sub.status}){sub.reviewedAt ? ` · ${sub.reviewedAt}` : ''}:
                        </span>{' '}
                        <span className="text-light-on-surface">{sub.reviewNote}</span>
                      </div>
                    )}

                    {/* Assignee Submit Work Form */}
                    {isSubmittingThis && canSubmitWork && (
                      <form
                        onSubmit={(e) => handleSubmitWork(e, sub)}
                        className="rounded-[0.625rem] bg-light-surface-container-low border border-cyan-primary/40 p-4 flex flex-col gap-3"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-body-sm font-semibold text-light-on-surface">
                            {sub.requiresDocument
                              ? 'Upload required document (comment optional)'
                              : 'Attach a document or enter a work comment'}
                          </span>
                          <label className="min-h-[2.75rem] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[0.625rem] border border-light-outline-variant bg-light-surface text-[0.875rem] font-semibold text-cyan-link hover:border-cyan-primary cursor-pointer">
                            <span className="material-symbols-outlined text-[1rem]">upload_file</span>
                            <span>{workFile ? workFile.name : 'Choose document'}</span>
                            <input type="file" onChange={handleSubstageFilePick} className="sr-only" />
                          </label>
                        </div>

                        <Textarea
                          label="Work comment"
                          rows={2}
                          value={workComment}
                          onChange={(e) => {
                            setWorkComment(e.target.value);
                            setWorkValidationError('');
                          }}
                          placeholder="Summarize deliverables, test results, or handoff notes..."
                        />

                        {workValidationError && (
                          <p role="alert" className="text-[0.875rem] text-light-error">
                            {workValidationError}
                          </p>
                        )}

                        <div className="flex justify-end gap-2">
                          <Button type="submit" disabled={isSaving}>
                            {isSaving ? 'Submitting...' : 'Confirm submission'}
                          </Button>
                        </div>
                      </form>
                    )}

                    {/* Captain Review Form */}
                    {isReviewingThis && canReviewWork && (
                      <div className="rounded-[0.625rem] bg-light-surface-container-low border border-cyan-primary/40 p-4 flex flex-col gap-3">
                        <Textarea
                          label="Captain review note (required when returning)"
                          rows={2}
                          value={reviewNote}
                          onChange={(e) => {
                            setReviewNote(e.target.value);
                            setReviewValidationError('');
                          }}
                          placeholder="Add approval note or explain what needs adjustment..."
                        />

                        {reviewValidationError && (
                          <p role="alert" className="text-[0.875rem] text-light-error">
                            {reviewValidationError}
                          </p>
                        )}

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
                          <Button
                            variant="danger"
                            disabled={isSaving}
                            onClick={() => handleReviewSubstage(sub.id, 'return')}
                          >
                            Return for changes
                          </Button>
                          <Button
                            disabled={isSaving}
                            onClick={() => handleReviewSubstage(sub.id, 'approve')}
                          >
                            Approve work
                          </Button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 2. TIMELINE */}
      {activeTab === 'timeline' && (
        <section className="rounded-[0.75rem] bg-light-surface border border-light-outline-variant/70 p-4 sm:p-5 flex flex-col gap-3">
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Stage Timeline Milestones
          </h2>
          <ol className="flex flex-col divide-y divide-light-outline-variant/40">
            {project.timeline.map((milestone) => {
              const isCurrent = milestone.stageNumber === project.stage;
              const isDone = Boolean(milestone.completedDate);
              return (
                <li
                  key={milestone.stageNumber}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-body-sm"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-[1.125rem] text-cyan-link">
                      {isDone ? 'check_circle' : isCurrent ? 'schedule' : 'radio_button_unchecked'}
                    </span>
                    <span className="font-semibold text-light-on-surface tabular-nums">
                      Stage {milestone.stageNumber}: {milestone.stageName}
                    </span>
                  </div>
                  <div className="text-light-on-surface-variant tabular-nums">
                    {isDone
                      ? `Completed ${milestone.completedDate}`
                      : `Target ${milestone.targetDate}`}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* 3. TEAM */}
      {activeTab === 'team' && (
        <section className="flex flex-col gap-4">
          <div className="rounded-[0.75rem] bg-light-surface border border-light-outline-variant/70 p-4 sm:p-5 flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Project Team ({project.team.length})
            </h2>
            <ul className="flex flex-col divide-y divide-light-outline-variant/40">
              {project.team.map((member) => {
                const isProjectCaptain = sameEmail(member.email, project.captainEmail);
                return (
                  <li
                    key={member.email}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="flex flex-col">
                      <span className="font-semibold text-body-md text-light-on-surface">
                        {member.name}
                      </span>
                      <span className="text-body-sm text-light-on-surface-variant break-all">
                        {member.email} · {member.role} · Joined {member.joinedAt}
                      </span>
                    </div>
                    {isCaptain && !isProjectCaptain && (
                      <Button
                        variant="danger"
                        disabled={isSaving}
                        onClick={() => handleRemoveMember(member.email)}
                      >
                        Remove
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          {isCaptain && (
            <form
              onSubmit={handleAddDirectoryMember}
              className="rounded-[0.75rem] bg-light-surface border border-light-outline-variant/70 p-4 sm:p-5 flex flex-col gap-3.5"
            >
              <h3 className="font-headline text-title-md text-light-on-surface">
                Add teammate (Captain control)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <Select
                  label="Select from company directory"
                  value={selectedDirEmail}
                  searchable
                  searchPlaceholder="Search teammates by name or role..."
                  onChange={(e) => setSelectedDirEmail(e.target.value)}
                  options={(() => {
                    const dupNames = findDuplicateDropdownNames(
                      availableDirectory.map((d) => d.name),
                    );
                    const opts: DropdownOption[] = [
                      {
                        value: '',
                        label: 'Choose teammate or enter custom...',
                        secondaryText: 'Enter custom teammate details below',
                        avatarName: '?',
                        avatarMuted: true,
                        isPlaceholder: true,
                      },
                    ];
                    for (const d of availableDirectory) {
                      opts.push({
                        value: d.email,
                        label: d.name,
                        secondaryText: d.roleTitle,
                        tertiaryText: dupNames.has(d.name.trim().toLowerCase())
                          ? d.email
                          : undefined,
                        avatarName: d.name,
                        keywords: `${d.email} ${d.roleTitle}`,
                      });
                    }
                    return opts;
                  })()}
                />

                <Select
                  label="Role"
                  value={newMemberRole}
                  onChange={(e) => setNewMemberRole(e.target.value as ProjectRole)}
                >
                  <option value="Assignee">Assignee</option>
                  <option value="Contributor">Contributor</option>
                </Select>
              </div>

              {!selectedDirEmail && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Or custom teammate name"
                    value={customMemberName}
                    onChange={(e) => setCustomMemberName(e.target.value)}
                    placeholder="e.g., Priya Sharma"
                  />
                  <Input
                    label="Teammate email"
                    type="email"
                    value={customMemberEmail}
                    onChange={(e) => setCustomMemberEmail(e.target.value)}
                    placeholder="priya@liminalityglobal.com"
                  />
                </div>
              )}

              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={
                    isSaving ||
                    (!selectedDirEmail && (!customMemberName.trim() || !customMemberEmail.trim()))
                  }
                >
                  Add to team
                </Button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* 4. COMMENTS */}
      {activeTab === 'comments' && (
        <section className="rounded-[0.75rem] bg-light-surface border border-light-outline-variant/70 p-4 sm:p-5 flex flex-col gap-4">
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Project Discussion ({project.comments.length})
          </h2>

          {project.comments.length === 0 ? (
            <p className="text-body-sm text-light-on-surface-variant">
              No comments posted yet. Share a status note or blocker below.
            </p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {project.comments.map((comment) => (
                <li
                  key={comment.id}
                  className="rounded-[0.625rem] bg-light-surface-container-low border border-light-outline-variant/50 p-3 flex flex-col gap-1"
                >
                  <div className="text-[0.8125rem] text-light-on-surface-variant flex items-center gap-2">
                    <span className="font-semibold text-light-on-surface">
                      {comment.authorName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{comment.createdAt}</span>
                  </div>
                  <p className="text-body-sm text-light-on-surface break-words">{comment.body}</p>
                </li>
              ))}
            </ul>
          )}

          {canParticipate && (
            <form onSubmit={handleAddProjectComment} className="flex flex-col gap-2.5">
              <Textarea
                label="Post comment"
                rows={2}
                value={projectComment}
                onChange={(e) => setProjectComment(e.target.value)}
                placeholder="Write a project update, decision, or question..."
              />
              <div className="flex justify-end">
                <Button type="submit" disabled={isSaving || !projectComment.trim()}>
                  Post comment
                </Button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* 5. FILES */}
      {activeTab === 'files' && (
        <section className="rounded-[0.75rem] bg-light-surface border border-light-outline-variant/70 p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Project Files ({project.files.length})
            </h2>
            {canParticipate && (
              <label className="min-h-[2.75rem] inline-flex items-center gap-1.5 px-4 py-2 rounded-[0.625rem] bg-cyan-primary text-cyan-on-primary text-[0.9375rem] font-semibold cursor-pointer hover:bg-cyan-primary-hover">
                <span className="material-symbols-outlined text-[1.125rem]">upload_file</span>
                <span>Upload file</span>
                <input type="file" onChange={handleDirectFileUpload} className="sr-only" />
              </label>
            )}
          </div>

          {project.files.length === 0 ? (
            <EmptyStateView
              icon="folder_open"
              title="No project files uploaded"
              description="Upload specs, eval reports, or substage deliverables here."
            />
          ) : (
            <ul className="flex flex-col divide-y divide-light-outline-variant/40">
              {project.files.map((file) => (
                <li
                  key={file.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-body-sm"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="material-symbols-outlined text-[1.125rem] text-cyan-link shrink-0">
                      description
                    </span>
                    <span className="font-medium text-light-on-surface truncate">{file.name}</span>
                  </div>
                  <span className="text-light-on-surface-variant tabular-nums shrink-0">
                    {file.stageNumber ? `Stage ${file.stageNumber} · ` : ''}
                    {formatBytes(file.sizeBytes)} · {file.uploadedByName} · {file.uploadedAt}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* 6. ACTIVITY */}
      {activeTab === 'activity' && (
        <section className="rounded-[0.75rem] bg-light-surface border border-light-outline-variant/70 p-4 sm:p-5 flex flex-col gap-3">
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Activity Log ({project.activity.length})
          </h2>
          {project.activity.length === 0 ? (
            <p className="text-body-sm text-light-on-surface-variant">No recorded activity yet.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-light-outline-variant/40">
              {project.activity.map((item) => (
                <li key={item.id} className="py-2.5 flex flex-col gap-0.5 text-body-sm">
                  <div className="flex items-center gap-2 text-light-on-surface-variant">
                    <strong className="text-light-on-surface">{item.action}</strong>
                    <span aria-hidden="true">·</span>
                    <span>{item.actorName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{item.createdAt}</span>
                  </div>
                  <p className="text-light-on-surface-variant break-words">{item.detail}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Put Project On Hold Modal */}
      <Modal
        open={holdModalOpen}
        onClose={() => setHoldModalOpen(false)}
        title="Put project on hold"
      >
        <form onSubmit={handleHoldProject} className="flex flex-col gap-4">
          <Textarea
            label="Reason for hold"
            rows={3}
            value={holdReason}
            onChange={(e) => setHoldReason(e.target.value)}
            placeholder="Explain why execution is paused..."
          />
          <div className="flex justify-end gap-2.5">
            <Button variant="outline" onClick={() => setHoldModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving || !holdReason.trim()}>
              Confirm hold
            </Button>
          </div>
        </form>
      </Modal>

      {/* Captain Assign Substage Modal */}
      <Modal
        open={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title="Assign project substage"
      >
        <form onSubmit={handleAssignSubstage} className="flex flex-col gap-3.5">
          <Select
            label="Stage"
            value={String(subStageNum)}
            onChange={(e) =>
              setSubStageNum(Number(e.target.value) as ProjectStageNumber)
            }
            options={PROJECT_STAGES.map((s) => ({
              value: String(s.stage),
              label: `${s.stage}. ${s.label}`,
              secondaryText: `Stage ${s.stage} · ${s.shortLabel}`,
            }))}
          />

          <Input
            label="Substage title"
            value={subTitle}
            onChange={(e) => setSubTitle(e.target.value)}
            placeholder="e.g., Security Redaction Verification"
          />

          <Textarea
            label="Description"
            rows={2}
            value={subDesc}
            onChange={(e) => setSubDesc(e.target.value)}
            placeholder="Describe expected deliverable..."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Assignee"
              value={subAssigneeEmail}
              searchable
              searchPlaceholder="Search project members..."
              onChange={(e) => setSubAssigneeEmail(e.target.value)}
              options={(() => {
                const dupNames = findDuplicateDropdownNames(
                  project.team.map((m) => m.name),
                );
                return project.team.map((member) => ({
                  value: member.email,
                  label: member.name,
                  secondaryText: member.role,
                  tertiaryText: dupNames.has(member.name.trim().toLowerCase())
                    ? member.email
                    : undefined,
                  avatarName: member.name,
                  keywords: `${member.email} ${member.role}`,
                }));
              })()}
            />

            <Input
              label="ETA date"
              type="date"
              value={subEta}
              onChange={(e) => setSubEta(e.target.value)}
            />
          </div>

          <label className="inline-flex items-center gap-2.5 text-body-sm text-light-on-surface min-h-[2.75rem] cursor-pointer">
            <input
              type="checkbox"
              checked={subRequiresDoc}
              onChange={(e) => setSubRequiresDoc(e.target.checked)}
              className="w-4 h-4 accent-cyan-primary"
            />
            <span>Require uploaded document when assignee submits work</span>
          </label>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button variant="outline" onClick={() => setAssignModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSaving || !subTitle.trim() || !subAssigneeEmail || !subEta}
            >
              {isSaving ? 'Assigning...' : 'Assign substage'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
