import { ArrowDown, ArrowUp, ArrowUpToLine, GripVertical, Archive } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dropdown,
  findDuplicateDropdownNames,
  type DropdownOption,
} from '../../shared/components/Dropdown';
import {
  AdminProjectsApiError,
  fetchProjectCaptainOptions,
  isAbortError as isAdminProjectsAbortError,
  PROJECT_DESCRIPTION_MAX_LENGTH,
  PROJECT_NAME_MAX_LENGTH,
  validateCreateAdminProjectInput,
  type CreateAdminProjectInput,
  type ProjectCaptainOption,
} from '../services/adminProjectsService';
import {
  AdminStagesApiError,
  fetchAdminStages,
  normalizeAdminStageOwnerTeam,
  parseSubstageTemplatesInput,
  validateSlaWorkingDays,
  type AdminWorkflowStage,
  type CreateAdminStageInput,
  type SaveAdminStageItemInput,
} from '../services/adminStagesService';
import {
  fetchAdminUsersList,
  formatIsCaptainLabel,
  isAbortError as isAdminUsersListAbortError,
  type ApiDirectoryUser,
} from '../services/adminUsersListService';
import {
  DirectoryEmployee,
  GateApprover,
  IdeaItem,
  Project,
  StageDefinition,
  StageId,
  StageOwner,
} from '../types';
import {
  FUNCTIONAL_TEAMS,
  getActiveProjectCountsByEmail,
  getAllowedDomainError,
  getTodayISO,
} from '../utils/workflow';
import { BottomSheet } from './BottomSheet';
import { ConfirmDialogModal } from './DialogModals';

function useBeforeUnloadGuard(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [active]);
}

const STAGE_OWNERS: StageOwner[] = [
  'Spark Me',
  'Bug Me',
  'Ping Me',
  'Test Me',
  'Mute Me',
  'Captain',
];

const GATE_APPROVERS: GateApprover[] = ['Admin', 'Captain'];

/* -------------------------------------------------------------------------- */
/*                                ProjectModal                                */
/* -------------------------------------------------------------------------- */

export interface CreateProjectResult {
  ok: boolean;
  error?: string;
  errorCode?: string;
  shouldReloadOptions?: boolean;
}

interface ProjectModalProps {
  isOpen: boolean;
  editingProject: Project | null;
  defaultStage?: StageId;
  canManageProjects?: boolean;
  onClose: () => void;
  onCreateProject: (payload: CreateAdminProjectInput) => Promise<CreateProjectResult>;
  onSaveEdit: (payload: { editingId: string; name: string; description: string }) => void;
}

export function ProjectModal({
  isOpen,
  editingProject,
  defaultStage,
  canManageProjects = true,
  onClose,
  onCreateProject,
  onSaveEdit,
}: ProjectModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedStageId, setSelectedStageId] = useState('');
  const [captainUserId, setCaptainUserId] = useState('');
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const [stageOptions, setStageOptions] = useState<AdminWorkflowStage[]>([]);
  const [captainOptions, setCaptainOptions] = useState<ProjectCaptainOption[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const optionsAbortRef = useRef<AbortController | null>(null);
  const initialStageIdRef = useRef('');
  const defaultStageHintRef = useRef(defaultStage);
  defaultStageHintRef.current = defaultStage;

  const pickDefaultStageId = useCallback(
    (stagesList: AdminWorkflowStage[]): string => {
      if (stagesList.length === 0) return '';
      const hint = defaultStageHintRef.current?.trim().toLowerCase();
      if (hint) {
        const matched = stagesList.find(
          (s) =>
            String(s.id).toLowerCase() === hint || s.name.trim().toLowerCase() === hint,
        );
        if (matched) return String(matched.id);
      }
      return String(stagesList[0].id);
    },
    [],
  );

  const loadCreateOptions = useCallback(
    async (opts?: {
      preserveSelection?: boolean;
      invalidStageId?: string;
      invalidCaptainUserId?: string;
    }) => {
      optionsAbortRef.current?.abort();
      const controller = new AbortController();
      optionsAbortRef.current = controller;

      setOptionsLoading(true);
      setOptionsError(null);

      try {
        const [stagesResult, captainsResult] = await Promise.allSettled([
          fetchAdminStages({ signal: controller.signal }),
          fetchProjectCaptainOptions({ signal: controller.signal }),
        ]);

        if (optionsAbortRef.current !== controller) return;

        const errors: string[] = [];

        if (stagesResult.status === 'fulfilled') {
          const loadedStages = stagesResult.value;
          setStageOptions(loadedStages);
          setSelectedStageId((prev) => {
            if (
              opts?.preserveSelection &&
              prev &&
              prev !== opts.invalidStageId &&
              loadedStages.some((s) => String(s.id) === prev)
            ) {
              return prev;
            }
            const nextDefault = pickDefaultStageId(loadedStages);
            if (!opts?.preserveSelection) {
              initialStageIdRef.current = nextDefault;
            }
            return nextDefault;
          });
        } else if (!isAdminProjectsAbortError(stagesResult.reason)) {
          const reason = stagesResult.reason;
          if (reason instanceof AdminStagesApiError && reason.isRouteNotFound) {
            errors.push(reason.message);
          } else {
            errors.push(
              reason instanceof Error && reason.message
                ? `Failed to load stages: ${reason.message}`
                : 'Failed to load workflow stages.',
            );
          }
          setStageOptions([]);
          setSelectedStageId('');
        }

        if (captainsResult.status === 'fulfilled') {
          const loadedCaptains = captainsResult.value;
          setCaptainOptions(loadedCaptains);
          setCaptainUserId((prev) => {
            if (
              opts?.preserveSelection &&
              prev &&
              prev !== opts.invalidCaptainUserId &&
              loadedCaptains.some((c) => String(c.userId) === prev)
            ) {
              return prev;
            }
            return opts?.preserveSelection && prev !== opts.invalidCaptainUserId ? prev : '';
          });
        } else if (!isAdminProjectsAbortError(captainsResult.reason)) {
          const reason = captainsResult.reason;
          if (reason instanceof AdminProjectsApiError && reason.isRouteNotFound) {
            errors.push(reason.message);
          } else {
            errors.push(
              reason instanceof Error && reason.message
                ? `Failed to load captain options: ${reason.message}`
                : 'Failed to load project captain options.',
            );
          }
          setCaptainOptions([]);
          setCaptainUserId('');
        }

        if (errors.length > 0) {
          setOptionsError(errors.join(' '));
        }
      } finally {
        if (optionsAbortRef.current === controller) {
          setOptionsLoading(false);
        }
      }
    },
    [pickDefaultStageId],
  );

  useEffect(() => {
    if (!isOpen) {
      optionsAbortRef.current?.abort();
      return;
    }

    setSubmitError(null);
    setOptionsError(null);
    setIsSubmitting(false);
    setConfirmDiscardOpen(false);

    if (editingProject) {
      setName(editingProject.name);
      setDescription(editingProject.description);
      setSelectedStageId('');
      setCaptainUserId('');
      setStageOptions([]);
      setCaptainOptions([]);
      setOptionsLoading(false);
    } else {
      setName('');
      setDescription('');
      setSelectedStageId('');
      setCaptainUserId('');
      initialStageIdRef.current = '';
      void loadCreateOptions();
    }

    return () => {
      optionsAbortRef.current?.abort();
    };
  }, [isOpen, editingProject, loadCreateOptions]);

  const isDirty = editingProject
    ? name !== editingProject.name || description !== editingProject.description
    : Boolean(
        name.trim() ||
          description.trim() ||
          captainUserId ||
          (initialStageIdRef.current && selectedStageId !== initialStageIdRef.current),
      );

  useBeforeUnloadGuard(isOpen && (isDirty || isSubmitting));

  const requestClose = useCallback(() => {
    if (isSubmitting) return;
    if (isDirty) setConfirmDiscardOpen(true);
    else onClose();
  }, [isDirty, isSubmitting, onClose]);

  const selectedCaptain = useMemo(
    () => captainOptions.find((c) => String(c.userId) === captainUserId),
    [captainOptions, captainUserId],
  );
  const selectedCaptainActiveCount = selectedCaptain?.activeProjectCount ?? 0;
  const captainOverloadWarning =
    !editingProject && Boolean(selectedCaptain) && selectedCaptainActiveCount >= 2;

  const selectedStage = useMemo(
    () => stageOptions.find((s) => String(s.id) === selectedStageId),
    [stageOptions, selectedStageId],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (editingProject) {
      if (!name.trim() || !description.trim()) {
        setSubmitError('Project name and description are required.');
        return;
      }
      setConfirmDiscardOpen(false);
      onSaveEdit({
        editingId: editingProject.id,
        name: name.trim(),
        description: description.trim(),
      });
      return;
    }

    if (!canManageProjects) {
      setSubmitError('Only Admins can create projects.');
      return;
    }

    if (optionsLoading || optionsError) {
      return;
    }

    const validationError = validateCreateAdminProjectInput({
      name,
      description,
      stageId: selectedStage ? selectedStage.id : '',
    });
    if (validationError || !selectedStage) {
      setSubmitError(validationError || 'Initial lifecycle stage is required.');
      return;
    }

    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const result = await onCreateProject({
        name: name.trim(),
        description: description.trim(),
        stageId: selectedStage.id,
        ...(selectedCaptain ? { captainUserId: selectedCaptain.userId } : {}),
      });

      if (result.ok) {
        setConfirmDiscardOpen(false);
        onClose();
        return;
      }

      setSubmitError(result.error || 'Unable to create project. Please try again.');

      if (result.shouldReloadOptions) {
        await loadCreateOptions({
          preserveSelection: true,
          invalidStageId:
            result.errorCode === 'STAGE_NOT_FOUND' ? selectedStageId : undefined,
          invalidCaptainUserId:
            result.errorCode === 'USER_NOT_ELIGIBLE' ? captainUserId : undefined,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const createSubmitDisabled =
    !editingProject &&
    (isSubmitting || optionsLoading || Boolean(optionsError) || !selectedStageId);

  return (
    <>
      <BottomSheet
        isOpen={isOpen}
        titleId="projectModalTitle"
        title={editingProject ? 'Edit Project Details' : 'Create New Project'}
        maxWidthClass="lg:max-w-lg"
        onClose={requestClose}
        disableEscape={confirmDiscardOpen || isSubmitting}
        noValidate={!editingProject}
        onSubmit={handleSubmit}
        footer={
          <>
            <button
              type="button"
              onClick={requestClose}
              disabled={isSubmitting}
              className="min-h-[44px] flex-1 sm:flex-none lg:min-h-0 px-4 py-2.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-lg transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editingProject ? isSubmitting : createSubmitDisabled}
              className="min-h-[44px] flex-1 sm:flex-none lg:min-h-0 px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on disabled:bg-surface-subtle disabled:text-ink-muted disabled:cursor-not-allowed font-label text-label-lg transition-colors"
            >
              {editingProject
                ? 'Save Changes'
                : isSubmitting
                  ? 'Creating Project...'
                  : 'Create Project'}
            </button>
          </>
        }
      >
        {submitError && (
          <div
            role="alert"
            className="rounded-xl border border-breached-border bg-breached-bg px-3.5 py-2.5 text-body-sm text-breached-ink flex items-start gap-2"
          >
            <span className="material-symbols-outlined text-body-lg shrink-0 mt-0.5">
              error
            </span>
            <span>{submitError}</span>
          </div>
        )}

        {!editingProject && optionsError && (
          <div
            role="alert"
            className="rounded-xl border border-breached-border bg-breached-bg px-3.5 py-3 text-body-sm text-breached-ink flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2 min-w-0">
              <span className="material-symbols-outlined text-body-lg shrink-0 mt-0.5">
                error
              </span>
              <span>{optionsError}</span>
            </div>
            <button
              type="button"
              disabled={optionsLoading || isSubmitting}
              onClick={() => void loadCreateOptions({ preserveSelection: true })}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm shrink-0 transition-colors disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">refresh</span>
              <span>Retry</span>
            </button>
          </div>
        )}

        <div>
          <label htmlFor="projectNameInput" className="block font-label text-label-md text-ink mb-1.5">
            Project Name
          </label>
          <input
            id="projectNameInput"
            type="text"
            required
            maxLength={PROJECT_NAME_MAX_LENGTH}
            autoFocus
            disabled={isSubmitting}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setSubmitError(null);
            }}
            placeholder="e.g., Automated Vendor Compliance Reviewer"
            className="w-full min-h-[48px] lg:min-h-0 px-3.5 py-2.5 rounded-lg border border-line bg-surface text-[16px] lg:text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:ring-2 focus:ring-brand/30 focus:outline-none disabled:opacity-60"
          />
        </div>

        <div>
          <label htmlFor="projectDescInput" className="block font-label text-label-md text-ink mb-1.5">
            Scope & Description
          </label>
          <textarea
            id="projectDescInput"
            rows={3}
            required
            maxLength={PROJECT_DESCRIPTION_MAX_LENGTH}
            disabled={isSubmitting}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setSubmitError(null);
            }}
            placeholder="Describe goals, problem statement, and deliverables..."
            className="w-full min-h-[96px] lg:min-h-0 px-3.5 py-2.5 rounded-lg border border-line bg-surface text-[16px] lg:text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:ring-2 focus:ring-brand/30 focus:outline-none disabled:opacity-60"
          />
        </div>

        {!editingProject && (
          <>
            <div>
              <label htmlFor="projectStageSelect" className="block font-label text-label-md text-ink mb-1.5">
                Initial Lifecycle Stage
              </label>
              <Dropdown
                id="projectStageSelect"
                size="md"
                required
                loading={optionsLoading}
                loadingText="Loading workflow stages..."
                emptyText="No workflow stages available"
                error={Boolean(optionsError && stageOptions.length === 0)}
                disabled={optionsLoading || isSubmitting || stageOptions.length === 0}
                value={selectedStageId}
                onChange={(next) => {
                  setSelectedStageId(next);
                  setSubmitError(null);
                }}
                options={stageOptions.map((s, idx) => {
                  const ownerLabel =
                    s.defaultOwnerLabel ||
                    normalizeAdminStageOwnerTeam(s.defaultOwnerTeam).label;
                  return {
                    value: String(s.id),
                    label: `${idx + 1}. ${s.name}`,
                    secondaryText: `${s.slaWorkingDays}d SLA · ${ownerLabel}`,
                    keywords: `${s.name} ${ownerLabel}`,
                  };
                })}
              />
            </div>

            <div>
              <label htmlFor="projectCaptainSelect" className="block font-label text-label-md text-ink mb-1.5">
                Project Captain (Optional)
              </label>
              <Dropdown
                id="projectCaptainSelect"
                size="md"
                searchable
                searchPlaceholder="Search captains by name or team..."
                loading={optionsLoading}
                loadingText="Loading captain options..."
                error={Boolean(optionsError && captainOptions.length === 0)}
                disabled={
                  optionsLoading ||
                  isSubmitting ||
                  Boolean(optionsError && captainOptions.length === 0)
                }
                value={captainUserId}
                onChange={(next) => {
                  setCaptainUserId(next);
                  setSubmitError(null);
                }}
                options={(() => {
                  const dupNames = findDuplicateDropdownNames(
                    captainOptions.map((opt) => opt.name),
                  );
                  const opts: DropdownOption[] = [
                    {
                      value: '',
                      label: 'Assign later...',
                      secondaryText: 'Leave project captain unassigned',
                      avatarName: '?',
                      avatarMuted: true,
                      isPlaceholder: true,
                    },
                  ];
                  for (const opt of captainOptions) {
                    opts.push({
                      value: String(opt.userId),
                      label: opt.name,
                      secondaryText: `${opt.teamLabel} · ${opt.activeProjectCount} active`,
                      tertiaryText: dupNames.has(opt.name.trim().toLowerCase())
                        ? opt.email
                        : undefined,
                      avatarName: opt.name,
                      keywords: `${opt.name} ${opt.teamLabel} ${opt.email ?? ''}`,
                    });
                  }
                  return opts;
                })()}
              />

              {captainOverloadWarning && selectedCaptain && (
                <div
                  role="alert"
                  className="mt-2 rounded-xl border border-risk-border bg-risk-bg p-3 flex items-start gap-2.5 text-body-sm text-risk-ink"
                >
                  <span className="material-symbols-outlined text-risk-ink text-[18px] shrink-0">
                    warning
                  </span>
                  <span>
                    Workload alert: <strong>{selectedCaptain.name}</strong> is already on{' '}
                    <strong className="tabular-nums">{selectedCaptainActiveCount}</strong> active
                    projects. Assigning another will put them over the 2-project threshold (
                    <strong className="tabular-nums">{selectedCaptainActiveCount + 1}</strong> active).
                  </span>
                </div>
              )}
            </div>
          </>
        )}
      </BottomSheet>
      <ConfirmDialogModal
        isOpen={confirmDiscardOpen}
        title={editingProject ? 'Discard project edits?' : 'Discard new project?'}
        message="You have unsaved changes. Closing now will discard them."
        confirmLabel="Discard"
        cancelLabel="Keep Editing"
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          onClose();
        }}
        onCancel={() => setConfirmDiscardOpen(false)}
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*                            ProjectMemberModal                              */
/* -------------------------------------------------------------------------- */

