import { PageHeader } from './PageHeader';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Dropdown } from '../../shared/components/Dropdown';
import {
  fetchAdminDashboardSummary,
  type AdminDashboardSummary,
} from '../services/adminDashboardService';
import {
  fetchProjectsByStage,
  type StageProjectItem,
} from '../services/adminProjectsService';
import {
  fetchProjectStages,
  isAbortError,
  type ProjectStageCardItem,
} from '../services/projectStagesService';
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
  findStageDefinitionForProject,
  getCaptain,
  getCurrentStageSubstages,
  getProjectSlaMetrics,
} from '../utils/workflow';
import {
  Avatar,
  EmptyState,
  ProgressBar,
  StatusChip,
  StatusTone,
} from './DesignPrimitives';
import { FAB } from './FAB';
import { KpiCardType, KpiDetailCard } from './KpiDetailCard';
import { LikeButton } from './LikeButton';
import { ProjectCard, ProjectCardSkeleton } from './ProjectCard';
import { ProjectInspector } from './ProjectInspector';
import { StageChips } from './StageChips';
import { StatCard } from './StatCard';

type ProjectViewMode = 'cards' | 'table';
type SlaHealthFilter = 'all' | 'On Track' | 'At Risk' | 'Late' | 'Paused' | 'Completed';
type ProjectSortOption = 'sla-urgency' | 'stage-order' | 'name' | 'progress' | 'likes';
type StageProjectSortOption = 'created-desc' | 'created-asc' | 'name';

function formatStageProjectDate(raw: string | null): string {
  if (!raw) return '—';
  const trimmed = raw.trim();
  if (!trimmed) return '—';
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  const parsed = dateOnlyMatch
    ? new Date(
        Number(dateOnlyMatch[1]),
        Number(dateOnlyMatch[2]) - 1,
        Number(dateOnlyMatch[3]),
      )
    : new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return trimmed;
  }
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getStageProjectTimestamp(raw: string | null): number {
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function handleStageCardListKeyDown(e: KeyboardEvent<HTMLDivElement>) {
  const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
  if (!keys.includes(e.key)) return;

  const tabs = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  if (tabs.length === 0) return;

  const currentIdx = tabs.indexOf(document.activeElement as HTMLButtonElement);
  if (currentIdx === -1) return;

  e.preventDefault();
  let nextIdx = currentIdx;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
    nextIdx = (currentIdx + 1) % tabs.length;
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
    nextIdx = (currentIdx - 1 + tabs.length) % tabs.length;
  } else if (e.key === 'Home') {
    nextIdx = 0;
  } else if (e.key === 'End') {
    nextIdx = tabs.length - 1;
  }
  tabs[nextIdx]?.focus();
}

const SLA_URGENCY_RANK: Record<string, number> = {
  Late: 0,
  'At Risk': 1,
  'On Track': 2,
  Paused: 3,
  Completed: 4,
  Cancelled: 5,
};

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
  projectsError?: string | null;
  onRetryProjects?: () => void;
  canExecuteAdminActions?: boolean;
  stagesRefreshSignal?: number;
  summaryRefreshSignal?: number;
}

