import { useMemo, useState } from 'react';
import { getProjectPermissions, getUserPermissions } from '../../../shared/auth/permissions';
import type { AuthUser } from '../../api/authApi';
import { isUsingMock } from '../../services/workspaceService';
import type { ProjectHealth, ProjectItem, ProjectRole, ProjectStatus } from '../../types/workspace';
import { PROJECT_STAGES } from '../../types/workspace';
import { CardGrid } from '../ui/CardGrid';
import { Input, Select } from '../ui/FormControls';
import { EmptyStateView, ErrorStateView, LoadingStateView } from './ScreenStateView';
import {
  getHealthTone,
  getProjectStatusTextColor,
  getStageMeta,
  type ScreenErrorInfo,
} from './workspaceUtils';

interface ProjectsListViewProps {
  mode: 'my-projects' | 'launched';
  user: AuthUser;
  projects: ProjectItem[];
  loading: boolean;
  error: ScreenErrorInfo | null;
  onRetry: () => void;
  onOpenProject: (projectId: string) => void;
}

function sameEmail(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function resolveRole(project: ProjectItem, user: AuthUser): ProjectRole | null {
  const perms = getProjectPermissions(project, user);
  if (perms.isProjectCaptain) return 'Captain';
  if (!perms.isMember) return null;
  const found = project.team.find(
    (m) => sameEmail(m.email, user.email) || m.userId === String(user.id),
  );
  return found?.role ?? 'Contributor';
}

export function ProjectsListView({
  mode,
  user,
  projects,
  loading,
  error,
  onRetry,
  onOpenProject,
}: ProjectsListViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [healthFilter, setHealthFilter] = useState<'all' | ProjectHealth>('all');
  const userPermissions = useMemo(() => getUserPermissions(user), [user]);

  const baseList = useMemo(() => {
    if (mode === 'launched') {
      return projects.filter((p) => p.status === 'Launched');
    }
    if (userPermissions.isAdmin) {
      return projects;
    }
    return projects.filter((p) => getProjectPermissions(p, user).isMember);
  }, [mode, projects, user, userPermissions.isAdmin]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return baseList.filter((project) => {
      if (mode === 'my-projects') {
        if (statusFilter !== 'all' && project.status !== statusFilter) return false;
        if (healthFilter !== 'all' && project.health !== healthFilter) return false;
      }
      if (!q) return true;
      return (
        project.title.toLowerCase().includes(q) ||
        project.captainName.toLowerCase().includes(q) ||
        project.summary.toLowerCase().includes(q)
      );
    });
  }, [baseList, mode, searchQuery, statusFilter, healthFilter]);

  if (loading && projects.length === 0) {
    return (
      <LoadingStateView
        label={mode === 'launched' ? 'Loading launched projects...' : 'Loading your projects...'}
        rows={3}
      />
    );
  }

  if (error) {
    return <ErrorStateView error={error} onRetry={onRetry} />;
  }

  return (
    <div className="flex flex-col gap-5 sm:gap-6 min-w-0">
      <section className="projects-header-banner rounded-md sm:rounded-[1rem] bg-[linear-gradient(135deg,#8d8d8d_0%,#4b7873_48%,#00C8B3_100%)] text-light-on-primary px-5 py-4 sm:px-6 sm:py-5 shadow-[0_8px_24px_-6px_rgba(0,200,179,0.28)] flex flex-col gap-1 min-w-0">
        <h1 className="font-display text-[clamp(1.25rem,1.6vw+0.7rem,1.625rem)] leading-[1.2] font-extrabold text-light-on-primary drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)] text-balance">
          {mode === 'launched' ? 'Launched Projects' : 'My Projects'}
        </h1>
        <p className="font-body text-body-sm sm:text-body-md text-ash-text drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)] text-pretty">
          {mode === 'launched'
            ? 'Completed AI Hub innovations deployed into production at Stage 8.'
            : 'Projects where you serve as Captain, Assignee, or Contributor.'}
        </p>
      </section>

      {isUsingMock('getProjects') && (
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
            Showing preview projects while live project APIs are pending. Changes won&apos;t persist
            after refresh.
          </span>
        </div>
      )}

      <div className="rounded-[0.75rem] bg-light-surface border border-light-outline-variant/70 p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 min-w-0">
        <Input
          type="search"
          leadingIcon="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search project title or captain..."
          aria-label="Search projects"
        />

        {mode === 'my-projects' && (
          <>
            <Select
              aria-label="Filter my projects by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | ProjectStatus)}
            >
              <option value="all">All statuses</option>
              <option value="Active">Active</option>
              <option value="On Hold">On Hold</option>
              <option value="Launched">Launched</option>
            </Select>

            <Select
              aria-label="Filter my projects by health"
              value={healthFilter}
              onChange={(e) => setHealthFilter(e.target.value as 'all' | ProjectHealth)}
            >
              <option value="all">All health states</option>
              <option value="On Track">On Track</option>
              <option value="At Risk">At Risk</option>
              <option value="Delayed">Delayed</option>
            </Select>
          </>
        )}
      </div>

      {filteredList.length === 0 ? (
        <EmptyStateView
          icon={mode === 'launched' ? 'rocket_launch' : 'folder_open'}
          title={
            mode === 'launched'
              ? 'No launched projects match this search'
              : 'No matching projects found'
          }
          description="Try clearing your search or filters to view all available projects."
          actionLabel={
            searchQuery || statusFilter !== 'all' || healthFilter !== 'all'
              ? 'Reset filters'
              : undefined
          }
          onAction={() => {
            setSearchQuery('');
            setStatusFilter('all');
            setHealthFilter('all');
          }}
        />
      ) : (
        <CardGrid className="gap-3.5 sm:gap-4">
          {filteredList.map((project) => {
            const role = resolveRole(project, user);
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
                    <span className="font-semibold text-cyan-deep">
                      {role ? `Role: ${role}` : `Captain: ${project.captainName}`}
                    </span>
                    <span
                      className={`font-semibold ${
                        project.status === 'On Hold'
                          ? 'text-[var(--warning-text)]'
                          : getProjectStatusTextColor(project.status)
                      }`}
                    >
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
    </div>
  );
}
