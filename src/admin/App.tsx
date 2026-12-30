import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ConfirmDialogModal, ErrorDialogModal } from './components/DialogModals';
import { DocumentsView } from './components/DocumentsView';
import { EmployeeDirectoryView } from './components/EmployeeDirectoryView';
import { FunctionalTeamsView } from './components/FunctionalTeamsView';
import { HubSettingsView } from './components/HubSettingsView';
import { IdeaPipelineView } from './components/IdeaPipelineView';
import { KpiCardType } from './components/KpiDetailCard';
import {
  OverviewCardId,
  OverviewTab,
  OverviewView,
  RadarFilter,
} from './components/OverviewView';
import {
  AddStageModal,
  CreateProjectResult,
  EditStageModal,
  ProjectMemberModal,
  ProjectModal,
  StageMutationResult,
} from './components/ProjectModals';
import { ProjectsView } from './components/ProjectsView';
import { ScrollToTopButton } from './components/ScrollToTopButton';
import { AppHeader } from './components/AppHeader';
import { WorkflowSettingsView } from './components/WorkflowSettingsView';
import { ROLE_PRESETS, STAGES } from './data/seedData';
import {
  ADMIN_PROJECTS_ENDPOINT,
  AdminProjectsApiError,
  createAdminProject,
  fetchAdminProjects,
  isAbortError as isAdminProjectsAbortError,
  type CreateAdminProjectInput,
} from './services/adminProjectsService';
import {
  AdminStagesApiError,
  createAdminStage,
  fetchAdminStages,
  isAbortError as isAdminStagesAbortError,
  saveAdminStages,
  type AdminWorkflowStage,
  type CreateAdminStageInput,
  type SaveAdminStageItemInput,
} from './services/adminStagesService';
import { dataService } from './services/dataService';
import { useAuth } from '../shared/auth/AuthContext';
import {
  canExecuteAdminMutation,
  isAdminPreviewMismatch,
  isDevRoleSwitcherEnabled,
  resolveEffectiveAdminSession,
} from '../shared/auth/permissions';
import { AdminRoute } from '../shared/routing/RouteGuards';
import {
  getAdminPathForSection,
  getAdminSectionFromPath,
  navigateAcrossPortal,
  ROUTES,
} from '../shared/routing/routes';
import { getCurrentUser } from '../user/api/authApi';
import {
  AppPersistedState,
  DirectoryEmployee,
  DocumentValidationStatus,
  FunctionalTeamId,
  GateApprover,
  HubSettings,
  IdeaItem,
  IdeaStatus,
  NavSection,
  Project,
  ProjectDocument,
  ProjectMember,
  ProjectStatus,
  RoleSession,
  StageDefinition,
  StageId,
  StageOwner,
  SubstageStatus,
  UserRole,
} from './types';
import {
  applyThemeToDocument,
  getInitialTheme,
  getSavedTheme,
  saveThemePreference,
  subscribeStorageTheme,
  subscribeSystemTheme,
  ThemeMode,
} from './utils/theme';
import {
  ALLOWED_EMAIL_DOMAINS,
  areAllSubstagesApproved,
  canApproveStageGate,
  getActiveProjectCountsByEmail,
  getProjectSlaMetrics,
} from './utils/workflow';

interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
}

interface ErrorDialogState {
  title: string;
  message: string;
}

type ToastTone = 'success' | 'error' | 'warning' | 'info';

interface ToastState {
  message: string;
  tone: ToastTone;
  actionLabel?: string;
  onAction?: () => void;
  durationMs: number;
}

const TOAST_STYLES: Record<
  ToastTone,
  { borderClass: string; icon: string; iconClass: string }
> = {
  success: {
    borderClass: 'border-done-border',
    icon: 'check_circle',
    iconClass: 'text-done-ink',
  },
  error: {
    borderClass: 'border-breached-border',
    icon: 'error',
    iconClass: 'text-breached-ink',
  },
  warning: {
    borderClass: 'border-risk-border',
    icon: 'warning',
    iconClass: 'text-risk-ink',
  },
  info: {
    borderClass: 'border-track-border',
    icon: 'info',
    iconClass: 'text-track-ink',
  },
};

interface ProjectReturnState {
  nav: NavSection;
  windowScrollY: number;
  mainScrollTop: number;
  overviewInnerScrollTop?: number;
  projectsKpiCard?: KpiCardType | null;
}

interface AdminConsoleWorkspaceProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

