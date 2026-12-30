import React, { useMemo, useState } from 'react';
import {
  ActivityLogEntry,
  DirectoryEmployee,
  Project,
  ProjectSubstage,
  RoleSession,
  SimulatedEmail,
} from '../types';
import {
  Dropdown,
  findDuplicateDropdownNames,
  type DropdownOption,
} from '../../shared/components/Dropdown';
import { getCaptain } from '../utils/workflow';
import { Avatar, EmptyState, ProgressBar, StatusChip } from './DesignPrimitives';

interface OverloadedRebalancePanelProps {
  employees: DirectoryEmployee[];
  visibleProjects: Project[];
  activeCountMap: Map<string, Project[]>;
  session: RoleSession;
  activityLog: ActivityLogEntry[];
  simulatedEmails: SimulatedEmail[];
  onBack: () => void;
  onConfirmReassign: (payload: {
    projectId: string;
    fromEmployee: DirectoryEmployee;
    toEmployee: DirectoryEmployee;
    reason: string;
    newCaptainEmail?: string;
  }) => void;
}

interface ReassignTarget {
  project: Project;
  fromEmployee: DirectoryEmployee;
}

interface PreviewDraft {
  project: Project;
  fromEmployee: DirectoryEmployee;
  toEmployee: DirectoryEmployee;
}

function getOpenSubstagesForEmployee(
  project: Project,
  employeeEmail: string,
): { stageId: string; substage: ProjectSubstage }[] {
  const emailLower = employeeEmail.trim().toLowerCase();
  const result: { stageId: string; substage: ProjectSubstage }[] = [];
  for (const [stageId, list] of Object.entries(project.substagesByStage)) {
    for (const sub of list) {
      if (
        sub.status !== 'Approved' &&
        sub.assignedToEmail?.trim().toLowerCase() === emailLower
      ) {
        result.push({ stageId, substage: sub });
      }
    }
  }
  return result;
}

