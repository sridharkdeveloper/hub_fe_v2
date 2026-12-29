import { PageHeader } from './PageHeader';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DEFAULT_HUB_SETTINGS } from '../data/seedData';
import {
  DirectoryEmployee,
  FunctionalTeamId,
  HubSettings,
  Project,
} from '../types';
import {
  ALLOWED_EMAIL_DOMAINS,
  FUNCTIONAL_TEAMS,
  getActiveProjectCountsByEmail,
  getAllowedDomainError,
  getInitials,
} from '../utils/workflow';
import { Avatar, EmptyState, StatusChip } from './DesignPrimitives';
import { EmployeeOrgTree } from './EmployeeOrgTree';
import { ConfirmDialogModal } from './DialogModals';

interface EmployeeDirectoryViewProps {
  projects: Project[];
  employees: DirectoryEmployee[];
  hubSettings?: HubSettings;
  resetSignal?: number;
  onAddEmployee: (emp: Omit<DirectoryEmployee, 'id'>) => void;
  onSwitchFunctionalTeam: (employeeId: string, team: FunctionalTeamId) => void;
  onArchiveEmployee: (employeeId: string) => void;
  onAssignToProject: (payload: {
    projectId: string;
    employee: DirectoryEmployee;
    makeCaptain: boolean;
  }) => void;
  onSelectProjectFromDirectory: (projectId: string) => void;
}