export function ProjectsView({
  projects,
  stages = [],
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
  projectsError = null,
  onRetryProjects,
  canExecuteAdminActions = session.role === 'Admin',
  stagesRefreshSignal = 0,
  summaryRefreshSignal = 0,
}: ProjectsViewProps) {
  const canAdminAct = session.role === 'Admin' && canExecuteAdminActions;
  const [showArchived, setShowArchived] = useState(false);
  const [viewMode, setViewMode] = useState<ProjectViewMode>('cards');
  const [slaFilter, setSlaFilter] = useState<SlaHealthFilter>('all');
  const [sortBy, setSortBy] = useState<ProjectSortOption>('sla-urgency');
  const [stageSortBy, setStageSortBy] = useState<StageProjectSortOption>('created-desc');

  const [dashboardSummary, setDashboardSummary] = useState<AdminDashboardSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [summaryRefreshToken, setSummaryRefreshToken] = useState(0);

  const [apiStages, setApiStages] = useState<ProjectStageCardItem[] | null>(null);
  const [stagesLoading, setStagesLoading] = useState(true);
  const [stagesError, setStagesError] = useState<string | null>(null);
  const [stagesRefreshToken, setStagesRefreshToken] = useState(0);

  const [selectedStageCode, setSelectedStageCode] = useState<string | null>(null);
  const [stageProjects, setStageProjects] = useState<StageProjectItem[] | null>(null);
  const [stageProjectsLoading, setStageProjectsLoading] = useState(false);
  const [stageProjectsError, setStageProjectsError] = useState<string | null>(null);

  const stagesRef = useRef(stages);
  stagesRef.current = stages;

  const stageProjectsAbortRef = useRef<AbortController | null>(null);
  const stageRequestSeqRef = useRef(0);

  const kpiCardRef = useRef<HTMLDivElement>(null);
  const projectsWorkspaceRef = useRef<HTMLElement>(null);
  const stagesHeadingRef = useRef<HTMLHeadingElement>(null);
  const shouldScrollToStagesRef = useRef(false);
  const prevSelectedProjectIdRef = useRef<string | null>(selectedProjectId);

  const cancelStageProjectsRequest = useCallback(() => {
    stageRequestSeqRef.current += 1;
    stageProjectsAbortRef.current?.abort();
    stageProjectsAbortRef.current = null;
  }, []);

  const loadProjectsForStage = useCallback(
    async (stageCode: string) => {
      cancelStageProjectsRequest();
      const requestId = stageRequestSeqRef.current;
      const controller = new AbortController();
      stageProjectsAbortRef.current = controller;

      setSelectedStageCode(stageCode);
      setStageProjects(null);
      setStageProjectsError(null);
      setStageProjectsLoading(true);

      try {
        const items = await fetchProjectsByStage(stageCode, { signal: controller.signal });
        if (stageRequestSeqRef.current !== requestId) return;
        setStageProjects(items);
      } catch (err) {
        if (stageRequestSeqRef.current !== requestId || isAbortError(err)) return;
        setStageProjectsError(
          err instanceof Error && err.message
            ? err.message
            : 'Unable to load projects for this stage.',
        );
      } finally {
        if (stageRequestSeqRef.current === requestId) {
          setStageProjectsLoading(false);
        }
      }
    },
    [cancelStageProjectsRequest],
  );

  const handleShowAllStages = useCallback(() => {
    cancelStageProjectsRequest();
    setSelectedStageCode(null);
    setStageProjects(null);
    setStageProjectsError(null);
    setStageProjectsLoading(false);
    onStatusFilterChange('all');
    onSelectProject(null);
    onRetryProjects?.();
  }, [cancelStageProjectsRequest, onRetryProjects, onSelectProject, onStatusFilterChange]);

  const handleSelectStageCard = useCallback(
    (stage: ProjectStageCardItem) => {
      if (selectedStageCode !== null && selectedStageCode === stage.stageCode) {
        handleShowAllStages();
        return;
      }
      if (!stage.stageCode.trim()) {
        cancelStageProjectsRequest();
        setSelectedStageCode(null);
        setStageProjects(null);
        setStageProjectsLoading(false);
        setStageProjectsError('This stage does not have a valid stage code from the API.');
        return;
      }
      setShowArchived(false);
      onStatusFilterChange(stage.filterStageId);
      onSelectProject(null);
      void loadProjectsForStage(stage.stageCode);
    },
    [
      cancelStageProjectsRequest,
      handleShowAllStages,
      loadProjectsForStage,
      onSelectProject,
      onStatusFilterChange,
      selectedStageCode,
    ],
  );

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setSummaryLoading(true);
    setSummaryError(null);

    fetchAdminDashboardSummary({ signal: controller.signal })
      .then((data) => {
        if (!active) return;
        setDashboardSummary(data);
      })
      .catch((err) => {
        if (!active || isAbortError(err)) return;
        setDashboardSummary(null);
        setSummaryError(
          err instanceof Error && err.message
            ? err.message
            : 'Unable to load dashboard summary.',
        );
      })
      .finally(() => {
        if (active) setSummaryLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [summaryRefreshToken, summaryRefreshSignal]);

  useEffect(() => {
    return () => {
      cancelStageProjectsRequest();
    };
  }, [cancelStageProjectsRequest]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setStagesLoading(true);
    setStagesError(null);

    fetchProjectStages({
      signal: controller.signal,
      localStages: stagesRef.current,
    })
      .then((items) => {
        if (!active) return;
        setApiStages(items);
      })
      .catch((err) => {
        if (!active || isAbortError(err)) return;
        setStagesError(
          err instanceof Error && err.message
            ? err.message
            : 'Unable to load project stages.',
        );
      })
      .finally(() => {
        if (active) setStagesLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [resetSignal, stagesRefreshToken, stagesRefreshSignal]);

  useEffect(() => {
    if (!resetSignal) return;
    cancelStageProjectsRequest();
    setSelectedStageCode(null);
    setStageProjects(null);
    setStageProjectsError(null);
    setStageProjectsLoading(false);
    setShowArchived(false);
    setSlaFilter('all');
  }, [cancelStageProjectsRequest, resetSignal]);

  useEffect(() => {
    if (!activeKpiCard) return;
    if (selectedStageCode !== null) {
      cancelStageProjectsRequest();
      setSelectedStageCode(null);
      setStageProjects(null);
      setStageProjectsError(null);
      setStageProjectsLoading(false);
    }
    const frame = window.requestAnimationFrame(() => {
      kpiCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeKpiCard, cancelStageProjectsRequest, selectedStageCode]);

  useEffect(() => {
    const justClosedInspector = prevSelectedProjectIdRef.current !== null && selectedProjectId === null;
    prevSelectedProjectIdRef.current = selectedProjectId;
    if (justClosedInspector) return;
    if ((selectedStageCode === null && statusFilter === 'all' && !selectedProjectId) || activeKpiCard) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      projectsWorkspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [selectedStageCode, statusFilter, selectedProjectId, activeKpiCard]);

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

  const effectiveStageDefs = useMemo<StageDefinition[]>(() => {
    if (!apiStages || apiStages.length === 0) {
      return stages;
    }
    return apiStages.map((item) => {
      const localMatch =
        stages.find(
          (s) =>
            s.apiStageId !== undefined &&
            s.apiStageId !== null &&
            String(s.apiStageId) === String(item.id),
        ) ??
        stages.find(
          (s) => s.id === item.stageName || s.id === item.filterStageId,
        );
      return {
        apiStageId: item.id,
        id: localMatch?.id ?? item.stageName,
        description: item.description,
        slaWorkingDays: item.slaDays,
        defaultOwner: item.defaultOwner ?? localMatch?.defaultOwner ?? 'Captain',
        gate: item.gate,
        substageTemplates: localMatch?.substageTemplates ?? [],
      };
    });
  }, [apiStages, stages]);

  const isStageFiltered = selectedStageCode !== null;

  const apiStageCounts = useMemo<Record<string, number> | undefined>(() => {
    if (!apiStages || apiStages.length === 0 || !showArchived) {
      return undefined;
    }
    const counts: Record<string, number> = {};
    for (const item of apiStages) {
      counts[item.id] = visiblePool.filter(
        (p) =>
          p.currentStage === item.filterStageId ||
          p.currentStage === item.stageName ||
          p.currentStage === item.stageCode,
      ).length;
    }
    return counts;
  }, [apiStages, showArchived, visiblePool]);

  const selectedApiStage = useMemo(
    () =>
      selectedStageCode !== null
        ? apiStages?.find((item) => item.stageCode === selectedStageCode)
        : statusFilter !== 'all'
          ? apiStages?.find(
              (item) =>
                item.filterStageId === statusFilter ||
                item.stageName === statusFilter ||
                item.stageCode === statusFilter,
            )
          : undefined,
    [apiStages, selectedStageCode, statusFilter],
  );

  const projectsById = useMemo(() => {
    const map = new Map<string, Project>();
    for (const project of projects) {
      map.set(project.id, project);
    }
    return map;
  }, [projects]);

  const stageOrderMap = new Map(effectiveStageDefs.map((s, idx) => [s.id, idx]));
  const stageOrderByApiId = new Map<string, number>();
  effectiveStageDefs.forEach((s, idx) => {
    if (s.apiStageId !== undefined && s.apiStageId !== null) {
      stageOrderByApiId.set(String(s.apiStageId), idx);
    }
  });

  const q = searchQuery.trim().toLowerCase();
  const filteredProjects = visiblePool
    .map((project) => {
      const sla = getProjectSlaMetrics(project, effectiveStageDefs);
      const subs = getCurrentStageSubstages(project);
      const approvedSubs = subs.filter((s) => s.status === 'Approved').length;
      const progressRatio = subs.length > 0 ? approvedSubs / subs.length : 0;
      const likesCount =
        typeof project.likeCount === 'number'
          ? project.likeCount
          : Array.isArray(project.likedBy)
            ? project.likedBy.length
            : 0;
      return { project, sla, subs, approvedSubs, progressRatio, likesCount };
    })
    .filter(({ project, sla }) => {
      const matchesStage =
        statusFilter === 'all' ||
        project.currentStage === statusFilter ||
        Boolean(
          selectedApiStage &&
            (project.currentStage === selectedApiStage.stageName ||
              project.currentStage === selectedApiStage.stageCode),
        );
      const matchesSla = slaFilter === 'all' || sla.health === slaFilter;
      const captain = getCaptain(project);
      const matchesQuery =
        !q ||
        project.name.toLowerCase().includes(q) ||
        project.description.toLowerCase().includes(q) ||
        project.currentStage.toLowerCase().includes(q) ||
        project.status.toLowerCase().includes(q) ||
        (captain?.name.toLowerCase().includes(q) ?? false) ||
        project.members.some((m) => m.name.toLowerCase().includes(q));
      return matchesStage && matchesSla && matchesQuery;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'stage-order': {
          const aOrder =
            (a.project.currentStageId != null
              ? stageOrderByApiId.get(String(a.project.currentStageId))
              : undefined) ??
            stageOrderMap.get(a.project.currentStage) ??
            999;
          const bOrder =
            (b.project.currentStageId != null
              ? stageOrderByApiId.get(String(b.project.currentStageId))
              : undefined) ??
            stageOrderMap.get(b.project.currentStage) ??
            999;
          const diff = aOrder - bOrder;
          return diff !== 0 ? diff : a.project.name.localeCompare(b.project.name);
        }
        case 'name':
          return a.project.name.localeCompare(b.project.name);
        case 'progress':
          return (
            b.progressRatio - a.progressRatio || a.project.name.localeCompare(b.project.name)
          );
        case 'likes':
          return b.likesCount - a.likesCount || a.project.name.localeCompare(b.project.name);
        case 'sla-urgency':
        default: {
          const rankDiff =
            (SLA_URGENCY_RANK[a.sla.health] ?? 9) - (SLA_URGENCY_RANK[b.sla.health] ?? 9);
          if (rankDiff !== 0) return rankDiff;
          const overdueDiff = b.sla.overdueWorkingDays - a.sla.overdueWorkingDays;
          if (overdueDiff !== 0) return overdueDiff;
          const elapsedDiff = b.sla.elapsedWorkingDays - a.sla.elapsedWorkingDays;
          if (elapsedDiff !== 0) return elapsedDiff;
          return a.project.name.localeCompare(b.project.name);
        }
      }
    });

  const filteredStageProjects = useMemo(() => {
    const list = stageProjects ?? [];
    const matched = list.filter((item) => {
      if (!q) return true;
      const captainText = (item.captainName ?? 'Not assigned').toLowerCase();
      const captainEmailText = (item.captainEmail ?? '').toLowerCase();
      return (
        item.projectName.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.stageName.toLowerCase().includes(q) ||
        item.stageCode.toLowerCase().includes(q) ||
        captainText.includes(q) ||
        captainEmailText.includes(q)
      );
    });
    return [...matched].sort((a, b) => {
      switch (stageSortBy) {
        case 'name':
          return a.projectName.localeCompare(b.projectName);
        case 'created-asc':
          return (
            getStageProjectTimestamp(a.createdAt) - getStageProjectTimestamp(b.createdAt) ||
            a.projectName.localeCompare(b.projectName)
          );
        case 'created-desc':
        default:
          return (
            getStageProjectTimestamp(b.createdAt) - getStageProjectTimestamp(a.createdAt) ||
            a.projectName.localeCompare(b.projectName)
          );
      }
    });
  }, [q, stageProjects, stageSortBy]);

  const hasActiveFilters = isStageFiltered || statusFilter !== 'all' || slaFilter !== 'all' || searchQuery.trim() !== '';

  const stageHeaderCountText = isStageFiltered
    ? stageProjectsLoading
      ? 'Loading...'
      : stageProjectsError
        ? '—'
        : `${stageProjects?.length ?? 0} ${(stageProjects?.length ?? 0) === 1 ? 'project' : 'projects'}`
    : isLoading
      ? 'Loading...'
      : projectsError && projects.length === 0
        ? '—'
        : `${filteredProjects.length} ${filteredProjects.length === 1 ? 'project' : 'projects'}`;

  const toolbarCountText = isStageFiltered
    ? stageProjectsLoading
      ? 'Loading...'
      : stageProjectsError
        ? '—'
        : searchQuery.trim()
          ? `${filteredStageProjects.length} of ${stageProjects?.length ?? 0} ${
              (stageProjects?.length ?? 0) === 1 ? 'project' : 'projects'
            }`
          : `${filteredStageProjects.length} ${filteredStageProjects.length === 1 ? 'project' : 'projects'}`
    : isLoading
      ? 'Loading...'
      : projectsError && projects.length === 0
        ? '—'
        : `${filteredProjects.length} ${filteredProjects.length === 1 ? 'project' : 'projects'}`;

  const selectedProject = selectedProjectId
    ? projects.find((p) => p.id === selectedProjectId) || null
    : null;
  const hasSelection = Boolean(selectedProject);

  const activeKpiSummaryCount =
    activeKpiCard === 'active'
      ? (dashboardSummary?.trackedProjects ?? null)
      : activeKpiCard === 'late'
        ? (dashboardSummary?.lateAndAtRiskSla ?? null)
        : activeKpiCard === 'awaiting'
          ? (dashboardSummary?.awaitingGateAdmin ?? null)
          : null;

  return (
    <div className="space-y-3 lg:space-y-4 min-w-0 pb-24 md:pb-0">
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

          {canAdminAct && (
            <button
              type="button"
              onClick={onOpenCreateProject}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-lg font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-body-lg">add</span>
              <span>Create Project</span>
            </button>
          )}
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
      <div className="space-y-2.5 min-w-0">
        {summaryError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-risk-border bg-risk-bg text-risk-ink font-body text-body-sm"
          >
            <span className="min-w-0 truncate">{summaryError}</span>
            <button
              type="button"
              onClick={() => setSummaryRefreshToken((prev) => prev + 1)}
              className="px-2.5 py-1 rounded-lg border border-risk-border bg-surface text-ink font-label text-label-sm font-semibold hover:bg-surface-hover shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        <section
          aria-label="Project tracker metrics"
          className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar gap-2.5 min-[360px]:grid min-[360px]:grid-cols-3 lg:grid lg:grid-cols-3 lg:gap-4 lg:overflow-visible min-w-0"
        >
          <StatCard
            label="Tracked Projects"
            shortLabel="Projects"
            value={dashboardSummary ? dashboardSummary.trackedProjects : null}
            loading={summaryLoading}
            helperText="Click to browse all"
            isActive={activeKpiCard === 'active'}
            icon="rocket_launch"
            iconBoxClassName="bg-brand-tint border border-brand/30 text-brand-tint-ink"
            onClick={() => onToggleKpiCard(activeKpiCard === 'active' ? null : 'active')}
          />
          <StatCard
            label="Late & At-Risk SLA"
            shortLabel="Late / Risk"
            value={dashboardSummary ? dashboardSummary.lateAndAtRiskSla : null}
            loading={summaryLoading}
            helperText="Click to inspect SLAs"
            isActive={activeKpiCard === 'late'}
            icon="schedule"
            iconBoxClassName="bg-breached-bg border border-breached-border text-breached-ink"
            onClick={() => onToggleKpiCard(activeKpiCard === 'late' ? null : 'late')}
          />
          <StatCard
            label="Awaiting Gate / Admin"
            shortLabel="Approvals"
            value={dashboardSummary ? dashboardSummary.awaitingGateAdmin : null}
            loading={summaryLoading}
            helperText="Click to review queue"
            isActive={activeKpiCard === 'awaiting'}
            icon="verified_user"
            iconBoxClassName="bg-track-bg border border-track-border text-track-ink"
            onClick={() => onToggleKpiCard(activeKpiCard === 'awaiting' ? null : 'awaiting')}
          />
        </section>
      </div>

      {/* Expandable KPI Tracker */}
      {activeKpiCard && !hasSelection && (
        <div ref={kpiCardRef} className="scroll-mt-20 lg:scroll-mt-6">
          <KpiDetailCard
            key={activeKpiCard}
            activeCard={activeKpiCard}
            projects={projects}
            stages={effectiveStageDefs}
            summaryCount={activeKpiSummaryCount}
            slaBreakdown={dashboardSummary?.slaBreakdown ?? null}
            awaitingBreakdown={dashboardSummary?.awaitingBreakdown ?? null}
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
            apiStages={apiStages}
            stagesLoading={stagesLoading}
            stagesError={stagesError}
            onRetryStages={() => setStagesRefreshToken((prev) => prev + 1)}
            stageCounts={apiStageCounts}
            allProjectsCount={visiblePool.length}
            selectedStageCode={selectedStageCode}
            resultCountLabel={stageHeaderCountText}
            onSelectAll={handleShowAllStages}
            onSelectStageItem={handleSelectStageCard}
            onOpenAddStage={onOpenAddStage}
            onOpenEditStages={onOpenEditStages}
          />

          {/* Desktop Lifecycle Stages Grid */}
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
                {archivedCount > 0 && !isStageFiltered && (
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

                {(isStageFiltered || statusFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={handleShowAllStages}
                    className="font-label text-label-sm text-brand-ink font-semibold hover:underline"
                  >
                    Show all stages
                  </button>
                )}
                <span className="font-label text-label-sm text-ink-muted tabular-nums">
                  {stageHeaderCountText}
                </span>
              </div>
            </div>

            {stagesError && (
              <div
                role="alert"
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-risk-border bg-risk-bg text-risk-ink font-body text-body-sm"
              >
                <span className="min-w-0 truncate">{stagesError}</span>
                <button
                  type="button"
                  onClick={() => setStagesRefreshToken((prev) => prev + 1)}
                  className="px-2.5 py-1 rounded-lg border border-risk-border bg-surface text-ink font-label text-label-sm font-semibold hover:bg-surface-hover shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            {stagesLoading && apiStages === null ? (
              <div
                role="status"
                aria-label="Loading project stages"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
              >
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="pm-card p-3.5 flex flex-col justify-between gap-3 animate-pulse min-h-[124px]"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="h-4 w-32 rounded bg-surface-subtle" />
                        <div className="h-5 w-6 rounded-md bg-surface-subtle" />
                      </div>
                      <div className="h-3 w-full rounded bg-surface-subtle" />
                      <div className="h-3 w-4/5 rounded bg-surface-subtle" />
                    </div>
                    <div className="pt-2 border-t border-line">
                      <div className="h-3 w-36 rounded bg-surface-subtle" />
                    </div>
                  </div>
                ))}
              </div>
            ) : apiStages && apiStages.length > 0 ? (
              <div
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
                role="tablist"
                aria-label="Project stages"
                onKeyDown={handleStageCardListKeyDown}
              >
                {apiStages.map((stage) => {
                  const isSelected =
                    selectedStageCode !== null && selectedStageCode === stage.stageCode;
                  const count =
                    apiStageCounts && typeof apiStageCounts[stage.id] === 'number'
                      ? apiStageCounts[stage.id]
                      : stage.projectCount;
                  return (
                    <button
                      key={stage.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      aria-current={isSelected ? 'true' : undefined}
                      onClick={() => handleSelectStageCard(stage)}
                      className={`pm-card pm-card-interactive text-left p-3.5 flex flex-col justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 ${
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
                            {stage.stageOrder}. {stage.stageName}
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
                        {stage.slaDays}d SLA
                        {stage.defaultOwner ? ` · ${stage.defaultOwner}` : ''} · Gate:{' '}
                        {stage.gateDisplay}
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : !stagesError ? (
              <div className="pm-card p-4 text-body-sm text-ink-muted">
                No project stages configured yet.
              </div>
            ) : null}

            {canAdminAct && (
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
          {!isStageFiltered && isLoading && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <ProjectCardSkeleton />
              <ProjectCardSkeleton />
              <ProjectCardSkeleton />
            </div>
          )}

          {/* Project Cards / Table Workspace */}
          {(isStageFiltered || !isLoading) && (
            <section
              ref={projectsWorkspaceRef}
              className="scroll-mt-24 lg:scroll-mt-6 grid grid-cols-1 gap-3.5 items-start"
            >
              {/* Workspace Filter, Sort & View Mode Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-surface border border-line">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="font-label text-label-md font-semibold text-ink tabular-nums">
                    {toolbarCountText}
                  </span>
                  {(isStageFiltered || statusFilter !== 'all') && (
                    <span className="px-2 py-0.5 rounded-md bg-brand-tint text-brand-tint-ink font-label text-label-sm font-medium border border-brand/25">
                      Stage: {selectedApiStage ? selectedApiStage.stageName : selectedStageCode ?? statusFilter}
                    </span>
                  )}
                  {!isStageFiltered && slaFilter !== 'all' && (
                    <span className="px-2 py-0.5 rounded-md bg-surface-subtle text-ink-muted font-label text-label-sm border border-line">
                      Health: {slaFilter}
                    </span>
                  )}
                  {archivedCount > 0 && !isStageFiltered && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowArchived((prev) => !prev);
                        onSelectProject(null);
                      }}
                      className={`lg:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-label text-label-sm transition-colors ${
                        showArchived
                          ? 'bg-nav-active-bg text-nav-active-ink border-brand/45 font-semibold'
                          : 'border-line bg-surface text-ink-muted hover:text-ink'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]">inventory_2</span>
                      <span>{showArchived ? 'Viewing Archived' : `Archived (${archivedCount})`}</span>
                    </button>
                  )}
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setSlaFilter('all');
                        onSearchChange('');
                        if (isStageFiltered) {
                          handleShowAllStages();
                        } else {
                          onStatusFilterChange('all');
                        }
                      }}
                      className="font-label text-label-sm text-brand-ink font-semibold hover:underline"
                    >
                      {isStageFiltered ? 'Show all stages' : 'Reset filters'}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
                  {!isStageFiltered && (
                    <Dropdown
                      size="sm"
                      ariaLabel="Filter projects by SLA health"
                      value={slaFilter}
                      onChange={(next) => setSlaFilter(next as SlaHealthFilter)}
                      className="flex-1 sm:flex-none sm:min-w-[11rem]"
                      options={[
                        { value: 'all', label: 'All Health' },
                        { value: 'On Track', label: 'On Track' },
                        { value: 'At Risk', label: 'At Risk' },
                        { value: 'Late', label: 'Late (SLA Breached)' },
                        { value: 'Paused', label: 'Paused (On Hold)' },
                        { value: 'Completed', label: 'Completed' },
                      ]}
                    />
                  )}

                  {isStageFiltered ? (
                    <Dropdown
                      size="sm"
                      ariaLabel="Sort stage projects"
                      value={stageSortBy}
                      onChange={(next) => setStageSortBy(next as StageProjectSortOption)}
                      className="flex-1 sm:flex-none sm:min-w-[12.5rem]"
                      options={[
                        { value: 'created-desc', label: 'Sort: Created (Newest)' },
                        { value: 'created-asc', label: 'Sort: Created (Oldest)' },
                        { value: 'name', label: 'Sort: Name (A–Z)' },
                      ]}
                    />
                  ) : (
                    <Dropdown
                      size="sm"
                      ariaLabel="Sort projects"
                      value={sortBy}
                      onChange={(next) => setSortBy(next as ProjectSortOption)}
                      className="flex-1 sm:flex-none sm:min-w-[12.5rem]"
                      options={[
                        { value: 'sla-urgency', label: 'Sort: SLA Urgency' },
                        { value: 'stage-order', label: 'Sort: Stage Order' },
                        { value: 'name', label: 'Sort: Name (A–Z)' },
                        { value: 'progress', label: 'Sort: Substage Progress' },
                        { value: 'likes', label: 'Sort: Most Liked' },
                      ]}
                    />
                  )}

                  <div
                    role="group"
                    aria-label="Project view mode"
                    className="inline-flex items-center p-0.5 rounded-lg bg-surface-subtle border border-line"
                  >
                    <button
                      type="button"
                      aria-pressed={viewMode === 'cards'}
                      onClick={() => setViewMode('cards')}
                      className={`h-8 inline-flex items-center gap-1.5 px-2.5 rounded-md font-label text-label-sm transition-colors ${
                        viewMode === 'cards'
                          ? 'bg-surface text-brand-ink font-semibold shadow-xs border border-line'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        grid_view
                      </span>
                      <span>Cards</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={viewMode === 'table'}
                      onClick={() => setViewMode('table')}
                      className={`h-8 inline-flex items-center gap-1.5 px-2.5 rounded-md font-label text-label-sm transition-colors ${
                        viewMode === 'table'
                          ? 'bg-surface text-brand-ink font-semibold shadow-xs border border-line'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        table_rows
                      </span>
                      <span>Table</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="min-w-0 space-y-3.5">
                {isStageFiltered ? (
                  <>
                    {stageProjectsLoading ? (
                      <div
                        role="status"
                        aria-label="Loading projects in selected stage"
                        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5"
                      >
                        <ProjectCardSkeleton />
                        <ProjectCardSkeleton />
                        <ProjectCardSkeleton />
                      </div>
                    ) : stageProjectsError ? (
                      <div
                        role="alert"
                        className="rounded-xl border border-breached-border bg-breached-bg px-4 py-3 text-body-sm text-breached-ink flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="material-symbols-outlined text-body-lg shrink-0 mt-0.5">
                            error
                          </span>
                          <span>{stageProjectsError}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void loadProjectsForStage(selectedStageCode)}
                          className="px-3 py-1.5 rounded-lg border border-breached-border bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-semibold shrink-0 self-start sm:self-center transition-colors"
                        >
                          Retry
                        </button>
                      </div>
                    ) : (stageProjects?.length ?? 0) === 0 ? (
                      <EmptyState
                        icon="folder_open"
                        title="No projects in this stage"
                        description={
                          selectedApiStage
                            ? `There are currently no projects in ${selectedApiStage.stageName}.`
                            : 'There are currently no projects in this stage.'
                        }
                        actionLabel="Show all stages"
                        onAction={handleShowAllStages}
                      />
                    ) : filteredStageProjects.length === 0 ? (
                      <EmptyState
                        icon="search_off"
                        title="No matching projects in this stage"
                        description="Try clearing your search query to view all projects in this stage."
                        actionLabel="Clear search"
                        onAction={() => onSearchChange('')}
                      />
                    ) : viewMode === 'cards' ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                        {filteredStageProjects.map((item) => {
                          const stageLabel =
                            item.stageName || selectedApiStage?.stageName || item.stageCode;
                          const captainLabel = item.captainName ?? 'Not assigned';
                          const fullProject = projectsById.get(item.id);
                          const isSelected = Boolean(fullProject && item.id === selectedProjectId);

                          return (
                            <article
                              key={item.id}
                              tabIndex={fullProject ? 0 : undefined}
                              role={fullProject ? 'button' : undefined}
                              aria-pressed={fullProject ? isSelected : undefined}
                              onClick={fullProject ? () => onSelectProject(item.id) : undefined}
                              onKeyDown={
                                fullProject
                                  ? (e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        onSelectProject(item.id);
                                      }
                                    }
                                  : undefined
                              }
                              className={`pm-card ${
                                fullProject ? 'pm-card-interactive cursor-pointer' : ''
                              } p-4 flex flex-col justify-between min-w-0 ${
                                isSelected ? 'border-brand ring-2 ring-brand/30' : ''
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 min-w-0">
                                <StatusChip tone="brand" label={stageLabel} />
                                {fullProject && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectProject(item.id);
                                    }}
                                    aria-label={`Inspect ${item.projectName}`}
                                    className="w-9 h-9 rounded-lg flex items-center justify-center text-brand-ink hover:bg-brand-tint transition-colors shrink-0"
                                  >
                                    <span className="material-symbols-outlined text-[19px]">
                                      visibility
                                    </span>
                                  </button>
                                )}
                              </div>

                              <div className="mt-2.5 min-w-0 space-y-2">
                                <h3 className="font-headline text-title-md text-ink line-clamp-2">
                                  {item.projectName}
                                </h3>
                                <p className="font-body text-[14px] leading-[1.48] md:text-body-sm text-ink-muted line-clamp-2">
                                  {item.description || 'No description provided.'}
                                </p>
                              </div>

                              <div className="mt-3 pt-2.5 border-t border-line flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <Avatar
                                    name={item.captainName ?? '?'}
                                    size="xs"
                                    accent={item.captainName ? 'captain' : 'neutral'}
                                  />
                                  <div className="min-w-0">
                                    <span
                                      className={`block font-label text-label-sm font-medium truncate ${
                                        item.captainName ? 'text-ink' : 'text-ink-muted'
                                      }`}
                                    >
                                      {captainLabel}
                                    </span>
                                    {item.captainEmail && (
                                      <span
                                        className="block font-body text-[11px] text-ink-muted truncate"
                                        title={item.captainEmail}
                                      >
                                        {item.captainEmail}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-3 text-ink-muted font-label text-label-sm tabular-nums shrink-0">
                                  <span className="inline-flex items-center gap-1">
                                    <span className="material-symbols-outlined text-[16px]">
                                      groups
                                    </span>
                                    <span>
                                      {item.memberCount}{' '}
                                      {item.memberCount === 1 ? 'member' : 'members'}
                                    </span>
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <span className="material-symbols-outlined text-[15px]">
                                      calendar_today
                                    </span>
                                    <span>{formatStageProjectDate(item.createdAt)}</span>
                                  </span>
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="pm-card overflow-hidden stack-table-mobile">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead className="bg-surface-subtle border-b border-line font-label text-label-sm text-ink-muted">
                              <tr>
                                <th className="py-2.5 px-3.5">Project</th>
                                <th className="py-2.5 px-3.5">Stage</th>
                                <th className="py-2.5 px-3.5">Captain</th>
                                <th className="py-2.5 px-3.5">Members</th>
                                <th className="py-2.5 px-3.5">Created</th>
                                <th className="py-2.5 px-3.5 text-right">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-line font-body text-body-sm">
                              {filteredStageProjects.map((item) => {
                                const stageLabel =
                                  item.stageName || selectedApiStage?.stageName || item.stageCode;
                                const captainLabel = item.captainName ?? 'Not assigned';
                                const fullProject = projectsById.get(item.id);
                                const isSelected = Boolean(
                                  fullProject && item.id === selectedProjectId,
                                );

                                return (
                                  <tr
                                    key={item.id}
                                    onClick={
                                      fullProject ? () => onSelectProject(item.id) : undefined
                                    }
                                    className={`transition-colors ${
                                      fullProject ? 'cursor-pointer' : ''
                                    } ${
                                      isSelected
                                        ? 'bg-nav-active-bg/50 border-l-2 border-l-brand'
                                        : 'hover:bg-surface-subtle/60'
                                    }`}
                                  >
                                    <td data-label="Project" className="py-3 px-3.5 min-w-[200px]">
                                      {fullProject ? (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onSelectProject(item.id);
                                          }}
                                          className="font-label text-label-md font-semibold text-ink hover:text-brand-ink text-left block"
                                        >
                                          {item.projectName}
                                        </button>
                                      ) : (
                                        <span className="font-label text-label-md font-semibold text-ink block">
                                          {item.projectName}
                                        </span>
                                      )}
                                      <p className="font-body text-label-sm text-ink-muted truncate max-w-xs">
                                        {item.description || 'No description provided.'}
                                      </p>
                                    </td>
                                    <td
                                      data-label="Stage"
                                      className="py-3 px-3.5 whitespace-nowrap"
                                    >
                                      <StatusChip tone="brand" label={stageLabel} />
                                    </td>
                                    <td
                                      data-label="Captain"
                                      className="py-3 px-3.5 whitespace-nowrap"
                                    >
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <Avatar
                                          name={item.captainName ?? '?'}
                                          size="xs"
                                          accent={item.captainName ? 'captain' : 'neutral'}
                                        />
                                        <div className="min-w-0">
                                          <span
                                            className={`block font-label text-label-sm truncate ${
                                              item.captainName
                                                ? 'text-ink font-medium'
                                                : 'text-ink-muted'
                                            }`}
                                          >
                                            {captainLabel}
                                          </span>
                                          {item.captainEmail && (
                                            <span
                                              className="block font-body text-[11px] text-ink-muted truncate max-w-[200px]"
                                              title={item.captainEmail}
                                            >
                                              {item.captainEmail}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </td>
                                    <td
                                      data-label="Members"
                                      className="py-3 px-3.5 whitespace-nowrap tabular-nums text-ink-muted font-label text-label-sm"
                                    >
                                      {item.memberCount}
                                    </td>
                                    <td
                                      data-label="Created"
                                      className="py-3 px-3.5 whitespace-nowrap tabular-nums text-ink-muted font-label text-label-sm"
                                    >
                                      {formatStageProjectDate(item.createdAt)}
                                    </td>
                                    <td
                                      data-label="Actions"
                                      className="py-3 px-3.5 whitespace-nowrap text-right"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      {fullProject ? (
                                        <button
                                          type="button"
                                          onClick={() => onSelectProject(item.id)}
                                          aria-label={`Inspect ${item.projectName}`}
                                          className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-brand-ink hover:bg-brand-tint transition-colors"
                                        >
                                          <span className="material-symbols-outlined text-[19px]">
                                            visibility
                                          </span>
                                        </button>
                                      ) : (
                                        <span className="text-ink-subtle font-label text-label-sm">
                                          —
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                {projectsError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-breached-border bg-breached-bg px-4 py-3 text-body-sm text-breached-ink flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="material-symbols-outlined text-body-lg shrink-0 mt-0.5">
                        error
                      </span>
                      <span>{projectsError}</span>
                    </div>
                    {onRetryProjects && (
                      <button
                        type="button"
                        onClick={onRetryProjects}
                        className="px-3 py-1.5 rounded-lg border border-breached-border bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-semibold shrink-0 self-start sm:self-center transition-colors"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}

                {filteredProjects.length === 0 ? (
                  projectsError ? null : (
                    <EmptyState
                    icon="folder_open"
                    title="No projects match this filter"
                    description={
                      hasActiveFilters
                        ? 'No projects match the current stage, SLA health, or search filters.'
                        : canAdminAct
                          ? 'Clear filters or create a new project to start tracking.'
                          : 'No projects are currently available.'
                    }
                    actionLabel={
                      hasActiveFilters
                        ? 'Reset Filters'
                        : canAdminAct
                          ? 'Create Project'
                          : undefined
                    }
                    onAction={
                      hasActiveFilters
                        ? () => {
                            onStatusFilterChange('all');
                            setSlaFilter('all');
                            onSearchChange('');
                          }
                        : canAdminAct
                          ? onOpenCreateProject
                          : undefined
                    }
                  />
                  )
                ) : viewMode === 'cards' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                    {filteredProjects.map(({ project }) => (
                      <ProjectCard
                        key={project.id}
                        project={project}
                        stages={effectiveStageDefs}
                        isSelected={project.id === selectedProjectId}
                        currentUserEmail={session.userEmail}
                        onSelect={() => onSelectProject(project.id)}
                        onEdit={canAdminAct ? () => onOpenEditProject(project.id) : undefined}
                        onToggleLike={
                          onToggleProjectLike
                            ? () => onToggleProjectLike(project.id)
                            : undefined
                        }
                        showLikeCount
                      />
                    ))}
                  </div>
                ) : (
                  <div className="pm-card overflow-hidden stack-table-mobile">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-surface-subtle border-b border-line font-label text-label-sm text-ink-muted">
                          <tr>
                            <th className="py-2.5 px-3.5">Project</th>
                            <th className="py-2.5 px-3.5">Stage</th>
                            <th className="py-2.5 px-3.5">SLA Health</th>
                            <th className="py-2.5 px-3.5">Substages</th>
                            <th className="py-2.5 px-3.5">Captain</th>
                            <th className="py-2.5 px-3.5">Gate</th>
                            <th className="py-2.5 px-3.5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line font-body text-body-sm">
                          {filteredProjects.map(({ project, sla, subs, approvedSubs }) => {
                            const captain = getCaptain(project);
                            const stageDef = findStageDefinitionForProject(
                              project,
                              effectiveStageDefs,
                            );
                            const awaitingGate =
                              project.status === 'Active' &&
                              areAllSubstagesApproved(project) &&
                              project.gateStatus === 'Pending';
                            const isSelected = project.id === selectedProjectId;
                            const likedBy = Array.isArray(project.likedBy) ? project.likedBy : [];
                            const normalizedEmail = session.userEmail.trim().toLowerCase();
                            const likeCount =
                              typeof project.likeCount === 'number'
                                ? project.likeCount
                                : likedBy.length;
                            const isLiked =
                              typeof project.likedByMe === 'boolean'
                                ? project.likedByMe
                                : Boolean(normalizedEmail && likedBy.includes(normalizedEmail));

                            const slaBadgeText =
                              sla.health === 'Late'
                                ? `Late +${sla.overdueWorkingDays}d`
                                : sla.health === 'Paused'
                                  ? `Paused ${sla.elapsedWorkingDays}/${sla.slaDays}d`
                                  : sla.health === 'Completed'
                                    ? 'Completed'
                                    : sla.health === 'Cancelled'
                                      ? 'Cancelled'
                                      : `${sla.elapsedWorkingDays}/${sla.slaDays}d SLA`;

                            const slaTone: StatusTone =
                              sla.health === 'Late'
                                ? 'breached'
                                : sla.health === 'At Risk'
                                  ? 'risk'
                                  : sla.health === 'Paused' || sla.health === 'Cancelled'
                                    ? 'hold'
                                    : sla.health === 'Completed'
                                      ? 'done'
                                      : 'track';

                            const rowToneClass = isSelected
                              ? 'bg-nav-active-bg/50 border-l-2 border-l-brand'
                              : sla.isLate
                                ? 'bg-breached-bg/20 border-l-2 border-l-breached-dot hover:bg-breached-bg/35'
                                : 'hover:bg-surface-subtle/60';

                            return (
                              <tr
                                key={project.id}
                                onClick={() => onSelectProject(project.id)}
                                className={`cursor-pointer transition-colors ${rowToneClass}`}
                              >
                                <td data-label="Project" className="py-3 px-3.5 min-w-[200px]">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectProject(project.id);
                                    }}
                                    className="font-label text-label-md font-semibold text-ink hover:text-brand-ink text-left block"
                                  >
                                    {project.name}
                                  </button>
                                  <p className="font-body text-label-sm text-ink-muted truncate max-w-xs">
                                    {project.description}
                                  </p>
                                </td>

                                <td data-label="Stage" className="py-3 px-3.5 whitespace-nowrap">
                                  <StatusChip tone="brand" label={project.currentStage} />
                                </td>

                                <td data-label="SLA Health" className="py-3 px-3.5 whitespace-nowrap">
                                  <StatusChip tone={slaTone} label={slaBadgeText} />
                                </td>

                                <td data-label="Substages" className="py-3 px-3.5 min-w-[140px]">
                                  <div className="flex items-center gap-2">
                                    <div className="flex-1 min-w-[68px]">
                                      <ProgressBar
                                        value={approvedSubs}
                                        max={Math.max(1, subs.length)}
                                        tone={sla.isLate ? 'breached' : 'brand'}
                                        height="xs"
                                      />
                                    </div>
                                    <span className="font-label text-label-sm text-ink-muted tabular-nums shrink-0">
                                      {approvedSubs}/{subs.length}
                                    </span>
                                  </div>
                                </td>

                                <td data-label="Captain" className="py-3 px-3.5 whitespace-nowrap">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <Avatar
                                      name={captain ? captain.name : '?'}
                                      size="xs"
                                      accent={captain ? 'captain' : 'neutral'}
                                    />
                                    <span
                                      className={`font-label text-label-sm truncate ${
                                        captain ? 'text-ink font-medium' : 'text-ink-muted'
                                      }`}
                                    >
                                      {captain ? captain.name : 'No Captain'}
                                    </span>
                                  </div>
                                </td>

                                <td data-label="Gate" className="py-3 px-3.5 whitespace-nowrap">
                                  {awaitingGate ? (
                                    <StatusChip
                                      tone="track"
                                      label={`Awaiting ${stageDef?.gate ?? 'Admin'} Gate`}
                                    />
                                  ) : project.gateStatus === 'Approved' ? (
                                    <StatusChip tone="done" label="Approved" />
                                  ) : (
                                    <span className="font-label text-label-sm text-ink-muted">
                                      Pending
                                    </span>
                                  )}
                                </td>

                                <td
                                  data-label="Actions"
                                  className="py-3 px-3.5 whitespace-nowrap text-right"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="inline-flex items-center justify-end gap-1">
                                    <LikeButton
                                      liked={isLiked}
                                      count={likeCount}
                                      labelContext={project.name}
                                      onToggle={
                                        onToggleProjectLike
                                          ? () => onToggleProjectLike(project.id)
                                          : undefined
                                      }
                                      disabled={!onToggleProjectLike}
                                      size="sm"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => onSelectProject(project.id)}
                                      aria-label={`Inspect ${project.name}`}
                                      className="w-9 h-9 rounded-lg flex items-center justify-center text-brand-ink hover:bg-brand-tint transition-colors"
                                    >
                                      <span className="material-symbols-outlined text-[19px]">
                                        visibility
                                      </span>
                                    </button>
                                    {canAdminAct && (
                                      <button
                                        type="button"
                                        onClick={() => onOpenEditProject(project.id)}
                                        aria-label={`Edit ${project.name}`}
                                        className="w-9 h-9 rounded-lg flex items-center justify-center text-ink-muted hover:bg-surface-subtle hover:text-ink transition-colors"
                                      >
                                        <span className="material-symbols-outlined text-[19px]">
                                          edit
                                        </span>
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                  </>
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
            stages={effectiveStageDefs}
            documents={documents}
            session={session}
            canExecuteAdminActions={canAdminAct}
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

      {canAdminAct && <FAB onClick={onOpenCreateProject} label="New Project" />}
    </div>
  );
}