interface ProjectMemberModalProps {
  isOpen: boolean;
  projects: Project[];
  initialProjectId: string;
  allowProjectChange: boolean;
  employees: DirectoryEmployee[];
  allowedDomains: string[];
  onClose: () => void;
  onSave: (payload: {
    projectId: string;
    employee: DirectoryEmployee;
    makeCaptain: boolean;
  }) => void;
}

export function ProjectMemberModal({
  isOpen,
  projects,
  initialProjectId,
  allowProjectChange,
  employees,
  allowedDomains,
  onClose,
  onSave,
}: ProjectMemberModalProps) {
  const [selectedProjectId, setSelectedProjectId] = useState(initialProjectId);
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [makeCaptain, setMakeCaptain] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const activeProjects = useMemo(
    () => projects.filter((p) => !p.isArchived),
    [projects],
  );
  const activeCountMap = useMemo(() => getActiveProjectCountsByEmail(projects), [projects]);

  const activeEmployees = useMemo(
    () => employees.filter((e) => !e.isArchived).sort((a, b) => a.name.localeCompare(b.name)),
    [employees],
  );

  const defaultProjectId = initialProjectId || activeProjects[0]?.id || '';
  const defaultEmpId = activeEmployees[0]?.id || '';

  useEffect(() => {
    if (!isOpen) return;
    setSelectedProjectId(defaultProjectId);
    setSelectedEmpId(defaultEmpId);
    setMakeCaptain(false);
    setConfirmDiscardOpen(false);
  }, [isOpen, defaultProjectId, defaultEmpId]);

  const isDirty =
    selectedProjectId !== defaultProjectId ||
    selectedEmpId !== defaultEmpId ||
    makeCaptain;

  useBeforeUnloadGuard(isOpen && isDirty);

  const requestClose = useCallback(() => {
    if (isDirty) setConfirmDiscardOpen(true);
    else onClose();
  }, [isDirty, onClose]);

  const targetProject = activeProjects.find((p) => p.id === selectedProjectId);
  const selectedEmployee = activeEmployees.find((e) => e.id === selectedEmpId);

  const alreadyOnProject = Boolean(
    targetProject &&
      selectedEmployee &&
      targetProject.members.some(
        (m) => m.email.toLowerCase() === selectedEmployee.email.toLowerCase(),
      ),
  );

  const currentActiveCount = selectedEmployee
    ? (activeCountMap.get(selectedEmployee.email.toLowerCase())?.length ?? 0)
    : 0;
  const willExceedTwoActive =
    Boolean(selectedEmployee && targetProject?.status === 'Active' && !alreadyOnProject) &&
    currentActiveCount >= 2;

  const domainErr = selectedEmployee
    ? getAllowedDomainError(selectedEmployee.email, allowedDomains)
    : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !selectedEmployee || domainErr) return;
    setConfirmDiscardOpen(false);
    onSave({
      projectId: selectedProjectId,
      employee: selectedEmployee,
      makeCaptain,
    });
  };

  return (
    <>
    <BottomSheet
      isOpen={isOpen}
      titleId="projectMemberModalTitle"
      title="Assign Team Member to Project"
      subtitle={targetProject ? targetProject.name : undefined}
      maxWidthClass="lg:max-w-md"
      onClose={requestClose}
      disableEscape={confirmDiscardOpen}
      onSubmit={handleSubmit}
      footer={
        <>
          <button
            type="button"
            onClick={requestClose}
            className="min-h-[44px] flex-1 sm:flex-none lg:min-h-0 px-4 py-2.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!selectedEmployee || Boolean(domainErr)}
            className="min-h-[44px] flex-1 sm:flex-none lg:min-h-0 px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover disabled:bg-surface-subtle disabled:text-ink-muted text-brand-on font-label text-label-lg transition-colors"
          >
            {alreadyOnProject ? 'Update Captaincy' : 'Assign to Project'}
          </button>
        </>
      }
    >
      {allowProjectChange && (
        <div>
          <label htmlFor="memberProjSelect" className="block font-label text-label-md text-ink mb-1.5">
            Target Project
          </label>
          <Dropdown
            id="memberProjSelect"
            size="md"
            value={selectedProjectId}
            onChange={setSelectedProjectId}
            emptyText="No active projects available"
            options={activeProjects.map((p) => ({
              value: p.id,
              label: p.name,
              secondaryText: `${p.currentStage} · ${p.status}`,
            }))}
          />
        </div>
      )}

      <div>
        <label htmlFor="empAssignSelect" className="block font-label text-label-md text-ink mb-1.5">
          Employee (Directory · Single Functional Team)
        </label>
        <Dropdown
          id="empAssignSelect"
          size="md"
          searchable
          searchPlaceholder="Search directory by name or team..."
          value={selectedEmpId}
          onChange={setSelectedEmpId}
          emptyText="No active employees available"
          options={(() => {
            const dupNames = findDuplicateDropdownNames(
              activeEmployees.map((emp) => emp.name),
            );
            return activeEmployees.map((emp) => {
              const count = activeCountMap.get(emp.email.toLowerCase())?.length ?? 0;
              return {
                value: emp.id,
                label: emp.name,
                secondaryText: `${emp.functionalTeam} · ${count} active`,
                tertiaryText: dupNames.has(emp.name.trim().toLowerCase())
                  ? emp.email
                  : undefined,
                avatarName: emp.name,
                keywords: `${emp.email} ${emp.functionalTeam} ${emp.role}`,
              };
            });
          })()}
        />
      </div>

      {selectedEmployee && (
        <div className="rounded-xl border border-line bg-surface-subtle p-3 space-y-1">
          <p className="font-label text-label-md text-ink">
            {selectedEmployee.name} · {selectedEmployee.functionalTeam}
          </p>
          <p className="font-body text-body-sm text-ink-muted">
            {selectedEmployee.role} · {selectedEmployee.email}
          </p>
          <p className="font-label text-label-sm text-brand-ink tabular-nums">
            Currently on {currentActiveCount} active {currentActiveCount === 1 ? 'project' : 'projects'}
          </p>
        </div>
      )}

      {domainErr && (
        <div
          role="alert"
          className="rounded-xl border border-breached-border bg-breached-bg p-3 text-body-sm text-breached-ink"
        >
          {domainErr}
        </div>
      )}

      {willExceedTwoActive && selectedEmployee && (
        <div
          role="alert"
          className="rounded-xl border border-risk-border bg-risk-bg p-3 flex items-start gap-2.5 text-body-sm text-ink"
        >
          <span className="material-symbols-outlined text-risk-ink text-[18px] shrink-0">
            warning
          </span>
          <div>
            <p className="font-label text-label-md text-risk-ink">
              Workload Warning: &gt; 2 Active Projects
            </p>
            <p className="text-ink-muted mt-0.5">
              {selectedEmployee.name} is already assigned to {currentActiveCount} active projects.
              Proceeding puts them on {currentActiveCount + 1} active projects.
            </p>
          </div>
        </div>
      )}

      <label className="flex items-center gap-3 min-h-[44px] lg:min-h-0 pt-1 cursor-pointer">
        <input
          type="checkbox"
          checked={makeCaptain}
          onChange={(e) => setMakeCaptain(e.target.checked)}
          className="w-5 h-5 lg:w-4 lg:h-4 rounded border-line accent-brand focus:ring-brand"
        />
        <span className="font-body text-body-md text-ink">
          Assign as Project Captain
        </span>
      </label>
    </BottomSheet>
    <ConfirmDialogModal
      isOpen={confirmDiscardOpen}
      title="Discard assignment changes?"
      message="You have unsaved team member selections. Closing now will discard them."
      confirmLabel="Discard"
      cancelLabel="Keep Editing"
      onConfirm={() => {
        setConfirmDiscardOpen(false);
        onClose();
      }}
      onCancel={() => setConfirmDiscardOpen(false)}
    />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*                                ReasonModal                                 */
/* -------------------------------------------------------------------------- */

interface ReasonModalProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  label: string;
  placeholder: string;
  confirmLabel: string;
  tone?: 'danger' | 'primary';
  stages?: StageDefinition[];
  currentStageId?: StageId;
  onClose: () => void;
  onConfirm: (reason: string, targetStage?: StageId) => void;
}