export function EmployeeDirectoryView({
  projects,
  employees,
  hubSettings = DEFAULT_HUB_SETTINGS,
  resetSignal = 0,
  onAddEmployee,
  onSwitchFunctionalTeam,
  onArchiveEmployee,
  onAssignToProject,
  onSelectProjectFromDirectory,
}: EmployeeDirectoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'captains' | 'unassigned' | 'overloaded'>('all');
  const [viewMode, setViewMode] = useState<'list' | 'tree'>('list');
  const [addEmpOpen, setAddEmpOpen] = useState(false);
  const [confirmDiscardAddOpen, setConfirmDiscardAddOpen] = useState(false);

  const [assignEmployee, setAssignEmployee] = useState<DirectoryEmployee | null>(null);
  const [confirmDiscardAssignOpen, setConfirmDiscardAssignOpen] = useState(false);

  useEffect(() => {
    if (!resetSignal) return;
    setSearchQuery('');
    setRoleFilter('all');
    setViewMode('list');
    setAddEmpOpen(false);
    setConfirmDiscardAddOpen(false);
    setAssignEmployee(null);
    setConfirmDiscardAssignOpen(false);
  }, [resetSignal]);
  const [targetProjectId, setTargetProjectId] = useState('');
  const [assignAsCaptain, setAssignAsCaptain] = useState(false);

  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newDept, setNewDept] = useState('');
  const [newTeam, setNewTeam] = useState<FunctionalTeamId>('Ping Me');
  const [emailError, setEmailError] = useState<string | null>(null);

  const allowedDomains = hubSettings.allowedDomains?.length
    ? hubSettings.allowedDomains
    : [...ALLOWED_EMAIL_DOMAINS];

  const activeProjects = useMemo(
    () => projects.filter((p) => !p.isArchived),
    [projects],
  );
  const activeEmployees = useMemo(
    () => employees.filter((e) => !e.isArchived).sort((a, b) => a.name.localeCompare(b.name)),
    [employees],
  );

  const activeProjectMap = useMemo(
    () => getActiveProjectCountsByEmail(activeProjects),
    [activeProjects],
  );

  const projectAssignmentsByEmail = useMemo(() => {
    const map = new Map<string, { project: Project; isCaptain: boolean }[]>();
    for (const p of activeProjects) {
      for (const m of p.members) {
        const key = m.email.toLowerCase();
        const existing = map.get(key) || [];
        existing.push({ project: p, isCaptain: m.isCaptain });
        map.set(key, existing);
      }
    }
    return map;
  }, [activeProjects]);

  const q = searchQuery.trim().toLowerCase();
  const filtered = activeEmployees.filter((emp) => {
    const emailKey = emp.email.toLowerCase();
    const assignments = projectAssignmentsByEmail.get(emailKey) || [];
    const activeCount = activeProjectMap.get(emailKey)?.length ?? 0;
    const isCaptain = assignments.some((a) => a.isCaptain);
    const isUnassigned = assignments.length === 0;

    const matchesFilter =
      roleFilter === 'all' ||
      (roleFilter === 'captains' && isCaptain) ||
      (roleFilter === 'unassigned' && isUnassigned) ||
      (roleFilter === 'overloaded' && activeCount > 2);

    const matchesQuery =
      !q ||
      emp.name.toLowerCase().includes(q) ||
      emp.role.toLowerCase().includes(q) ||
      emp.email.toLowerCase().includes(q) ||
      emp.functionalTeam.toLowerCase().includes(q) ||
      assignments.some((a) => a.project.name.toLowerCase().includes(q));

    return matchesFilter && matchesQuery;
  });

  const captainCount = activeEmployees.filter((emp) =>
    (projectAssignmentsByEmail.get(emp.email.toLowerCase()) || []).some((a) => a.isCaptain),
  ).length;
  const overloadedCount = activeEmployees.filter(
    (emp) => (activeProjectMap.get(emp.email.toLowerCase())?.length ?? 0) > 2,
  ).length;
  const availableCount = activeEmployees.filter(
    (emp) => (projectAssignmentsByEmail.get(emp.email.toLowerCase())?.length ?? 0) === 0,
  ).length;

  const isAddEmpDirty = Boolean(
    newName.trim() ||
      newRole.trim() ||
      newEmail.trim() ||
      newDept.trim() ||
      newTeam !== 'Ping Me',
  );

  const defaultAssignProjectId = activeProjects[0]?.id || '';
  const isAssignDirty = Boolean(
    assignEmployee &&
      (targetProjectId !== defaultAssignProjectId || assignAsCaptain),
  );

  const resetAddEmpForm = useCallback(() => {
    setNewName('');
    setNewRole('');
    setNewEmail('');
    setNewDept('');
    setNewTeam('Ping Me');
    setEmailError(null);
  }, []);

  const requestCloseAddEmp = useCallback(() => {
    if (isAddEmpDirty) setConfirmDiscardAddOpen(true);
    else setAddEmpOpen(false);
  }, [isAddEmpDirty]);

  const requestCloseAssign = useCallback(() => {
    if (isAssignDirty) setConfirmDiscardAssignOpen(true);
    else {
      setAssignEmployee(null);
      setAssignAsCaptain(false);
    }
  }, [isAssignDirty]);

  useEffect(() => {
    if (!(addEmpOpen && isAddEmpDirty) && !(assignEmployee && isAssignDirty)) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [addEmpOpen, isAddEmpDirty, assignEmployee, isAssignDirty]);

  useEffect(() => {
    if (!addEmpOpen || confirmDiscardAddOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestCloseAddEmp();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [addEmpOpen, confirmDiscardAddOpen, requestCloseAddEmp]);

  useEffect(() => {
    if (!assignEmployee || confirmDiscardAssignOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestCloseAssign();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [assignEmployee, confirmDiscardAssignOpen, requestCloseAssign]);

  const handleCreateEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newRole.trim()) return;
    const err = getAllowedDomainError(newEmail, allowedDomains);
    if (err) {
      setEmailError(err);
      return;
    }
    setEmailError(null);
    onAddEmployee({
      name: newName.trim(),
      role: newRole.trim(),
      email: newEmail.trim().toLowerCase(),
      department: newDept.trim() || 'AI Innovation',
      functionalTeam: newTeam,
    });
    resetAddEmpForm();
    setConfirmDiscardAddOpen(false);
    setAddEmpOpen(false);
  };

  const assignCurrentActiveCount = assignEmployee
    ? activeProjectMap.get(assignEmployee.email.toLowerCase())?.length ?? 0
    : 0;
  const selectedTargetProj = activeProjects.find((p) => p.id === targetProjectId);
  const assignWillExceed =
    Boolean(assignEmployee && selectedTargetProj?.status === 'Active') &&
    assignCurrentActiveCount >= 2 &&
    !selectedTargetProj?.members.some(
      (m) => m.email.toLowerCase() === assignEmployee?.email.toLowerCase(),
    );

  const handleConfirmAssign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignEmployee || !targetProjectId) return;
    onAssignToProject({
      projectId: targetProjectId,
      employee: assignEmployee,
      makeCaptain: assignAsCaptain,
    });
    setConfirmDiscardAssignOpen(false);
    setAssignEmployee(null);
    setAssignAsCaptain(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        icon="badge"
        title="Employee Directory"
        subtitle={<>Verified staff ({allowedDomains.join(' & ')}). One functional team per person, cross-project staffing, and &gt;2 active project overload tracking.</>}
      >
          <div className="relative">
            <span className="material-symbols-outlined text-body-lg text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search people, teams, projects..."
              aria-label="Search employee directory"
              className="pl-9 pr-4 py-2.5 w-full sm:w-64 rounded-lg bg-surface border border-line text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setEmailError(null);
              setAddEmpOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-lg shadow-sm transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-body-lg">person_add</span>
            <span>Add Employee</span>
          </button>
      </PageHeader>

      <section aria-label="Directory metrics" className="grid grid-cols-3 gap-2 sm:gap-4 metric-strip">
        <div className="pm-card p-5 flex items-center justify-between">
          <div>
            <p className="font-label text-label-md text-ink-muted">Verified Staff</p>
            <p className="font-headline text-headline-lg text-ink tabular-nums mt-1">
              {activeEmployees.length}
            </p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-brand-tint border border-brand/30 text-brand-tint-ink flex items-center justify-center">
            <span className="material-symbols-outlined text-headline-md">badge</span>
          </div>
        </div>

        <div className="pm-card p-5 flex items-center justify-between">
          <div>
            <p className="font-label text-label-md text-ink-muted">Project Captains</p>
            <p className="font-headline text-headline-lg text-ink tabular-nums mt-1">
              {captainCount}
            </p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-nav-active-bg border border-brand/30 text-nav-active-ink flex items-center justify-center">
            <span className="material-symbols-outlined text-headline-md">workspace_premium</span>
          </div>
        </div>

        <div className="pm-card p-5 flex items-center justify-between">
          <div>
            <p className="font-label text-label-md text-ink-muted">Overloaded (&gt;2 Active)</p>
            <p className="font-headline text-headline-lg text-ink tabular-nums mt-1">
              {overloadedCount}
            </p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-risk-bg border border-risk-border text-risk-ink flex items-center justify-center">
            <span className="material-symbols-outlined text-headline-md">warning</span>
          </div>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="segmented-tabs" role="tablist">
          {(
            [
              { id: 'all', label: `All (${activeEmployees.length})` },
              { id: 'captains', label: `Captains (${captainCount})` },
              { id: 'overloaded', label: `Overloaded >2 (${overloadedCount})` },
              { id: 'unassigned', label: `Unassigned (${availableCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={roleFilter === tab.id}
              onClick={() => setRoleFilter(tab.id)}
              className={`px-3.5 py-2 rounded-lg font-label text-label-md transition-colors whitespace-nowrap ${
                roleFilter === tab.id
                  ? 'bg-brand text-brand-on font-semibold'
                  : 'bg-surface border border-line text-ink-muted hover:text-ink hover:bg-surface-subtle'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div
          role="group"
          aria-label="Directory view mode"
          className="inline-flex items-center rounded-lg border border-line bg-surface p-0.5"
        >
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-label text-label-sm transition-colors ${
              viewMode === 'list'
                ? 'bg-nav-active-bg text-nav-active-ink font-semibold'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <span className="material-symbols-outlined text-body-md">view_list</span>
            <span>List View</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('tree')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-label text-label-sm transition-colors ${
              viewMode === 'tree'
                ? 'bg-nav-active-bg text-nav-active-ink font-semibold'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <span className="material-symbols-outlined text-body-md">account_tree</span>
            <span>Org Tree</span>
          </button>
        </div>
      </div>

      {viewMode === 'tree' ? (
        <EmployeeOrgTree
          projects={projects}
          employees={employees}
          hubSettings={hubSettings}
          searchQuery={searchQuery}
          roleFilter={roleFilter}
          onSelectProject={onSelectProjectFromDirectory}
          onAssignEmployee={(emp) => {
            setAssignEmployee(emp);
            setTargetProjectId(activeProjects[0]?.id || '');
            setAssignAsCaptain(false);
          }}
        />
      ) : (
        <div className="pm-card overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon="person_search"
                title="No matching employees found"
                description="Try clearing your search query or switching the workload filter."
                compact
              />
            </div>
          ) : (
            <div className="divide-y divide-line">
              {filtered.map((emp) => {
                const emailKey = emp.email.toLowerCase();
                const assignments = projectAssignmentsByEmail.get(emailKey) || [];
                const activeCount = activeProjectMap.get(emailKey)?.length ?? 0;
                const isCaptainAnywhere = assignments.some((a) => a.isCaptain);

                return (
                  <div
                    key={emp.id}
                    className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-surface-subtle/60 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Avatar
                        name={emp.name}
                        size="lg"
                        accent={activeCount > 2 ? 'risk' : isCaptainAnywhere ? 'captain' : 'neutral'}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-label text-label-lg text-ink">{emp.name}</p>
                          <StatusChip tone="neutral" label={emp.functionalTeam} size="sm" />
                          {isCaptainAnywhere && (
                            <StatusChip
                              tone="brand"
                              icon="workspace_premium"
                              label="Captain"
                              size="sm"
                            />
                          )}
                          {activeCount > 2 && (
                            <StatusChip
                              tone="risk"
                              icon="warning"
                              label={`${activeCount} active (>2 warning)`}
                              size="sm"
                            />
                          )}
                        </div>
                        <p className="font-body text-body-sm text-ink-muted truncate mt-0.5">
                          {emp.role} · {emp.email}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {assignments.map(({ project, isCaptain }) => (
                        <button
                          key={project.id}
                          type="button"
                          onClick={() => onSelectProjectFromDirectory(project.id)}
                          className="px-2.5 py-1 rounded-lg border border-line bg-surface-subtle hover:border-brand hover:bg-surface-hover font-label text-[12px] text-ink transition-colors"
                        >
                          {project.name}
                          {isCaptain ? ' (Captain)' : ''}
                        </button>
                      ))}

                      <select
                        aria-label={`Functional team for ${emp.name}`}
                        value={emp.functionalTeam}
                        onChange={(e) =>
                          onSwitchFunctionalTeam(emp.id, e.target.value as FunctionalTeamId)
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-line bg-surface font-label text-[12px] text-ink focus:border-brand focus:outline-none"
                      >
                        {FUNCTIONAL_TEAMS.map((ft) => (
                          <option key={ft.id} value={ft.id}>
                            {ft.id}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={activeProjects.length === 0}
                        onClick={() => {
                          setAssignEmployee(emp);
                          setTargetProjectId(activeProjects[0]?.id || '');
                          setAssignAsCaptain(false);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-brand/40 bg-brand-tint/50 hover:bg-brand-tint text-brand-tint-ink font-label text-label-sm transition-colors"
                      >
                        <span className="material-symbols-outlined text-body-md">group_add</span>
                        <span>Assign</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onArchiveEmployee(emp.id)}
                        className="px-2.5 py-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle font-label text-[12px] transition-colors"
                      >
                        Archive
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Add Employee Modal */}
      {addEmpOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="addEmpModalTitle"
          className="fixed inset-0 z-50 bg-backdrop backdrop-blur-sm flex items-center justify-center p-4"
          onClick={requestCloseAddEmp}
        >
          <div
            className="pm-modal-surface rounded-xl w-full max-w-md p-6 space-y-5 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="addEmpModalTitle" className="font-headline text-headline-md text-ink">
                Add Employee to Directory
              </h2>
              <button
                type="button"
                onClick={requestCloseAddEmp}
                aria-label="Close add employee modal"
                className="inline-flex items-center justify-center min-h-[2.75rem] min-w-[2.75rem] p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-headline-md">close</span>
              </button>
            </div>

            <form onSubmit={handleCreateEmployee} className="space-y-4">
              <div>
                <label className="block font-label text-label-md text-ink mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-body-md text-ink focus:border-brand focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-sm text-ink mb-1">
                    Role / Title
                  </label>
                  <input
                    type="text"
                    required
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-body-sm text-ink focus:border-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-sm text-ink mb-1">
                    Functional Team (1 per person)
                  </label>
                  <select
                    value={newTeam}
                    onChange={(e) => setNewTeam(e.target.value as FunctionalTeamId)}
                    className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-body-sm text-ink focus:border-brand focus:outline-none"
                  >
                    {FUNCTIONAL_TEAMS.map((ft) => (
                      <option key={ft.id} value={ft.id}>
                        {ft.id}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-label text-label-md text-ink mb-1">
                  Verified Work Email ({allowedDomains.join(' / ')})
                </label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => {
                    setNewEmail(e.target.value);
                    setEmailError(null);
                  }}
                  placeholder="name@liminalityglobal.com"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
                />
                {emailError && (
                  <p role="alert" className="text-body-sm text-breached-ink mt-1">
                    {emailError}
                  </p>
                )}
              </div>

              <div>
                <label className="block font-label text-label-sm text-ink mb-1">
                  Department
                </label>
                <input
                  type="text"
                  value={newDept}
                  onChange={(e) => setNewDept(e.target.value)}
                  placeholder="e.g., Applied AI"
                  className="w-full px-3 py-2 rounded-lg border border-line bg-surface text-body-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={requestCloseAddEmp}
                  className="px-4 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-md transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-md transition-colors"
                >
                  Save Employee
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign to Project Modal */}
      {assignEmployee && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="assignProjModalTitle"
          className="fixed inset-0 z-50 bg-backdrop backdrop-blur-sm flex items-center justify-center p-4"
          onClick={requestCloseAssign}
        >
          <div
            className="pm-modal-surface rounded-xl w-full max-w-md p-6 space-y-4 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 id="assignProjModalTitle" className="font-headline text-headline-md text-ink">
                  Assign to Project
                </h2>
                <p className="font-body text-body-sm text-ink-muted truncate">
                  {assignEmployee.name} · {assignEmployee.functionalTeam}
                </p>
              </div>
              <button
                type="button"
                onClick={requestCloseAssign}
                aria-label="Close assign modal"
                className="inline-flex items-center justify-center min-h-[2.75rem] min-w-[2.75rem] p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-headline-md">close</span>
              </button>
            </div>

            <form onSubmit={handleConfirmAssign} className="space-y-4">
              <div>
                <label className="block font-label text-label-md text-ink mb-1">
                  Target Project
                </label>
                <select
                  value={targetProjectId}
                  onChange={(e) => setTargetProjectId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-body-md text-ink focus:border-brand focus:outline-none"
                >
                  {activeProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.currentStage} · {p.status})
                    </option>
                  ))}
                </select>
              </div>

              {assignWillExceed && (
                <div
                  role="alert"
                  className="rounded-lg border border-risk-border bg-risk-bg p-3 text-body-sm text-risk-ink"
                >
                  Workload Warning: {assignEmployee.name} is already on{' '}
                  <strong className="tabular-nums">{assignCurrentActiveCount}</strong> active projects (&gt;2 threshold).
                </div>
              )}

              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={assignAsCaptain}
                  onChange={(e) => setAssignAsCaptain(e.target.checked)}
                  className="rounded border-line accent-brand"
                />
                <span className="font-body text-body-md text-ink">
                  Assign as Project Captain
                </span>
              </label>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={requestCloseAssign}
                  className="px-4 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-md transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-md transition-colors"
                >
                  Confirm Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialogModal
        isOpen={confirmDiscardAddOpen}
        title="Discard new employee?"
        message="You have unsaved employee details. Closing now will discard them."
        confirmLabel="Discard"
        cancelLabel="Keep Editing"
        onConfirm={() => {
          resetAddEmpForm();
          setConfirmDiscardAddOpen(false);
          setAddEmpOpen(false);
        }}
        onCancel={() => setConfirmDiscardAddOpen(false)}
      />

      <ConfirmDialogModal
        isOpen={confirmDiscardAssignOpen}
        title="Discard assignment changes?"
        message="You have unsaved assignment selections. Closing now will discard them."
        confirmLabel="Discard"
        cancelLabel="Keep Editing"
        onConfirm={() => {
          setConfirmDiscardAssignOpen(false);
          setAssignEmployee(null);
          setAssignAsCaptain(false);
        }}
        onCancel={() => setConfirmDiscardAssignOpen(false)}
      />
    </div>
  );
}
