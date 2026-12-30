import { useMemo, useState } from 'react';
import type { AuthUser } from '../../api/authApi';
import { isUsingMock } from '../../services/workspaceService';
import type {
  DashboardActionItem,
  DashboardData,
  ProjectHealth,
  ProjectStageNumber,
  ProjectStatus,
} from '../../types/workspace';
import { PROJECT_STAGES } from '../../types/workspace';
import { Button } from '../ui/Button';
import { CardGrid } from '../ui/CardGrid';
import { Input, Select } from '../ui/FormControls';
import { EmptyStateView, ErrorStateView, LoadingStateView } from './ScreenStateView';
import {
  getHealthTone,
  getProjectStatusTextColor,
  getStageMeta,
  type ScreenErrorInfo,
} from './workspaceUtils';

interface DashboardViewProps {
  user: AuthUser;
  data: DashboardData | null;
  loading: boolean;
  error: ScreenErrorInfo | null;
  onRetry: () => void;
  onShareIdea: () => void;
  onOpenProject: (projectId: string, focusSubstageId?: string) => void;
  onViewAllMyProjects: () => void;
}

function getActionLabel(actionType: DashboardActionItem['actionType']): {
  label: string;
  cta: string;
  toneClass: string;
} {
  switch (actionType) {
    case 'returned':
      return {
        label: 'Returned substage',
        cta: 'Revise & resubmit',
        toneClass: 'text-light-error',
      };
    case 'late':
      return {
        label: 'Late substage',
        cta: 'Submit work',
        toneClass: 'text-light-error',
      };
    case 'captain-review':
      return {
        label: 'Captain review pending',
        cta: 'Review submission',
        toneClass: 'text-cyan-link',
      };
    case 'due':
    default:
      return {
        label: 'Due soon',
        cta: 'Submit work',
        toneClass: 'text-amber-700',
      };
  }
}

