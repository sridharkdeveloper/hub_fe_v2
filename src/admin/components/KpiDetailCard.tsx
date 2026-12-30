import { useState } from 'react';
import type { AwaitingBreakdown, SlaBreakdown } from '../services/adminDashboardService';
import { Project, StageDefinition } from '../types';
import {
  areAllSubstagesApproved,
  getCaptain,
  getCurrentStageSubstages,
  getProjectSlaMetrics,
  isCaptainOwnWork,
} from '../utils/workflow';
import { BackToStagesButton } from './BackToStagesButton';
import { Avatar, EmptyState, StatusChip } from './DesignPrimitives';

export type KpiCardType = 'active' | 'late' | 'awaiting';

interface KpiDetailCardProps {
  activeCard: KpiCardType;
  projects: Project[];
  stages?: StageDefinition[];
  summaryCount?: number | null;
  slaBreakdown?: SlaBreakdown | null;
  awaitingBreakdown?: AwaitingBreakdown | null;
  onClose: () => void;
  onBackToStages?: () => void;
  onCreateProject: () => void;
  onViewProject: (projectId: string) => void;
  onEditProject: (projectId: string) => void;
  onArchiveProject: (project: Project) => void;
}

export function KpiDetailCard({
  activeCard,
  projects,
  stages = [],
  summaryCount = null,
  slaBreakdown = null,
  awaitingBreakdown = null,
  onClose,
  onBackToStages,
  onCreateProject,
  onViewProject,
  onEditProject,
  onArchiveProject,
}: KpiDetailCardProps) {
  const [filterText, setFilterText] = useState('');
  const q = filterText.trim().toLowerCase();

  const list = projects
    .filter((p) => !p.isArchived)
    .filter((project) => {
      const sla = getProjectSlaMetrics(project, stages);
      const subs = getCurrentStageSubstages(project);
      const awaitingGate =
        project.status === 'Active' &&
        areAllSubstagesApproved(project) &&
        project.gateStatus === 'Pending';
      const captainOwnPending = subs.some(
        (s) => s.status === 'Captain Review' && isCaptainOwnWork(s, project),
      );
      if (activeCard === 'late') return sla.isLate || sla.health === 'At Risk';
      if (activeCard === 'awaiting') return awaitingGate || captainOwnPending;
      return true;
    })
    .filter((project) => {
      if (!q) return true;
      const captain = getCaptain(project);
      return (
        project.name.toLowerCase().includes(q) ||
        project.currentStage.toLowerCase().includes(q) ||
        (captain?.name.toLowerCase().includes(q) ?? false)
      );
    });

  const headerCountText = summaryCount !== null ? String(summaryCount) : '—';

  const title =
    activeCard === 'active'
      ? `Tracked Projects (${headerCountText})`
      : activeCard === 'late'
        ? `Late & At-Risk SLA (${headerCountText})`
        : `Awaiting Gate / Admin (${headerCountText})`;

  const subtitle =
    activeCard === 'active'
      ? 'Full portfolio ordered by current stage, captain, and SLA health.'
      : activeCard === 'late'
        ? 'Projects currently past or within 1 working day of their stage SLA.'
        : 'Projects whose substages or captain deliverables need immediate approval.';

  return (
    <section
      aria-label={title}
      className="pm-card border-brand/40 p-4 lg:p-6 space-y-4 min-w-0"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-headline-md text-ink tabular-nums">{title}</h2>
          <p className="font-body text-body-sm text-ink-muted mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-auto">
            <span className="material-symbols-outlined text-body-lg text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
              search
            </span>
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter projects..."
              aria-label="Filter tracker list"
              className="pl-9 pr-3.5 py-2 w-full sm:w-52 rounded-lg bg-surface border border-line text-body-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={onCreateProject}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-md font-semibold transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-body-lg">add</span>
            <span>Create Project</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close tracker card"
            className="p-2 flex items-center justify-center rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink-muted hover:text-ink"
          >
            <span className="material-symbols-outlined text-body-lg">close</span>
          </button>
        </div>
      </div>

      {activeCard === 'late' && slaBreakdown && (
        <div
          aria-label="SLA breakdown"
          className="flex flex-wrap items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-surface-subtle border border-line font-label text-label-sm text-ink-muted tabular-nums"
        >
          <span>
            Late: <strong className="text-breached-ink">{slaBreakdown.late}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            At Risk: <strong className="text-risk-ink">{slaBreakdown.atRisk}</strong>
          </span>
        </div>
      )}

      {activeCard === 'awaiting' && awaitingBreakdown && (
        <div
          aria-label="Awaiting review breakdown"
          className="flex flex-wrap items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-surface-subtle border border-line font-label text-label-sm text-ink-muted tabular-nums"
        >
          <span>
            Pending Stage Gates:{' '}
            <strong className="text-ink">{awaitingBreakdown.pendingStageGates}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Captain Work Awaiting Admin:{' '}
            <strong className="text-ink">{awaitingBreakdown.captainWorkAwaitingAdmin}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Submitted Ideas:{' '}
            <strong className="text-ink">{awaitingBreakdown.submittedIdeas}</strong>
          </span>
        </div>
      )}

      <div className="border border-line rounded-xl divide-y divide-line max-h-[420px] overflow-y-auto">
        {list.length === 0 ? (
          <EmptyState
            icon="filter_alt_off"
            title="No matching projects"
            description="No projects match this tracker view."
            compact
          />
        ) : (
          list.map((project) => {
            const captain = getCaptain(project);
            const sla = getProjectSlaMetrics(project, stages);
            return (
              <div
                key={project.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-subtle/50 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    name={captain ? captain.name : '?'}
                    size="md"
                    accent={captain ? 'captain' : 'neutral'}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-headline text-title-md text-ink">{project.name}</p>
                      <StatusChip tone="brand" label={project.currentStage} />
                      <StatusChip
                        tone={sla.isLate ? 'breached' : 'track'}
                        label={
                          sla.isLate
                            ? `Late +${sla.overdueWorkingDays}d`
                            : `${sla.elapsedWorkingDays}/${sla.slaDays}d`
                        }
                      />
                    </div>
                    <p className="font-body text-body-sm text-ink-muted truncate mt-0.5">
                      {captain ? `Captain: ${captain.name}` : 'No captain assigned'} ·{' '}
                      {project.status} · {project.members.length} members
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onViewProject(project.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold transition-colors"
                  >
                    <span className="material-symbols-outlined text-body-md">visibility</span>
                    <span>Inspect</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditProject(project.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm transition-colors"
                  >
                    <span className="material-symbols-outlined text-body-md">edit</span>
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onArchiveProject(project)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-line text-ink-muted hover:bg-surface-subtle hover:text-ink font-label text-label-sm transition-colors"
                  >
                    <span className="material-symbols-outlined text-body-md">inventory_2</span>
                    <span>Archive</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <BackToStagesButton onClick={onBackToStages ?? onClose} />
    </section>
  );
}