export function ReasonModal({
  isOpen,
  title,
  subtitle,
  label,
  placeholder,
  confirmLabel,
  tone = 'primary',
  stages,
  currentStageId,
  onClose,
  onConfirm,
}: ReasonModalProps) {
  const [reason, setReason] = useState('');
  const [targetStage, setTargetStage] = useState<StageId>(currentStageId || '');
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const initialStage: StageId = currentStageId || stages?.[0]?.id || '';

  useEffect(() => {
    if (!isOpen) return;
    setReason('');
    setTargetStage(initialStage);
    setConfirmDiscardOpen(false);
  }, [isOpen, initialStage]);

  const isDirty = Boolean(
    reason.trim() || (stages && stages.length > 0 && targetStage !== initialStage),
  );

  useBeforeUnloadGuard(isOpen && isDirty);

  const requestClose = useCallback(() => {
    if (isDirty) setConfirmDiscardOpen(true);
    else onClose();
  }, [isDirty, onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    setConfirmDiscardOpen(false);
    onConfirm(reason.trim(), stages ? targetStage : undefined);
    onClose();
  };

  return (
    <>
    <BottomSheet
      isOpen={isOpen}
      titleId="reasonModalTitle"
      title={title}
      subtitle={subtitle}
      maxWidthClass="lg:max-w-md"
      onClose={requestClose}
      disableEscape={confirmDiscardOpen}
      onSubmit={handleSubmit}
      footer={
        <>
          <button
            type="button"
            onClick={requestClose}
            className="min-h-[44px] flex-1 sm:flex-none lg:min-h-0 px-4 py-2.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!reason.trim()}
            className={`min-h-[44px] flex-1 sm:flex-none lg:min-h-0 px-5 py-2.5 rounded-lg font-label text-label-lg transition-colors disabled:opacity-50 ${
              tone === 'danger'
                ? 'bg-danger-solid hover:bg-danger-solid-hover text-danger-on'
                : 'bg-brand hover:bg-brand-hover text-brand-on'
            }`}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      {stages && stages.length > 0 && (
        <div>
          <label htmlFor="overrideTargetStage" className="block font-label text-label-md text-ink mb-1.5">
            Target Stage
          </label>
          <Dropdown
            id="overrideTargetStage"
            size="md"
            value={targetStage}
            onChange={setTargetStage}
            options={stages.map((s, idx) => ({
              value: s.id,
              label: `${idx + 1}. ${s.id}`,
              secondaryText: `${s.slaWorkingDays}d SLA · Gate: ${s.gate}`,
            }))}
          />
        </div>
      )}

      <div>
        <label htmlFor="requiredReasonInput" className="block font-label text-label-md text-ink mb-1.5">
          {label} (Required)
        </label>
        <textarea
          id="requiredReasonInput"
          rows={3}
          required
          autoFocus
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={placeholder}
          className="w-full min-h-[96px] lg:min-h-0 px-3.5 py-2.5 rounded-lg border border-line bg-surface text-[16px] lg:text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:ring-2 focus:ring-brand/30 focus:outline-none"
        />
      </div>
    </BottomSheet>
    <ConfirmDialogModal
      isOpen={confirmDiscardOpen}
      title="Discard entered reason?"
      message="You have unsaved text in this form. Closing now will discard it."
      confirmLabel="Discard"
      cancelLabel="Keep Editing"
      onConfirm={() => {
        setConfirmDiscardOpen(false);
        onClose();
      }}
      onCancel={() => setConfirmDiscardOpen(false)}
    />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*                                OnHoldModal                                 */
/* -------------------------------------------------------------------------- */

interface OnHoldModalProps {
  isOpen: boolean;
  projectName: string;
  onClose: () => void;
  onConfirm: (reason: string, resumeDate: string) => void;
}

export function OnHoldModal({ isOpen, projectName, onClose, onConfirm }: OnHoldModalProps) {
  const [reason, setReason] = useState('');
  const [defaultResumeDate, setDefaultResumeDate] = useState(getTodayISO());
  const [resumeDate, setResumeDate] = useState(getTodayISO());
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setReason('');
    const d = new Date();
    d.setDate(d.getDate() + 7);
    const nextDate = d.toISOString().slice(0, 10);
    setDefaultResumeDate(nextDate);
    setResumeDate(nextDate);
    setConfirmDiscardOpen(false);
  }, [isOpen]);

  const isDirty = Boolean(reason.trim() || resumeDate !== defaultResumeDate);

  useBeforeUnloadGuard(isOpen && isDirty);

  const requestClose = useCallback(() => {
    if (isDirty) setConfirmDiscardOpen(true);
    else onClose();
  }, [isDirty, onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || !resumeDate) return;
    setConfirmDiscardOpen(false);
    onConfirm(reason.trim(), resumeDate);
    onClose();
  };

  return (
    <>
    <BottomSheet
      isOpen={isOpen}
      titleId="onHoldModalTitle"
      title="Put Project On Hold"
      subtitle={`${projectName} · Pauses stage SLA timer immediately`}
      maxWidthClass="lg:max-w-md"
      onClose={requestClose}
      disableEscape={confirmDiscardOpen}
      onSubmit={handleSubmit}
      footer={
        <>
          <button
            type="button"
            onClick={requestClose}
            className="min-h-[44px] flex-1 sm:flex-none lg:min-h-0 px-4 py-2.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!reason.trim() || !resumeDate}
            className="min-h-[44px] flex-1 sm:flex-none lg:min-h-0 px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-lg transition-colors disabled:opacity-50"
          >
            Confirm On Hold
          </button>
        </>
      }
    >
      <div className="rounded-xl border border-brand/35 bg-brand-tint/35 p-3 text-body-sm text-ink">
        Putting this project On Hold immediately pauses the working-day SLA clock until it is resumed.
      </div>

      <div>
        <label htmlFor="onHoldReasonInput" className="block font-label text-label-md text-ink mb-1.5">
          Hold Reason (Required)
        </label>
        <textarea
          id="onHoldReasonInput"
          rows={3}
          required
          autoFocus
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g., Waiting on vendor security questionnaire or OAuth credentials..."
          className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor="onHoldResumeInput" className="block font-label text-label-md text-ink mb-1.5">
          Expected Resume Date (Required)
        </label>
        <input
          id="onHoldResumeInput"
          type="date"
          required
          min={getTodayISO()}
          value={resumeDate}
          onChange={(e) => setResumeDate(e.target.value)}
          className="w-full min-h-[44px] lg:min-h-0 px-3.5 py-2.5 rounded-lg border border-line bg-surface text-body-md text-ink focus:border-brand focus:outline-none"
        />
      </div>
    </BottomSheet>
    <ConfirmDialogModal
      isOpen={confirmDiscardOpen}
      title="Discard hold details?"
      message="You have unsaved details for putting this project on hold. Closing now will discard them."
      confirmLabel="Discard"
      cancelLabel="Keep Editing"
      onConfirm={() => {
        setConfirmDiscardOpen(false);
        onClose();
      }}
      onCancel={() => setConfirmDiscardOpen(false)}
    />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*                             ApproveIdeaModal                               */
/* -------------------------------------------------------------------------- */

interface ApproveIdeaModalProps {
  isOpen: boolean;
  idea: IdeaItem | null;
  employees: DirectoryEmployee[];
  projects: Project[];
  onClose: () => void;
  onConfirm: (idea: IdeaItem, captain: DirectoryEmployee) => void;
}

export function ApproveIdeaModal({
  isOpen,
  idea,
  projects,
  onClose,
  onConfirm,
}: ApproveIdeaModalProps) {
  const [mode, setMode] = useState<'submitter' | 'other'>('submitter');
  const [selectedCaptainId, setSelectedCaptainId] = useState<string | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiUsers, setApiUsers] = useState<ApiDirectoryUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [usersRetryToken, setUsersRetryToken] = useState(0);

  const captainDropdownRef = useRef<HTMLButtonElement>(null);
  const shouldOpenDropdownRef = useRef(false);
  const submittingRef = useRef(false);

  const activeCountMap = useMemo(() => getActiveProjectCountsByEmail(projects), [projects]);

  const submitterEmployee = useMemo<DirectoryEmployee | null>(() => {
    if (!idea) return null;
    return {
      id: `emp-sub-${idea.id}`,
      name: idea.proposerName,
      role: `${idea.domain} Lead`,
      email: idea.proposerEmail,
      department: idea.proposerDepartment,
      functionalTeam: idea.proposerTeam,
    };
  }, [idea]);

  const eligibleApiUsers = useMemo(() => {
    if (!idea) return [];
    const submitterEmail = idea.proposerEmail.trim().toLowerCase();
    const submitterName = idea.proposerName.trim().toLowerCase();
    return apiUsers
      .filter((user) => {
        const userEmail = user.email?.trim().toLowerCase() ?? '';
        const userName = user.user_name.trim().toLowerCase();
        if (submitterEmail && userEmail) {
          return userEmail !== submitterEmail;
        }
        if (submitterName && userName) {
          return userName !== submitterName;
        }
        return true;
      })
      .sort((a, b) => {
        const nameCmp = (a.user_name || '-').localeCompare(b.user_name || '-', undefined, {
          sensitivity: 'base',
        });
        if (nameCmp !== 0) return nameCmp;
        return a.id.localeCompare(b.id);
      });
  }, [apiUsers, idea]);

  const captainDropdownOptions = useMemo(() => {
    const dupNames = findDuplicateDropdownNames(
      eligibleApiUsers.map((u) => u.user_name || '-'),
    );
    return eligibleApiUsers.map((user) => {
      const displayName = user.user_name || '-';
      const captainLabel = formatIsCaptainLabel(user.is_captain);
      const isDup = dupNames.has(displayName.trim().toLowerCase());
      return {
        value: user.id,
        label: displayName,
        secondaryText: user.email ? `${captainLabel} · ${user.email}` : captainLabel,
        tertiaryText: isDup ? (user.email ?? '-') : undefined,
        avatarName: displayName,
        keywords: [user.user_name, user.email ?? ''].filter(Boolean).join(' '),
      };
    });
  }, [eligibleApiUsers]);

  const activeIdeaId = idea?.id ?? null;

  useEffect(() => {
    if (!isOpen || !activeIdeaId) return;
    setMode('submitter');
    setSelectedCaptainId(null);
    setConfirmDiscardOpen(false);
    setIsSubmitting(false);
    submittingRef.current = false;
    shouldOpenDropdownRef.current = false;
  }, [isOpen, activeIdeaId]);

  useEffect(() => {
    if (!isOpen || mode !== 'other' || !shouldOpenDropdownRef.current) return;
    shouldOpenDropdownRef.current = false;
    const frame = window.requestAnimationFrame(() => {
      captainDropdownRef.current?.focus();
      captainDropdownRef.current?.click();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, mode]);

  useEffect(() => {
    if (!isOpen || !activeIdeaId) {
      setApiUsers([]);
      setUsersLoading(false);
      setUsersError(null);
      return;
    }

    const controller = new AbortController();
    setUsersLoading(true);
    setUsersError(null);
    setApiUsers([]);

    fetchAdminUsersList({ signal: controller.signal })
      .then((users) => {
        if (controller.signal.aborted) return;
        setApiUsers(users);
        setUsersLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted || isAdminUsersListAbortError(err)) return;
        setApiUsers([]);
        setUsersError(err instanceof Error ? err.message : 'Unable to load users.');
        setUsersLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [isOpen, activeIdeaId, usersRetryToken]);

  const selectSubmitterMode = () => {
    shouldOpenDropdownRef.current = false;
    setMode('submitter');
    setSelectedCaptainId(null);
  };

  const selectOtherMode = () => {
    if (mode !== 'other') {
      setSelectedCaptainId(null);
      shouldOpenDropdownRef.current = true;
      setMode('other');
    }
  };

  const isDirty = mode !== 'submitter' || selectedCaptainId !== null;

  useBeforeUnloadGuard(isOpen && Boolean(idea) && isDirty);

  const requestClose = useCallback(() => {
    if (isSubmitting) return;
    if (isDirty) setConfirmDiscardOpen(true);
    else onClose();
  }, [isDirty, isSubmitting, onClose]);

  if (!idea) return null;

  const selectedApiUser =
    mode === 'other' && selectedCaptainId
      ? eligibleApiUsers.find((u) => u.id === selectedCaptainId) ?? null
      : null;

  const chosenEmployee: DirectoryEmployee | null =
    mode === 'submitter'
      ? submitterEmployee
      : selectedApiUser
        ? {
            id: selectedApiUser.id,
            name: selectedApiUser.user_name || '-',
            role: formatIsCaptainLabel(selectedApiUser.is_captain),
            email: selectedApiUser.email ?? '',
            department: '-',
            functionalTeam: idea.proposerTeam,
          }
        : null;

  const needsCaptainSelection = mode === 'other' && !selectedApiUser;
  const captainActiveCount = chosenEmployee?.email
    ? (activeCountMap.get(chosenEmployee.email.toLowerCase())?.length ?? 0)
    : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || isSubmitting || !chosenEmployee) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    setConfirmDiscardOpen(false);
    try {
      const result: unknown = onConfirm(idea, chosenEmployee);
      if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
        void Promise.resolve(result).finally(() => {
          submittingRef.current = false;
          setIsSubmitting(false);
        });
      } else {
        onClose();
        submittingRef.current = false;
        setIsSubmitting(false);
      }
    } catch (err) {
      submittingRef.current = false;
      setIsSubmitting(false);
      throw err;
    }
  };

  return (
    <>
    <BottomSheet
      isOpen={isOpen}
      titleId="approveIdeaModalTitle"
      title="Approve Idea & Create Project"
      subtitle={`Assign Project Captain for "${idea.title}"`}
      maxWidthClass="lg:max-w-lg"
      onClose={requestClose}
      disableEscape={confirmDiscardOpen || isSubmitting}
      onSubmit={handleSubmit}
      footer={
        <>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={requestClose}
            className="min-h-[44px] flex-1 sm:flex-none lg:min-h-0 px-4 py-2.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!chosenEmployee || isSubmitting}
            className="min-h-[44px] flex-1 sm:flex-none lg:min-h-0 px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-brand"
          >
            {isSubmitting ? 'Approving...' : 'Approve & Launch Project'}
          </button>
        </>
      }
    >
      <p className="font-body text-body-sm text-ink-muted">
        Approving this idea immediately launches a Stage 1 (Initiation) project with a 5-working-day
        SLA. Who should lead it as Project Captain?
      </p>

      <div className="space-y-2.5">
        <label
          className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
            mode === 'submitter'
              ? 'border-brand bg-brand-tint/35'
              : 'border-line bg-surface hover:bg-surface-subtle/50'
          }`}
        >
          <input
            type="radio"
            name="captainMode"
            checked={mode === 'submitter'}
            onChange={selectSubmitterMode}
            className="mt-1 accent-brand focus:ring-brand"
          />
          <div className="min-w-0">
            <p className="font-label text-label-lg text-ink">
              Allow the idea submitter
            </p>
            <p className="font-body text-body-sm text-ink-muted">
              {idea.proposerName} ({idea.proposerTeam} · {idea.proposerEmail})
            </p>
          </div>
        </label>

        <div
          onClick={selectOtherMode}
          className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
            mode === 'other'
              ? 'border-brand bg-brand-tint/35'
              : 'border-line bg-surface hover:bg-surface-subtle/50'
          }`}
        >
          <input
            id="approveCaptainOtherRadio"
            type="radio"
            name="captainMode"
            checked={mode === 'other'}
            onChange={selectOtherMode}
            className="mt-1 accent-brand focus:ring-brand"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <label htmlFor="approveCaptainOtherRadio" className="block cursor-pointer">
              <p className="font-label text-label-lg text-ink">
                Choose a different person
              </p>
              <p className="font-body text-body-sm text-ink-muted">
                Select any verified team member from liminalityglobal.com or powersonic.net.
              </p>
            </label>
            {mode === 'other' && (
              <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
                <Dropdown
                  ref={captainDropdownRef}
                  size="sm"
                  searchable
                  loading={usersLoading}
                  loadingText="Loading users..."
                  error={usersError || false}
                  placeholder="Select a captain"
                  searchPlaceholder="Search verified team members..."
                  ariaLabel="Choose captain from directory"
                  value={selectedCaptainId ?? ''}
                  onChange={(next) => setSelectedCaptainId(next || null)}
                  emptyText="No users found"
                  noMatchesText="No users found"
                  options={captainDropdownOptions}
                />

                {needsCaptainSelection && !usersError && (
                  <p role="alert" className="font-body text-[12px] text-risk-ink">
                    Please select a captain
                  </p>
                )}

                {usersError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-breached-border bg-breached-bg px-3 py-2 text-[12px] text-breached-ink flex items-center justify-between gap-2"
                  >
                    <span className="min-w-0 break-words">{usersError}</span>
                    <button
                      type="button"
                      onClick={() => setUsersRetryToken((n) => n + 1)}
                      className="px-2.5 py-1 rounded-md border border-breached-border bg-surface hover:bg-surface-subtle text-ink font-label text-label-sm font-semibold shrink-0 transition-colors"
                    >
                      Retry
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {chosenEmployee && captainActiveCount >= 2 && (
        <div
          role="alert"
          className="rounded-xl border border-risk-border bg-risk-bg p-3 flex items-start gap-2.5 text-body-sm text-risk-ink"
        >
          <span className="material-symbols-outlined text-risk-ink text-[18px] shrink-0">
            warning
          </span>
          <span>
            Workload Alert: <strong>{chosenEmployee.name}</strong> is already on{' '}
            <strong className="tabular-nums">{captainActiveCount}</strong> active projects.
            Approving will put them on{' '}
            <strong className="tabular-nums">{captainActiveCount + 1}</strong> active projects.
          </span>
        </div>
      )}
    </BottomSheet>
    <ConfirmDialogModal
      isOpen={confirmDiscardOpen}
      title="Cancel idea approval?"
      message="You have changed the assigned captain selection. Closing now will discard it."
      confirmLabel="Discard"
      cancelLabel="Keep Editing"
      onConfirm={() => {
        setConfirmDiscardOpen(false);
        onClose();
      }}
      onCancel={() => setConfirmDiscardOpen(false)}
    />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*                               AddStageModal                                */
/* -------------------------------------------------------------------------- */

export interface StageMutationResult {
  ok: boolean;
  error?: string;
  isRouteNotFound?: boolean;
}

interface AddStageModalProps {
  isOpen: boolean;
  stages: AdminWorkflowStage[];
  canManageStages?: boolean;
  onClose: () => void;
  onSave: (payload: CreateAdminStageInput) => Promise<StageMutationResult>;
}

export function AddStageModal({
  isOpen,
  stages,
  canManageStages = false,
  onClose,
  onSave,
}: AddStageModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [positionIndex, setPositionIndex] = useState(stages.length);
  const [slaInput, setSlaInput] = useState('5');
  const [defaultOwner, setDefaultOwner] = useState<StageOwner>('Ping Me');
  const [gate, setGate] = useState<GateApprover>('Captain');
  const [substagesText, setSubstagesText] = useState('Draft Deliverable, Review');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const wasOpenRef = useRef(false);
  const initialCountRef = useRef(stages.length);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      initialCountRef.current = stages.length;
      setName('');
      setDescription('');
      setPositionIndex(stages.length);
      setSlaInput('5');
      setDefaultOwner('Ping Me');
      setGate('Captain');
      setSubstagesText('Draft Deliverable, Review');
      setIsSaving(false);
      setErrorMessage(null);
      setConfirmDiscardOpen(false);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, stages.length]);

  const isDirty = Boolean(
    name.trim() ||
      description.trim() ||
      positionIndex !== initialCountRef.current ||
      slaInput.trim() !== '5' ||
      defaultOwner !== 'Ping Me' ||
      gate !== 'Captain' ||
      substagesText !== 'Draft Deliverable, Review',
  );

  useBeforeUnloadGuard(isOpen && (isDirty || isSaving));

  const requestClose = useCallback(() => {
    if (isSaving) return;
    if (isDirty) setConfirmDiscardOpen(true);
    else onClose();
  }, [isDirty, isSaving, onClose]);

  const clampedPosition = Math.max(0, Math.min(positionIndex, stages.length));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageStages || isSaving) return;

    const trimmedName = name.trim();
    const trimmedDesc = description.trim();
    if (!trimmedName || !trimmedDesc) {
      setErrorMessage('Stage name and description are required.');
      return;
    }

    const parsedSla = Number(slaInput.trim());
    const slaError = validateSlaWorkingDays(parsedSla);
    if (slaError) {
      setErrorMessage(slaError);
      return;
    }

    const substageTemplates = parseSubstageTemplatesInput(substagesText);

    setErrorMessage(null);
    setIsSaving(true);
    try {
      const result = await onSave({
        name: trimmedName,
        description: trimmedDesc,
        position: clampedPosition,
        slaWorkingDays: parsedSla,
        defaultOwner,
        gate,
        substageTemplates,
      });

      if (result.ok) {
        setConfirmDiscardOpen(false);
        onClose();
      } else {
        setErrorMessage(result.error || 'Failed to add stage. Please try again.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <BottomSheet
        isOpen={isOpen}
        titleId="addStageModalTitle"
        title="Add Project Stage"
        subtitle={`Will be placed at Stage ${clampedPosition + 1} of ${stages.length + 1}`}
        maxWidthClass="lg:max-w-lg"
        onClose={requestClose}
        disableEscape={confirmDiscardOpen || isSaving}
        onSubmit={handleSubmit}
        footer={
          <>
            <button
              type="button"
              onClick={requestClose}
              disabled={isSaving}
              className="min-h-[44px] flex-1 sm:flex-none lg:min-h-0 px-4 py-2.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-lg transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            {canManageStages && (
              <button
                type="submit"
                disabled={isSaving}
                className="min-h-[44px] flex-1 sm:flex-none lg:min-h-0 px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-lg transition-colors disabled:opacity-55 disabled:cursor-not-allowed"
              >
                {isSaving ? 'Adding Stage...' : 'Add Stage'}
              </button>
            )}
          </>
        }
      >
        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-breached-border bg-breached-bg px-3.5 py-2.5 text-body-sm text-breached-ink flex items-start gap-2"
          >
            <span className="material-symbols-outlined text-body-lg shrink-0 mt-0.5">error</span>
            <span>{errorMessage}</span>
          </div>
        )}

        <div>
          <label htmlFor="stageNameInput" className="block font-label text-label-md text-ink mb-1.5">
            Stage Name
          </label>
          <input
            id="stageNameInput"
            type="text"
            required
            autoFocus
            disabled={isSaving}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setErrorMessage(null);
            }}
            placeholder="e.g., Security Audit"
            className="w-full min-h-[48px] lg:min-h-0 px-3.5 py-2.5 rounded-lg border border-line bg-surface text-[16px] lg:text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none disabled:opacity-60"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="stageSlaInput" className="block font-label text-label-sm text-ink mb-1">
              SLA (Working Days)
            </label>
            <input
              id="stageSlaInput"
              type="number"
              min={1}
              max={90}
              step={1}
              required
              disabled={isSaving}
              value={slaInput}
              onChange={(e) => {
                setSlaInput(e.target.value);
                setErrorMessage(null);
              }}
              className="w-full min-h-[44px] lg:min-h-0 px-3 py-2 rounded-lg border border-line bg-surface text-body-md text-ink tabular-nums focus:border-brand focus:outline-none disabled:opacity-60"
            />
          </div>
          <div>
            <label htmlFor="stageOwnerSelect" className="block font-label text-label-sm text-ink mb-1">
              Default Owner
            </label>
            <Dropdown
              id="stageOwnerSelect"
              size="md"
              disabled={isSaving}
              value={defaultOwner}
              onChange={(next) => {
                setDefaultOwner(next as StageOwner);
                setErrorMessage(null);
              }}
              options={STAGE_OWNERS.map((owner) => ({
                value: owner,
                label: owner,
              }))}
            />
          </div>
          <div>
            <label htmlFor="stageGateSelect" className="block font-label text-label-sm text-ink mb-1">
              Stage Gate Approver
            </label>
            <Dropdown
              id="stageGateSelect"
              size="md"
              disabled={isSaving}
              value={gate}
              onChange={(next) => {
                setGate(next as GateApprover);
                setErrorMessage(null);
              }}
              options={GATE_APPROVERS.map((g) => ({
                value: g,
                label: g,
              }))}
            />
          </div>
        </div>

        <div>
          <label htmlFor="stageOrderInput" className="block font-label text-label-md text-ink mb-1.5">
            Stage Order / Position
          </label>
          <Dropdown
            id="stageOrderInput"
            size="md"
            disabled={isSaving}
            value={String(clampedPosition)}
            onChange={(next) => {
              setPositionIndex(Number(next));
              setErrorMessage(null);
            }}
            options={Array.from({ length: stages.length + 1 }, (_, idx) => {
              const label =
                stages.length === 0
                  ? 'Stage 1 (First stage)'
                  : idx === 0
                    ? `Stage 1 (Before "${stages[0]?.name}")`
                    : idx === stages.length
                      ? `Stage ${idx + 1} (After "${stages[idx - 1]?.name}" — End)`
                      : `Stage ${idx + 1} (Between "${stages[idx - 1]?.name}" and "${stages[idx]?.name}")`;
              return {
                value: String(idx),
                label,
              };
            })}
          />
        </div>

        <div>
          <label htmlFor="stageSubstagesInput" className="block font-label text-label-md text-ink mb-1.5">
            Substages (comma-separated)
          </label>
          <input
            id="stageSubstagesInput"
            type="text"
            disabled={isSaving}
            value={substagesText}
            onChange={(e) => {
              setSubstagesText(e.target.value);
              setErrorMessage(null);
            }}
            placeholder="e.g., Threat Model, Pen Test, Sign-off"
            className="w-full min-h-[44px] lg:min-h-0 px-3.5 py-2 rounded-lg border border-line bg-surface text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none disabled:opacity-60"
          />
        </div>

        <div>
          <label htmlFor="stageDescInput" className="block font-label text-label-md text-ink mb-1.5">
            Stage Description
          </label>
          <textarea
            id="stageDescInput"
            rows={3}
            required
            disabled={isSaving}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setErrorMessage(null);
            }}
            placeholder="Describe the milestones, deliverables, or exit criteria for this stage..."
            className="w-full min-h-[96px] lg:min-h-0 px-3.5 py-2.5 rounded-lg border border-line bg-surface text-[16px] lg:text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none disabled:opacity-60"
          />
        </div>
      </BottomSheet>
      <ConfirmDialogModal
        isOpen={confirmDiscardOpen}
        title="Discard new stage?"
        message="You have unsaved stage details. Closing now will discard them."
        confirmLabel="Discard"
        cancelLabel="Keep Editing"
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          onClose();
        }}
        onCancel={() => setConfirmDiscardOpen(false)}
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*                     EditStageModal (Preserved Drag-and-Drop)               */
/* -------------------------------------------------------------------------- */