export function DashboardView({
  user,
  data,
  loading,
  error,
  onRetry,
  onShareIdea,
  onOpenProject,
  onViewAllMyProjects,
}: DashboardViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | Exclude<ProjectStatus, 'Launched'>>('all');
  const [healthFilter, setHealthFilter] = useState<'all' | ProjectHealth>('all');
  const [stageFilter, setStageFilter] = useState<'all' | ProjectStageNumber>('all');

  const filteredActiveProjects = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.activeProjects.filter((project) => {
      if (statusFilter !== 'all' && project.status !== statusFilter) return false;
      if (healthFilter !== 'all' && project.health !== healthFilter) return false;
      if (stageFilter !== 'all' && project.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        project.title.toLowerCase().includes(q) ||
        project.captainName.toLowerCase().includes(q) ||
        project.summary.toLowerCase().includes(q)
      );
    });
  }, [data, searchQuery, statusFilter, healthFilter, stageFilter]);

  if (loading && !data) {
    return <LoadingStateView label="Loading dashboard..." rows={3} />;
  }

  if (error) {
    return <ErrorStateView error={error} onRetry={onRetry} />;
  }

  if (!data) {
    return (
      <EmptyStateView
        icon="dashboard"
        title="Dashboard unavailable"
        description="No workspace dashboard data is available yet."
        actionLabel="Refresh"
        onAction={onRetry}
      />
    );
  }

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    statusFilter !== 'all' ||
    healthFilter !== 'all' ||
    stageFilter !== 'all';

  return (
    <div className="flex flex-col gap-6 sm:gap-7 min-w-0">
      {/* 1. Compact Greeting Banner with Share project idea */}
      <section className="rounded-md sm:rounded-[1rem] bg-[linear-gradient(135deg,#8d8d8d_0%,#4b7873_48%,#00C8B3_100%)] text-light-on-primary px-5 py-4 sm:px-6 sm:py-5 shadow-[0_8px_24px_-6px_rgba(0,200,179,0.28)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 min-w-0">
        <div className="flex flex-col gap-1 max-w-2xl min-w-0">
          <h1 className="font-display text-[clamp(1.25rem,1.6vw+0.7rem,1.625rem)] leading-[1.2] font-extrabold text-light-on-primary drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)] text-balance">
            Welcome back, {user.userName}
          </h1>
          <p className="font-body text-body-sm sm:text-body-md text-ash-text drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)] text-pretty tabular-nums">
            {data.actions.length} action{data.actions.length === 1 ? '' : 's'} needing attention
            {' · '}
            {data.myProjects.length} project{data.myProjects.length === 1 ? '' : 's'} you belong to
            {' · '}
            {data.activeProjects.length} active company project
            {data.activeProjects.length === 1 ? '' : 's'}
          </p>
        </div>

        <Button onClick={onShareIdea} className="shrink-0">
          <span className="material-symbols-outlined text-[1.125rem]">add</span>
          <span>Share project idea</span>
        </Button>
      </section>

      {isUsingMock('getDashboardData') && (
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
            Showing preview data while live dashboard APIs are pending. Actions on this screen are
            for preview only.
          </span>
        </div>
      )}

      {/* 2. My actions: due, late and returned substages; reviews if I am a captain */}
      <section aria-labelledby="dashboard-actions-heading" className="flex flex-col gap-3 min-w-0">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-baseline gap-2.5">
            <h2
              id="dashboard-actions-heading"
              className="font-headline text-headline-md text-light-on-surface"
            >
              My actions
            </h2>
            <span className="text-body-sm text-light-on-surface-variant tabular-nums">
              {data.actions.length} open
            </span>
          </div>
          <span className="text-body-sm text-light-on-surface-variant">
            Due, late, returned substages &amp; captain reviews
          </span>
        </div>

        {data.actions.length === 0 ? (
          <div className="rounded-[0.75rem] bg-light-surface border border-light-outline-variant/70 px-5 py-6 flex items-center gap-3 text-light-on-surface-variant">
            <span className="material-symbols-outlined text-[1.25rem] text-cyan-link">
              task_alt
            </span>
            <p className="font-body text-body-md">
              You are all caught up—no due, late, returned, or captain review items right now.
            </p>
          </div>
        ) : (
          <CardGrid className="gap-3.5 sm:gap-4">
            {data.actions.map((action) => {
              const meta = getActionLabel(action.actionType);
              return (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => onOpenProject(action.projectId, action.substageId)}
                  className="group rounded-[0.75rem] bg-light-surface border border-light-outline-variant/70 p-4 flex flex-col justify-between gap-3 text-left min-w-0 transition-[transform,border-color,box-shadow] duration-state-change ease-[var(--ease-state-change)] hover:border-cyan-primary/70 hover:-translate-y-0.5 hover:shadow-[0_6px_18px_-6px_rgba(0,200,179,0.22)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cyan-primary/25"
                >
                  <div className="flex flex-col gap-1.5 min-w-0 w-full">
                    <div className="flex items-center gap-1.5 text-[0.8125rem] text-light-on-surface-variant flex-wrap">
                      <span className={`font-semibold ${meta.toneClass}`}>{meta.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Stage {action.stageNumber}/8</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">ETA {action.eta}</span>
                    </div>

                    <h3 className="font-headline text-[1.03125rem] leading-[1.3] font-bold text-light-on-surface line-clamp-2 break-words group-hover:text-cyan-deep transition-colors">
                      {action.substageTitle}
                    </h3>

                    <p className="font-body text-[0.875rem] text-light-on-surface-variant truncate">
                      {action.projectTitle}
                      {action.actionType === 'captain-review'
                        ? ` · Submitted by ${action.assigneeName}`
                        : ''}
                    </p>

                    {action.note && (
                      <p className="font-body text-[0.8125rem] text-light-on-surface-variant line-clamp-2 break-words pt-0.5">
                        “{action.note}”
                      </p>
                    )}
                  </div>

                  <div className="w-full flex items-center justify-between gap-2 pt-2.5 border-t border-light-outline-variant/40 text-[0.8125rem]">
                    <span className="text-light-on-surface-variant truncate">
                      {action.assigneeName}
                    </span>
                    <span className="inline-flex items-center gap-0.5 font-semibold text-cyan-link group-hover:text-cyan-link-hover shrink-0">
                      <span>{meta.cta}</span>
                      <span className="material-symbols-outlined text-[0.95rem] transition-transform duration-state-change group-hover:translate-x-0.5">
                        arrow_forward
                      </span>
                    </span>
                  </div>
                </button>
              );
            })}
          </CardGrid>
        )}
      </section>

      {/* 3. My projects: role, stage, status, health, ETA */}
      <section aria-labelledby="dashboard-my-projects-heading" className="flex flex-col gap-3 min-w-0">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-baseline gap-2.5">
            <h2
              id="dashboard-my-projects-heading"
              className="font-headline text-headline-md text-light-on-surface"
            >
              My projects
            </h2>
            <span className="text-body-sm text-light-on-surface-variant tabular-nums">
              {data.myProjects.length}
            </span>
          </div>

          {data.myProjects.length > 0 && (
            <Button variant="link" onClick={onViewAllMyProjects}>
              View all My Projects
            </Button>
          )}
        </div>

        {data.myProjects.length === 0 ? (
          <EmptyStateView
            icon="folder_open"
            title="No assigned projects yet"
            description="Submit a project idea or join an active project squad to see it listed here."
            actionLabel="Share project idea"
            onAction={onShareIdea}
          />
        ) : (
          <CardGrid className="gap-3.5 sm:gap-4">
            {data.myProjects.map(({ project, userRole }) => {
              const stageMeta = getStageMeta(project.stage);
              const healthTone = getHealthTone(project.health);
              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => onOpenProject(project.id)}
                  className="group rounded-[0.75rem] bg-light-surface border border-light-outline-variant/70 p-4 flex flex-col justify-between gap-3 text-left min-w-0 transition-[transform,border-color,box-shadow] duration-state-change ease-[var(--ease-state-change)] hover:border-cyan-primary/70 hover:-translate-y-0.5 hover:shadow-[0_6px_18px_-6px_rgba(0,200,179,0.22)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cyan-primary/25"
                >
                  <div className="flex flex-col gap-2 min-w-0 w-full">
                    <div className="flex items-center justify-between gap-2 text-[0.8125rem] flex-wrap">
                      <span className="font-semibold text-cyan-deep">Role: {userRole}</span>
                      <span className={`font-semibold ${getProjectStatusTextColor(project.status)}`}>
                        {project.status}
                      </span>
                    </div>

                    <h3 className="font-headline text-[1.0625rem] leading-[1.3] font-bold text-light-on-surface line-clamp-2 break-words group-hover:text-cyan-deep transition-colors">
                      {project.title}
                    </h3>

                    <p className="font-body text-[0.875rem] text-light-on-surface-variant line-clamp-2 break-words">
                      {project.summary}
                    </p>

                    <div className="flex flex-col gap-1 pt-1">
                      <div className="flex items-center justify-between text-[0.8125rem] text-light-on-surface-variant tabular-nums">
                        <span>
                          Stage {project.stage}/8 · {stageMeta.shortLabel}
                        </span>
                        <span>ETA {project.eta}</span>
                      </div>
                      <div className="grid grid-cols-8 gap-1" aria-hidden="true">
                        {PROJECT_STAGES.map((s) => (
                          <span
                            key={s.stage}
                            className={`h-1 rounded-xs ${
                              s.stage <= project.stage
                                ? 'bg-cyan-primary'
                                : 'bg-light-surface-container-high'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="w-full flex items-center justify-between gap-2 pt-2.5 border-t border-light-outline-variant/40 text-[0.8125rem]">
                    <span className={`inline-flex items-center gap-1.5 font-medium ${healthTone.textClass}`}>
                      <span className={`w-2 h-2 rounded-full ${healthTone.dotClass}`} aria-hidden="true" />
                      <span>{project.health}</span>
                    </span>

                    <span className="inline-flex items-center gap-0.5 font-semibold text-cyan-link group-hover:text-cyan-link-hover">
                      <span>Open project</span>
                      <span className="material-symbols-outlined text-[0.95rem] transition-transform duration-state-change group-hover:translate-x-0.5">
                        arrow_forward
                      </span>
                    </span>
                  </div>
                </button>
              );
            })}
          </CardGrid>
        )}
      </section>

      {/* 4. Active projects: captain, stage, status, health, ETA; search and filters */}
      <section aria-labelledby="dashboard-active-projects-heading" className="flex flex-col gap-3.5 min-w-0">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-baseline gap-2.5">
            <h2
              id="dashboard-active-projects-heading"
              className="font-headline text-headline-md text-light-on-surface"
            >
              Active projects
            </h2>
            <span className="text-body-sm text-light-on-surface-variant tabular-nums">
              {filteredActiveProjects.length} of {data.activeProjects.length}
            </span>
          </div>
        </div>

        {/* Search & Filters Bar */}
        <div className="rounded-[0.75rem] bg-light-surface border border-light-outline-variant/70 p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 min-w-0">
          <Input
            type="search"
            leadingIcon="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search project or captain..."
            aria-label="Search active projects by title or captain"
          />

          <Select
            aria-label="Filter active projects by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | Exclude<ProjectStatus, 'Launched'>)
            }
          >
            <option value="all">All statuses</option>
            <option value="Active">Active</option>
            <option value="On Hold">On Hold</option>
          </Select>

          <Select
            aria-label="Filter active projects by health"
            value={healthFilter}
            onChange={(e) => setHealthFilter(e.target.value as 'all' | ProjectHealth)}
          >
            <option value="all">All health states</option>
            <option value="On Track">On Track</option>
            <option value="At Risk">At Risk</option>
            <option value="Delayed">Delayed</option>
          </Select>

          <Select
            aria-label="Filter active projects by stage"
            value={String(stageFilter)}
            onChange={(e) =>
              setStageFilter(
                e.target.value === 'all'
                  ? 'all'
                  : (Number(e.target.value) as ProjectStageNumber),
              )
            }
            options={[
              {
                value: 'all',
                label: 'All stages (1–8)',
                secondaryText: 'Show projects in every lifecycle stage',
              },
              ...PROJECT_STAGES.map((s) => ({
                value: String(s.stage),
                label: `${s.stage}. ${s.label}`,
                secondaryText: `Stage ${s.stage} · ${s.shortLabel}`,
              })),
            ]}
          />
        </div>

        {filteredActiveProjects.length === 0 ? (
          <EmptyStateView
            icon="filter_alt_off"
            title="No active projects match these filters"
            description="Adjust your search query or reset status, health, and stage filters to view all active initiatives."
            actionLabel={hasActiveFilters ? 'Reset filters' : undefined}
            onAction={
              hasActiveFilters
                ? () => {
                    setSearchQuery('');
                    setStatusFilter('all');
                    setHealthFilter('all');
                    setStageFilter('all');
                  }
                : undefined
            }
          />
        ) : (
          <CardGrid className="gap-3.5 sm:gap-4">
            {filteredActiveProjects.map((project) => {
              const stageMeta = getStageMeta(project.stage);
              const healthTone = getHealthTone(project.health);
              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => onOpenProject(project.id)}
                  className="group rounded-[0.75rem] bg-light-surface border border-light-outline-variant/70 p-4 flex flex-col justify-between gap-3 text-left min-w-0 transition-[transform,border-color,box-shadow] duration-state-change ease-[var(--ease-state-change)] hover:border-cyan-primary/70 hover:-translate-y-0.5 hover:shadow-[0_6px_18px_-6px_rgba(0,200,179,0.22)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cyan-primary/25"
                >
                  <div className="flex flex-col gap-2 min-w-0 w-full">
                    <div className="flex items-center gap-1.5 text-[0.8125rem] text-light-on-surface-variant flex-wrap">
                      <span className={`font-semibold ${getProjectStatusTextColor(project.status)}`}>
                        {project.status}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        Stage {project.stage}/8 ({stageMeta.shortLabel})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">ETA {project.eta}</span>
                    </div>

                    <h3 className="font-headline text-[1.0625rem] leading-[1.3] font-bold text-light-on-surface line-clamp-2 break-words group-hover:text-cyan-deep transition-colors">
                      {project.title}
                    </h3>

                    <p className="font-body text-[0.875rem] text-light-on-surface-variant line-clamp-2 break-words">
                      {project.summary}
                    </p>
                  </div>

                  <div className="w-full flex items-center justify-between gap-2 pt-2.5 border-t border-light-outline-variant/40 text-[0.8125rem]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate font-medium text-light-on-surface">
                        Captain: {project.captainName}
                      </span>
                      <span aria-hidden="true" className="text-light-on-surface-variant">
                        ·
                      </span>
                      <span className={`inline-flex items-center gap-1 font-medium shrink-0 ${healthTone.textClass}`}>
                        <span className={`w-2 h-2 rounded-full ${healthTone.dotClass}`} aria-hidden="true" />
                        <span>{project.health}</span>
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-0.5 font-semibold text-cyan-link group-hover:text-cyan-link-hover shrink-0">
                      <span>View</span>
                      <span className="material-symbols-outlined text-[0.95rem] transition-transform duration-state-change group-hover:translate-x-0.5">
                        arrow_forward
                      </span>
                    </span>
                  </div>
                </button>
              );
            })}
          </CardGrid>
        )}
      </section>
    </div>
  );
}