export function OverloadedRebalancePanel({
  employees,
  visibleProjects,
  activeCountMap,
  session,
  activityLog,
  simulatedEmails,
  onBack,
  onConfirmReassign,
}: OverloadedRebalancePanelProps) {
  const [reassignTarget, setReassignTarget] = useState<ReassignTarget | null>(null);
  const [previewDraft, setPreviewDraft] = useState<PreviewDraft | null>(null);
  const [reason, setReason] = useState('');
  const [newCaptainEmail, setNewCaptainEmail] = useState('');
  const [draggingPayload, setDraggingPayload] = useState<{
    projectId: string;
    fromEmployeeId: string;
  } | null>(null);
  const [dragOverEmployeeId, setDragOverEmployeeId] = useState<string | null>(null);
  const [auditTab, setAuditTab] = useState<'log' | 'emails'>('log');

  const activeEmployees = useMemo(
    () => employees.filter((e) => !e.isArchived),
    [employees],
  );

  const overloadedList = useMemo(() => {
    return activeEmployees
      .map((emp) => {
        const list = activeCountMap.get(emp.email.trim().toLowerCase()) || [];
        return { employee: emp, activeProjects: list };
      })
      .filter((x) => x.activeProjects.length > 2)
      .sort(
        (a, b) =>
          b.activeProjects.length - a.activeProjects.length ||
          a.employee.name.localeCompare(b.employee.name),
      );
  }, [activeEmployees, activeCountMap]);

  const availableList = useMemo(() => {
    return activeEmployees
      .map((emp) => {
        const list = activeCountMap.get(emp.email.trim().toLowerCase()) || [];
        return { employee: emp, activeProjects: list };
      })
      .filter((x) => x.activeProjects.length <= 1)
      .sort(
        (a, b) =>
          a.activeProjects.length - b.activeProjects.length ||
          a.employee.name.localeCompare(b.employee.name),
      );
  }, [activeEmployees, activeCountMap]);

  const canUserReassignProject = (project: Project): boolean => {
    if (session.role === 'Member') return false;
    if (session.role === 'Admin') return true;
    const captain = getCaptain(project);
    return (
      session.role === 'Captain' &&
      Boolean(captain) &&
      captain!.email.trim().toLowerCase() === session.userEmail.trim().toLowerCase()
    );
  };

  const openReassignModal = (project: Project, fromEmployee: DirectoryEmployee) => {
    if (!canUserReassignProject(project)) return;
    setReassignTarget({ project, fromEmployee });
    setPreviewDraft(null);
    setReason('');
    setNewCaptainEmail('');
  };

  const selectReceiverForPreview = (
    project: Project,
    fromEmployee: DirectoryEmployee,
    toEmployee: DirectoryEmployee,
  ) => {
    setReassignTarget({ project, fromEmployee });
    setPreviewDraft({ project, fromEmployee, toEmployee });
    setReason('');
    setNewCaptainEmail('');
  };

  const closeModal = () => {
    setReassignTarget(null);
    setPreviewDraft(null);
    setReason('');
    setNewCaptainEmail('');
  };

  const sortedCandidates = useMemo(() => {
    if (!reassignTarget) return [];
    const { fromEmployee, project } = reassignTarget;
    const fromEmailLower = fromEmployee.email.trim().toLowerCase();

    return activeEmployees
      .filter((emp) => emp.email.trim().toLowerCase() !== fromEmailLower)
      .map((emp) => {
        const activeCount = (activeCountMap.get(emp.email.trim().toLowerCase()) || []).length;
        const alreadyOnProject = project.members.some(
          (m) => m.email.trim().toLowerCase() === emp.email.trim().toLowerCase(),
        );
        const sameTeam = emp.functionalTeam === fromEmployee.functionalTeam;
        return { emp, activeCount, alreadyOnProject, sameTeam };
      })
      .sort((a, b) => {
        if (a.sameTeam !== b.sameTeam) return a.sameTeam ? -1 : 1;
        if (a.activeCount !== b.activeCount) return a.activeCount - b.activeCount;
        if (a.alreadyOnProject !== b.alreadyOnProject) return a.alreadyOnProject ? 1 : -1;
        return a.emp.name.localeCompare(b.emp.name);
      });
  }, [reassignTarget, activeEmployees, activeCountMap]);

  const previewMeta = useMemo(() => {
    if (!previewDraft) return null;
    const { project, fromEmployee, toEmployee } = previewDraft;
    const fromEmailLower = fromEmployee.email.trim().toLowerCase();
    const toEmailLower = toEmployee.email.trim().toLowerCase();

    const fromOldCount = (activeCountMap.get(fromEmailLower) || []).length;
    const toOldCount = (activeCountMap.get(toEmailLower) || []).length;
    const isActiveProject = project.status === 'Active';
    const receiverAlreadyOnProject = project.members.some(
      (m) => m.email.trim().toLowerCase() === toEmailLower,
    );

    const fromNewCount = isActiveProject ? Math.max(0, fromOldCount - 1) : fromOldCount;
    const toNewCount =
      isActiveProject && !receiverAlreadyOnProject ? toOldCount + 1 : toOldCount;

    const fromMember = project.members.find(
      (m) => m.email.trim().toLowerCase() === fromEmailLower,
    );
    const fromIsCaptain = Boolean(fromMember?.isCaptain);

    const openSubstages = getOpenSubstagesForEmployee(project, fromEmployee.email);
    const exceedsCapacity = toNewCount > 2;
    const crossTeam = toEmployee.functionalTeam !== fromEmployee.functionalTeam;

    const replacementCaptainOptions: { name: string; email: string; team: string }[] = [];
    if (fromIsCaptain) {
      replacementCaptainOptions.push({
        name: toEmployee.name,
        email: toEmployee.email,
        team: toEmployee.functionalTeam,
      });
      for (const member of project.members) {
        const emailLower = member.email.trim().toLowerCase();
        if (emailLower !== fromEmailLower && emailLower !== toEmailLower) {
          replacementCaptainOptions.push({
            name: member.name,
            email: member.email,
            team: member.functionalTeam,
          });
        }
      }
    }

    return {
      fromOldCount,
      fromNewCount,
      toOldCount,
      toNewCount,
      receiverAlreadyOnProject,
      fromIsCaptain,
      openSubstages,
      exceedsCapacity,
      crossTeam,
      replacementCaptainOptions,
    };
  }, [previewDraft, activeCountMap]);

  const handleDragStart = (
    e: React.DragEvent<HTMLDivElement>,
    project: Project,
    fromEmployee: DirectoryEmployee,
  ) => {
    if (!canUserReassignProject(project)) {
      e.preventDefault();
      return;
    }
    setDraggingPayload({ projectId: project.id, fromEmployeeId: fromEmployee.id });
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData(
      'text/plain',
      JSON.stringify({ projectId: project.id, fromEmployeeId: fromEmployee.id }),
    );
  };

  const handleDragEnd = () => {
    setDraggingPayload(null);
    setDragOverEmployeeId(null);
  };

  const handleDropOnEmployee = (
    e: React.DragEvent<HTMLDivElement>,
    toEmployee: DirectoryEmployee,
  ) => {
    e.preventDefault();
    setDragOverEmployeeId(null);

    let payload = draggingPayload;
    if (!payload) {
      try {
        const raw = e.dataTransfer.getData('text/plain');
        if (raw) payload = JSON.parse(raw);
      } catch {
        payload = null;
      }
    }
    setDraggingPayload(null);

    if (!payload) return;
    const project = visibleProjects.find((p) => p.id === payload!.projectId);
    const fromEmployee = activeEmployees.find((emp) => emp.id === payload!.fromEmployeeId);
    if (!project || !fromEmployee) return;
    if (fromEmployee.id === toEmployee.id) return;
    if (!canUserReassignProject(project)) return;

    selectReceiverForPreview(project, fromEmployee, toEmployee);
  };

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!previewDraft || !previewMeta) return;
    if (!reason.trim()) return;
    if (previewMeta.fromIsCaptain && !newCaptainEmail) return;

    onConfirmReassign({
      projectId: previewDraft.project.id,
      fromEmployee: previewDraft.fromEmployee,
      toEmployee: previewDraft.toEmployee,
      reason: reason.trim(),
      newCaptainEmail: previewMeta.fromIsCaptain ? newCaptainEmail : undefined,
    });
    closeModal();
  };

  return (
    <section
      aria-label="Workload rebalance for overloaded staff"
      className="pm-card border-risk-border p-3.5 lg:p-4 flex flex-col gap-3 lg:flex-1 lg:min-h-0"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-line shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[17px]">arrow_back</span>
            <span>Back</span>
          </button>
          <div className="min-w-0">
            <h2 className="font-headline text-[clamp(15px,1.1vw,16px)] leading-tight text-ink truncate tabular-nums">
              Overloaded (&gt;2 Active Projects) · {overloadedList.length}{' '}
              {overloadedList.length === 1 ? 'person' : 'people'}
            </h2>
            <p className="font-body text-[12px] text-ink-muted">
              {session.role === 'Member'
                ? 'Viewing team capacity balance. Only Admin or Project Captains can reassign work.'
                : session.role === 'Captain'
                  ? 'Reassign or drag a project you captain onto an available person on the right.'
                  : 'Use Reassign or drag any project card on desktop onto an available person on the right.'}
            </p>
          </div>
        </div>

        <StatusChip tone="hold" icon="balance" label="Guideline: max 2 active projects" />
      </div>

      {/* Main Split Layout */}
      <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto no-scrollbar space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {/* LEFT COLUMN: Overloaded (>2 active) */}
          <div className="space-y-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-headline text-title-md text-breached-ink">Overloaded People</h3>
              <span className="font-label text-label-sm text-ink-muted tabular-nums">
                {overloadedList.length} above limit
              </span>
            </div>

            {overloadedList.length === 0 ? (
              <EmptyState
                icon="check_circle"
                title="No one is overloaded"
                description="Every team member is currently within the 2-active-project limit."
                compact
              />
            ) : (
              <div className="space-y-3">
                {overloadedList.map(({ employee, activeProjects }) => {
                  const count = activeProjects.length;
                  return (
                    <div
                      key={employee.id}
                      className="rounded-xl border border-risk-border bg-risk-bg/35 p-4 space-y-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar name={employee.name} size="sm" accent="risk" />
                            <div className="min-w-0">
                              <p className="font-headline text-label-lg text-ink truncate">
                                {employee.name}
                              </p>
                              <p className="font-body text-[12px] text-ink-muted truncate">
                                {employee.functionalTeam} · {employee.role}
                              </p>
                            </div>
                          </div>
                          <StatusChip
                            tone="breached"
                            icon="warning"
                            label={`${count} of 2 projects`}
                          />
                        </div>

                        <ProgressBar
                          value={count}
                          max={2}
                          tone="breached"
                          height="md"
                          ariaLabel={`${employee.name} capacity: ${count} of 2 projects`}
                        />
                      </div>

                      <div className="space-y-2 pt-1">
                        {activeProjects.map((project) => {
                          const captain = getCaptain(project);
                          const isOverloadedPersonCaptain =
                            captain?.email.trim().toLowerCase() ===
                            employee.email.trim().toLowerCase();
                          const openCount = getOpenSubstagesForEmployee(
                            project,
                            employee.email,
                          ).length;
                          const canReassign = canUserReassignProject(project);
                          const isDraggingThis =
                            draggingPayload?.projectId === project.id &&
                            draggingPayload?.fromEmployeeId === employee.id;

                          return (
                            <div
                              key={project.id}
                              draggable={canReassign}
                              onDragStart={(e) => handleDragStart(e, project, employee)}
                              onDragEnd={handleDragEnd}
                              className={`pm-card p-3 flex items-center justify-between gap-3 ${
                                isDraggingThis
                                  ? 'border-brand opacity-70'
                                  : canReassign
                                    ? 'hover:border-brand/60 lg:cursor-grab'
                                    : ''
                              }`}
                            >
                              <div className="flex items-start gap-2 min-w-0">
                                {canReassign && (
                                  <span
                                    className="hidden lg:inline-flex material-symbols-outlined text-[18px] text-ink-muted mt-0.5 shrink-0"
                                    aria-hidden="true"
                                    title="Drag onto an available person"
                                  >
                                    drag_indicator
                                  </span>
                                )}
                                <div className="min-w-0 space-y-0.5">
                                  <p className="font-label text-label-md font-semibold text-ink truncate">
                                    {project.name}
                                  </p>
                                  <p className="font-body text-[12px] text-ink-muted tabular-nums">
                                    Stage: {project.currentStage} · {openCount} open{' '}
                                    {openCount === 1 ? 'substage' : 'substages'}
                                    {isOverloadedPersonCaptain ? ' · Captain' : ''}
                                  </p>
                                </div>
                              </div>

                              {canReassign && (
                                <button
                                  type="button"
                                  onClick={() => openReassignModal(project, employee)}
                                  className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                                >
                                  <span className="material-symbols-outlined text-[16px]">
                                    swap_horiz
                                  </span>
                                  <span>Reassign</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Available People */}
          <div className="space-y-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-headline text-title-md text-ink">Available People</h3>
              <span className="font-label text-label-sm text-ink-muted tabular-nums">
                {availableList.length} with open capacity
              </span>
            </div>

            {availableList.length === 0 ? (
              <EmptyState
                icon="group_off"
                title="No spare capacity"
                description="No team members currently have fewer than 2 active projects."
                compact
              />
            ) : (
              <div className="space-y-2.5">
                {availableList.map(({ employee, activeProjects }) => {
                  const count = activeProjects.length;
                  const isDropTarget = dragOverEmployeeId === employee.id;
                  const isDraggingActive = draggingPayload !== null;

                  return (
                    <div
                      key={employee.id}
                      onDragOver={(e) => {
                        if (!isDraggingActive) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverEmployeeId !== employee.id) {
                          setDragOverEmployeeId(employee.id);
                        }
                      }}
                      onDragLeave={() => {
                        if (dragOverEmployeeId === employee.id) {
                          setDragOverEmployeeId(null);
                        }
                      }}
                      onDrop={(e) => handleDropOnEmployee(e, employee)}
                      className={`rounded-xl border p-3.5 space-y-2 transition-all ${
                        isDropTarget
                          ? 'border-brand bg-brand-tint/45 ring-2 ring-brand/40'
                          : isDraggingActive
                            ? 'border-dashed border-brand/60 bg-surface-subtle/50'
                            : 'border-line bg-surface'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar name={employee.name} size="sm" accent="neutral" />
                          <div className="min-w-0">
                            <p className="font-label text-label-md font-semibold text-ink truncate">
                              {employee.name}
                            </p>
                            <p className="font-body text-[12px] text-ink-muted truncate">
                              {employee.functionalTeam} · {employee.role}
                            </p>
                          </div>
                        </div>
                        <StatusChip
                          tone={count === 0 ? 'done' : 'track'}
                          label={`${count} of 2 projects`}
                        />
                      </div>

                      <ProgressBar
                        value={count}
                        max={2}
                        tone={count === 0 ? 'done' : 'track'}
                        height="md"
                        ariaLabel={`${employee.name} capacity: ${count} of 2 projects`}
                      />

                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <p className="font-body text-ink-muted truncate">
                          {count === 0
                            ? 'Unassigned · Free capacity'
                            : `Active: ${activeProjects.map((p) => p.name).join(' · ')}`}
                        </p>
                        {isDropTarget && (
                          <span className="font-label text-brand-ink font-semibold whitespace-nowrap shrink-0">
                            Drop to preview
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Activity Log & Simulated Email Notifications */}
        {(activityLog.length > 0 || simulatedEmails.length > 0) && (
          <div className="pt-4 border-t border-line space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="flex items-center gap-1.5"
                role="tablist"
                aria-label="Reassignment audit trail"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={auditTab === 'log'}
                  onClick={() => setAuditTab('log')}
                  className={`px-3 py-1.5 rounded-lg border font-label text-label-sm transition-colors whitespace-nowrap ${
                    auditTab === 'log'
                      ? 'bg-nav-active-bg text-nav-active-ink border-brand/45 font-semibold'
                      : 'bg-surface border-line text-ink-muted hover:text-ink'
                  }`}
                >
                  Activity Log ({activityLog.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={auditTab === 'emails'}
                  onClick={() => setAuditTab('emails')}
                  className={`px-3 py-1.5 rounded-lg border font-label text-label-sm transition-colors whitespace-nowrap ${
                    auditTab === 'emails'
                      ? 'bg-nav-active-bg text-nav-active-ink border-brand/45 font-semibold'
                      : 'bg-surface border-line text-ink-muted hover:text-ink'
                  }`}
                >
                  Simulated Emails ({simulatedEmails.length})
                </button>
              </div>
            </div>

            {auditTab === 'log' && (
              <div className="divide-y divide-line border border-line rounded-xl bg-surface-subtle/40 max-h-60 overflow-y-auto no-scrollbar">
                {activityLog.map((entry) => (
                  <div key={entry.id} className="p-3 space-y-0.5 text-[12px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-label text-label-sm font-semibold text-ink">
                        {entry.action}: {entry.projectName}
                      </span>
                      <span className="text-ink-muted tabular-nums">
                        {entry.timestamp} · {entry.actorName} ({entry.actorRole})
                      </span>
                    </div>
                    <p className="font-body text-ink-muted">
                      {entry.fromName} → {entry.toName}
                      {entry.newCaptainName ? ` · New Captain: ${entry.newCaptainName}` : ''}
                      {entry.movedSubstages.length > 0
                        ? ` · Substages moved: ${entry.movedSubstages.join(', ')}`
                        : ''}
                    </p>
                    <p className="font-body text-ink">Reason: {entry.reason}</p>
                  </div>
                ))}
              </div>
            )}

            {auditTab === 'emails' && (
              <div className="divide-y divide-line border border-line rounded-xl bg-surface-subtle/40 max-h-64 overflow-y-auto no-scrollbar">
                {simulatedEmails.map((mail) => (
                  <div key={mail.id} className="p-3 space-y-1 text-[12px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-label text-label-sm font-semibold text-ink">
                        To: {mail.toName} ({mail.toEmail}) · {mail.recipientRole}
                      </span>
                      <span className="text-ink-muted tabular-nums">{mail.timestamp}</span>
                    </div>
                    <p className="font-label text-[12px] text-brand-ink">{mail.subject}</p>
                    <p className="font-body text-ink-muted">{mail.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* REASSIGN PANEL / PREVIEW MODAL */}
      {reassignTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reassignModalTitle"
          className="fixed inset-0 z-50 bg-backdrop backdrop-blur-sm flex items-center justify-center p-4"
          onClick={closeModal}
        >
          <div
            className="pm-modal-surface rounded-xl w-full max-w-xl p-5 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 id="reassignModalTitle" className="font-headline text-headline-md text-ink">
                  {previewDraft ? 'Confirm Work Reassignment' : 'Select Suitable Person'}
                </h3>
                <p className="font-body text-body-sm text-ink-muted mt-0.5 truncate">
                  {reassignTarget.project.name} · From {reassignTarget.fromEmployee.name} (
                  {reassignTarget.fromEmployee.functionalTeam})
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close reassignment panel"
                className="p-1.5 rounded-lg text-ink-muted hover:bg-surface-subtle shrink-0"
              >
                <span className="material-symbols-outlined text-headline-md">close</span>
              </button>
            </div>

            {!previewDraft ? (
              <div className="space-y-3">
                <p className="font-body text-[12px] text-ink-muted">
                  Ordered by same functional team ({reassignTarget.fromEmployee.functionalTeam})
                  first, then fewest active projects.
                </p>

                <div className="divide-y divide-line border border-line rounded-xl max-h-[55dvh] overflow-y-auto">
                  {sortedCandidates.map(({ emp, activeCount, alreadyOnProject, sameTeam }) => {
                    const projectedCount =
                      reassignTarget.project.status === 'Active' && !alreadyOnProject
                        ? activeCount + 1
                        : activeCount;
                    return (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() =>
                          selectReceiverForPreview(
                            reassignTarget.project,
                            reassignTarget.fromEmployee,
                            emp,
                          )
                        }
                        className="w-full text-left p-3.5 hover:bg-surface-subtle transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-label text-label-md font-semibold text-ink">
                              {emp.name}
                            </span>
                            <span className="font-body text-[12px] text-ink-muted">
                              · {emp.functionalTeam} · {emp.role}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[12px] font-body">
                            <StatusChip
                              tone={sameTeam ? 'brand' : 'risk'}
                              label={sameTeam ? 'Same team' : 'Other team'}
                            />
                            <span
                              className={`tabular-nums ${
                                projectedCount > 2
                                  ? 'text-breached-ink font-semibold'
                                  : 'text-ink-muted'
                              }`}
                            >
                              {activeCount} of 2 projects
                              {projectedCount > 2 ? ` (would become ${projectedCount} of 2)` : ''}
                            </span>
                            {alreadyOnProject && (
                              <span className="text-ink-muted">· Already on project</span>
                            )}
                          </div>
                        </div>

                        <span className="inline-flex items-center gap-1 font-label text-label-sm text-brand-ink font-semibold whitespace-nowrap shrink-0">
                          <span>Preview</span>
                          <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              previewMeta && (
                <form onSubmit={handleConfirm} className="space-y-4">
                  <div className="rounded-xl border border-line bg-surface-subtle/50 p-3.5 space-y-2.5 text-body-sm">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <p className="font-label text-[11px] text-ink-muted">From</p>
                        <p className="font-label text-label-md font-semibold text-ink">
                          {previewDraft.fromEmployee.name}
                        </p>
                        <p className="text-[12px] text-ink-muted">
                          {previewDraft.fromEmployee.functionalTeam} · Count:{' '}
                          <span className="tabular-nums font-semibold text-ink">
                            {previewMeta.fromOldCount} → {previewMeta.fromNewCount} of 2 projects
                          </span>
                        </p>
                      </div>

                      <div>
                        <p className="font-label text-[11px] text-ink-muted">To</p>
                        <p className="font-label text-label-md font-semibold text-ink">
                          {previewDraft.toEmployee.name}
                        </p>
                        <p className="text-[12px] text-ink-muted">
                          {previewDraft.toEmployee.functionalTeam} · Count:{' '}
                          <span
                            className={`tabular-nums font-semibold ${
                              previewMeta.toNewCount > 2 ? 'text-breached-ink' : 'text-ink'
                            }`}
                          >
                            {previewMeta.toOldCount} → {previewMeta.toNewCount} of 2 projects
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-line">
                      <p className="font-label text-[11px] text-ink-muted">Project</p>
                      <p className="font-label text-label-md font-semibold text-ink">
                        {previewDraft.project.name}{' '}
                        <span className="font-body text-[12px] text-ink-muted">
                          ({previewDraft.project.currentStage})
                        </span>
                      </p>
                    </div>

                    <div className="pt-2 border-t border-line">
                      <p className="font-label text-[11px] text-ink-muted">
                        Open substages that will move ({previewMeta.openSubstages.length})
                      </p>
                      {previewMeta.openSubstages.length === 0 ? (
                        <p className="text-[12px] text-ink-muted mt-0.5">
                          No open substages directly assigned; project membership transfers to{' '}
                          {previewDraft.toEmployee.name}.
                        </p>
                      ) : (
                        <ul className="mt-1 space-y-1">
                          {previewMeta.openSubstages.map(({ stageId, substage }) => (
                            <li
                              key={`${stageId}-${substage.id}`}
                              className="text-[12px] text-ink flex items-center justify-between gap-2"
                            >
                              <span>
                                {stageId}: <strong>{substage.title}</strong>
                              </span>
                              <span className="text-ink-muted">{substage.status}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {previewMeta.exceedsCapacity && (
                    <div
                      role="alert"
                      className="rounded-xl border border-breached-border bg-breached-bg px-3.5 py-2.5 flex items-start gap-2 text-body-sm text-breached-ink"
                    >
                      <span className="material-symbols-outlined text-[18px] mt-0.5 shrink-0">
                        warning
                      </span>
                      <span>
                        <strong>Capacity Warning:</strong> {previewDraft.toEmployee.name} will reach{' '}
                        <span className="tabular-nums font-semibold">
                          {previewMeta.toNewCount} of 2 active projects
                        </span>
                        , exceeding the 2-project limit.
                      </span>
                    </div>
                  )}

                  {previewMeta.crossTeam && (
                    <div
                      role="alert"
                      className="rounded-xl border border-risk-border bg-risk-bg px-3.5 py-2.5 flex items-start gap-2 text-body-sm text-risk-ink"
                    >
                      <span className="material-symbols-outlined text-[18px] mt-0.5 shrink-0">
                        swap_horiz
                      </span>
                      <span>
                        <strong>Cross-Team Warning:</strong> {previewDraft.toEmployee.name} belongs
                        to <strong>{previewDraft.toEmployee.functionalTeam}</strong>, while{' '}
                        {previewDraft.fromEmployee.name} is in{' '}
                        <strong>{previewDraft.fromEmployee.functionalTeam}</strong>.
                      </span>
                    </div>
                  )}

                  {previewMeta.fromIsCaptain && (
                    <div className="rounded-xl border border-brand/40 bg-brand-tint/40 p-3.5 space-y-2">
                      <p className="font-label text-label-sm text-ink">
                        {previewDraft.fromEmployee.name} is Project Captain. Captaincy cannot be
                        removed without choosing a new captain.
                      </p>
                      <label htmlFor="newCaptainSelect" className="block font-label text-label-sm text-ink">
                        New Project Captain *
                      </label>
                      <Dropdown
                        id="newCaptainSelect"
                        size="sm"
                        required
                        searchable
                        searchPlaceholder="Search replacement captain..."
                        value={newCaptainEmail}
                        onChange={setNewCaptainEmail}
                        mobileSheetTitle="New Project Captain"
                        options={(() => {
                          const dupNames = findDuplicateDropdownNames(
                            previewMeta.replacementCaptainOptions.map((o) => o.name),
                          );
                          const opts: DropdownOption[] = [
                            {
                              value: '',
                              label: 'Choose a new captain...',
                              avatarName: '?',
                              avatarMuted: true,
                              isPlaceholder: true,
                            },
                          ];
                          for (const opt of previewMeta.replacementCaptainOptions) {
                            opts.push({
                              value: opt.email,
                              label: opt.name,
                              secondaryText: opt.team,
                              tertiaryText: dupNames.has(opt.name.trim().toLowerCase())
                                ? opt.email
                                : undefined,
                              avatarName: opt.name,
                              keywords: `${opt.email} ${opt.team}`,
                            });
                          }
                          return opts;
                        })()}
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="reassignReasonInput"
                      className="block font-label text-label-md text-ink mb-1.5"
                    >
                      Reason for reassignment *
                    </label>
                    <textarea
                      id="reassignReasonInput"
                      required
                      rows={3}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Explain why this project work is being moved (recorded in activity log and notification emails)..."
                      className="w-full px-3.5 py-2 rounded-lg border border-line bg-surface text-body-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setPreviewDraft(null)}
                      className="px-3.5 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm"
                    >
                      Choose Different Person
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={closeModal}
                        className="px-3.5 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={
                          !reason.trim() || (previewMeta.fromIsCaptain && !newCaptainEmail)
                        }
                        className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-45 text-brand-on font-label text-label-md font-semibold transition-colors"
                      >
                        Confirm Reassignment
                      </button>
                    </div>
                  </div>
                </form>
              )
            )}
          </div>
        </div>
      )}
    </section>
  );
}