interface StageDraftRow {
  key: string;
  stageId: string | number;
  order: number;
  title: string;
  description: string;
  slaInput: string;
  defaultOwner: StageOwner;
  gate: GateApprover;
  projectCount?: number;
}

interface EditStageModalProps {
  isOpen: boolean;
  stages: AdminWorkflowStage[];
  canManageStages?: boolean;
  onClose: () => void;
  onSave: (orderedStages: SaveAdminStageItemInput[]) => Promise<StageMutationResult>;
}

export function EditStageModal({
  isOpen,
  stages,
  canManageStages = false,
  onClose,
  onSave,
}: EditStageModalProps) {
  const [draftStages, setDraftStages] = useState<StageDraftRow[]>([]);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [targetIndex, setTargetIndex] = useState<number | null>(null);
  const [dragPointer, setDragPointer] = useState<{ x: number; y: number } | null>(null);
  const [autoScrollDir, setAutoScrollDir] = useState<'up' | 'down' | null>(null);
  const [justDroppedKey, setJustDroppedKey] = useState<string | null>(null);
  const [isScrolledDown, setIsScrolledDown] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showUnsavedWarning, setShowUnsavedWarning] = useState(false);
  const [pendingArchiveTarget, setPendingArchiveTarget] = useState<{
    key: string;
    title: string;
    projectCount?: number;
  } | null>(null);

  const wasOpenRef = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const draftStagesRef = useRef<StageDraftRow[]>([]);
  const draggedIndexRef = useRef<number | null>(null);
  const targetIndexRef = useRef<number | null>(null);
  const pointerYRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const pendingDragRef = useRef<{ idx: number; startX: number; startY: number } | null>(null);
  const activeDragIsMobileRef = useRef(false);
  const capturedPointerRef = useRef<{ target: HTMLElement; pointerId: number } | null>(null);
  const dropAnimTimerRef = useRef<number | null>(null);

  draftStagesRef.current = draftStages;

  const getScrollContainer = useCallback((): HTMLElement | null => {
    const el = listRef.current;
    if (!el) return null;
    if (el.scrollHeight > el.clientHeight + 2) return el;
    let parent = el.parentElement;
    while (parent) {
      const style = window.getComputedStyle(parent);
      if (
        (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
        parent.scrollHeight > parent.clientHeight + 2
      ) {
        return parent;
      }
      parent = parent.parentElement;
    }
    return el;
  }, []);

  const scrollToTop = useCallback(() => {
    const container = getScrollContainer();
    container?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [getScrollContainer]);

  const scrollKeyIntoView = useCallback(
    (key: string, movedToTop = false) => {
      requestAnimationFrame(() => {
        if (movedToTop) {
          scrollToTop();
          return;
        }
        const el = cardRefs.current[key];
        el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
    },
    [scrollToTop],
  );

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setDraftStages(
        stages.map((stage, idx) => ({
          key: `stage-row-${idx}-${String(stage.id)}`,
          stageId: stage.id,
          order: idx + 1,
          title: stage.name,
          description: stage.description,
          slaInput: String(stage.slaWorkingDays),
          defaultOwner: stage.defaultOwnerLabel,
          gate: stage.gateLabel,
          projectCount: stage.projectCount,
        })),
      );
      draggedIndexRef.current = null;
      targetIndexRef.current = null;
      pointerYRef.current = null;
      pendingDragRef.current = null;
      activeDragIsMobileRef.current = false;
      capturedPointerRef.current = null;
      if (dropAnimTimerRef.current !== null) {
        window.clearTimeout(dropAnimTimerRef.current);
        dropAnimTimerRef.current = null;
      }
      setDraggedIndex(null);
      setTargetIndex(null);
      setDragPointer(null);
      setAutoScrollDir(null);
      setJustDroppedKey(null);
      setIsScrolledDown(false);
      setValidationError(null);
      setIsSaving(false);
      setShowUnsavedWarning(false);
      setPendingArchiveTarget(null);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, stages]);

  useEffect(() => {
    return () => {
      if (dropAnimTimerRef.current !== null) {
        window.clearTimeout(dropAnimTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const container = getScrollContainer();
    if (!container) return;

    const handleScroll = () => {
      setIsScrolledDown(container.scrollTop > 80);
    };

    handleScroll();
    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, [isOpen, draftStages.length, getScrollContainer]);

  const latestCountById = useMemo(() => {
    const counts = new Map<string, number>();
    for (const stage of stages) {
      if (typeof stage.projectCount === 'number') {
        counts.set(String(stage.id), stage.projectCount);
      }
    }
    return counts;
  }, [stages]);

  const hasChanges = useMemo(() => {
    if (draftStages.length !== stages.length) return true;
    return draftStages.some((item, idx) => {
      const orig = stages[idx];
      if (!orig) return true;
      return (
        String(item.stageId) !== String(orig.id) ||
        item.title.trim() !== orig.name.trim() ||
        item.description.trim() !== orig.description.trim() ||
        item.slaInput.trim() !== String(orig.slaWorkingDays) ||
        item.defaultOwner !== orig.defaultOwnerLabel ||
        item.gate !== orig.gateLabel
      );
    });
  }, [draftStages, stages]);

  useEffect(() => {
    if (!isOpen || (!hasChanges && !isSaving)) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isOpen, hasChanges, isSaving]);

  const requestClose = useCallback(() => {
    if (isSaving) return;
    if (pendingArchiveTarget) setPendingArchiveTarget(null);
    else if (showUnsavedWarning) setShowUnsavedWarning(false);
    else if (hasChanges) setShowUnsavedWarning(true);
    else onClose();
  }, [isSaving, pendingArchiveTarget, showUnsavedWarning, hasChanges, onClose]);

  const withRecalculatedOrder = (rows: StageDraftRow[]): StageDraftRow[] =>
    rows.map((row, idx) => ({ ...row, order: idx + 1 }));

  const moveItem = useCallback(
    (fromIdx: number, toIdx: number) => {
      if (isSaving) return;
      const current = draftStagesRef.current;
      if (
        toIdx === fromIdx ||
        fromIdx < 0 ||
        fromIdx >= current.length ||
        toIdx < 0 ||
        toIdx >= current.length
      ) {
        return;
      }
      const movedKey = current[fromIdx]?.key;
      setDraftStages((prev) => {
        if (toIdx < 0 || toIdx >= prev.length || fromIdx < 0 || fromIdx >= prev.length) return prev;
        const next = [...prev];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        return withRecalculatedOrder(next);
      });
      setValidationError(null);
      if (movedKey) {
        scrollKeyIntoView(movedKey, toIdx === 0);
      }
    },
    [isSaving, scrollKeyIntoView],
  );

  const computeTargetIndexAtY = useCallback((clientY: number) => {
    const rows = draftStagesRef.current;
    if (rows.length === 0) return 0;

    let prevBottom: number | null = null;
    for (let i = 0; i < rows.length; i++) {
      const el = cardRefs.current[rows[i].key];
      if (!el) continue;
      const rect = el.getBoundingClientRect();

      if (i === 0 && clientY < rect.top) return 0;
      if (clientY >= rect.top && clientY <= rect.bottom) return i;
      if (prevBottom !== null && clientY > prevBottom && clientY < rect.top) {
        const gapMid = (prevBottom + rect.top) / 2;
        return clientY >= gapMid ? i : i - 1;
      }
      prevBottom = rect.bottom;
    }

    return rows.length - 1;
  }, []);

  const beginDrag = useCallback((idx: number, clientX: number, clientY: number) => {
    pendingDragRef.current = null;
    activeDragIsMobileRef.current = window.innerWidth < 640;
    draggedIndexRef.current = idx;
    targetIndexRef.current = idx;
    pointerYRef.current = clientY;
    setDraggedIndex(idx);
    setTargetIndex(idx);
    setDragPointer({ x: clientX, y: clientY });
  }, []);

  useEffect(() => {
    if (!isOpen || isSaving) return;

    const handleGlobalMove = (e: PointerEvent) => {
      const pending = pendingDragRef.current;
      if (!pending || draggedIndexRef.current !== null) return;
      if (Math.hypot(e.clientX - pending.startX, e.clientY - pending.startY) >= 3) {
        beginDrag(pending.idx, e.clientX, e.clientY);
      }
    };

    const handleGlobalUp = () => {
      pendingDragRef.current = null;
    };

    window.addEventListener('pointermove', handleGlobalMove, { passive: true });
    window.addEventListener('pointerup', handleGlobalUp);
    window.addEventListener('pointercancel', handleGlobalUp);
    return () => {
      window.removeEventListener('pointermove', handleGlobalMove);
      window.removeEventListener('pointerup', handleGlobalUp);
      window.removeEventListener('pointercancel', handleGlobalUp);
    };
  }, [isOpen, isSaving, beginDrag]);

  useEffect(() => {
    if (draggedIndex === null) return;

    const stopLoop = () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };

    const tick = () => {
      if (draggedIndexRef.current === null) {
        stopLoop();
        return;
      }

      const clientY = pointerYRef.current;
      const container = getScrollContainer();

      if (clientY !== null && container) {
        const rect = container.getBoundingClientRect();
        const edgeZone = Math.min(92, Math.max(52, rect.height * 0.2));
        const maxScrollTop = container.scrollHeight - container.clientHeight;
        let delta = 0;
        let dir: 'up' | 'down' | null = null;

        if (clientY < rect.top + edgeZone && container.scrollTop > 0) {
          const distanceIntoZone = Math.min(edgeZone * 1.8, Math.max(0, rect.top + edgeZone - clientY));
          const ratio = distanceIntoZone / edgeZone;
          delta = -Math.max(3, Math.round(ratio * ratio * 14 + ratio * 6));
          dir = 'up';
        } else if (clientY > rect.bottom - edgeZone && container.scrollTop < maxScrollTop) {
          const distanceIntoZone = Math.min(edgeZone * 1.8, Math.max(0, clientY - (rect.bottom - edgeZone)));
          const ratio = distanceIntoZone / edgeZone;
          delta = Math.max(3, Math.round(ratio * ratio * 14 + ratio * 6));
          dir = 'down';
        }

        if (delta !== 0) {
          container.scrollTop += delta;
          setIsScrolledDown(container.scrollTop > 80);
          const nextTarget = computeTargetIndexAtY(clientY);
          if (nextTarget !== targetIndexRef.current) {
            targetIndexRef.current = nextTarget;
            setTargetIndex(nextTarget);
          }
        }
        setAutoScrollDir((prev) => (prev === dir ? prev : dir));
      }

      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);

    const handlePointerMove = (e: PointerEvent) => {
      if (activeDragIsMobileRef.current && e.cancelable) {
        e.preventDefault();
      }
      pointerYRef.current = e.clientY;
      setDragPointer({ x: e.clientX, y: e.clientY });
      const nextTarget = computeTargetIndexAtY(e.clientY);
      if (nextTarget !== targetIndexRef.current) {
        targetIndexRef.current = nextTarget;
        setTargetIndex(nextTarget);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (activeDragIsMobileRef.current && e.cancelable) {
        e.preventDefault();
      }
    };

    const finishDrag = (commit: boolean) => {
      stopLoop();
      const from = draggedIndexRef.current;
      const to = targetIndexRef.current;
      const wasMobile = activeDragIsMobileRef.current;
      const movedKey = from !== null ? draftStagesRef.current[from]?.key ?? null : null;

      if (capturedPointerRef.current) {
        try {
          capturedPointerRef.current.target.releasePointerCapture(
            capturedPointerRef.current.pointerId,
          );
        } catch {
          // Ignore if pointer capture was already released
        }
        capturedPointerRef.current = null;
      }

      draggedIndexRef.current = null;
      targetIndexRef.current = null;
      pointerYRef.current = null;
      pendingDragRef.current = null;
      activeDragIsMobileRef.current = false;
      setDraggedIndex(null);
      setTargetIndex(null);
      setDragPointer(null);
      setAutoScrollDir(null);

      if (commit && from !== null && to !== null && from !== to) {
        moveItem(from, to);
        if (wasMobile && movedKey) {
          if (dropAnimTimerRef.current !== null) {
            window.clearTimeout(dropAnimTimerRef.current);
          }
          setJustDroppedKey(null);
          requestAnimationFrame(() => {
            setJustDroppedKey(movedKey);
            dropAnimTimerRef.current = window.setTimeout(() => {
              setJustDroppedKey((prev) => (prev === movedKey ? null : prev));
              dropAnimTimerRef.current = null;
            }, 520);
          });
        }
      }
    };

    const handlePointerUp = () => finishDrag(true);
    const handlePointerCancel = () => finishDrag(false);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finishDrag(false);
    };

    const isMobileDrag = activeDragIsMobileRef.current;
    window.addEventListener('pointermove', handlePointerMove, { passive: !isMobileDrag });
    if (isMobileDrag) {
      document.addEventListener('touchmove', handleTouchMove, { passive: false });
    }
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      stopLoop();
      window.removeEventListener('pointermove', handlePointerMove);
      if (isMobileDrag) {
        document.removeEventListener('touchmove', handleTouchMove);
      }
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [draggedIndex, computeTargetIndexAtY, getScrollContainer, moveItem]);

  const handleStartPointerDrag = (idx: number, e: React.PointerEvent<HTMLButtonElement>) => {
    if (isSaving) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    if (window.innerWidth < 640) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
        capturedPointerRef.current = { target: e.currentTarget, pointerId: e.pointerId };
      } catch {
        capturedPointerRef.current = null;
      }
    }
    beginDrag(idx, e.clientX, e.clientY);
  };

  const handleCardPointerDown = (idx: number, e: React.PointerEvent<HTMLDivElement>) => {
    if (isSaving) return;
    if (e.pointerType === 'touch') return;
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (
      target.closest('input, textarea, select, button, a, label, [role="combobox"]') &&
      !target.closest('[data-drag-handle]')
    ) {
      return;
    }
    pendingDragRef.current = { idx, startX: e.clientX, startY: e.clientY };
  };

  const updateRowField = <K extends keyof StageDraftRow>(
    key: string,
    field: K,
    value: StageDraftRow[K],
  ) => {
    if (isSaving) return;
    setDraftStages((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [field]: value } : row)),
    );
    setValidationError(null);
  };

  const handleRequestArchiveRow = (stage: StageDraftRow) => {
    if (isSaving || draftStages.length <= 1) return;
    const count = latestCountById.get(String(stage.stageId)) ?? stage.projectCount;
    setPendingArchiveTarget({
      key: stage.key,
      title: stage.title.trim() || 'this stage',
      projectCount: count,
    });
  };

  const handleConfirmArchiveRow = () => {
    if (!pendingArchiveTarget) return;
    const targetKey = pendingArchiveTarget.key;
    setPendingArchiveTarget(null);
    setDraftStages((prev) => {
      if (prev.length <= 1) return prev;
      return withRecalculatedOrder(prev.filter((row) => row.key !== targetKey));
    });
    setValidationError(null);
  };

  const saveChanges = async () => {
    if (!hasChanges || isSaving || !canManageStages) return;
    setShowUnsavedWarning(false);

    if (draftStages.length === 0) {
      setValidationError('At least one active workflow stage is required.');
      return;
    }

    const seenNames = new Set<string>();
    const payload: SaveAdminStageItemInput[] = [];

    for (let i = 0; i < draftStages.length; i++) {
      const row = draftStages[i];
      const trimmedTitle = row.title.trim();
      const trimmedDesc = row.description.trim();
      if (!trimmedTitle || !trimmedDesc) {
        setValidationError(`Stage ${i + 1} must have both a title and description.`);
        return;
      }
      const lower = trimmedTitle.toLowerCase();
      if (seenNames.has(lower)) {
        setValidationError(`Duplicate stage name "${trimmedTitle}". Each stage must be unique.`);
        return;
      }
      seenNames.add(lower);

      const parsedSla = Number(row.slaInput.trim());
      const slaError = validateSlaWorkingDays(parsedSla);
      if (slaError) {
        setValidationError(`Stage ${i + 1} ("${trimmedTitle}"): ${slaError}`);
        return;
      }

      payload.push({
        id: row.stageId,
        name: trimmedTitle,
        description: trimmedDesc,
        slaWorkingDays: parsedSla,
        defaultOwner: row.defaultOwner,
        gate: row.gate,
      });
    }

    setValidationError(null);
    setIsSaving(true);
    try {
      const result = await onSave(payload);
      if (result.ok) {
        onClose();
      } else {
        setValidationError(result.error || 'Failed to save workflow stages.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void saveChanges();
  };

  const showDropLineBefore = (idx: number) =>
    draggedIndex !== null && targetIndex !== null && targetIndex < draggedIndex && targetIndex === idx;

  const showDropLineAfter = (idx: number) =>
    draggedIndex !== null && targetIndex !== null && targetIndex > draggedIndex && targetIndex === idx;

  const draggedStage = draggedIndex !== null ? draftStages[draggedIndex] : null;

  return (
    <>
      <BottomSheet
        isOpen={isOpen}
        titleId="editStageModalTitle"
        title="Edit Project Stages"
        subtitle="Drag anywhere on a card to reorder, jump via #1–#N, or edit stage titles, SLAs, owners, and gates."
        maxWidthClass="lg:max-w-3xl"
        onClose={requestClose}
        disableEscape={isSaving || showUnsavedWarning || Boolean(pendingArchiveTarget)}
        onSubmit={handleSubmit}
        footer={
          <div className="w-full flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center justify-center sm:justify-start gap-3 min-h-[20px]">
              {hasChanges && (
                <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-brand-ink">
                  <span className="w-2 h-2 rounded-full bg-brand shrink-0" />
                  <span>Unsaved changes</span>
                </span>
              )}
              {isScrolledDown && (
                <button
                  type="button"
                  onClick={scrollToTop}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-brand/40 bg-brand-tint/40 hover:bg-brand-tint text-brand-tint-ink font-label text-label-sm transition-colors"
                >
                  <ArrowUpToLine className="w-3.5 h-3.5" />
                  <span>Scroll to top</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <button
                type="button"
                onClick={requestClose}
                disabled={isSaving}
                className="min-h-[44px] flex-1 sm:flex-none lg:min-h-0 px-4 py-2.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-lg transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              {canManageStages && (
                <button
                  type="submit"
                  disabled={!hasChanges || isSaving}
                  className="min-h-[44px] flex-1 sm:flex-none lg:min-h-0 px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on disabled:bg-surface-subtle disabled:text-ink-muted disabled:cursor-not-allowed font-label text-label-lg transition-colors"
                >
                  {isSaving ? 'Saving...' : 'Save Changes'}
                </button>
              )}
            </div>
          </div>
        }
      >
        {validationError && (
          <div
            role="alert"
            className="rounded-xl border border-breached-border bg-breached-bg px-3.5 py-2.5 text-body-sm text-breached-ink flex items-start gap-2"
          >
            <span className="material-symbols-outlined text-body-lg shrink-0 mt-0.5">error</span>
            <span>{validationError}</span>
          </div>
        )}

        <div className="relative">
          {draggedIndex !== null && autoScrollDir === 'up' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 right-1 z-20 h-7 rounded-t-lg bg-gradient-to-b from-brand/25 to-transparent flex items-start justify-center pt-1"
            >
              <span className="px-2 py-0.5 rounded bg-surface-elevated border border-line text-brand-ink font-label text-[11px] shadow-sm">
                Scrolling to top...
              </span>
            </div>
          )}

          <div
            ref={listRef}
            className={`space-y-2.5 lg:max-h-[58vh] lg:overflow-y-auto lg:pr-1 ${
              draggedIndex !== null ? 'select-none max-sm:touch-none' : ''
            }`}
          >
            {draftStages.map((stage, idx) => {
              const isDragging = draggedIndex === idx;
              const isJustDropped = justDroppedKey === stage.key;
              const assignedProjects =
                latestCountById.get(String(stage.stageId)) ?? stage.projectCount ?? 0;
              const archiveDisabled = draftStages.length <= 1 || isSaving;

              return (
                <React.Fragment key={stage.key}>
                  {showDropLineBefore(idx) && (
                    <div
                      aria-hidden="true"
                      className="h-1.5 rounded-full bg-brand shadow-sm transition-all duration-150 stage-drop-line-mobile"
                    />
                  )}

                  <div
                    ref={(el) => {
                      cardRefs.current[stage.key] = el;
                    }}
                    onPointerDown={(e) => handleCardPointerDown(idx, e)}
                    className={`rounded-xl border p-3 transition-all duration-150 flex flex-col sm:flex-row sm:items-start gap-3 ${
                      isDragging
                        ? 'border-brand ring-2 ring-brand/40 shadow-lg scale-[1.01] bg-brand-tint/40 opacity-65 cursor-grabbing stage-card-lifted-mobile'
                        : draggedIndex !== null && targetIndex === idx
                          ? 'border-brand bg-brand-tint/25 ring-1 ring-brand/50'
                          : `border-line bg-surface hover:border-line-strong sm:cursor-grab${
                              isJustDropped ? ' stage-card-landed-mobile' : ''
                            }`
                    }`}
                  >
                    <div className="flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-start gap-2 shrink-0 sm:pt-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          data-drag-handle="true"
                          disabled={isSaving}
                          onPointerDown={(e) => handleStartPointerDrag(idx, e)}
                          aria-label={`Drag to reorder Stage ${idx + 1}: ${stage.title}`}
                          title="Drag to reorder"
                          className="touch-none min-h-[40px] min-w-[36px] lg:min-h-[34px] lg:min-w-[30px] flex items-center justify-center rounded-lg border border-transparent hover:border-line hover:bg-surface-subtle text-ink-muted hover:text-ink cursor-grab active:cursor-grabbing transition-colors disabled:opacity-35"
                        >
                          <GripVertical className="w-4 h-4" />
                        </button>

                        <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-nav-active-bg text-nav-active-ink border border-brand/30 font-label text-label-sm tabular-nums whitespace-nowrap">
                          Stage {idx + 1}
                        </span>
                      </div>

                      <div className="flex sm:hidden flex-wrap items-center justify-end gap-1 ml-auto">
                        <Dropdown
                          size="xs"
                          ariaLabel={`Jump Stage ${idx + 1} to position`}
                          disabled={isSaving}
                          value={String(idx)}
                          onChange={(next) => moveItem(idx, Number(next))}
                          className="w-[4.5rem]"
                          options={draftStages.map((_, posIdx) => ({
                            value: String(posIdx),
                            label: `#${posIdx + 1}`,
                          }))}
                        />
                        <button
                          type="button"
                          onClick={() => moveItem(idx, 0)}
                          disabled={idx === 0 || isSaving}
                          aria-label={`Move Stage ${idx + 1} to top`}
                          className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-lg border border-line bg-surface text-brand-ink disabled:opacity-35"
                        >
                          <ArrowUpToLine className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, idx - 1)}
                          disabled={idx === 0 || isSaving}
                          aria-label={`Move Stage ${idx + 1} up`}
                          className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-lg border border-line bg-surface text-ink disabled:opacity-35"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, idx + 1)}
                          disabled={idx === draftStages.length - 1 || isSaving}
                          aria-label={`Move Stage ${idx + 1} down`}
                          className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-lg border border-line bg-surface text-ink disabled:opacity-35"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestArchiveRow(stage)}
                          disabled={archiveDisabled}
                          aria-label={`Archive Stage ${idx + 1}`}
                          className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-lg border border-line bg-surface text-ink-muted disabled:opacity-35"
                        >
                          <Archive className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          required
                          disabled={isSaving}
                          value={stage.title}
                          onChange={(e) => updateRowField(stage.key, 'title', e.target.value)}
                          aria-label={`Stage ${idx + 1} title`}
                          className="w-full min-h-[44px] lg:min-h-[38px] px-3 py-1.5 rounded-lg border border-line bg-surface text-[16px] lg:text-body-md font-label text-ink focus:border-brand focus:outline-none disabled:opacity-60"
                        />
                        {assignedProjects > 0 && (
                          <span className="hidden md:inline-flex px-2 py-0.5 rounded-md bg-surface-subtle border border-line text-ink-muted font-label text-[11px] tabular-nums shrink-0">
                            {assignedProjects} {assignedProjects === 1 ? 'project' : 'projects'}
                          </span>
                        )}
                      </div>

                      <textarea
                        rows={2}
                        required
                        disabled={isSaving}
                        value={stage.description}
                        onChange={(e) => updateRowField(stage.key, 'description', e.target.value)}
                        aria-label={`Stage ${idx + 1} description`}
                        className="w-full min-h-[58px] lg:min-h-[50px] px-3 py-1.5 rounded-lg border border-line bg-surface-subtle/50 text-[15px] lg:text-body-sm text-ink focus:bg-surface focus:border-brand focus:outline-none resize-y disabled:opacity-60"
                      />

                      <div className="grid grid-cols-3 gap-2">
                        <label className="block">
                          <span className="font-label text-[11px] text-ink-muted">SLA Days</span>
                          <input
                            type="number"
                            min={1}
                            max={90}
                            step={1}
                            required
                            disabled={isSaving}
                            value={stage.slaInput}
                            onChange={(e) =>
                              updateRowField(stage.key, 'slaInput', e.target.value)
                            }
                            className="mt-0.5 w-full px-2.5 py-1 rounded-lg border border-line bg-surface text-body-sm text-ink tabular-nums focus:border-brand focus:outline-none disabled:opacity-60"
                          />
                        </label>
                        <div>
                          <label
                            htmlFor={`editStageOwner-${stage.key}`}
                            className="font-label text-[11px] text-ink-muted block mb-0.5"
                          >
                            Owner
                          </label>
                          <Dropdown
                            id={`editStageOwner-${stage.key}`}
                            size="xs"
                            disabled={isSaving}
                            value={stage.defaultOwner}
                            onChange={(next) =>
                              updateRowField(stage.key, 'defaultOwner', next as StageOwner)
                            }
                            options={STAGE_OWNERS.map((o) => ({
                              value: o,
                              label: o,
                            }))}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`editStageGate-${stage.key}`}
                            className="font-label text-[11px] text-ink-muted block mb-0.5"
                          >
                            Gate
                          </label>
                          <Dropdown
                            id={`editStageGate-${stage.key}`}
                            size="xs"
                            disabled={isSaving}
                            value={stage.gate}
                            onChange={(next) =>
                              updateRowField(stage.key, 'gate', next as GateApprover)
                            }
                            options={GATE_APPROVERS.map((g) => ({
                              value: g,
                              label: g,
                            }))}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="hidden sm:flex items-center gap-1 shrink-0 pt-0.5">
                      <Dropdown
                        size="xs"
                        ariaLabel={`Set position for Stage ${idx + 1}`}
                        disabled={isSaving}
                        value={String(idx)}
                        onChange={(next) => moveItem(idx, Number(next))}
                        className="w-[4.5rem]"
                        options={draftStages.map((_, posIdx) => ({
                          value: String(posIdx),
                          label: `#${posIdx + 1}`,
                        }))}
                      />
                      <button
                        type="button"
                        onClick={() => moveItem(idx, 0)}
                        disabled={idx === 0 || isSaving}
                        aria-label={`Move Stage ${idx + 1} to top`}
                        title="Move to top"
                        className="w-8 h-8 flex items-center justify-center rounded-lg border border-line bg-surface hover:bg-brand-tint/40 text-brand-ink disabled:opacity-35 transition-colors"
                      >
                        <ArrowUpToLine className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, idx - 1)}
                        disabled={idx === 0 || isSaving}
                        aria-label={`Move Stage ${idx + 1} up`}
                        title="Move up"
                        className="w-8 h-8 flex items-center justify-center rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink disabled:opacity-35 transition-colors"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, idx + 1)}
                        disabled={idx === draftStages.length - 1 || isSaving}
                        aria-label={`Move Stage ${idx + 1} down`}
                        title="Move down"
                        className="w-8 h-8 flex items-center justify-center rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink disabled:opacity-35 transition-colors"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequestArchiveRow(stage)}
                        disabled={archiveDisabled}
                        aria-label={`Archive Stage ${idx + 1}`}
                        title={
                          draftStages.length <= 1
                            ? 'At least one stage must remain active'
                            : 'Archive stage on save'
                        }
                        className="w-8 h-8 flex items-center justify-center rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink-muted disabled:opacity-35 transition-colors"
                      >
                        <Archive className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {showDropLineAfter(idx) && (
                    <div
                      aria-hidden="true"
                      className="h-1.5 rounded-full bg-brand shadow-sm transition-all duration-150 stage-drop-line-mobile"
                    />
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {draggedIndex !== null && autoScrollDir === 'down' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-0 right-1 z-20 h-7 rounded-b-lg bg-gradient-to-t from-brand/25 to-transparent flex items-end justify-center pb-1"
            >
              <span className="px-2 py-0.5 rounded bg-surface-elevated border border-line text-brand-ink font-label text-[11px] shadow-sm">
                Scrolling down...
              </span>
            </div>
          )}
        </div>

        {draggedStage && dragPointer && (
          <>
            <div
              aria-hidden="true"
              style={{
                left:
                  typeof window !== 'undefined'
                    ? Math.max(
                        Math.min(140, window.innerWidth / 2),
                        Math.min(
                          window.innerWidth - Math.min(140, window.innerWidth / 2),
                          dragPointer.x,
                        ),
                      )
                    : dragPointer.x,
                top: Math.max(48, dragPointer.y - 34),
                transform: 'translate(-50%, -100%)',
              }}
              className="sm:hidden pointer-events-none fixed z-[70] inline-flex items-center gap-1.5 max-w-[calc(100vw-24px)] px-3 py-1.5 rounded-lg bg-surface-elevated text-ink border border-brand shadow-xl stage-drag-pill-mobile"
            >
              <GripVertical className="w-3.5 h-3.5 text-brand-ink shrink-0" />
              <span className="inline-flex items-center min-w-0 font-label text-label-sm">
                <span className="max-w-[116px] truncate">
                  {draggedStage.title.trim() || 'Untitled stage'}
                </span>
                <span className="shrink-0">:</span>
              </span>
              <span className="font-label text-label-sm text-brand-ink tabular-nums whitespace-nowrap shrink-0">
                {targetIndex !== null && targetIndex !== draggedIndex
                  ? `Stage ${draggedIndex! + 1} → Stage ${targetIndex + 1}`
                  : `Stage ${draggedIndex! + 1}`}
              </span>
            </div>

            <div
              aria-hidden="true"
              style={{ left: dragPointer.x + 14, top: dragPointer.y - 18 }}
              className="pointer-events-none fixed z-[70] hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-elevated text-ink border border-brand shadow-xl"
            >
              <GripVertical className="w-3.5 h-3.5 text-brand-ink" />
              <span className="font-label text-label-sm text-brand-ink tabular-nums">
                {targetIndex !== null && targetIndex !== draggedIndex
                  ? `Stage ${draggedIndex! + 1} → Stage ${targetIndex + 1}`
                  : `Stage ${draggedIndex! + 1}`}
              </span>
              <span className="font-label text-label-sm max-w-[200px] truncate">
                {draggedStage.title || 'Untitled stage'}
              </span>
            </div>
          </>
        )}

        {showUnsavedWarning && (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="unsavedStagesTitle"
            aria-describedby="unsavedStagesText"
            className="fixed inset-0 z-[60] !m-0 bg-backdrop backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="pm-modal-surface rounded-xl w-full max-w-md p-5 sm:p-6 space-y-5">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-lg bg-risk-bg border border-risk-border text-risk-ink flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-headline-md">warning</span>
                </div>
                <div className="space-y-1 min-w-0">
                  <h2 id="unsavedStagesTitle" className="font-headline text-headline-md text-ink">
                    You haven’t saved your changes
                  </h2>
                  <p id="unsavedStagesText" className="font-body text-body-md text-ink-muted">
                    Save your stage edits before closing, or discard the draft.
                  </p>
                </div>
              </div>
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-line bg-surface hover:bg-breached-bg text-breached-ink font-label text-label-md transition-colors"
                >
                  Discard changes
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={() => setShowUnsavedWarning(false)}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-md transition-colors"
                >
                  Keep editing
                </button>
                {canManageStages && (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void saveChanges()}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-md font-semibold transition-colors disabled:opacity-50"
                  >
                    Save changes
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </BottomSheet>

      <ConfirmDialogModal
        isOpen={Boolean(pendingArchiveTarget)}
        title={`Archive "${pendingArchiveTarget?.title || 'Stage'}"?`}
        message={
          pendingArchiveTarget?.projectCount && pendingArchiveTarget.projectCount > 0
            ? `This stage currently shows ${pendingArchiveTarget.projectCount} active ${pendingArchiveTarget.projectCount === 1 ? 'project' : 'projects'}. Removing it leaves it out of the active stage list so the backend archives it on Save (or blocks it if projects are still assigned).`
            : 'Removing this stage from the draft leaves it out of the active workflow so the backend archives it when you click Save Changes.'
        }
        confirmLabel="Remove Stage"
        cancelLabel="Keep Stage"
        onConfirm={handleConfirmArchiveRow}
        onCancel={() => setPendingArchiveTarget(null)}
      />
    </>
  );
}