function AdminConsoleWorkspace({ theme, onToggleTheme }: AdminConsoleWorkspaceProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    user: authUser,
    isRestoringSession: isRestoringAuth,
    isLoggingOut,
    permissions,
    updateUser,
    logout,
  } = useAuth();

  const [appState, setAppState] = useState<AppPersistedState>(() =>
    dataService.getInitialState(),
  );
  const [devPersistedSession, setDevPersistedSession] = useState<RoleSession>(() =>
    dataService.getSession(),
  );
  const session = useMemo(
    () =>
      resolveEffectiveAdminSession({
        realUser: authUser,
        persistedSession: devPersistedSession,
      }),
    [authUser, devPersistedSession],
  );
  const previewMismatch = useMemo(
    () => isAdminPreviewMismatch(authUser, session),
    [authUser, session],
  );
  const canActAsAdmin = useMemo(
    () => canExecuteAdminMutation(authUser, session),
    [authUser, session],
  );

  const activeNav = getAdminSectionFromPath(location.pathname);
  const setActiveNav = (nav: NavSection) => {
    const path = getAdminPathForSection(nav);
    if (location.pathname.replace(/\/$/, '') !== path || location.search) {
      navigate(path);
    }
  };

  const [navResetCounter, setNavResetCounter] = useState(0);
  const mainScrollRef = useRef<HTMLElement>(null);

  // Lifted Overview state so X returns to the exact Overview tab/card/filter/scroll
  const [overviewTab, setOverviewTab] = useState<OverviewTab>('overview');
  const [overviewCard, setOverviewCard] = useState<OverviewCardId | null>(null);
  const [overviewRadarFilter, setOverviewRadarFilter] = useState<RadarFilter>('all');
  const [overviewSearchQuery, setOverviewSearchQuery] = useState('');
  const [overviewRestoreScroll, setOverviewRestoreScroll] = useState<number | null>(null);

  // Projects workspace state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | StageId>('all');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [projectReturnState, setProjectReturnState] = useState<ProjectReturnState | null>(null);
  const [focusedIdeaId, setFocusedIdeaId] = useState<string | null>(null);
  const [activeKpiCard, setActiveKpiCard] = useState<KpiCardType | null>(null);

  // Modals
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [addStageModalOpen, setAddStageModalOpen] = useState(false);
  const [editStageModalOpen, setEditStageModalOpen] = useState(false);

  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [memberModalProjectId, setMemberModalProjectId] = useState('');
  const [memberModalAllowProjectChange, setMemberModalAllowProjectChange] = useState(false);

  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [errorDialog, setErrorDialog] = useState<ErrorDialogState | null>(null);

  const [toastState, setToastState] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const toastRemainingRef = useRef(3000);
  const toastStartedAtRef = useRef(0);
  const toastPausedRef = useRef(false);

  const [adminStages, setAdminStages] = useState<AdminWorkflowStage[]>([]);
  const [adminStagesLoading, setAdminStagesLoading] = useState(true);
  const [adminStagesError, setAdminStagesError] = useState<string | null>(null);
  const [adminStagesRouteNotFound, setAdminStagesRouteNotFound] = useState(false);
  const [projectStagesRefreshKey, setProjectStagesRefreshKey] = useState(0);
  const adminStagesAbortRef = useRef<AbortController | null>(null);
  const adminStagesRef = useRef<AdminWorkflowStage[]>([]);
  adminStagesRef.current = adminStages;

  const [adminProjects, setAdminProjects] = useState<Project[] | null>(null);
  const [adminProjectsLoading, setAdminProjectsLoading] = useState(true);
  const [adminProjectsError, setAdminProjectsError] = useState<string | null>(null);
  const adminProjectsAbortRef = useRef<AbortController | null>(null);

  const canManageAdminStages = canActAsAdmin && session.role === 'Admin';
  const activeStages = appState.stages?.length ? appState.stages : STAGES;
  const allowedDomains = appState.settings.allowedDomains?.length
    ? appState.settings.allowedDomains
    : [...ALLOWED_EMAIL_DOMAINS];

  const loadAdminStages = useCallback(async (): Promise<{
    stages: AdminWorkflowStage[] | null;
    error?: string;
    isRouteNotFound?: boolean;
  }> => {
    adminStagesAbortRef.current?.abort();
    const controller = new AbortController();
    adminStagesAbortRef.current = controller;

    setAdminStagesLoading(true);
    setAdminStagesError(null);
    setAdminStagesRouteNotFound(false);

    try {
      const stagesList = await fetchAdminStages({ signal: controller.signal });
      if (adminStagesAbortRef.current !== controller) {
        return { stages: null };
      }
      setAdminStages(stagesList);
      return { stages: stagesList };
    } catch (err) {
      if (adminStagesAbortRef.current !== controller || isAdminStagesAbortError(err)) {
        return { stages: null };
      }
      const message =
        err instanceof Error && err.message ? err.message : 'Unable to load workflow stages.';
      const isRouteNotFound = err instanceof AdminStagesApiError && err.isRouteNotFound;
      setAdminStagesError(message);
      setAdminStagesRouteNotFound(isRouteNotFound);
      return { stages: null, error: message, isRouteNotFound };
    } finally {
      if (adminStagesAbortRef.current === controller) {
        setAdminStagesLoading(false);
      }
    }
  }, []);

  const loadAdminProjects = useCallback(async (): Promise<{
    projects: Project[] | null;
    error?: string;
    isRouteNotFound?: boolean;
  }> => {
    adminProjectsAbortRef.current?.abort();
    const controller = new AbortController();
    adminProjectsAbortRef.current = controller;

    setAdminProjectsLoading(true);
    setAdminProjectsError(null);

    try {
      const projectsList = await fetchAdminProjects({
        signal: controller.signal,
        knownStages: adminStagesRef.current,
      });
      if (adminProjectsAbortRef.current !== controller) {
        return { projects: null };
      }
      setAdminProjects(projectsList);
      return { projects: projectsList };
    } catch (err) {
      if (adminProjectsAbortRef.current !== controller || isAdminProjectsAbortError(err)) {
        return { projects: null };
      }
      const message =
        err instanceof Error && err.message ? err.message : 'Unable to load projects.';
      const isRouteNotFound = err instanceof AdminProjectsApiError && err.isRouteNotFound;
      setAdminProjectsError(message);
      return { projects: null, error: message, isRouteNotFound };
    } finally {
      if (adminProjectsAbortRef.current === controller) {
        setAdminProjectsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadAdminStages();
    void loadAdminProjects();
    return () => {
      adminStagesAbortRef.current?.abort();
      adminProjectsAbortRef.current?.abort();
    };
  }, [loadAdminStages, loadAdminProjects]);

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then((freshUser) => {
        if (active) {
          updateUser(freshUser);
        }
      })
      .catch(() => {
        // 401 refresh failure is handled globally via session expiration listener
      });
    return () => {
      active = false;
    };
  }, [updateUser]);

  const handleLogout = async () => {
    await logout();
    try {
      window.localStorage.removeItem('ai-hub-role-session-v1');
    } catch {
      // Ignore storage errors
    }
    navigateAcrossPortal(ROUTES.public.login);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const clearToastTimer = () => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  };

  const scheduleToastDismiss = (ms: number) => {
    clearToastTimer();
    toastRemainingRef.current = ms;
    toastStartedAtRef.current = Date.now();
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      toastPausedRef.current = false;
      setToastState(null);
    }, ms);
  };

  const pauseToastTimer = () => {
    if (toastPausedRef.current || toastTimerRef.current === null) return;
    const elapsed = Date.now() - toastStartedAtRef.current;
    toastRemainingRef.current = Math.max(800, toastRemainingRef.current - elapsed);
    clearToastTimer();
    toastPausedRef.current = true;
  };

  const resumeToastTimer = () => {
    if (!toastPausedRef.current) return;
    toastPausedRef.current = false;
    scheduleToastDismiss(toastRemainingRef.current);
  };

  const dismissToast = () => {
    clearToastTimer();
    toastPausedRef.current = false;
    setToastState(null);
  };

  const showToast = (
    msg: string,
    options?: {
      tone?: ToastTone;
      actionLabel?: string;
      onAction?: () => void;
      durationMs?: number;
    },
  ) => {
    const durationMs = options?.durationMs ?? 3000;
    toastPausedRef.current = false;
    setToastState({
      message: msg,
      tone: options?.tone ?? 'success',
      actionLabel: options?.actionLabel,
      onAction: options?.onAction,
      durationMs,
    });
    scheduleToastDismiss(durationMs);
  };

  const commitState = (next: AppPersistedState) => {
    dataService.persistState(next);
    setAppState(next);
  };

  // Dev-only Role switcher (Admin / Captain / Member)
  const handleSwitchRole = (role: UserRole) => {
    if (!isDevRoleSwitcherEnabled()) return;
    const preset: RoleSession =
      role === 'Admin' && authUser
        ? {
            role: 'Admin',
            userName: authUser.userName || authUser.user_name || 'Admin',
            userEmail: authUser.email || authUser.user_email || '',
            functionalTeam: devPersistedSession.functionalTeam || 'Spark Me',
          }
        : ROLE_PRESETS[role];
    dataService.saveSession(preset);
    setDevPersistedSession(preset);
    showToast(`Switched preview role to ${role} (${preset.userName})`, { tone: 'info' });
  };

  const handleSelectPersona = (employee: DirectoryEmployee) => {
    if (!isDevRoleSwitcherEnabled()) return;
    const nextSession: RoleSession = {
      role: session.role,
      userName: employee.name,
      userEmail: employee.email,
      functionalTeam: employee.functionalTeam,
    };
    dataService.saveSession(nextSession);
    setDevPersistedSession(nextSession);
    showToast(`Active persona: ${employee.name} (${employee.functionalTeam})`, { tone: 'info' });
  };

  const assertCanExecuteAdminAction = () => {
    if (canActAsAdmin) return true;
    showToast('Switch preview role back to Admin to perform Admin actions.', { tone: 'warning' });
    return false;
  };

  const apiProjectsList = useMemo(() => adminProjects ?? [], [adminProjects]);

  // Navigation badges
  const navBadges = useMemo<Partial<Record<NavSection, number>>>(() => {
    const visibleProjects = apiProjectsList.filter((p) => !p.isArchived);
    const lateCount = visibleProjects.filter(
      (p) => getProjectSlaMetrics(p, activeStages).isLate,
    ).length;
    const pendingIdeas = appState.ideas.filter(
      (i) => !i.isArchived && i.status === 'Submitted',
    ).length;
    const pendingBugMeDocs = appState.documents.filter(
      (d) => !d.isArchived && d.validationStatus === 'Pending Bug Me',
    ).length;
    return {
      overview: lateCount,
      ideas: pendingIdeas,
      projects: visibleProjects.length,
      documents: pendingBugMeDocs,
    };
  }, [apiProjectsList, appState.ideas, appState.documents, activeStages]);

  const editingProject = useMemo(
    () =>
      apiProjectsList.find((p) => p.id === editingProjectId) ||
      appState.projects.find((p) => p.id === editingProjectId) ||
      null,
    [apiProjectsList, appState.projects, editingProjectId],
  );

  // Project CRUD + Archive
  const handleCreateProject = async (
    payload: CreateAdminProjectInput,
  ): Promise<CreateProjectResult> => {
    if (!assertCanExecuteAdminAction()) {
      return { ok: false, error: 'Only Admins can create projects.' };
    }

    try {
      await createAdminProject(payload);
    } catch (err) {
      const apiErr =
        err instanceof AdminProjectsApiError
          ? err
          : new AdminProjectsApiError({
              status: 0,
              code: 'UNKNOWN_ERROR',
              endpointPath: ADMIN_PROJECTS_ENDPOINT,
              message:
                err instanceof Error && err.message
                  ? err.message
                  : 'Unable to create project. Please try again.',
            });
      return {
        ok: false,
        error: apiErr.message,
        errorCode: apiErr.code,
        shouldReloadOptions: apiErr.shouldReloadOptions,
      };
    }

    showToast(`Created project "${payload.name}"`);
    setProjectModalOpen(false);
    setEditingProjectId(null);

    const reloadResult = await loadAdminProjects();
    setProjectStagesRefreshKey((k) => k + 1);

    if (reloadResult.error) {
      setErrorDialog({
        title: reloadResult.isRouteNotFound
          ? 'Projects API Route Not Found (404)'
          : 'Failed to Reload Projects',
        message: reloadResult.error,
      });
    }

    return { ok: true };
  };

  const handleEditProjectMeta = (payload: {
    editingId: string;
    name: string;
    description: string;
  }) => {
    if (!assertCanExecuteAdminAction()) return;
    const next = dataService.updateProjectMeta(appState, payload.editingId, {
      name: payload.name,
      description: payload.description,
    });
    setAppState(next);
    setAdminProjects((prev) =>
      prev
        ? prev.map((p) =>
            p.id === payload.editingId
              ? { ...p, name: payload.name, description: payload.description }
              : p,
          )
        : prev,
    );
    showToast(`Updated "${payload.name}"`);
    setProjectModalOpen(false);
    setEditingProjectId(null);
  };

  const handleAssignProjectMember = (payload: {
    projectId: string;
    employee: DirectoryEmployee;
    makeCaptain: boolean;
  }) => {
    if (!assertCanExecuteAdminAction()) return;
    const activeMap = getActiveProjectCountsByEmail(appState.projects);
    const targetProject = appState.projects.find((p) => p.id === payload.projectId);
    if (!targetProject) return;

    const alreadyInProject = targetProject.members.some(
      (m) => m.email.toLowerCase() === payload.employee.email.toLowerCase(),
    );
    const activeCount = activeMap.get(payload.employee.email.toLowerCase())?.length ?? 0;

    const nextProjects = appState.projects.map((proj) => {
      if (proj.id !== payload.projectId) return proj;
      let nextMembers: ProjectMember[];
      if (alreadyInProject) {
        nextMembers = proj.members.map((m) =>
          payload.makeCaptain
            ? { ...m, isCaptain: m.email.toLowerCase() === payload.employee.email.toLowerCase() }
            : m,
        );
      } else {
        const base = payload.makeCaptain
          ? proj.members.map((m) => ({ ...m, isCaptain: false }))
          : [...proj.members];
        base.push({
          id: `pm-${Date.now()}`,
          employeeId: payload.employee.id,
          name: payload.employee.name,
          role: payload.employee.role,
          email: payload.employee.email,
          functionalTeam: payload.employee.functionalTeam,
          isCaptain: payload.makeCaptain,
        });
        nextMembers = base;
      }
      return { ...proj, members: nextMembers };
    });

    commitState({ ...appState, projects: nextProjects });
    setMemberModalOpen(false);

    if (!alreadyInProject && targetProject.status === 'Active' && activeCount >= 2) {
      showToast(
        `Assigned ${payload.employee.name} (Warning: now on ${activeCount + 1} active projects)`,
        { tone: 'warning' },
      );
    } else {
      showToast(
        payload.makeCaptain
          ? `${payload.employee.name} assigned as Captain on ${targetProject.name}`
          : `Assigned ${payload.employee.name} to ${targetProject.name}`,
      );
    }
  };

  const handleMakeCaptain = (projectId: string, memberId: string) => {
    if (!assertCanExecuteAdminAction()) return;
    const project = appState.projects.find((p) => p.id === projectId);
    const promoted = project?.members.find((m) => m.id === memberId);
    if (!project || !promoted) return;
    commitState({
      ...appState,
      projects: appState.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              members: p.members.map((m) => ({ ...m, isCaptain: m.id === memberId })),
            }
          : p,
      ),
    });
    showToast(`${promoted.name} is now Captain of ${project.name}`);
  };

  const handleRemoveProjectMember = (projectId: string, member: ProjectMember) => {
    if (!assertCanExecuteAdminAction()) return;
    const project = appState.projects.find((p) => p.id === projectId);
    if (!project) return;
    setConfirmDialog({
      title: 'Unassign Project Member',
      message: `Unassign ${member.name} from "${project.name}"? Their employee record remains active in ${member.functionalTeam}.`,
      confirmLabel: 'Unassign',
      onConfirm: () => {
        commitState({
          ...appState,
          projects: appState.projects.map((p) =>
            p.id === projectId
              ? { ...p, members: p.members.filter((m) => m.id !== member.id) }
              : p,
          ),
        });
        setConfirmDialog(null);
        showToast(`Unassigned ${member.name} from ${project.name}`);
      },
    });
  };

  const handleArchiveProject = (project: Project) => {
    if (!assertCanExecuteAdminAction()) return;
    setConfirmDialog({
      title: 'Archive Project',
      message: `Archive "${project.name}"? Records are never permanently deleted and can be restored from the Archived filter.`,
      confirmLabel: 'Archive Project',
      onConfirm: () => {
        const next = dataService.archiveProject(appState, project.id);
        setAppState(next);
        if (selectedProjectId === project.id) setSelectedProjectId(null);
        setConfirmDialog(null);
        showToast(`Archived "${project.name}"`, { tone: 'warning' });
      },
    });
  };

  const handleRestoreArchivedProject = (projectId: string) => {
    if (!assertCanExecuteAdminAction()) return;
    const next = dataService.restoreArchivedProject(appState, projectId);
    setAppState(next);
    showToast('Restored project from archive');
  };

  // Project execution status & stage gates
  const handleSetProjectStatus = (
    projectId: string,
    nextStatus: ProjectStatus,
    details?: { reason?: string; resumeDate?: string },
  ) => {
    const next = dataService.setProjectStatus(appState, projectId, nextStatus, details);
    setAppState(next);
    showToast(
      nextStatus === 'On Hold'
        ? 'Project put On Hold (SLA timer paused)'
        : `Project status updated to ${nextStatus}`,
      { tone: nextStatus === 'On Hold' || nextStatus === 'Cancelled' ? 'warning' : 'success' },
    );
  };

  const handleTransitionSubstage = (
    projectId: string,
    stageId: StageId,
    substageId: string,
    nextStatus: SubstageStatus,
    comment?: string,
  ) => {
    const next = dataService.transitionSubstage(appState, {
      projectId,
      stageId,
      substageId,
      nextStatus,
      actor: session,
      comment,
    });
    setAppState(next);
    showToast(
      comment ? 'Substage returned to In Progress for rework' : `Substage moved to ${nextStatus}`,
      comment ? { tone: 'warning' } : undefined,
    );
  };

  const handleAssignSubstageMember = (
    projectId: string,
    stageId: StageId,
    substageId: string,
    member: ProjectMember | null,
  ) => {
    const next = dataService.assignSubstageMember(appState, {
      projectId,
      stageId,
      substageId,
      member,
    });
    setAppState(next);
    showToast(member ? `Assigned to ${member.name}` : 'Substage unassigned');
  };

  const handleApproveStageGate = (projectId: string) => {
    const project = appState.projects.find((p) => p.id === projectId);
    const stageDef = activeStages.find((s) => s.id === project?.currentStage);
    if (!project) return;
    const check = canApproveStageGate(project, stageDef, session);
    if (!check.allowed) {
      setErrorDialog({
        title: 'Gate Approval Blocked',
        message: check.reason || 'Gate approval requirements are not met.',
      });
      return;
    }
    const next = dataService.approveStageGate(appState, projectId, session);
    setAppState(next);
    showToast(`Approved ${project.currentStage} stage gate`);
  };

  const handleAdvanceApprovedStage = (projectId: string) => {
    const project = appState.projects.find((p) => p.id === projectId);
    if (!project) return;
    if (!areAllSubstagesApproved(project) || project.gateStatus !== 'Approved') {
      setErrorDialog({
        title: 'Stage Advancement Blocked',
        message:
          'A project stage advances only when all substages and its stage gate are Approved (or via logged Admin Override).',
      });
      return;
    }
    const next = dataService.advanceApprovedStage(appState, projectId);
    setAppState(next);
    const updated = next.projects.find((p) => p.id === projectId);
    showToast(`Advanced "${project.name}" to ${updated?.currentStage}`);
  };

  const handleAdminOverrideStage = (
    projectId: string,
    targetStage: StageId,
    reason: string,
  ) => {
    if (!canActAsAdmin || session.role !== 'Admin') {
      setErrorDialog({
        title: 'Admin Access Required',
        message: 'Only Admins can override workflow stage gates.',
      });
      return;
    }
    const next = dataService.adminOverrideStage(appState, {
      projectId,
      targetStage,
      reason,
      actor: session,
    });
    setAppState(next);
    showToast(`Admin override logged: moved to ${targetStage}`, { tone: 'warning' });
  };

  // Stage config handlers (backed strictly by /api/auth/admin/stages)
  const handleOpenAddStage = () => {
    if (!assertCanExecuteAdminAction()) return;
    if (adminStagesRouteNotFound) {
      setErrorDialog({
        title: 'Workflow Stage API Route Not Found (404)',
        message:
          adminStagesError ||
          'Endpoint /api/auth/admin/stages returned 404 (route not found). Stage requests are stopped until the route is available.',
      });
      return;
    }
    if (adminStagesLoading) {
      showToast('Loading workflow stages from the server...', { tone: 'info' });
      return;
    }
    if (adminStagesError) {
      setErrorDialog({
        title: 'Workflow Stages Unavailable',
        message: adminStagesError,
      });
      return;
    }
    setAddStageModalOpen(true);
  };

  const handleOpenEditStages = () => {
    if (!assertCanExecuteAdminAction()) return;
    if (adminStagesRouteNotFound) {
      setErrorDialog({
        title: 'Workflow Stage API Route Not Found (404)',
        message:
          adminStagesError ||
          'Endpoint /api/auth/admin/stages returned 404 (route not found). Stage requests are stopped until the route is available.',
      });
      return;
    }
    if (adminStagesLoading) {
      showToast('Loading workflow stages from the server...', { tone: 'info' });
      return;
    }
    if (adminStagesError) {
      setErrorDialog({
        title: 'Workflow Stages Unavailable',
        message: adminStagesError,
      });
      return;
    }
    if (adminStages.length === 0) {
      setErrorDialog({
        title: 'No Stages to Edit',
        message: 'No active workflow stages are available yet. Add a stage first.',
      });
      return;
    }
    setEditStageModalOpen(true);
  };

  const handleAddStage = async (
    payload: CreateAdminStageInput,
  ): Promise<StageMutationResult> => {
    if (!assertCanExecuteAdminAction()) {
      return { ok: false, error: 'Only Admins can add workflow stages.' };
    }
    try {
      await createAdminStage(payload);
      const reloadResult = await loadAdminStages();
      setProjectStagesRefreshKey((k) => k + 1);
      if (reloadResult.isRouteNotFound) {
        return {
          ok: false,
          error: reloadResult.error,
          isRouteNotFound: true,
        };
      }
      showToast(`Added Stage ${payload.position + 1}: "${payload.name}"`);
      return { ok: true };
    } catch (err) {
      const apiErr =
        err instanceof AdminStagesApiError
          ? err
          : new AdminStagesApiError({
              status: 0,
              code: 'UNKNOWN_ERROR',
              message:
                err instanceof Error && err.message
                  ? err.message
                  : 'Failed to add workflow stage.',
            });
      if (apiErr.isRouteNotFound) {
        setAdminStagesRouteNotFound(true);
        setAdminStagesError(apiErr.message);
      } else if (apiErr.shouldReloadStages) {
        await loadAdminStages();
        setProjectStagesRefreshKey((k) => k + 1);
      }
      return {
        ok: false,
        error: apiErr.message,
        isRouteNotFound: apiErr.isRouteNotFound,
      };
    }
  };

  const handleSaveStagesBatch = async (
    orderedStages: SaveAdminStageItemInput[],
  ): Promise<StageMutationResult> => {
    if (!assertCanExecuteAdminAction()) {
      return { ok: false, error: 'Only Admins can update workflow stages.' };
    }
    if (orderedStages.length === 0) {
      return { ok: false, error: 'At least one active workflow stage is required.' };
    }
    try {
      await saveAdminStages(orderedStages);
      const reloadResult = await loadAdminStages();
      setProjectStagesRefreshKey((k) => k + 1);
      if (reloadResult.isRouteNotFound) {
        return {
          ok: false,
          error: reloadResult.error,
          isRouteNotFound: true,
        };
      }
      showToast('Saved workflow stages');
      return { ok: true };
    } catch (err) {
      const apiErr =
        err instanceof AdminStagesApiError
          ? err
          : new AdminStagesApiError({
              status: 0,
              code: 'UNKNOWN_ERROR',
              message:
                err instanceof Error && err.message
                  ? err.message
                  : 'Failed to save workflow stages.',
            });
      if (apiErr.isRouteNotFound) {
        setAdminStagesRouteNotFound(true);
        setAdminStagesError(apiErr.message);
      } else if (apiErr.shouldReloadStages) {
        await loadAdminStages();
        setProjectStagesRefreshKey((k) => k + 1);
      }
      return {
        ok: false,
        error: apiErr.message,
        isRouteNotFound: apiErr.isRouteNotFound,
      };
    }
  };

  // Ideas handlers
  const handleSubmitIdea = (
    ideaInput: Omit<IdeaItem, 'id' | 'status' | 'votes' | 'likedBy' | 'createdAt'>,
  ) => {
    const { state, idea } = dataService.submitIdea(appState, ideaInput);
    setAppState(state);
    showToast(`Submitted idea "${idea.title}"`);
  };

  const handleReviewIdeaWithReason = (
    ideaId: string,
    status: Extract<IdeaStatus, 'Changes Requested' | 'Rejected'>,
    reason: string,
  ) => {
    if (!assertCanExecuteAdminAction()) return;
    const next = dataService.reviewIdeaWithReason(appState, {
      ideaId,
      status,
      reason,
      actor: session,
    });
    setAppState(next);
    showToast(`Idea marked ${status}`, { tone: 'warning' });
  };

  const handleResubmitIdea = (ideaId: string) => {
    const next = dataService.resubmitIdea(appState, ideaId);
    setAppState(next);
    showToast('Idea resubmitted for approval');
  };

  const handleApproveIdea = (idea: IdeaItem, captain: DirectoryEmployee) => {
    if (!assertCanExecuteAdminAction()) return;
    const { state, project } = dataService.approveIdeaToProject(appState, {
      idea,
      captain,
      actor: session,
    });
    setAppState(state);
    setProjectReturnState(null);
    setSelectedProjectId(project.id);
    setStatusFilter('all');
    setActiveNav('projects');
    showToast(`Approved "${idea.title}" → Launched Stage 1 project (Captain: ${captain.name})`);
  };

  const handleArchiveIdea = (ideaId: string) => {
    if (!assertCanExecuteAdminAction()) return;
    const res = dataService.archiveIdea(appState, { ideaId, actor: session });
    if (res.error) {
      setErrorDialog({
        title: 'Cannot Archive Idea',
        message: res.error,
      });
      return;
    }
    setAppState(res.state);
    showToast('Idea archived', { tone: 'warning' });
  };

  const handleUnarchiveIdea = (ideaId: string) => {
    if (!assertCanExecuteAdminAction()) return;
    const target = appState.ideas.find((i) => i.id === ideaId);
    const restoredStatus = target?.archivedFromStatus || target?.status || 'Submitted';
    const res = dataService.unarchiveIdea(appState, { ideaId, actor: session });
    if (res.error) {
      setErrorDialog({
        title: 'Cannot Unarchive Idea',
        message: res.error,
      });
      return;
    }
    setAppState(res.state);
    showToast(`Idea restored to ${restoredStatus}`);
  };

  const handleToggleIdeaLike = (ideaId: string) => {
    const next = dataService.toggleIdeaLike(appState, ideaId, session.userEmail);
    setAppState(next);
  };

  const handleToggleProjectLike = (projectId: string) => {
    const next = dataService.toggleProjectLike(appState, projectId, session.userEmail);
    setAppState(next);
  };

  // Teams & Directory handlers
  const handleAddEmployee = (emp: Omit<DirectoryEmployee, 'id'>) => {
    if (!assertCanExecuteAdminAction()) return;
    const newEmp: DirectoryEmployee = { ...emp, id: `emp-${Date.now()}` };
    commitState({
      ...appState,
      employees: [newEmp, ...appState.employees],
    });
    showToast(`Added ${emp.name} to ${emp.functionalTeam}`);
  };

  const handleSwitchFunctionalTeam = (employeeId: string, team: FunctionalTeamId) => {
    if (!assertCanExecuteAdminAction()) return;
    const targetEmp = appState.employees.find((e) => e.id === employeeId);
    if (!targetEmp) return;
    const normEmail = targetEmp.email.toLowerCase();
    commitState({
      ...appState,
      employees: appState.employees.map((e) =>
        e.id === employeeId ? { ...e, functionalTeam: team } : e,
      ),
      projects: appState.projects.map((p) => ({
        ...p,
        members: p.members.map((m) =>
          m.email.toLowerCase() === normEmail ? { ...m, functionalTeam: team } : m,
        ),
      })),
    });
    showToast(`Moved ${targetEmp.name} to ${team}`);
  };

  const handleArchiveEmployee = (employeeId: string) => {
    if (!assertCanExecuteAdminAction()) return;
    const emp = appState.employees.find((e) => e.id === employeeId);
    if (!emp) return;
    commitState({
      ...appState,
      employees: appState.employees.map((e) =>
        e.id === employeeId ? { ...e, isArchived: true } : e,
      ),
    });
    showToast(`Archived ${emp.name} from active directory`, { tone: 'warning' });
  };

  // Documents & Articles handlers
  const handleCreateDocument = (doc: Omit<ProjectDocument, 'id' | 'updatedAt'>) => {
    const { state } = dataService.createDocument(appState, doc);
    setAppState(state);
    showToast(`Registered document "${doc.title}"`);
  };

  const handleUpdateDocValidation = (
    documentId: string,
    status: DocumentValidationStatus,
    comment?: string,
  ) => {
    const next = dataService.updateDocumentValidation(appState, {
      documentId,
      status,
      comment,
      actor: session,
    });
    setAppState(next);
    showToast(`Document marked ${status}`, {
      tone: status === 'Revision Needed' ? 'warning' : 'success',
    });
  };

  // Documents handler
  const handleArchiveDocument = (documentId: string) => {
    const next = dataService.archiveDocument(appState, documentId);
    setAppState(next);
    showToast('Document archived', { tone: 'warning' });
  };

  const handleSaveSettings = (nextSettings: HubSettings) => {
    if (!assertCanExecuteAdminAction()) return;
    const next = dataService.updateSettings(appState, nextSettings);
    setAppState(next);
    showToast('Saved Hub settings');
  };

  const scrollWorkspaceToTop = () => {
    window.requestAnimationFrame(() => {
      if (mainScrollRef.current) {
        mainScrollRef.current.scrollTop = 0;
      }
      window.scrollTo({ top: 0 });
    });
  };

  const restoreScrollPosition = (windowScrollY: number, mainScrollTop: number) => {
    window.requestAnimationFrame(() => {
      if (mainScrollRef.current) {
        mainScrollRef.current.scrollTop = mainScrollTop;
      }
      window.scrollTo({ top: windowScrollY });
    });
  };

  const handleSelectNav = (nav: NavSection) => {
    setProjectReturnState(null);
    setSelectedProjectId(null);
    setStatusFilter('all');
    setSearchQuery('');
    setActiveKpiCard(null);
    setFocusedIdeaId(null);
    setOverviewTab('overview');
    setOverviewCard(null);
    setOverviewRadarFilter('all');
    setOverviewSearchQuery('');
    setOverviewRestoreScroll(null);
    setProjectModalOpen(false);
    setEditingProjectId(null);
    setMemberModalOpen(false);
    setNavResetCounter((prev) => prev + 1);
    setActiveNav(nav);
    scrollWorkspaceToTop();
  };

  const openProjectById = (
    projectId: string,
    fromNav: NavSection,
    opts?: { innerScrollTop?: number; fromKpiCard?: KpiCardType | null },
  ) => {
    setProjectReturnState({
      nav: fromNav,
      windowScrollY: window.scrollY,
      mainScrollTop: mainScrollRef.current?.scrollTop ?? 0,
      overviewInnerScrollTop: opts?.innerScrollTop,
      projectsKpiCard: opts?.fromKpiCard ?? null,
    });
    setSelectedProjectId(projectId);
    if (fromNav !== 'projects') {
      setActiveKpiCard(null);
      setActiveNav('projects');
    }
    scrollWorkspaceToTop();
  };

  const handleCloseInspector = () => {
    const origin = projectReturnState;
    setSelectedProjectId(null);
    setProjectReturnState(null);

    if (!origin) return;

    if (origin.nav === 'overview') {
      setActiveNav('overview');
      if (typeof origin.overviewInnerScrollTop === 'number') {
        setOverviewRestoreScroll(origin.overviewInnerScrollTop);
      }
      restoreScrollPosition(origin.windowScrollY, origin.mainScrollTop);
      return;
    }

    if (origin.nav === 'projects') {
      setActiveNav('projects');
      if (origin.projectsKpiCard !== undefined) {
        setActiveKpiCard(origin.projectsKpiCard);
      }
      restoreScrollPosition(origin.windowScrollY, origin.mainScrollTop);
      return;
    }

    setActiveNav(origin.nav);
    restoreScrollPosition(origin.windowScrollY, origin.mainScrollTop);
  };

  const openIdeaById = (ideaId: string) => {
    setFocusedIdeaId(ideaId);
    setActiveNav('ideas');
    scrollWorkspaceToTop();
  };

  const handleReassignOverloadedWork = (payload: {
    projectId: string;
    fromEmployee: DirectoryEmployee;
    toEmployee: DirectoryEmployee;
    reason: string;
    newCaptainEmail?: string;
  }) => {
    const { state, previousProjectSnapshot } = dataService.reassignOverloadedWork(appState, {
      ...payload,
      actor: session,
    });
    setAppState(state);
    if (!previousProjectSnapshot) return;

    showToast(
      `Reassigned "${previousProjectSnapshot.name}" from ${payload.fromEmployee.name} to ${payload.toEmployee.name}`,
      {
        tone: 'info',
        actionLabel: 'Undo',
        durationMs: 8000,
        onAction: () => {
          setAppState((latest) =>
            dataService.undoReassignment(latest, {
              previousProjectSnapshot,
              fromEmployee: payload.fromEmployee,
              toEmployee: payload.toEmployee,
              actor: session,
            }),
          );
          showToast(`Undid reassignment on "${previousProjectSnapshot.name}"`);
        },
      },
    );
  };

  return (
    <div className="min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden flex flex-col w-full bg-canvas text-ink">
      <AppHeader
        activeNav={activeNav}
        onSelectNav={handleSelectNav}
        settings={appState.settings}
        session={session}
        employees={appState.employees}
        onSwitchRole={handleSwitchRole}
        onSelectPersona={handleSelectPersona}
        badges={navBadges}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onLogout={handleLogout}
        isLoggingOut={isLoggingOut}
      />

      <main
        ref={mainScrollRef}
        className="app-main flex-1 w-full min-w-0 lg:min-h-0 lg:overflow-y-auto"
      >
        <div className="mx-auto w-full max-w-[112.5rem] min-w-0 px-4 py-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-6 sm:pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-6 lg:px-8 lg:py-7 xl:px-10 flex flex-col gap-4 sm:gap-6">
        {import.meta.env.DEV && isDevRoleSwitcherEnabled() && previewMismatch && (
          <div
            role="status"
            className="rounded-xl border border-risk-border bg-risk-bg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="material-symbols-outlined text-[1.125rem] text-risk-ink shrink-0" aria-hidden="true">
                visibility
              </span>
              <p className="font-body text-body-sm text-ink">
                Previewing as <strong className="font-semibold">{session.role}</strong> ({session.userName}). Admin mutations are locked until you switch back.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleSwitchRole('Admin')}
              className="px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              Reset to Admin
            </button>
          </div>
        )}

        {activeNav === 'overview' && (
          <OverviewView
            projects={appState.projects}
            ideas={appState.ideas}
            employees={appState.employees}
            stages={activeStages}
            session={session}
            activityLog={appState.activityLog || []}
            simulatedEmails={appState.simulatedEmails || []}
            activeTab={overviewTab}
            onTabChange={setOverviewTab}
            selectedCard={overviewCard}
            onCardChange={setOverviewCard}
            radarFilter={overviewRadarFilter}
            onRadarFilterChange={setOverviewRadarFilter}
            searchQuery={overviewSearchQuery}
            onSearchQueryChange={setOverviewSearchQuery}
            restoreScrollTop={overviewRestoreScroll}
            onConsumeRestoreScroll={() => setOverviewRestoreScroll(null)}
            onReassignOverloadedWork={handleReassignOverloadedWork}
            onOpenProject={(projectId, innerScrollTop) =>
              openProjectById(projectId, 'overview', { innerScrollTop })
            }
            onOpenIdea={(ideaId) => openIdeaById(ideaId)}
            onNavigate={handleSelectNav}
          />
        )}

        {activeNav === 'ideas' && (
          <IdeaPipelineView
            ideas={appState.ideas}
            employees={appState.employees}
            projects={appState.projects}
            allowedDomains={allowedDomains}
            session={session}
            canCreateIdea={permissions.canCreateIdea}
            canExecuteAdminActions={canActAsAdmin}
            resetSignal={navResetCounter}
            onSubmitIdea={handleSubmitIdea}
            onReviewWithReason={handleReviewIdeaWithReason}
            onResubmitIdea={handleResubmitIdea}
            onApproveIdea={handleApproveIdea}
            onArchiveIdea={handleArchiveIdea}
            onUnarchiveIdea={handleUnarchiveIdea}
            onToggleLike={handleToggleIdeaLike}
            onOpenProject={(projectId) => openProjectById(projectId, 'ideas')}
            focusedIdeaId={focusedIdeaId}
            onClearFocusedIdea={() => setFocusedIdeaId(null)}
          />
        )}

        {activeNav === 'projects' && (
          <ProjectsView
            projects={apiProjectsList}
            stages={activeStages}
            documents={appState.documents}
            session={session}
            isLoading={adminProjectsLoading}
            projectsError={adminProjectsError}
            onRetryProjects={() => void loadAdminProjects()}
            canExecuteAdminActions={canActAsAdmin}
            stagesRefreshSignal={projectStagesRefreshKey}
            resetSignal={navResetCounter}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            statusFilter={statusFilter}
            onStatusFilterChange={(stage) => {
              setProjectReturnState(null);
              setStatusFilter(stage);
            }}
            selectedProjectId={selectedProjectId}
            onSelectProject={(projectId) => {
              if (projectId !== null) {
                openProjectById(projectId, 'projects');
              } else {
                handleCloseInspector();
              }
            }}
            onCloseInspector={handleCloseInspector}
            activeKpiCard={activeKpiCard}
            onToggleKpiCard={(card) => {
              if (card !== null) {
                setStatusFilter('all');
                setSelectedProjectId(null);
                setProjectReturnState(null);
              }
              setActiveKpiCard(card);
            }}
            onOpenProjectFromKpiCard={(projectId, card) =>
              openProjectById(projectId, 'projects', { fromKpiCard: card })
            }
            onToggleProjectLike={handleToggleProjectLike}
            onOpenCreateProject={() => {
              if (!assertCanExecuteAdminAction()) return;
              setEditingProjectId(null);
              setProjectModalOpen(true);
            }}
            onOpenEditProject={(projectId) => {
              setEditingProjectId(projectId);
              setProjectModalOpen(true);
            }}
            onOpenAddStage={handleOpenAddStage}
            onOpenEditStages={handleOpenEditStages}
            onOpenAddMember={(projectId) => {
              setMemberModalProjectId(
                projectId || selectedProjectId || appState.projects[0]?.id || '',
              );
              setMemberModalAllowProjectChange(!projectId);
              setMemberModalOpen(true);
            }}
            onMakeCaptain={handleMakeCaptain}
            onRemoveMember={handleRemoveProjectMember}
            onArchiveProject={handleArchiveProject}
            onRestoreArchivedProject={handleRestoreArchivedProject}
            onSetProjectStatus={handleSetProjectStatus}
            onTransitionSubstage={handleTransitionSubstage}
            onAssignSubstageMember={handleAssignSubstageMember}
            onApproveStageGate={handleApproveStageGate}
            onAdvanceApprovedStage={handleAdvanceApprovedStage}
            onAdminOverrideStage={handleAdminOverrideStage}
            onOpenDocumentsTab={() => handleSelectNav('documents')}
          />
        )}

        {activeNav === 'teams' && (
          <FunctionalTeamsView
            employees={appState.employees}
            projects={appState.projects}
            onSwitchEmployeeTeam={handleSwitchFunctionalTeam}
            onOpenProject={(projectId) => openProjectById(projectId, 'teams')}
          />
        )}

        {activeNav === 'documents' && (
          <DocumentsView
            documents={appState.documents}
            projects={appState.projects}
            stages={activeStages}
            session={session}
            resetSignal={navResetCounter}
            onCreateDocument={handleCreateDocument}
            onUpdateValidation={handleUpdateDocValidation}
            onArchiveDocument={handleArchiveDocument}
            onOpenProject={(projectId) => openProjectById(projectId, 'documents')}
          />
        )}

        {activeNav === 'directory' && (
          <EmployeeDirectoryView
            projects={appState.projects}
            employees={appState.employees}
            hubSettings={appState.settings}
            resetSignal={navResetCounter}
            onAddEmployee={handleAddEmployee}
            onSwitchFunctionalTeam={handleSwitchFunctionalTeam}
            onArchiveEmployee={handleArchiveEmployee}
            onAssignToProject={handleAssignProjectMember}
            onSelectProjectFromDirectory={(projectId) => openProjectById(projectId, 'directory')}
          />
        )}

        {activeNav === 'workflow' && (
          <WorkflowSettingsView
            stages={adminStages}
            isLoading={adminStagesLoading}
            error={adminStagesError}
            isRouteNotFound={adminStagesRouteNotFound}
            session={session}
            canManageStages={canManageAdminStages}
            onRetry={() => void loadAdminStages()}
            onOpenEditStages={handleOpenEditStages}
            onOpenAddStage={handleOpenAddStage}
          />
        )}

        {activeNav === 'settings' && (
          <HubSettingsView
            settings={appState.settings}
            projects={appState.projects}
            stages={activeStages}
            onSaveSettings={handleSaveSettings}
            onOpenWorkflowSettings={() => handleSelectNav('workflow')}
          />
        )}
        </div>
      </main>

      {/* Modals */}
      <ProjectModal
        isOpen={projectModalOpen}
        editingProject={editingProject}
        defaultStage={statusFilter !== 'all' ? statusFilter : appState.settings.defaultStage}
        canManageProjects={canActAsAdmin}
        onClose={() => {
          setProjectModalOpen(false);
          setEditingProjectId(null);
        }}
        onCreateProject={handleCreateProject}
        onSaveEdit={handleEditProjectMeta}
      />

      <ProjectMemberModal
        isOpen={memberModalOpen}
        projects={appState.projects}
        initialProjectId={memberModalProjectId}
        allowProjectChange={memberModalAllowProjectChange}
        employees={appState.employees}
        allowedDomains={allowedDomains}
        onClose={() => setMemberModalOpen(false)}
        onSave={handleAssignProjectMember}
      />

      <AddStageModal
        isOpen={addStageModalOpen && canManageAdminStages}
        stages={adminStages}
        canManageStages={canManageAdminStages}
        onClose={() => setAddStageModalOpen(false)}
        onSave={handleAddStage}
      />

      <EditStageModal
        isOpen={editStageModalOpen && canManageAdminStages}
        stages={adminStages}
        canManageStages={canManageAdminStages}
        onClose={() => setEditStageModalOpen(false)}
        onSave={handleSaveStagesBatch}
      />

      <ConfirmDialogModal
        isOpen={Boolean(confirmDialog)}
        title={confirmDialog?.title || ''}
        message={confirmDialog?.message || ''}
        confirmLabel={confirmDialog?.confirmLabel || 'Confirm'}
        onConfirm={() => confirmDialog?.onConfirm()}
        onCancel={() => setConfirmDialog(null)}
      />

      <ErrorDialogModal
        isOpen={Boolean(errorDialog)}
        title={errorDialog?.title || ''}
        message={errorDialog?.message || ''}
        onClose={() => setErrorDialog(null)}
      />

      {toastState && (() => {
        const toneStyle = TOAST_STYLES[toastState.tone];
        const isAlert = toastState.tone === 'error' || toastState.tone === 'warning';
        return (
          <div
            role={isAlert ? 'alert' : 'status'}
            aria-live={isAlert ? 'assertive' : 'polite'}
            onMouseEnter={pauseToastTimer}
            onMouseLeave={resumeToastTimer}
            onFocus={pauseToastTimer}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                resumeToastTimer();
              }
            }}
            className={`fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-4 right-4 sm:left-auto sm:right-6 lg:bottom-6 z-50 bg-surface-elevated text-ink border ${toneStyle.borderClass} rounded-xl px-4 py-3 shadow-lg flex items-center justify-between gap-3 max-w-md`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`material-symbols-outlined text-headline-md shrink-0 ${toneStyle.iconClass}`}
                aria-hidden="true"
              >
                {toneStyle.icon}
              </span>
              <span className="font-body text-body-md">{toastState.message}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {toastState.actionLabel && toastState.onAction && (
                <button
                  type="button"
                  onClick={() => toastState.onAction?.()}
                  className="px-2.5 py-1 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
                >
                  {toastState.actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={dismissToast}
                aria-label="Dismiss notification"
                className="min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] inline-flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
          </div>
        );
      })()}
      <ScrollToTopButton
        scrollContainerRef={mainScrollRef}
        resetKey={`${activeNav}:${overviewTab}:${overviewCard ?? 'none'}:${selectedProjectId ?? 'none'}:${activeKpiCard ?? 'none'}`}
        hasMobileFab={activeNav === 'projects'}
      />
    </div>
  );
}

