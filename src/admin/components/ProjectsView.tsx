import { PageHeader } from './PageHeader';
import { useEffect, useRef, useState } from 'react';
import { STAGES } from '../data/seedData';
import {
  Project,
  ProjectDocument,
  ProjectMember,
  ProjectStatus,
  RoleSession,
  StageDefinition,
  StageId,
  SubstageStatus,
} from '../types';
import {
  areAllSubstagesApproved,
  getCaptain,
  getCurrentStageSubstages,
  getProjectSlaMetrics,
  isCaptainOwnWork,
} from '../utils/workflow';
import { EmptyState } from './DesignPrimitives';
import { FAB } from './FAB';
import { KpiCardType, KpiDetailCard } from './KpiDetailCard';
import { ProjectCard, ProjectCardSkeleton } from './ProjectCard';
import { ProjectInspector } from './ProjectInspector';
import { StageChips } from './StageChips';
import { StatCard } from './StatCard';

interface ProjectsViewProps {
  projects: Project[];
  stages?: StageDefinition[];
  documents: ProjectDocument[];
  session: RoleSession;
  resetSignal?: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  statusFilter: 'all' | StageId;
  onStatusFilterChange: (stage: 'all' | StageId) => void;
  selectedProjectId: string | null;
  onSelectProject: (projectId: string | null) => void;
  onCloseInspector?: () => void;
  activeKpiCard: KpiCardType | null;
  onToggleKpiCard: (card: KpiCardType | null) => void;
  onOpenProjectFromKpiCard?: (projectId: string, card: KpiCardType) => void;
  onToggleProjectLike?: (projectId: string) => void;
  onOpenCreateProject: () => void;
  onOpenEditProject: (projectId: string) => void;
  onOpenAddStage: () => void;
  onOpenEditStages: () => void;
  onOpenAddMember: (projectId?: string) => void;
  onMakeCaptain: (projectId: string, memberId: string) => void;
  onRemoveMember: (projectId: string, member: ProjectMember) => void;
  onArchiveProject: (project: Project) => void;
  onRestoreArchivedProject: (projectId: string) => void;
  onSetProjectStatus: (
    projectId: string,
    nextStatus: ProjectStatus,
    details?: { reason?: string; resumeDate?: string },
  ) => void;
  onTransitionSubstage: (
    projectId: string,
    stageId: StageId,
    substageId: string,
    nextStatus: SubstageStatus,
    comment?: string,
  ) => void;
  onAssignSubstageMember: (
    projectId: string,
    stageId: StageId,
    substageId: string,
    member: ProjectMember | null,
  ) => void;
  onApproveStageGate: (projectId: string) => void;
  onAdvanceApprovedStage: (projectId: string) => void;
  onAdminOverrideStage: (projectId: string, targetStage: StageId, reason: string) => void;
  onOpenDocumentsTab: () => void;
  isLoading?: boolean;
}

