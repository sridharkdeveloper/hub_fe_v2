import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityLogEntry,
  DirectoryEmployee,
  IdeaItem,
  NavSection,
  Project,
  RoleSession,
  SimulatedEmail,
  StageDefinition,
} from '../types';
import {
  areAllSubstagesApproved,
  getActiveProjectCountsByEmail,
  getCaptain,
  getCurrentStageSubstages,
  getProjectSlaMetrics,
  isCaptainOwnWork,
} from '../utils/workflow';
import {
  Avatar,
  EmptyState,
  HealthDot,
  ProgressBar,
  StatusChip,
  StatusTone,
} from './DesignPrimitives';
import { OverloadedRebalancePanel } from './OverloadedRebalancePanel';

export type OverviewTab = 'overview' | 'action' | 'workload' | 'projects' | 'ideas';
export type OverviewCardId = 'late' | 'awaiting' | 'onhold' | 'overloaded';
export type RadarFilter = 'all' | 'late' | 'awaiting' | 'onhold' | 'active';

interface OverviewViewProps {
  projects: Project[];
  ideas: IdeaItem[];
  employees: DirectoryEmployee[];
  stages: StageDefinition[];
  session: RoleSession;
  activityLog?: ActivityLogEntry[];
  simulatedEmails?: SimulatedEmail[];
  activeTab?: OverviewTab;
  onTabChange?: (tab: OverviewTab) => void;
  selectedCard?: OverviewCardId | null;
  onCardChange?: (card: OverviewCardId | null) => void;
  radarFilter?: RadarFilter;
  onRadarFilterChange?: (filter: RadarFilter) => void;
  searchQuery?: string;
  onSearchQueryChange?: (q: string) => void;
  restoreScrollTop?: number | null;
  onConsumeRestoreScroll?: () => void;
  onReassignOverloadedWork?: (payload: {
    projectId: string;
    fromEmployee: DirectoryEmployee;
    toEmployee: DirectoryEmployee;
    reason: string;
    newCaptainEmail?: string;
  }) => void;
  onOpenProject: (projectId: string, innerScrollTop?: number) => void;
  onOpenIdea?: (ideaId: string, innerScrollTop?: number) => void;
  onNavigate: (nav: NavSection) => void;
}

function getSlaTone(health: string): StatusTone {
  switch (health) {
    case 'Late':
      return 'breached';
    case 'At Risk':
      return 'risk';
    case 'Paused':
      return 'hold';
    case 'Completed':
      return 'done';
    default:
      return 'track';
  }
}