const ADMIN_SECTION_ROUTES = [
  ROUTES.admin.overview,
  ROUTES.admin.ideaApprovals,
  ROUTES.admin.projects,
  ROUTES.admin.teams,
  ROUTES.admin.documents,
  ROUTES.admin.directory,
  ROUTES.admin.workflow,
  ROUTES.admin.settings,
] as const;

export default function App() {
  const { isRestoringSession, setSessionExpiredCallback } = useAuth();
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  useEffect(() => {
    const unsubscribeSystem = subscribeSystemTheme((systemTheme) => {
      if (getSavedTheme() === null) {
        setTheme(systemTheme);
      }
    });
    const unsubscribeStorage = subscribeStorageTheme((nextTheme) => {
      setTheme(nextTheme);
    });
    return () => {
      unsubscribeSystem();
      unsubscribeStorage();
    };
  }, []);

  useEffect(() => {
    setSessionExpiredCallback(() => {
      navigateAcrossPortal(ROUTES.public.login, { replace: true });
    });
    return () => {
      setSessionExpiredCallback(null);
    };
  }, [setSessionExpiredCallback]);

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    saveThemePreference(next);
    setTheme(next);
  };

  if (isRestoringSession) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-canvas text-ink px-4">
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col items-center justify-center gap-3 text-center"
        >
          <span
            aria-hidden="true"
            className="w-7 h-7 rounded-full border-2 border-brand border-t-transparent animate-spin"
          />
          <p className="font-body text-[0.9375rem] text-ink-muted">Checking your session...</p>
        </div>
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path={ROUTES.admin.root}
        element={
          <AdminRoute>
            <Navigate to={ROUTES.admin.overview} replace />
          </AdminRoute>
        }
      />
      <Route
        path={ROUTES.admin.legacyIdeas}
        element={
          <AdminRoute>
            <Navigate to={ROUTES.admin.ideaApprovals} replace />
          </AdminRoute>
        }
      />
      {ADMIN_SECTION_ROUTES.map((routePath) => (
        <Route
          key={routePath}
          path={routePath}
          element={
            <AdminRoute>
              <AdminConsoleWorkspace theme={theme} onToggleTheme={handleToggleTheme} />
            </AdminRoute>
          }
        />
      ))}
      <Route
        path="/admin/*"
        element={
          <AdminRoute>
            <Navigate to={ROUTES.admin.overview} replace />
          </AdminRoute>
        }
      />
      <Route
        path="*"
        element={
          <AdminRoute>
            <Navigate to={ROUTES.admin.overview} replace />
          </AdminRoute>
        }
      />
    </Routes>
  );
}