export function ProjectsView({
  projects,
  stages = STAGES,
  documents,
  session,
  resetSignal = 0,
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  selectedProjectId,
  onSelectProject,
  onCloseInspector,
  activeKpiCard,
  onToggleKpiCard,
  onOpenProjectFromKpiCard,
  onToggleProjectLike,
  onOpenCreateProject,
  onOpenEditProject,
  onOpenAddStage,
  onOpenEditStages,
  onOpenAddMember,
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
  isLoading = false,
}: ProjectsViewProps) {
  const [showArchived, setShowArchived] = useState(false);

  const kpiCardRef = useRef<HTMLDivElement>(null);
  const projectsWorkspaceRef = useRef<HTMLElement>(null);
  const stagesHeadingRef = useRef<HTMLHeadingElement>(null);
  const shouldScrollToStagesRef = useRef(false);
  const prevSelectedProjectIdRef = useRef<string | null>(selectedProjectId);

  useEffect(() => {
    if (!resetSignal) return;
    setShowArchived(false);
  }, [resetSignal]);

  useEffect(() => {
    if (!activeKpiCard) return;
    const frame = window.requestAnimationFrame(() => {
      kpiCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeKpiCard]);

  useEffect(() => {
    const justClosedInspector = prevSelectedProjectIdRef.current !== null && selectedProjectId === null;
    prevSelectedProjectIdRef.current = selectedProjectId;
    if (justClosedInspector) return;
    if ((statusFilter === 'all' && !selectedProjectId) || activeKpiCard) return;
    const frame = window.requestAnimationFrame(() => {
      projectsWorkspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [statusFilter, selectedProjectId, activeKpiCard]);

  useEffect(() => {
    if (activeKpiCard || !shouldScrollToStagesRef.current) return;
    shouldScrollToStagesRef.current = false;
    const frame = window.requestAnimationFrame(() => {
      stagesHeadingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeKpiCard]);

  const visiblePool = projects.filter((p) => (showArchived ? Boolean(p.isArchived) : !p.isArchived));
  const archivedCount = projects.filter((p) => Boolean(p.isArchived)).length;

  const q = searchQuery.trim().toLowerCase();
  const filteredProjects = visiblePool.filter((project) => {
    const matchesStage = statusFilter === 'all' || project.currentStage === statusFilter;
    const captain = getCaptain(project);
    const matchesQuery =
      !q ||
      project.name.toLowerCase().includes(q) ||
      project.description.toLowerCase().includes(q) ||
      project.currentStage.toLowerCase().includes(q) ||
      project.status.toLowerCase().includes(q) ||
      (captain?.name.toLowerCase().includes(q) ?? false) ||
      project.members.some((m) => m.name.toLowerCase().includes(q));
    return matchesStage && matchesQuery;
  });

  const nonArchived = projects.filter((p) => !p.isArchived);
  const lateOrRiskCount = nonArchived.filter((p) => {
    const sla = getProjectSlaMetrics(p, stages);
    return sla.isLate || sla.health === 'At Risk';
  }).length;
  const awaitingApprovalCount = nonArchived.filter((p) => {
    const subs = getCurrentStageSubstages(p);
    const awaitingGate =
      p.status === 'Active' && areAllSubstagesApproved(p) && p.gateStatus === 'Pending';
    const captainPending = subs.some(
      (s) => s.status === 'Captain Review' && isCaptainOwnWork(s, p),
    );
    return awaitingGate || captainPending;
  }).length;

  const selectedProject = selectedProjectId
    ? projects.find((p) => p.id === selectedProjectId) || null
    : null;
  const hasSelection = Boolean(selectedProject);

  return (
    <div className="space-y-3 lg:space-y-4 min-w-0">
      {/* Mobile Header */}
      <PageHeader
        icon="rocket_launch"
        title="Projects"
        subtitle={<>Each project owns a Captain, cross-team members, working-day stage SLA, substage reviews, and gated progression.</>}
      >
          <div className="relative hidden lg:block">
            <span className="material-symbols-outlined text-body-lg text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search projects or captains..."
              aria-label="Search projects or captains"
              className="pl-9 pr-4 py-2 w-full sm:w-64 rounded-lg bg-surface border border-line text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={onOpenCreateProject}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-lg font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-body-lg">add</span>
            <span>Create Project</span>
          </button>
      </PageHeader>

      {/* Mobile Sticky Search */}
      <div className="lg:hidden sticky top-[calc(3.75rem+env(safe-area-inset-top))] z-20 bg-canvas/95 backdrop-blur-sm py-2 -mx-4 px-4 sm:-mx-6 sm:px-6 border-b border-line">
        <div className="relative min-w-0">
          <span className="material-symbols-outlined text-[20px] text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
            search
          </span>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search projects, captains, stages..."
            aria-label="Search projects"
            className="w-full h-11 pl-10 pr-10 rounded-lg bg-surface border border-line text-[15px] text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
          />
        </div>
      </div>

      

      {/* Interactive KPI Summary Strip */}
      <section
        aria-label="Project tracker metrics"
        className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar gap-2.5 min-[360px]:grid min-[360px]:grid-cols-3 lg:grid lg:grid-cols-3 lg:gap-4 lg:overflow-visible min-w-0"
      >
        <StatCard
          label="Tracked Projects"
          shortLabel="Projects"
          value={nonArchived.length}
          helperText="Click to browse all"
          isActive={activeKpiCard === 'active'}
          icon="rocket_launch"
          iconBoxClassName="bg-brand-tint border border-brand/30 text-brand-tint-ink"
          onClick={() => onToggleKpiCard(activeKpiCard === 'active' ? null : 'active')}
        />
        <StatCard
          label="Late & At-Risk SLA"
          shortLabel="Late / Risk"
          value={lateOrRiskCount}
          helperText="Click to inspect SLAs"
          isActive={activeKpiCard === 'late'}
          icon="schedule"
          iconBoxClassName="bg-breached-bg border border-breached-border text-breached-ink"
          onClick={() => onToggleKpiCard(activeKpiCard === 'late' ? null : 'late')}
        />
        <StatCard
          label="Awaiting Gate / Admin"
          shortLabel="Approvals"
          value={awaitingApprovalCount}
          helperText="Click to review queue"
          isActive={activeKpiCard === 'awaiting'}
          icon="verified_user"
          iconBoxClassName="bg-track-bg border border-track-border text-track-ink"
          onClick={() => onToggleKpiCard(activeKpiCard === 'awaiting' ? null : 'awaiting')}
        />
      </section>

      {/* Expandable KPI Tracker */}
      {activeKpiCard && !hasSelection && (
        <div ref={kpiCardRef} className="scroll-mt-20 lg:scroll-mt-6">
          <KpiDetailCard
            key={activeKpiCard}
            activeCard={activeKpiCard}
            projects={projects}
            stages={stages}
            onClose={() => onToggleKpiCard(null)}
            onBackToStages={() => {
              shouldScrollToStagesRef.current = true;
              onToggleKpiCard(null);
            }}
            onCreateProject={onOpenCreateProject}
            onViewProject={(projectId) => {
              if (onOpenProjectFromKpiCard) {
                onOpenProjectFromKpiCard(projectId, activeKpiCard);
              } else {
                onSelectProject(projectId);
                onToggleKpiCard(null);
              }
            }}
            onEditProject={onOpenEditProject}
            onArchiveProject={onArchiveProject}
          />
        </div>
      )}

      {!activeKpiCard && !hasSelection && (
        <>
          <StageChips
            projects={visiblePool}
            stages={stages}
            statusFilter={statusFilter}
            resultCount={filteredProjects.length}
            onSelectStage={(nextStage) => {
              onStatusFilterChange(nextStage);
              onSelectProject(null);
            }}
            onOpenAddStage={onOpenAddStage}
            onOpenEditStages={onOpenEditStages}
          />

          {/* Desktop 8-Card Lifecycle Stages Grid */}
          <section aria-label="Project lifecycle stages" className="hidden lg:block space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                ref={stagesHeadingRef}
                tabIndex={-1}
                className="font-headline text-title-md text-ink scroll-mt-6 focus:outline-none"
              >
                Project Stages (SLA · Default Owner · Gate)
              </h2>
              <div className="flex items-center gap-3">
                {archivedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowArchived((prev) => !prev);
                      onSelectProject(null);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-label text-label-sm transition-colors ${
                      showArchived
                        ? 'bg-nav-active-bg text-nav-active-ink border-brand/45 font-semibold'
                        : 'border-line bg-surface text-ink-muted hover:text-ink'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px]">inventory_2</span>
                    <span>{showArchived ? 'Viewing Archived' : `Archived (${archivedCount})`}</span>
                  </button>
                )}

                {statusFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => {
                      onStatusFilterChange('all');
                      onSelectProject(null);
                    }}
                    className="font-label text-label-sm text-brand-ink font-semibold hover:underline"
                  >
                    Show all stages
                  </button>
                )}
                <span className="font-label text-label-sm text-ink-muted tabular-nums">
                  {filteredProjects.length} {filteredProjects.length === 1 ? 'project' : 'projects'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3" role="tablist">
              {stages.map((stage, idx) => {
                const isSelected = statusFilter === stage.id;
                const count = visiblePool.filter((p) => p.currentStage === stage.id).length;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => {
                      onStatusFilterChange(isSelected ? 'all' : stage.id);
                      onSelectProject(null);
                    }}
                    className={`pm-card pm-card-interactive text-left p-3.5 flex flex-col justify-between gap-2 ${
                      isSelected ? 'bg-nav-active-bg border-brand ring-2 ring-brand/30' : ''
                    }`}
                  >
                    <div className="space-y-1.5 w-full">
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`font-label text-label-lg font-semibold ${
                            isSelected ? 'text-nav-active-ink' : 'text-ink'
                          }`}
                        >
                          {idx + 1}. {stage.id}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md font-label text-label-sm font-semibold tabular-nums shrink-0 ${
                            isSelected
                              ? 'bg-brand text-brand-on'
                              : 'bg-surface-subtle text-ink-muted'
                          }`}
                        >
                          {count}
                        </span>
                      </div>
                      <p className="font-body text-[12px] leading-[17px] text-ink-muted">
                        {stage.description}
                      </p>
                    </div>

                    <p className="font-label text-[11px] tabular-nums pt-1.5 border-t border-line w-full text-ink-muted">
                      {stage.slaWorkingDays}d SLA · {stage.defaultOwner} · Gate: {stage.gate}
                    </p>
                  </button>
                );
              })}
            </div>

            {session.role === 'Admin' && (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={onOpenEditStages}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-brand/40 bg-surface hover:bg-brand-tint text-brand-ink font-label text-label-md font-semibold transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">edit</span>
                  <span>Edit Project Stages (Drag &amp; Drop)</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenAddStage}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-dashed border-brand/60 bg-surface hover:bg-brand-tint text-brand-ink font-label text-label-md font-semibold transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">add</span>
                  <span>Add Project Stage</span>
                </button>
              </div>
            )}
          </section>

          {/* Loading Skeleton */}
          {isLoading && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <ProjectCardSkeleton />
              <ProjectCardSkeleton />
              <ProjectCardSkeleton />
            </div>
          )}

          {/* Project Cards Grid */}
          {!isLoading && (
            <section
              ref={projectsWorkspaceRef}
              className="scroll-mt-24 lg:scroll-mt-6 grid grid-cols-1 gap-4 items-start"
            >
              <div className="min-w-0">
                {filteredProjects.length === 0 ? (
                  <EmptyState
                    icon="folder_open"
                    title="No projects match this filter"
                    description="Clear the stage or search filter, or create a new project."
                    actionLabel={
                      statusFilter !== 'all' || searchQuery.trim() !== ''
                        ? 'Reset Filters'
                        : 'Create Project'
                    }
                    onAction={() => {
                      if (statusFilter !== 'all' || searchQuery.trim() !== '') {
                        onStatusFilterChange('all');
                        onSearchChange('');
                      } else {
                        onOpenCreateProject();
                      }
                    }}
                  />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {filteredProjects.map((project) => (
                      <ProjectCard
                        key={project.id}
                        project={project}
                        stages={stages}
                        isSelected={project.id === selectedProjectId}
                        currentUserEmail={session.userEmail}
                        onSelect={() => onSelectProject(project.id)}
                        onEdit={() => onOpenEditProject(project.id)}
                        onToggleLike={
                          onToggleProjectLike
                            ? () => onToggleProjectLike(project.id)
                            : undefined
                        }
                      />
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </>
      )}

      {selectedProject && (
        <section ref={projectsWorkspaceRef} className="w-full min-w-0">
          <ProjectInspector
            project={selectedProject}
            allProjects={projects}
            stages={stages}
            documents={documents}
            session={session}
            onClose={() => (onCloseInspector ? onCloseInspector() : onSelectProject(null))}
            onEditProject={() => onOpenEditProject(selectedProject.id)}
            onToggleLike={
              onToggleProjectLike
                ? () => onToggleProjectLike(selectedProject.id)
                : undefined
            }
            onAddMember={() => onOpenAddMember(selectedProject.id)}
            onMakeCaptain={(memberId) => onMakeCaptain(selectedProject.id, memberId)}
            onRemoveMember={(member) => onRemoveMember(selectedProject.id, member)}
            onArchiveProject={() => onArchiveProject(selectedProject)}
            onRestoreArchivedProject={() => onRestoreArchivedProject(selectedProject.id)}
            onSetProjectStatus={(nextStatus, details) =>
              onSetProjectStatus(selectedProject.id, nextStatus, details)
            }
            onTransitionSubstage={(stageId, substageId, nextStatus, comment) =>
              onTransitionSubstage(
                selectedProject.id,
                stageId,
                substageId,
                nextStatus,
                comment,
              )
            }
            onAssignSubstageMember={(stageId, substageId, member) =>
              onAssignSubstageMember(selectedProject.id, stageId, substageId, member)
            }
            onApproveStageGate={() => onApproveStageGate(selectedProject.id)}
            onAdvanceApprovedStage={() => onAdvanceApprovedStage(selectedProject.id)}
            onAdminOverrideStage={(targetStage, reason) =>
              onAdminOverrideStage(selectedProject.id, targetStage, reason)
            }
            onOpenDocumentsTab={onOpenDocumentsTab}
          />
        </section>
      )}

      <FAB onClick={onOpenCreateProject} label="New Project" />
    </div>
  );
}