export function OverviewView({
  projects,
  ideas,
  employees,
  stages,
  session,
  activityLog = [],
  simulatedEmails = [],
  activeTab: controlledTab,
  onTabChange,
  selectedCard: controlledCard,
  onCardChange,
  radarFilter: controlledRadarFilter,
  onRadarFilterChange,
  searchQuery: controlledSearchQuery,
  onSearchQueryChange,
  restoreScrollTop = null,
  onConsumeRestoreScroll,
  onReassignOverloadedWork,
  onOpenProject,
  onOpenIdea,
  onNavigate,
}: OverviewViewProps) {
  const [uncontrolledTab, setUncontrolledTab] = useState<OverviewTab>('overview');
  const [uncontrolledCard, setUncontrolledCard] = useState<OverviewCardId | null>(null);
  const [uncontrolledRadarFilter, setUncontrolledRadarFilter] = useState<RadarFilter>('all');
  const [uncontrolledSearch, setUncontrolledSearch] = useState('');

  const activeTab = controlledTab ?? uncontrolledTab;
  const setActiveTab = (tab: OverviewTab) => {
    setUncontrolledTab(tab);
    onTabChange?.(tab);
  };

  const selectedCard = controlledCard !== undefined ? controlledCard : uncontrolledCard;
  const setSelectedCard = (
    next: OverviewCardId | null | ((prev: OverviewCardId | null) => OverviewCardId | null),
  ) => {
    const resolved = typeof next === 'function' ? next(selectedCard) : next;
    setUncontrolledCard(resolved);
    onCardChange?.(resolved);
  };

  const radarFilter = controlledRadarFilter ?? uncontrolledRadarFilter;
  const setRadarFilter = (next: RadarFilter) => {
    setUncontrolledRadarFilter(next);
    onRadarFilterChange?.(next);
  };

  const searchQuery = controlledSearchQuery ?? uncontrolledSearch;
  const setSearchQuery = (next: string) => {
    setUncontrolledSearch(next);
    onSearchQueryChange?.(next);
  };

  const innerScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (restoreScrollTop === null || restoreScrollTop === undefined) return;
    const frame = window.requestAnimationFrame(() => {
      if (innerScrollRef.current && restoreScrollTop > 0) {
        innerScrollRef.current.scrollTop = restoreScrollTop;
      }
      onConsumeRestoreScroll?.();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [restoreScrollTop, onConsumeRestoreScroll]);

  const visibleProjects = useMemo(
    () => projects.filter((p) => !p.isArchived),
    [projects],
  );
  const visibleIdeas = useMemo(
    () => ideas.filter((i) => !i.isArchived && i.status !== 'Approved'),
    [ideas],
  );
  const activeEmployees = useMemo(
    () => employees.filter((e) => !e.isArchived),
    [employees],
  );

  const enrichedProjects = useMemo(() => {
    return visibleProjects.map((project) => {
      const stageDef = stages.find((s) => s.id === project.currentStage);
      const stageIdx = Math.max(0, stages.findIndex((s) => s.id === project.currentStage));
      const sla = getProjectSlaMetrics(project, stages);
      const captain = getCaptain(project);
      const substages = getCurrentStageSubstages(project);
      const approvedCount = substages.filter((s) => s.status === 'Approved').length;
      const allSubsApproved = areAllSubstagesApproved(project);
      const awaitingGate =
        project.status === 'Active' && allSubsApproved && project.gateStatus === 'Pending';
      const captainOwnPendingAdmin = substages.some(
        (s) => s.status === 'Captain Review' && isCaptainOwnWork(s, project),
      );
      return {
        project,
        stageDef,
        stageIdx,
        sla,
        captain,
        substages,
        approvedCount,
        awaitingGate,
        captainOwnPendingAdmin,
      };
    });
  }, [visibleProjects, stages]);

  const activeCountMap = useMemo(
    () => getActiveProjectCountsByEmail(visibleProjects),
    [visibleProjects],
  );

  const overloadedEmployees = useMemo(() => {
    const list: { employee: DirectoryEmployee; projects: Project[] }[] = [];
    for (const emp of activeEmployees) {
      const activeList = activeCountMap.get(emp.email.trim().toLowerCase()) || [];
      if (activeList.length > 2) {
        list.push({ employee: emp, projects: activeList });
      }
    }
    return list.sort(
      (a, b) =>
        b.projects.length - a.projects.length ||
        a.employee.name.localeCompare(b.employee.name),
    );
  }, [activeEmployees, activeCountMap]);

  const topLoadedEmployees = useMemo(() => {
    return activeEmployees
      .map((employee) => ({
        employee,
        projects: activeCountMap.get(employee.email.trim().toLowerCase()) || [],
      }))
      .sort(
        (a, b) =>
          b.projects.length - a.projects.length ||
          a.employee.name.localeCompare(b.employee.name),
      )
      .slice(0, 3);
  }, [activeEmployees, activeCountMap]);

  const lateProjects = enrichedProjects.filter((x) => x.sla.isLate);
  const awaitingApprovalProjects = enrichedProjects.filter(
    (x) => x.awaitingGate || x.captainOwnPendingAdmin,
  );
  const pendingIdeas = visibleIdeas.filter((i) => i.status === 'Submitted');
  const onHoldProjects = enrichedProjects.filter((x) => x.project.status === 'On Hold');
  const activeProjects = enrichedProjects.filter((x) => x.project.status === 'Active');

  const awaitingTotalCount = awaitingApprovalProjects.length + pendingIdeas.length;
  const actionRequiredCount =
    lateProjects.length + awaitingApprovalProjects.length + pendingIdeas.length;

  // Snapshot preview items
  const topActionItems = useMemo(() => {
    const items: {
      id: string;
      title: string;
      subtitle: string;
      chipLabel: string;
      tone: StatusTone;
      icon: string;
    }[] = [];

    for (const row of lateProjects) {
      if (items.length >= 3) break;
      items.push({
        id: `late-${row.project.id}`,
        title: row.project.name,
        subtitle: `${row.project.currentStage} · ${row.captain ? row.captain.name : 'Unassigned'}`,
        chipLabel: `Late +${row.sla.overdueWorkingDays}d`,
        tone: 'breached',
        icon: 'schedule',
      });
    }
    for (const row of awaitingApprovalProjects) {
      if (items.length >= 3) break;
      items.push({
        id: `gate-${row.project.id}`,
        title: row.project.name,
        subtitle: `${row.project.currentStage} · Gate ${row.stageDef?.gate ?? 'Admin'}`,
        chipLabel: 'Gate Pending',
        tone: 'track',
        icon: 'verified_user',
      });
    }
    for (const idea of pendingIdeas) {
      if (items.length >= 3) break;
      items.push({
        id: `idea-${idea.id}`,
        title: idea.title,
        subtitle: `${idea.proposerName} · ${idea.proposerTeam}`,
        chipLabel: 'Idea Review',
        tone: 'brand',
        icon: 'lightbulb',
      });
    }
    return items;
  }, [lateProjects, awaitingApprovalProjects, pendingIdeas]);

  const stageCounts = useMemo(() => {
    return stages.map((stage, index) => ({
      stage,
      index,
      count: visibleProjects.filter((p) => p.currentStage === stage.id).length,
    }));
  }, [stages, visibleProjects]);

  const latestIdeas = useMemo(() => {
    return [...visibleIdeas]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 3);
  }, [visibleIdeas]);

  const q = searchQuery.trim().toLowerCase();
  const filteredRows = enrichedProjects.filter((row) => {
    if (radarFilter === 'late' && !row.sla.isLate) return false;
    if (radarFilter === 'awaiting' && !row.awaitingGate && !row.captainOwnPendingAdmin) return false;
    if (radarFilter === 'onhold' && row.project.status !== 'On Hold') return false;
    if (radarFilter === 'active' && row.project.status !== 'Active') return false;
    if (!q) return true;
    return (
      row.project.name.toLowerCase().includes(q) ||
      row.project.currentStage.toLowerCase().includes(q) ||
      (row.captain?.name.toLowerCase().includes(q) ?? false) ||
      (row.stageDef?.defaultOwner.toLowerCase().includes(q) ?? false)
    );
  });

  const handleInspectProject = (projectId: string) => {
    onOpenProject(projectId, innerScrollRef.current?.scrollTop ?? 0);
  };

  const handleInspectIdea = (ideaId: string) => {
    const scrollPos = innerScrollRef.current?.scrollTop ?? 0;
    if (onOpenIdea) {
      onOpenIdea(ideaId, scrollPos);
    } else {
      onNavigate('ideas');
    }
  };

  const handleSelectTab = (tab: OverviewTab) => {
    setActiveTab(tab);
    setSelectedCard(null);
  };

  const handleToggleCard = (cardId: OverviewCardId) => {
    setSelectedCard((prev) => (prev === cardId ? null : cardId));
  };

  const tabs: { id: OverviewTab; label: string; icon: string; count?: number }[] = [
    { id: 'overview', label: 'Overview', icon: 'dashboard' },
    { id: 'action', label: 'Action Required', icon: 'notifications_active', count: actionRequiredCount },
    {
      id: 'workload',
      label: 'Workload & Holds',
      icon: 'monitoring',
      count: overloadedEmployees.length + onHoldProjects.length,
    },
    { id: 'projects', label: 'All Projects', icon: 'table_rows', count: visibleProjects.length },
    { id: 'ideas', label: 'Ideas Queue', icon: 'lightbulb', count: visibleIdeas.length },
  ];

  const onTrackActiveShare =
    activeProjects.length > 0
      ? Math.round(((activeProjects.length - lateProjects.length) / activeProjects.length) * 100)
      : 100;

  return (
    <div className="ov-root min-w-0">
      <h1 className="sr-only">Idea &amp; Project Tracker Overview</h1>

      {/* Sticky Section Tabs (Scroll sideways on mobile) */}
      <div className="sticky top-[calc(3.75rem+env(safe-area-inset-top))] lg:static z-20 -mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 py-1.5 bg-canvas/95 backdrop-blur-sm lg:bg-transparent shrink-0">
        <nav
          role="tablist"
          aria-label="Overview sections"
          className="segmented-tabs"
        >
          {tabs.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleSelectTab(tab.id)}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg border font-label text-[clamp(11.5px,0.82vw,12.5px)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-nav-active-bg text-nav-active-ink border-brand/45 font-semibold'
                    : 'bg-surface text-ink-muted border-line hover:text-ink hover:bg-surface-subtle'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[16px] shrink-0 ${
                    isSelected ? 'text-brand-ink' : 'text-ink-subtle'
                  }`}
                >
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10.5px] leading-none font-semibold tabular-nums ${
                      isSelected
                        ? 'bg-brand text-brand-on'
                        : 'bg-surface-subtle text-ink-muted'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* TAB 1: OVERVIEW (KPI Cards + Tracker Snapshot) */}
      {activeTab === 'overview' && (
        <div
          role="tabpanel"
          aria-label="Overview summary"
          className="ov-summary"
        >
          {/* KPI Summary Cards */}
          {selectedCard === null && (
            <section
              aria-label="Tracker overview KPIs"
              className="ov-kpis grid grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0"
            >
              {/* KPI 1: Late (SLA Breached) */}
              <button
                type="button"
                onClick={() => handleToggleCard('late')}
                className={`pm-card pm-card-interactive text-left p-3 lg:p-3.5 flex flex-col justify-between gap-2 ${
                  lateProjects.length > 0 ? 'border-breached-border' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-label text-[11.5px] font-medium text-ink-muted">
                      Late (SLA Breached)
                    </p>
                    <p
                      className={`font-headline font-extrabold text-[clamp(24px,2vw,30px)] leading-[1.08] tabular-nums mt-1 ${
                        lateProjects.length > 0 ? 'text-breached-ink' : 'text-ink'
                      }`}
                    >
                      {lateProjects.length}
                    </p>
                  </div>
                  <div
                    className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                      lateProjects.length > 0
                        ? 'bg-breached-bg border-breached-border text-breached-ink'
                        : 'bg-done-bg border-done-border text-done-ink'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[19px]">schedule</span>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-label tabular-nums">
                    <span className="inline-flex items-center gap-1 text-ink-muted truncate">
                      <HealthDot tone={lateProjects.length > 0 ? 'breached' : 'done'} size="sm" />
                      {lateProjects.length > 0
                        ? `${lateProjects.length} of ${activeProjects.length} active`
                        : 'All SLAs on schedule'}
                    </span>
                    <span className="text-ink-subtle shrink-0">{onTrackActiveShare}% on track</span>
                  </div>
                  <ProgressBar
                    value={activeProjects.length - lateProjects.length}
                    max={Math.max(1, activeProjects.length)}
                    tone={lateProjects.length > 0 ? 'breached' : 'done'}
                    height="xs"
                  />
                </div>
              </button>

              {/* KPI 2: Awaiting Approval */}
              <button
                type="button"
                onClick={() => handleToggleCard('awaiting')}
                className="pm-card pm-card-interactive text-left p-3 lg:p-3.5 flex flex-col justify-between gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-label text-[11.5px] font-medium text-ink-muted">
                      Awaiting Approval
                    </p>
                    <p className="font-headline font-extrabold text-[clamp(24px,2vw,30px)] leading-[1.08] text-ink tabular-nums mt-1">
                      {awaitingTotalCount}
                    </p>
                  </div>
                  <div className="w-9 h-9 rounded-lg bg-track-bg border border-track-border text-track-ink flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[19px]">verified_user</span>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-label tabular-nums">
                    <span className="inline-flex items-center gap-1 text-ink-muted truncate">
                      <HealthDot tone={awaitingTotalCount > 0 ? 'track' : 'done'} size="sm" />
                      {awaitingApprovalProjects.length} gates · {pendingIdeas.length} ideas
                    </span>
                    <span className="text-brand-ink font-semibold shrink-0">Review</span>
                  </div>
                  <ProgressBar
                    value={awaitingApprovalProjects.length}
                    max={Math.max(1, awaitingTotalCount)}
                    tone="track"
                    height="xs"
                  />
                </div>
              </button>

              {/* KPI 3: On Hold */}
              <button
                type="button"
                onClick={() => handleToggleCard('onhold')}
                className="pm-card pm-card-interactive text-left p-3 lg:p-3.5 flex flex-col justify-between gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-label text-[11.5px] font-medium text-ink-muted">
                      On Hold (SLA Paused)
                    </p>
                    <p className="font-headline font-extrabold text-[clamp(24px,2vw,30px)] leading-[1.08] text-ink tabular-nums mt-1">
                      {onHoldProjects.length}
                    </p>
                  </div>
                  <div className="w-9 h-9 rounded-lg bg-hold-bg border border-hold-border text-hold-ink flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[19px]">pause_circle</span>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-label tabular-nums">
                    <span className="inline-flex items-center gap-1 text-ink-muted truncate">
                      <HealthDot tone="hold" size="sm" />
                      {activeProjects.length} active running
                    </span>
                    <span className="text-ink-subtle shrink-0">
                      {visibleProjects.length} total
                    </span>
                  </div>
                  <ProgressBar
                    value={activeProjects.length}
                    max={Math.max(1, visibleProjects.length)}
                    tone="brand"
                    height="xs"
                  />
                </div>
              </button>

              {/* KPI 4: Overloaded (>2 Active) */}
              <button
                type="button"
                onClick={() => handleToggleCard('overloaded')}
                className={`pm-card pm-card-interactive text-left p-3 lg:p-3.5 flex flex-col justify-between gap-2 ${
                  overloadedEmployees.length > 0 ? 'border-risk-border' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-label text-[11.5px] font-medium text-ink-muted">
                      Overloaded (&gt;2 Active)
                    </p>
                    <p
                      className={`font-headline font-extrabold text-[clamp(24px,2vw,30px)] leading-[1.08] tabular-nums mt-1 ${
                        overloadedEmployees.length > 0 ? 'text-risk-ink' : 'text-ink'
                      }`}
                    >
                      {overloadedEmployees.length}
                    </p>
                  </div>
                  <div
                    className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                      overloadedEmployees.length > 0
                        ? 'bg-risk-bg border-risk-border text-risk-ink'
                        : 'bg-done-bg border-done-border text-done-ink'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[19px]">warning</span>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-label tabular-nums">
                    <span className="inline-flex items-center gap-1 text-ink-muted truncate">
                      <HealthDot
                        tone={overloadedEmployees.length > 0 ? 'risk' : 'done'}
                        size="sm"
                      />
                      {overloadedEmployees.length > 0
                        ? `${overloadedEmployees.length} of ${activeEmployees.length} staff`
                        : 'Capacity balanced'}
                    </span>
                    <span className="text-brand-ink font-semibold shrink-0">Rebalance</span>
                  </div>
                  <ProgressBar
                    value={activeEmployees.length - overloadedEmployees.length}
                    max={Math.max(1, activeEmployees.length)}
                    tone={overloadedEmployees.length > 0 ? 'risk' : 'done'}
                    height="xs"
                  />
                </div>
              </button>
            </section>
          )}

          {/* Selected Card Drilldown View OR Rich 2x2 Tracker Snapshot */}
          {selectedCard === 'late' && (
            <section
              aria-label="Late projects list"
              className="pm-card border-breached-border p-3.5 lg:p-4 flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-line shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedCard(null)}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[17px]">arrow_back</span>
                    <span>Back</span>
                  </button>
                  <div className="min-w-0">
                    <h2 className="font-headline text-[clamp(15px,1.1vw,16px)] leading-tight text-breached-ink truncate tabular-nums">
                      Late (SLA Breached) · {lateProjects.length}{' '}
                      {lateProjects.length === 1 ? 'item' : 'items'}
                    </h2>
                    <p className="font-body text-[12px] text-ink-muted">
                      Projects whose active stage working days have exceeded the SLA target.
                    </p>
                  </div>
                </div>
              </div>

              {lateProjects.length === 0 ? (
                <EmptyState
                  icon="check_circle"
                  title="All SLAs healthy"
                  description="All active projects are currently within stage SLA targets."
                  compact
                />
              ) : (
                <div
                  ref={innerScrollRef}
                  className="divide-y divide-line border border-line rounded-xl no-scrollbar"
                >
                  {lateProjects.map(({ project, sla, captain, stageDef }) => (
                    <div
                      key={project.id}
                      className="p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-breached-bg/35"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-label text-label-md font-semibold text-ink">
                            {project.name}
                          </p>
                          <StatusChip
                            tone="breached"
                            icon="schedule"
                            label={`Late +${sla.overdueWorkingDays}d`}
                          />
                        </div>
                        <p className="font-body text-[12px] text-ink-muted tabular-nums">
                          {sla.elapsedWorkingDays}/{sla.slaDays} working days · Stage:{' '}
                          {project.currentStage} · Captain: {captain ? captain.name : 'Unassigned'}{' '}
                          · Owner: {stageDef?.defaultOwner ?? 'Captain'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleInspectProject(project.id)}
                        className="min-h-[34px] inline-flex items-center justify-center gap-1 px-3 py-1 rounded-lg bg-danger-solid hover:bg-danger-solid-hover text-danger-on font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
                      >
                        <span>Inspect</span>
                        <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {selectedCard === 'awaiting' && (
            <section
              aria-label="Awaiting approval items"
              className="pm-card border-track-border p-3.5 lg:p-4 flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-line shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedCard(null)}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[17px]">arrow_back</span>
                    <span>Back</span>
                  </button>
                  <div className="min-w-0">
                    <h2 className="font-headline text-[clamp(15px,1.1vw,16px)] leading-tight text-ink truncate tabular-nums">
                      Awaiting Approval · {awaitingTotalCount}{' '}
                      {awaitingTotalCount === 1 ? 'item' : 'items'}
                    </h2>
                    <p className="font-body text-[12px] text-ink-muted tabular-nums">
                      {awaitingApprovalProjects.length} project gates or Admin reviews ·{' '}
                      {pendingIdeas.length} submitted ideas awaiting approval
                    </p>
                  </div>
                </div>
              </div>

              {awaitingTotalCount === 0 ? (
                <EmptyState
                  icon="verified"
                  title="Queue clear"
                  description="No project gates or ideas are awaiting approval right now."
                  compact
                />
              ) : (
                <div
                  ref={innerScrollRef}
                  className="divide-y divide-line border border-line rounded-xl no-scrollbar"
                >
                  {awaitingApprovalProjects.map(
                    ({ project, stageDef, awaitingGate, captain }) => (
                      <div
                        key={`await-proj-${project.id}`}
                        className="p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-label text-label-md font-semibold text-ink">
                              {project.name}
                            </p>
                            <StatusChip
                              tone="track"
                              icon="verified_user"
                              label={
                                awaitingGate
                                  ? `${stageDef?.gate ?? 'Admin'} Gate`
                                  : 'Admin Review'
                              }
                            />
                          </div>
                          <p className="font-body text-[12px] text-ink-muted">
                            Stage: {project.currentStage} · Captain:{' '}
                            {captain ? captain.name : 'No Captain'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleInspectProject(project.id)}
                          className="min-h-[34px] inline-flex items-center justify-center gap-1 px-3 py-1 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
                        >
                          <span>Inspect</span>
                          <span className="material-symbols-outlined text-[15px]">
                            arrow_forward
                          </span>
                        </button>
                      </div>
                    ),
                  )}

                  {pendingIdeas.map((idea) => (
                    <div
                      key={`await-idea-${idea.id}`}
                      className="p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-label text-label-md font-semibold text-ink">
                            Idea: {idea.title}
                          </p>
                          <StatusChip tone="brand" icon="lightbulb" label="Submitted Idea" />
                        </div>
                        <p className="font-body text-[12px] text-ink-muted tabular-nums">
                          {idea.domain} · Owner: {idea.proposerName} ({idea.proposerTeam}) ·{' '}
                          {idea.createdAt}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleInspectIdea(idea.id)}
                        className="min-h-[34px] inline-flex items-center justify-center gap-1 px-3 py-1 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
                      >
                        <span>Inspect</span>
                        <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {selectedCard === 'onhold' && (
            <section
              aria-label="On hold projects"
              className="pm-card p-3.5 lg:p-4 flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-line shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedCard(null)}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[17px]">arrow_back</span>
                    <span>Back</span>
                  </button>
                  <div className="min-w-0">
                    <h2 className="font-headline text-[clamp(15px,1.1vw,16px)] leading-tight text-ink truncate tabular-nums">
                      On Hold (SLA Paused) · {onHoldProjects.length}{' '}
                      {onHoldProjects.length === 1 ? 'project' : 'projects'}
                    </h2>
                    <p className="font-body text-[12px] text-ink-muted">
                      Projects paused with logged blocker reasons and target resume dates.
                    </p>
                  </div>
                </div>
              </div>

              {onHoldProjects.length === 0 ? (
                <EmptyState
                  icon="play_circle"
                  title="No paused projects"
                  description="All active projects are moving through workflow stages."
                  compact
                />
              ) : (
                <div
                  ref={innerScrollRef}
                  className="divide-y divide-line border border-line rounded-xl no-scrollbar"
                >
                  {onHoldProjects.map(({ project, captain, sla }) => (
                    <div
                      key={project.id}
                      className="p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-surface-subtle/40"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-label text-label-md font-semibold text-ink">
                            {project.name}
                          </p>
                          <StatusChip
                            tone="hold"
                            icon="pause_circle"
                            label={`Paused ${sla.elapsedWorkingDays}/${sla.slaDays}d`}
                          />
                        </div>
                        <p className="font-body text-[12px] text-ink-muted tabular-nums">
                          Stage: {project.currentStage} · Resume: {project.resumeDate || 'TBD'} ·
                          Reason: {project.onHoldReason || 'Pending update'} · Captain:{' '}
                          {captain ? captain.name : 'Unassigned'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleInspectProject(project.id)}
                        className="min-h-[34px] inline-flex items-center justify-center gap-1 px-3 py-1 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
                      >
                        <span>Inspect</span>
                        <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {selectedCard === 'overloaded' && (
            <OverloadedRebalancePanel
              employees={employees}
              visibleProjects={visibleProjects}
              activeCountMap={activeCountMap}
              session={session}
              activityLog={activityLog}
              simulatedEmails={simulatedEmails}
              onBack={() => setSelectedCard(null)}
              onConfirmReassign={(payload) => onReassignOverloadedWork?.(payload)}
            />
          )}

          {/* Rich 2x2 Tracker Snapshot Grid */}
          {selectedCard === null && (
            <section
              aria-label="Tracker Snapshot"
              className="ov-snapshot grid gap-2.5 md:grid-cols-2"
            >
              {/* Snapshot 1: Action Required (Top 3) */}
              <article
                role="button"
                tabIndex={0}
                onClick={() => handleSelectTab('action')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectTab('action');
                  }
                }}
                className="pm-card pm-card-interactive cursor-pointer text-left p-3 flex flex-col gap-2 min-w-0 overflow-hidden"
              >
                <div className="flex items-center justify-between gap-2 shrink-0">
                  <span className="inline-flex items-center gap-1.5 font-headline text-[14px] font-bold text-ink truncate">
                    <span className="material-symbols-outlined text-[18px] text-breached-ink shrink-0">
                      notifications_active
                    </span>
                    <span className="truncate">Action Required</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-label text-[12px] text-brand-ink font-semibold tabular-nums whitespace-nowrap shrink-0">
                    <span>
                      {actionRequiredCount > 3
                        ? `View all (${actionRequiredCount})`
                        : `${actionRequiredCount} ${actionRequiredCount === 1 ? 'item' : 'items'}`}
                    </span>
                    <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                  </span>
                </div>

                {topActionItems.length === 0 ? (
                  <div className="flex-1 min-h-0 flex items-center justify-center py-3 text-center border border-line rounded-lg bg-surface-subtle/35 px-3">
                    <p className="font-body text-[12px] text-ink-muted">
                      No overdue SLAs or pending approvals right now.
                    </p>
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar divide-y divide-line border border-line rounded-lg bg-surface-subtle/35">
                    {topActionItems.map((item) => (
                      <div
                        key={item.id}
                        className="min-h-[44px] px-2.5 py-1.5 flex items-center justify-between gap-2 min-w-0"
                      >
                        <div className="min-w-0">
                          <p className="font-label text-[12px] leading-[16px] font-semibold text-ink truncate">
                            {item.title}
                          </p>
                          <p className="font-body text-[11px] leading-[14px] text-ink-muted truncate">
                            {item.subtitle}
                          </p>
                        </div>
                        <StatusChip tone={item.tone} icon={item.icon} label={item.chipLabel} />
                      </div>
                    ))}
                  </div>
                )}
              </article>

              {/* Snapshot 2: Workload & Holds (At most 3 people, compact ~44px rows) */}
              <article
                role="button"
                tabIndex={0}
                onClick={() => handleSelectTab('workload')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectTab('workload');
                  }
                }}
                className="pm-card pm-card-interactive cursor-pointer text-left p-3 flex flex-col gap-2 min-w-0 overflow-hidden"
              >
                <div className="flex items-center justify-between gap-2 shrink-0">
                  <span className="inline-flex items-center gap-1.5 font-headline text-[14px] font-bold text-ink truncate">
                    <span className="material-symbols-outlined text-[18px] text-risk-ink shrink-0">
                      monitoring
                    </span>
                    <span className="truncate">Workload &amp; Holds</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-label text-[12px] text-brand-ink font-semibold tabular-nums whitespace-nowrap shrink-0">
                    <span>
                      {activeEmployees.length > 3
                        ? `View all (${activeEmployees.length})`
                        : `${overloadedEmployees.length} over · ${onHoldProjects.length} hold`}
                    </span>
                    <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                  </span>
                </div>

                {topLoadedEmployees.length === 0 ? (
                  <div className="flex-1 min-h-0 flex items-center justify-center py-3 text-center border border-line rounded-lg bg-surface-subtle/35 px-3">
                    <p className="font-body text-[12px] text-ink-muted">
                      No active employee allocations recorded.
                    </p>
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar divide-y divide-line border border-line rounded-lg bg-surface-subtle/35">
                    {topLoadedEmployees.map(({ employee, projects: list }) => {
                      const isOver = list.length > 2;
                      return (
                        <div
                          key={employee.id}
                          className="min-h-[44px] px-2.5 py-1.5 flex flex-col justify-center gap-1 min-w-0"
                        >
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              <Avatar
                                name={employee.name}
                                size="xs"
                                accent={isOver ? 'risk' : 'neutral'}
                              />
                              <span className="font-label text-[12px] leading-[16px] font-semibold text-ink truncate">
                                {employee.name}
                              </span>
                              <span className="font-body text-[11px] leading-[15px] text-ink-muted truncate shrink-0">
                                · {employee.functionalTeam}
                              </span>
                            </div>
                            <span
                              className={`font-label text-[11px] leading-[15px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                                isOver ? 'text-breached-ink' : 'text-ink-muted'
                              }`}
                            >
                              {list.length} of 2 projects
                            </span>
                          </div>
                          <ProgressBar
                            value={list.length}
                            max={2}
                            tone={isOver ? 'breached' : list.length === 2 ? 'risk' : 'track'}
                            height="xs"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </article>

              {/* Snapshot 3: All Projects (Stage counts segmented bar) */}
              <article
                role="button"
                tabIndex={0}
                onClick={() => handleSelectTab('projects')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectTab('projects');
                  }
                }}
                className="pm-card pm-card-interactive cursor-pointer text-left p-3 flex flex-col gap-2 min-w-0 overflow-hidden"
              >
                <div className="flex items-center justify-between gap-2 shrink-0">
                  <span className="inline-flex items-center gap-1.5 font-headline text-[14px] font-bold text-ink truncate">
                    <span className="material-symbols-outlined text-[18px] text-brand-ink shrink-0">
                      table_rows
                    </span>
                    <span className="truncate">All Projects</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-label text-[12px] text-brand-ink font-semibold tabular-nums whitespace-nowrap shrink-0">
                    <span>
                      {visibleProjects.length > 3
                        ? `View all (${visibleProjects.length})`
                        : `${visibleProjects.length} ${visibleProjects.length === 1 ? 'project' : 'projects'}`}
                    </span>
                    <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                  </span>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar border border-line rounded-lg bg-surface-subtle/35 p-2.5 flex flex-col">
                  {visibleProjects.length === 0 ? (
                    <p className="font-body text-[12px] text-ink-muted text-center py-2 my-auto">
                      No active projects in the pipeline yet.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2 my-auto">
                      <div
                        className="h-3 w-full rounded-full overflow-hidden flex bg-surface-subtle border border-line shrink-0"
                        aria-label="Project distribution across stages"
                      >
                        {stageCounts
                          .filter((s) => s.count > 0)
                          .map(({ stage, index, count }) => (
                            <div
                              key={stage.id}
                              style={{ width: `${(count / visibleProjects.length) * 100}%` }}
                              title={`${stage.id}: ${count}`}
                              className={`h-full pm-stage-seg-${index % 8} border-r border-surface last:border-r-0`}
                            />
                          ))}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-2.5 gap-y-1.5">
                        {stageCounts.map(({ stage, index, count }) => (
                          <div
                            key={stage.id}
                            className="flex items-center justify-between gap-1.5 min-w-0 text-[11px]"
                          >
                            <span className="flex items-center gap-1.5 min-w-0 text-ink-muted">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 pm-stage-seg-${index % 8}`}
                                aria-hidden="true"
                              />
                              <span className="truncate">{stage.id}</span>
                            </span>
                            <span className="font-label font-semibold text-ink tabular-nums shrink-0">
                              {count}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </article>

              {/* Snapshot 4: Ideas Queue (Latest 3 ideas) */}
              <article
                role="button"
                tabIndex={0}
                onClick={() => handleSelectTab('ideas')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectTab('ideas');
                  }
                }}
                className="pm-card pm-card-interactive cursor-pointer text-left p-3 flex flex-col gap-2 min-w-0 overflow-hidden"
              >
                <div className="flex items-center justify-between gap-2 shrink-0">
                  <span className="inline-flex items-center gap-1.5 font-headline text-[14px] font-bold text-ink truncate">
                    <span className="material-symbols-outlined text-[18px] text-brand-ink shrink-0">
                      lightbulb
                    </span>
                    <span className="truncate">Ideas Queue</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-label text-[12px] text-brand-ink font-semibold tabular-nums whitespace-nowrap shrink-0">
                    <span>
                      {visibleIdeas.length > 3
                        ? `View all (${visibleIdeas.length})`
                        : `${visibleIdeas.length} open`}
                    </span>
                    <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                  </span>
                </div>

                {latestIdeas.length === 0 ? (
                  <div className="flex-1 min-h-0 flex items-center justify-center py-3 text-center border border-line rounded-lg bg-surface-subtle/35 px-3">
                    <p className="font-body text-[12px] text-ink-muted">
                      No open pre-project ideas in the queue.
                    </p>
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar divide-y divide-line border border-line rounded-lg bg-surface-subtle/35">
                    {latestIdeas.map((idea) => {
                      const ideaTone: StatusTone =
                        idea.status === 'Submitted'
                          ? 'track'
                          : idea.status === 'Changes Requested'
                            ? 'risk'
                            : 'breached';
                      return (
                        <div
                          key={idea.id}
                          className="min-h-[44px] px-2.5 py-1.5 flex items-center justify-between gap-2 min-w-0"
                        >
                          <div className="min-w-0">
                            <p className="font-label text-[12px] leading-[16px] font-semibold text-ink truncate">
                              {idea.title}
                            </p>
                            <p className="font-body text-[11px] leading-[14px] text-ink-muted truncate tabular-nums">
                              {idea.proposerName} · {idea.proposerTeam} · {idea.createdAt}
                            </p>
                          </div>
                          <StatusChip tone={ideaTone} label={idea.status} />
                        </div>
                      );
                    })}
                  </div>
                )}
              </article>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: ACTION REQUIRED */}
      {activeTab === 'action' && (
        <section
          role="tabpanel"
          aria-label="Action Required Now"
          className="pm-card p-3.5 lg:p-4 flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div>
              <h2 className="font-headline text-[clamp(15px,1.1vw,16px)] text-ink">
                Action Required Now
              </h2>
              <p className="font-body text-[12px] text-ink-muted">
                Immediate overdue SLAs, pending stage gates, and ideas awaiting decision.
              </p>
            </div>
            <span className="font-label text-label-sm text-ink-muted tabular-nums">
              {actionRequiredCount} items
            </span>
          </div>

          <div
            ref={innerScrollRef}
            className="divide-y divide-line border border-line rounded-xl no-scrollbar"
          >
            {lateProjects.map(({ project, sla, captain }) => (
              <div
                key={`late-${project.id}`}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-breached-bg/35"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-label text-label-md font-semibold text-ink truncate">
                      {project.name}
                    </p>
                    <StatusChip
                      tone="breached"
                      icon="schedule"
                      label={`Late +${sla.overdueWorkingDays}d`}
                    />
                  </div>
                  <p className="font-body text-[12px] text-ink-muted tabular-nums">
                    {project.currentStage} · {captain ? `Captain: ${captain.name}` : 'No Captain'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleInspectProject(project.id)}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-danger-solid hover:bg-danger-solid-hover text-danger-on font-label text-label-sm font-semibold whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  Inspect
                </button>
              </div>
            ))}

            {awaitingApprovalProjects.map(({ project, stageDef, awaitingGate }) => (
              <div
                key={`gate-${project.id}`}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-label text-label-md font-semibold text-ink truncate">
                      {project.name}
                    </p>
                    <StatusChip
                      tone="track"
                      icon="verified_user"
                      label={
                        awaitingGate
                          ? `Awaiting ${stageDef?.gate ?? 'Admin'} Gate`
                          : 'Admin Review'
                      }
                    />
                  </div>
                  <p className="font-body text-[12px] text-ink-muted">
                    Stage: {project.currentStage}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleInspectProject(project.id)}
                  className="min-h-[34px] px-3 py-1 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  Inspect
                </button>
              </div>
            ))}

            {pendingIdeas.map((idea) => (
              <div
                key={`idea-${idea.id}`}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-label text-label-md font-semibold text-ink truncate">
                      Idea: {idea.title}
                    </p>
                    <StatusChip tone="brand" icon="lightbulb" label="Submitted" />
                  </div>
                  <p className="font-body text-[12px] text-ink-muted tabular-nums">
                    Submitted by {idea.proposerName} ({idea.proposerTeam}) · {idea.createdAt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleInspectIdea(idea.id)}
                  className="min-h-[34px] px-3 py-1 rounded-lg border border-line bg-surface hover:bg-surface-subtle font-label text-label-sm text-ink whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  Inspect
                </button>
              </div>
            ))}

            {actionRequiredCount === 0 && (
              <div className="p-6 text-center font-body text-body-sm text-ink-muted">
                No overdue projects or pending approvals right now.
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 3: WORKLOAD & HOLDS */}
      {activeTab === 'workload' && (
        <section
          role="tabpanel"
          aria-label="Workload Alerts and Paused SLA Watch"
          className="pm-card p-3.5 lg:p-4 flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div>
              <h2 className="font-headline text-[clamp(15px,1.1vw,16px)] text-ink">
                Workload Alerts &amp; Paused SLA Watch
              </h2>
              <p className="font-body text-[12px] text-ink-muted">
                Team members above 2 active projects and projects with paused SLA clocks.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('teams')}
              className="font-label text-label-sm text-brand-ink font-semibold hover:underline whitespace-nowrap"
            >
              Manage teams
            </button>
          </div>

          <div
            ref={innerScrollRef}
            className="space-y-2.5 no-scrollbar"
          >
            {overloadedEmployees.map(({ employee, projects: list }) => (
              <div
                key={employee.id}
                className="rounded-xl border border-risk-border bg-risk-bg/45 p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar name={employee.name} size="sm" accent="risk" />
                    <p className="font-label text-label-md font-semibold text-ink truncate">
                      {employee.name} · {employee.functionalTeam}
                    </p>
                  </div>
                  <StatusChip
                    tone="breached"
                    icon="warning"
                    label={`${list.length} of 2 projects`}
                  />
                </div>
                <ProgressBar value={list.length} max={2} tone="breached" height="xs" />
                <p className="font-body text-[12px] text-ink-muted">
                  Assigned to: {list.map((p) => p.name).join(' · ')}
                </p>
              </div>
            ))}

            {onHoldProjects.map(({ project, captain }) => (
              <div
                key={`hold-${project.id}`}
                className="rounded-xl border border-line bg-surface-subtle/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-label text-label-md font-semibold text-ink">
                      {project.name}
                    </p>
                    <StatusChip tone="hold" icon="pause_circle" label="On Hold" />
                  </div>
                  <p className="font-body text-[12px] text-ink-muted">
                    Reason: {project.onHoldReason} · Resume target:{' '}
                    <span className="tabular-nums font-medium">{project.resumeDate}</span> ·{' '}
                    {captain ? captain.name : 'No Captain'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleInspectProject(project.id)}
                  className="min-h-[34px] px-3 py-1 rounded-lg border border-line bg-surface hover:bg-surface-subtle font-label text-label-sm text-ink whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  Inspect
                </button>
              </div>
            ))}

            {overloadedEmployees.length === 0 && onHoldProjects.length === 0 && (
              <EmptyState
                icon="check_circle"
                title="Capacity healthy"
                description="All team allocations are within the 2-active-project guideline and no projects are paused."
                compact
              />
            )}
          </div>
        </section>
      )}

      {/* TAB 4: ALL PROJECTS */}
      {activeTab === 'projects' && (
        <section
          role="tabpanel"
          aria-label="Every Project at a Glance"
          className="pm-card overflow-hidden flex flex-col"
        >
          <div className="p-3.5 lg:p-4 border-b border-line flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 shrink-0">
            <div>
              <h2 className="font-headline text-[clamp(15px,1.1vw,16px)] text-ink">
                Every Project at a Glance
              </h2>
              <p className="font-body text-[12px] text-ink-muted">
                Stage, owner, substage completion, status, and working-day SLA tracking.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
              <div className="relative">
                <span className="material-symbols-outlined text-body-lg text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                  search
                </span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search project, stage, owner..."
                  aria-label="Search projects in overview"
                  className="pl-9 pr-3 py-1.5 w-full sm:w-52 rounded-lg border border-line bg-surface text-body-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-surface-subtle border border-line overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'late', label: 'Late' },
                    { id: 'awaiting', label: 'Awaiting' },
                    { id: 'onhold', label: 'On Hold' },
                    { id: 'active', label: 'Active' },
                  ] as const
                ).map((filterItem) => (
                  <button
                    key={filterItem.id}
                    type="button"
                    onClick={() => setRadarFilter(filterItem.id)}
                    className={`px-2.5 py-1 rounded-md font-label text-label-sm transition-colors whitespace-nowrap shrink-0 ${
                      radarFilter === filterItem.id
                        ? 'bg-brand text-brand-on font-semibold'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {filterItem.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Mobile Card List (< md) */}
          <div className="md:hidden divide-y divide-line">
            {filteredRows.length === 0 ? (
              <div className="p-6 text-center text-body-sm text-ink-muted">
                No projects match this filter.
              </div>
            ) : (
              filteredRows.map(
                ({
                  project,
                  stageDef,
                  stageIdx,
                  sla,
                  captain,
                  substages,
                  approvedCount,
                  awaitingGate,
                }) => {
                  const slaTone = getSlaTone(sla.health);
                  const slaLabel =
                    sla.health === 'Late'
                      ? `Late +${sla.overdueWorkingDays}d`
                      : sla.health === 'Paused'
                        ? `Paused ${sla.elapsedWorkingDays}/${sla.slaDays}d`
                        : sla.health === 'Completed'
                          ? 'Closed'
                          : `${sla.health} ${sla.elapsedWorkingDays}/${sla.slaDays}d`;

                  return (
                    <div key={project.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-label text-label-md font-semibold text-ink">
                            {project.name}
                          </p>
                          <p className="text-[12px] text-ink-muted line-clamp-2">
                            {project.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleInspectProject(project.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
                        >
                          <span>Inspect</span>
                          <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[12px] pt-1">
                        <div>
                          <p className="text-ink-muted">Stage</p>
                          <p className="font-label text-ink tabular-nums">
                            {stageIdx + 1}. {project.currentStage} ({approvedCount}/{substages.length})
                          </p>
                        </div>
                        <div>
                          <p className="text-ink-muted mb-0.5">SLA Clock</p>
                          <StatusChip tone={slaTone} label={slaLabel} />
                        </div>
                        <div>
                          <p className="text-ink-muted">Captain</p>
                          <p className="font-label text-ink">
                            {captain ? captain.name : 'No Captain'}
                          </p>
                        </div>
                        <div>
                          <p className="text-ink-muted">Status</p>
                          <p className="font-label text-ink">
                            {project.status}
                            {awaitingGate ? ` · Gate (${stageDef?.gate ?? 'Admin'})` : ''}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                },
              )
            )}
          </div>

          {/* Tablet / Desktop Table (>= md) */}
          <div
            ref={innerScrollRef}
            className="hidden md:block overflow-x-auto no-scrollbar"
          >
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-surface-subtle">
                <tr className="border-b border-line font-label text-label-sm text-ink-muted">
                  <th className="py-2.5 px-3.5">Project</th>
                  <th className="py-2.5 px-3.5">Stage &amp; Substages</th>
                  <th className="py-2.5 px-3.5">Owner &amp; Captain</th>
                  <th className="py-2.5 px-3.5">Status</th>
                  <th className="py-2.5 px-3.5 text-right">SLA Clock</th>
                  <th className="py-2.5 px-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line font-body text-body-sm">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-ink-muted">
                      No projects match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map(
                    ({
                      project,
                      stageDef,
                      stageIdx,
                      sla,
                      captain,
                      substages,
                      approvedCount,
                      awaitingGate,
                    }) => {
                      const slaTone = getSlaTone(sla.health);
                      const slaLabel =
                        sla.health === 'Late'
                          ? `Late (+${sla.overdueWorkingDays}d)`
                          : sla.health === 'Paused'
                            ? `Paused (${sla.elapsedWorkingDays}/${sla.slaDays}d)`
                            : sla.health === 'Completed'
                              ? 'Closed'
                              : `${sla.health} (${sla.elapsedWorkingDays}/${sla.slaDays}d)`;

                      const statusTone: StatusTone =
                        project.status === 'On Hold'
                          ? 'hold'
                          : project.status === 'Completed'
                            ? 'done'
                            : project.status === 'Cancelled'
                              ? 'breached'
                              : 'track';

                      return (
                        <tr
                          key={project.id}
                          className="hover:bg-surface-subtle/60 transition-colors"
                        >
                          <td className="py-2.5 px-3.5">
                            <p className="font-label text-label-md font-semibold text-ink">
                              {project.name}
                            </p>
                            <p className="text-[12px] text-ink-muted line-clamp-1">
                              {project.description}
                            </p>
                          </td>
                          <td className="py-2.5 px-3.5">
                            <p className="font-label text-label-sm text-ink tabular-nums">
                              {stageIdx + 1}. {project.currentStage}
                            </p>
                            <p className="text-[12px] text-ink-muted tabular-nums">
                              {approvedCount}/{substages.length} substages ·{' '}
                              {awaitingGate
                                ? `Gate pending (${stageDef?.gate ?? 'Admin'})`
                                : project.gateStatus === 'Approved'
                                  ? 'Gate approved'
                                  : `Gate: ${stageDef?.gate ?? 'Admin'}`}
                            </p>
                          </td>
                          <td className="py-2.5 px-3.5">
                            <div className="flex items-center gap-2">
                              <Avatar
                                name={captain ? captain.name : '?'}
                                size="xs"
                                accent={captain ? 'captain' : 'neutral'}
                              />
                              <div className="min-w-0">
                                <p className="font-label text-label-sm text-ink truncate">
                                  {captain ? captain.name : 'No Captain'}
                                </p>
                                <p className="text-[11.5px] text-ink-muted truncate">
                                  {stageDef?.defaultOwner ?? 'Captain'} · {project.members.length}{' '}
                                  members
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5">
                            <StatusChip tone={statusTone} label={project.status} />
                            {project.status === 'On Hold' && project.resumeDate && (
                              <p className="text-[11px] text-ink-muted tabular-nums mt-0.5">
                                Resume {project.resumeDate}
                              </p>
                            )}
                          </td>
                          <td className="py-2.5 px-3.5 text-right tabular-nums">
                            <div className="inline-flex flex-col items-end gap-0.5">
                              <StatusChip tone={slaTone} label={slaLabel} />
                              <span className="text-[11px] text-ink-subtle">
                                SLA {sla.slaDays} working days
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => handleInspectProject(project.id)}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold transition-colors whitespace-nowrap"
                            >
                              <span>Inspect</span>
                              <span className="material-symbols-outlined text-[15px]">
                                arrow_forward
                              </span>
                            </button>
                          </td>
                        </tr>
                      );
                    },
                  )
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 5: IDEAS QUEUE */}
      {activeTab === 'ideas' && (
        <section
          role="tabpanel"
          aria-label="Pre-Project Ideas Queue"
          className="pm-card p-3.5 lg:p-4 flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div>
              <h2 className="font-headline text-[clamp(15px,1.1vw,16px)] text-ink tabular-nums">
                Pre-Project Ideas Queue ({visibleIdeas.length})
              </h2>
              <p className="font-body text-[12px] text-ink-muted">
                Submitted, changes requested, and rejected proposals before project promotion.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ideas')}
              className="font-label text-label-sm text-brand-ink font-semibold hover:underline whitespace-nowrap"
            >
              Open Idea Approvals
            </button>
          </div>

          {visibleIdeas.length === 0 ? (
            <EmptyState
              icon="lightbulb"
              title="No pending ideas"
              description="No pre-project ideas are waiting in the queue."
              compact
            />
          ) : (
            <div
              ref={innerScrollRef}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 no-scrollbar items-start content-start"
            >
              {visibleIdeas.map((idea) => {
                const ideaTone: StatusTone =
                  idea.status === 'Submitted'
                    ? 'track'
                    : idea.status === 'Changes Requested'
                      ? 'risk'
                      : 'breached';

                return (
                  <div
                    key={idea.id}
                    className="pm-card p-3.5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center justify-between gap-2 text-[12px] font-label">
                        <StatusChip tone={ideaTone} label={idea.status} />
                        <span className="text-ink-muted tabular-nums">{idea.createdAt}</span>
                      </div>
                      <p className="font-label text-label-md font-semibold text-ink truncate">
                        {idea.title}
                      </p>
                      <p className="font-body text-[12px] text-ink-muted truncate">
                        Owner: {idea.proposerName} · {idea.proposerTeam}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-line flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleInspectIdea(idea.id)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-brand/40 text-brand-ink hover:bg-brand-tint font-label text-label-sm font-semibold whitespace-nowrap"
                      >
                        <span>Inspect</span>
                        <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
