import { useEffect, useMemo, useState } from 'react';
import { DEFAULT_HUB_SETTINGS } from '../data/seedData';
import { DirectoryEmployee, HubSettings, Project, ProjectMember } from '../types';
import { getActiveProjectCountsByEmail, getCaptain, getInitials } from '../utils/workflow';
import { Avatar, StatusChip } from './DesignPrimitives';

interface EmployeeOrgTreeProps {
  projects: Project[];
  employees: DirectoryEmployee[];
  hubSettings?: HubSettings;
  searchQuery: string;
  roleFilter: 'all' | 'captains' | 'unassigned' | 'overloaded';
  onSelectProject: (projectId: string) => void;
  onAssignEmployee: (emp: DirectoryEmployee) => void;
}

export function EmployeeOrgTree({
  projects,
  employees,
  hubSettings = DEFAULT_HUB_SETTINGS,
  searchQuery,
  roleFilter,
  onSelectProject,
  onAssignEmployee,
}: EmployeeOrgTreeProps) {
  const activeProjects = useMemo(
    () => projects.filter((p) => !p.isArchived),
    [projects],
  );
  const activeEmployees = useMemo(
    () => employees.filter((e) => !e.isArchived),
    [employees],
  );

  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    const initial = new Set<string>(['root']);
    if (activeProjects[0]) initial.add(activeProjects[0].id);
    if (activeProjects[1]) initial.add(activeProjects[1].id);
    return initial;
  });
  const [focusedProjectId, setFocusedProjectId] = useState<string | null>(null);
  const [zoomPercent, setZoomPercent] = useState<85 | 100>(100);

  const activeCountMap = useMemo(
    () => getActiveProjectCountsByEmail(activeProjects),
    [activeProjects],
  );

  const q = searchQuery.trim().toLowerCase();

  const unassignedBench = useMemo(() => {
    const assignedEmails = new Set<string>();
    for (const p of activeProjects) {
      for (const m of p.members) {
        assignedEmails.add(m.email.toLowerCase());
      }
    }
    return activeEmployees.filter((emp) => !assignedEmails.has(emp.email.toLowerCase()));
  }, [activeProjects, activeEmployees]);

  const totalHeadcount = useMemo(() => {
    const seen = new Set<string>();
    for (const emp of activeEmployees) seen.add(emp.email.toLowerCase());
    for (const p of activeProjects) {
      for (const m of p.members) seen.add(m.email.toLowerCase());
    }
    return seen.size;
  }, [activeProjects, activeEmployees]);

  const matchesMemberQuery = (member: ProjectMember, projectName: string) =>
    !q ||
    member.name.toLowerCase().includes(q) ||
    member.role.toLowerCase().includes(q) ||
    member.email.toLowerCase().includes(q) ||
    member.functionalTeam.toLowerCase().includes(q) ||
    projectName.toLowerCase().includes(q);

  const matchesBenchQuery = (emp: DirectoryEmployee) =>
    !q ||
    emp.name.toLowerCase().includes(q) ||
    emp.role.toLowerCase().includes(q) ||
    emp.email.toLowerCase().includes(q) ||
    emp.functionalTeam.toLowerCase().includes(q);

  const visibleProjects = useMemo(() => {
    let list = activeProjects;
    if (focusedProjectId) {
      list = list.filter((p) => p.id === focusedProjectId);
    }
    if (roleFilter === 'unassigned') return [];
    if (roleFilter === 'captains') {
      list = list.filter((p) => Boolean(getCaptain(p)));
    }
    if (roleFilter === 'overloaded') {
      list = list.filter((p) =>
        p.members.some((m) => (activeCountMap.get(m.email.toLowerCase())?.length ?? 0) > 2),
      );
    }
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.currentStage.toLowerCase().includes(q) ||
          p.members.some((m) => matchesMemberQuery(m, p.name)),
      );
    }
    return list;
  }, [activeProjects, focusedProjectId, roleFilter, q, activeCountMap]);

  const filteredBench = useMemo(() => {
    if (focusedProjectId || roleFilter === 'captains' || roleFilter === 'overloaded') return [];
    return unassignedBench.filter(matchesBenchQuery);
  }, [unassignedBench, focusedProjectId, roleFilter, q]);

  useEffect(() => {
    if (!q && roleFilter === 'all') return;
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.add('root');
      for (const p of visibleProjects) next.add(p.id);
      if (filteredBench.length > 0) next.add('bench');
      return next;
    });
  }, [q, roleFilter, visibleProjects, filteredBench.length]);

  const toggleNode = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => {
    const next = new Set<string>(['root', 'bench']);
    for (const p of activeProjects) next.add(p.id);
    setExpandedIds(next);
  };

  const collapseAll = () => {
    setExpandedIds(new Set(['root']));
  };

  const focusedProject = focusedProjectId
    ? activeProjects.find((p) => p.id === focusedProjectId) || null
    : null;
  const rootExpanded = expandedIds.has('root');
  const showBenchBranch =
    filteredBench.length > 0 || (roleFilter === 'unassigned' && !focusedProjectId);
  const totalBranchCount = visibleProjects.length + (showBenchBranch ? 1 : 0);

  const renderDirectReportCard = (member: ProjectMember, project: Project) => {
    const isHit = Boolean(q) && matchesMemberQuery(member, project.name);
    const activeCount = activeCountMap.get(member.email.toLowerCase())?.length ?? 0;

    return (
      <div
        key={member.id}
        className={`relative bg-surface rounded-lg border p-3 transition-colors ${
          isHit
            ? 'border-brand ring-2 ring-brand/30 bg-brand-tint/35'
            : 'border-line hover:border-line-strong'
        }`}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <Avatar
            name={member.name}
            size="sm"
            accent={activeCount > 2 ? 'risk' : 'neutral'}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <p className="font-label text-[13px] leading-[17px] font-semibold text-ink truncate">
                {member.name}
              </p>
              {activeCount > 2 && (
                <span className="text-[10px] font-label text-risk-ink font-semibold shrink-0 tabular-nums">
                  {activeCount} active
                </span>
              )}
            </div>
            <p className="font-body text-[12px] leading-[16px] text-ink-muted truncate">
              {member.functionalTeam} · {member.role}
            </p>
            <p
              title={member.email}
              className="font-body text-[11px] leading-[15px] text-ink-subtle truncate mt-0.5"
            >
              {member.email}
            </p>
          </div>
        </div>
      </div>
    );
  };

  const renderProjectCaptainNode = (project: Project) => {
    const captain = getCaptain(project);
    const directReports = project.members.filter((m) => !m.isCaptain);
    const isExpanded = expandedIds.has(project.id) || Boolean(focusedProjectId);
    const isCaptainHit = Boolean(q && captain && matchesMemberQuery(captain, project.name));
    const reportCount = directReports.length;

    return (
      <div className="flex flex-col items-center">
        <div
          className={`w-[252px] pm-card overflow-hidden transition-all ${
            isCaptainHit || focusedProjectId === project.id
              ? 'border-brand ring-2 ring-brand/30'
              : 'border-line'
          }`}
        >
          <div className={`h-1.5 w-full ${captain ? 'bg-brand' : 'bg-risk-dot'}`} />

          <div className="p-3.5 space-y-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className={`w-10 h-10 rounded-full border flex items-center justify-center font-headline text-[13px] font-bold shrink-0 ${
                  captain
                    ? 'bg-brand-tint text-brand-tint-ink border-brand/40'
                    : 'bg-surface-subtle text-ink-muted border-line'
                }`}
              >
                {captain ? getInitials(captain.name) : '?'}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <StatusChip
                    tone={captain ? 'brand' : 'neutral'}
                    icon={captain ? 'workspace_premium' : 'person_off'}
                    label={captain ? `Captain (${captain.functionalTeam})` : 'Unassigned'}
                    size="sm"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setFocusedProjectId((prev) => (prev === project.id ? null : project.id))
                    }
                    title={focusedProjectId === project.id ? 'Show full org chart' : 'Focus this branch'}
                    aria-label={focusedProjectId === project.id ? 'Show full org chart' : 'Focus this branch'}
                    className="p-1 rounded-md text-ink-muted hover:text-brand-ink hover:bg-surface-subtle shrink-0 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      {focusedProjectId === project.id ? 'close_fullscreen' : 'filter_center_focus'}
                    </span>
                  </button>
                </div>

                <p className="font-headline text-[14px] leading-[18px] font-bold text-ink truncate mt-1">
                  {captain ? captain.name : 'Vacant Captain'}
                </p>
                <p className="font-body text-[12px] leading-[16px] text-ink-muted truncate">
                  {captain ? captain.role : 'Assign a Project Captain'}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-line space-y-1">
              <button
                type="button"
                onClick={() => onSelectProject(project.id)}
                className="w-full text-left font-label text-[12px] font-semibold text-brand-ink hover:underline truncate flex items-center justify-between gap-1"
              >
                <span className="truncate">{project.name}</span>
                <span className="material-symbols-outlined text-[14px] shrink-0">open_in_new</span>
              </button>
              <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted">
                <span className="truncate">{project.currentStage}</span>
                <span className="shrink-0">{project.status}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => toggleNode(project.id)}
            aria-expanded={isExpanded}
            className="w-full px-3.5 py-2 bg-surface-subtle hover:bg-surface-hover border-t border-line flex items-center justify-between font-label text-[12px] font-semibold text-ink transition-colors"
          >
            <span className="tabular-nums">
              {reportCount === 0
                ? 'No assigned members'
                : `${reportCount} ${reportCount === 1 ? 'member' : 'members'}`}
            </span>
            {reportCount > 0 && (
              <span className="material-symbols-outlined text-[16px] text-brand-ink">
                {isExpanded ? 'expand_less' : 'expand_more'}
              </span>
            )}
          </button>
        </div>

        {isExpanded && reportCount > 0 && (
          <div className="w-[252px] flex flex-col items-start">
            <div className="w-px h-4 bg-line-strong mx-auto" />
            <div className="w-full pl-5 space-y-2 relative">
              <div className="absolute left-5 top-0 bottom-6 w-px bg-line-strong" />
              {directReports.map((member) => (
                <div key={member.id} className="relative pl-4">
                  <div className="absolute left-0 top-6 w-4 h-px bg-line-strong" />
                  {renderDirectReportCard(member, project)}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderBenchBranchNode = () => {
    const isExpanded = expandedIds.has('bench');
    return (
      <div className="flex flex-col items-center">
        <div className="w-[252px] pm-card overflow-hidden">
          <div className="h-1.5 w-full bg-neutral-brand" />
          <div className="p-3.5 space-y-1.5">
            <StatusChip tone="neutral" label="Available Staff" size="sm" />
            <p className="font-headline text-[14px] font-bold text-ink">
              Unassigned to Projects
            </p>
            <p className="font-body text-[12px] text-ink-muted">
              Available across functional teams
            </p>
          </div>
          <button
            type="button"
            onClick={() => toggleNode('bench')}
            aria-expanded={isExpanded}
            className="w-full px-3.5 py-2 bg-surface-subtle hover:bg-surface-hover border-t border-line flex items-center justify-between font-label text-[12px] font-semibold text-ink transition-colors"
          >
            <span className="tabular-nums">{filteredBench.length} available</span>
            {filteredBench.length > 0 && (
              <span className="material-symbols-outlined text-[16px] text-brand-ink">
                {isExpanded ? 'expand_less' : 'expand_more'}
              </span>
            )}
          </button>
        </div>

        {isExpanded && filteredBench.length > 0 && (
          <div className="w-[252px] flex flex-col items-start">
            <div className="w-px h-4 bg-line-strong mx-auto" />
            <div className="w-full pl-5 space-y-2 relative">
              <div className="absolute left-5 top-0 bottom-6 w-px bg-line-strong" />
              {filteredBench.map((emp) => (
                <div key={emp.id} className="relative pl-4">
                  <div className="absolute left-0 top-6 w-4 h-px bg-line-strong" />
                  <div className="bg-surface rounded-lg border border-line p-3 space-y-2">
                    <p className="font-label text-[13px] font-semibold text-ink truncate">
                      {emp.name}
                    </p>
                    <p className="font-body text-[12px] text-ink-muted truncate">
                      {emp.functionalTeam} · {emp.role}
                    </p>
                    <button
                      type="button"
                      onClick={() => onAssignEmployee(emp)}
                      disabled={activeProjects.length === 0}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-brand/40 bg-brand-tint/40 hover:bg-brand-tint text-brand-tint-ink font-label text-[11px] font-semibold transition-colors"
                    >
                      Assign to Project
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <section
      aria-label="Organization Tree"
      className="pm-card overflow-hidden"
    >
      <div className="p-4 border-b border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="material-symbols-outlined text-headline-md text-brand-ink">
            account_tree
          </span>
          <button
            type="button"
            onClick={() => setFocusedProjectId(null)}
            className="font-label text-label-md font-semibold text-ink hover:text-brand-ink transition-colors"
          >
            {hubSettings.hubName} Project Org Tree
          </button>
          {focusedProject && (
            <>
              <span className="text-ink-subtle">/</span>
              <span className="font-label text-label-md font-semibold text-brand-ink">
                {focusedProject.name}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={expandAll}
            className="px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm transition-colors"
          >
            Expand All
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm transition-colors"
          >
            Collapse All
          </button>
          <div className="hidden md:inline-flex items-center rounded-lg border border-line bg-surface-subtle p-0.5">
            {([85, 100] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoomPercent(z)}
                className={`px-2.5 py-1 rounded-md font-label text-[12px] transition-colors ${
                  zoomPercent === z
                    ? 'bg-nav-active-bg text-nav-active-ink font-semibold'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {z}%
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Mobile Vertical Org Tree */}
      <div className="md:hidden p-4 space-y-3 bg-surface-subtle/40">
        <div className="bg-surface rounded-xl border-2 border-brand p-3.5">
          <p className="font-headline text-title-md text-ink">
            {hubSettings.adminName}
          </p>
          <p className="font-body text-body-sm text-ink-muted tabular-nums">
            {hubSettings.adminTitle} · {activeProjects.length} Projects · {totalHeadcount} People
          </p>
        </div>

        {visibleProjects.map((project) => {
          const captain = getCaptain(project);
          return (
            <div key={project.id} className="bg-surface rounded-xl border border-line p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectProject(project.id)}
                  className="font-headline text-title-md text-brand-ink hover:underline text-left"
                >
                  {project.name}
                </button>
                <span className="font-label text-[11px] text-ink-muted">
                  {project.currentStage}
                </span>
              </div>
              <p className="font-body text-[12px] text-ink-muted">
                Captain: {captain ? `${captain.name} (${captain.functionalTeam})` : 'Unassigned'} · {project.members.length} members
              </p>
            </div>
          );
        })}
      </div>

      {/* Desktop Top-Down Org Chart */}
      <div className="hidden md:block bg-surface-subtle/45 overflow-x-auto p-6">
        <div
          className="min-w-max mx-auto flex flex-col items-center transition-transform duration-150 origin-top"
          style={
            zoomPercent === 85
              ? { transform: 'scale(0.85)', marginBottom: '-40px' }
              : undefined
          }
        >
          <div className="flex flex-col items-center">
            <div className="w-[292px] pm-card border-2 border-brand shadow-md overflow-hidden">
              <div className="h-2 w-full bg-brand" />
              <div className="p-4 flex items-center gap-3.5">
                <Avatar name={hubSettings.adminName} size="lg" accent="admin" />
                <div className="min-w-0 flex-1">
                  <StatusChip tone="brand" label="Hub Admin" size="sm" />
                  <p className="font-headline text-title-md text-ink truncate mt-1">
                    {hubSettings.adminName}
                  </p>
                  <p className="font-body text-body-sm text-ink-muted truncate">
                    {hubSettings.adminTitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggleNode('root')}
                className="w-full px-4 py-2 bg-surface-subtle hover:bg-surface-hover border-t border-line flex items-center justify-between font-label text-[12px] font-semibold text-ink transition-colors"
              >
                <span className="tabular-nums">
                  {activeProjects.length} Projects · {totalHeadcount} People
                </span>
                <span className="material-symbols-outlined text-[18px] text-brand-ink">
                  {rootExpanded ? 'expand_less' : 'expand_more'}
                </span>
              </button>
            </div>

            {rootExpanded && totalBranchCount > 0 && <div className="w-px h-7 bg-line-strong" />}
          </div>

          {rootExpanded && totalBranchCount > 0 && (
            <div className="flex items-start justify-center">
              {visibleProjects.map((project, idx) => {
                const hasLeftSibling = idx > 0;
                const hasRightSibling = idx < totalBranchCount - 1;
                return (
                  <div key={project.id} className="relative flex flex-col items-center px-3 pt-7">
                    {hasLeftSibling && (
                      <div className="absolute top-0 left-0 right-1/2 h-px bg-line-strong" />
                    )}
                    {hasRightSibling && (
                      <div className="absolute top-0 left-1/2 right-0 h-px bg-line-strong" />
                    )}
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-px h-7 bg-line-strong" />
                    {renderProjectCaptainNode(project)}
                  </div>
                );
              })}

              {showBenchBranch && (
                <div className="relative flex flex-col items-center px-3 pt-7">
                  {visibleProjects.length > 0 && (
                    <div className="absolute top-0 left-0 right-1/2 h-px bg-line-strong" />
                  )}
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-px h-7 bg-line-strong" />
                  {renderBenchBranchNode()}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
