import { PageHeader } from './PageHeader';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Dropdown } from '../../shared/components/Dropdown';
import {
  DocumentValidationStatus,
  Project,
  ProjectDocument,
  RoleSession,
  StageDefinition,
  StageId,
} from '../types';
import { EmptyState, StatusChip, StatusTone } from './DesignPrimitives';
import { ReasonModal } from './ProjectModals';
import { ConfirmDialogModal } from './DialogModals';

interface DocumentsViewProps {
  documents: ProjectDocument[];
  projects: Project[];
  stages: StageDefinition[];
  session: RoleSession;
  resetSignal?: number;
  onCreateDocument: (doc: Omit<ProjectDocument, 'id' | 'updatedAt'>) => void;
  onUpdateValidation: (
    documentId: string,
    status: DocumentValidationStatus,
    comment?: string,
  ) => void;
  onArchiveDocument: (documentId: string) => void;
  onOpenProject: (projectId: string) => void;
}

const DOC_TYPES: ProjectDocument['docType'][] = [
  'Proposal',
  'Specification',
  'Architecture',
  'Test Plan',
  'Runbook',
  'Other',
];

export function DocumentsView({
  documents,
  projects,
  stages,
  session,
  resetSignal = 0,
  onCreateDocument,
  onUpdateValidation,
  onArchiveDocument,
  onOpenProject,
}: DocumentsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | DocumentValidationStatus>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [revisionTarget, setRevisionTarget] = useState<ProjectDocument | null>(null);

  useEffect(() => {
    if (!resetSignal) return;
    setSearchQuery('');
    setStatusFilter('All');
    setModalOpen(false);
    setConfirmDiscardOpen(false);
    setRevisionTarget(null);
  }, [resetSignal]);

  const activeProjects = useMemo(
    () => projects.filter((p) => !p.isArchived),
    [projects],
  );

  const defaultProject = activeProjects[0];
  const defaultProjectId = defaultProject?.id || '';
  const defaultStageId: StageId = defaultProject?.currentStage || stages[0]?.id || 'Initiation';

  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState(defaultProjectId);
  const [stageId, setStageId] = useState<StageId>(defaultStageId);
  const [substageId, setSubstageId] = useState('');
  const [docType, setDocType] = useState<ProjectDocument['docType']>('Specification');
  const [urlOrRef, setUrlOrRef] = useState('');
  const [summary, setSummary] = useState('');

  const isDirty = Boolean(
    title.trim() ||
      urlOrRef.trim() ||
      summary.trim() ||
      substageId ||
      docType !== 'Specification' ||
      projectId !== defaultProjectId ||
      stageId !== defaultStageId,
  );

  const resetForm = useCallback(() => {
    setTitle('');
    setProjectId(defaultProjectId);
    setStageId(defaultStageId);
    setSubstageId('');
    setDocType('Specification');
    setUrlOrRef('');
    setSummary('');
  }, [defaultProjectId, defaultStageId]);

  const requestClose = useCallback(() => {
    if (isDirty) {
      setConfirmDiscardOpen(true);
    } else {
      setModalOpen(false);
    }
  }, [isDirty]);

  const handleConfirmDiscard = () => {
    resetForm();
    setConfirmDiscardOpen(false);
    setModalOpen(false);
  };

  useEffect(() => {
    if (!modalOpen || !isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [modalOpen, isDirty]);

  useEffect(() => {
    if (!modalOpen || confirmDiscardOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, confirmDiscardOpen, requestClose]);

  const selectedProject = activeProjects.find((p) => p.id === projectId);
  const stageSubstages = selectedProject?.substagesByStage[stageId] || [];

  const visibleDocs = documents.filter((d) => !d.isArchived);
  const q = searchQuery.trim().toLowerCase();
  const filtered = visibleDocs.filter((doc) => {
    const matchesStatus = statusFilter === 'All' || doc.validationStatus === statusFilter;
    const projName = projects.find((p) => p.id === doc.projectId)?.name || '';
    const matchesQuery =
      !q ||
      doc.title.toLowerCase().includes(q) ||
      doc.summary.toLowerCase().includes(q) ||
      doc.authorName.toLowerCase().includes(q) ||
      projName.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const canValidateBugMe =
    session.role === 'Admin' || session.functionalTeam === 'Bug Me';

  const handleOpenAdd = () => {
    resetForm();
    setConfirmDiscardOpen(false);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !projectId || !summary.trim()) return;
    onCreateDocument({
      projectId,
      stageId,
      substageId: substageId || undefined,
      title: title.trim(),
      docType,
      urlOrRef: urlOrRef.trim() || 'internal-doc://draft',
      summary: summary.trim(),
      authorName: session.userName,
      authorEmail: session.userEmail,
      validationStatus: 'Pending Bug Me',
    });
    resetForm();
    setConfirmDiscardOpen(false);
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        icon="description"
        title="Project Documents & Bug Me Validation"
        subtitle={<>Link proposals, specs, and runbooks to project substages. Documented substages
            automatically route through Bug Me validation.</>}
      >
          <div className="relative">
            <span className="material-symbols-outlined text-body-lg text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search documents or projects..."
              aria-label="Search documents"
              className="pl-9 pr-4 py-2 w-full sm:w-64 rounded-lg bg-surface border border-line text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleOpenAdd}
            disabled={activeProjects.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-lg font-semibold transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-body-lg">upload_file</span>
            <span>Register Document</span>
          </button>
      </PageHeader>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="segmented-tabs" role="tablist">
          {(
            ['All', 'Pending Bug Me', 'Validated', 'Revision Needed', 'Draft'] as const
          ).map((status) => {
            const count =
              status === 'All'
                ? visibleDocs.length
                : visibleDocs.filter((d) => d.validationStatus === status).length;
            return (
              <button
                key={status}
                type="button"
                role="tab"
                aria-selected={statusFilter === status}
                onClick={() => setStatusFilter(status)}
                className={`px-3.5 py-2 rounded-lg font-label text-label-md transition-colors whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-nav-active-bg text-nav-active-ink border border-brand/45 font-semibold'
                    : 'bg-surface border border-line text-ink-muted hover:text-ink'
                }`}
              >
                {status} ({count})
              </button>
            );
          })}
        </div>

        <span className="font-label text-label-sm text-ink-muted tabular-nums">
          {filtered.length} {filtered.length === 1 ? 'document' : 'documents'}
        </span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon="description"
          title="No documents match this filter"
          description="Register a project document or clear your active filter."
          actionLabel={activeProjects.length > 0 ? 'Register Document' : undefined}
          onAction={activeProjects.length > 0 ? handleOpenAdd : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((doc) => {
            const project = projects.find((p) => p.id === doc.projectId);
            const docTone: StatusTone =
              doc.validationStatus === 'Validated'
                ? 'done'
                : doc.validationStatus === 'Revision Needed'
                  ? 'breached'
                  : doc.validationStatus === 'Pending Bug Me'
                    ? 'risk'
                    : 'hold';

            return (
              <article key={doc.id} className="pm-card p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 font-label text-label-sm">
                      <StatusChip tone={docTone} label={doc.validationStatus} />
                      <span className="text-ink-muted">{doc.docType}</span>
                      <span aria-hidden="true" className="text-ink-subtle">
                        ·
                      </span>
                      <span className="text-ink-muted">{doc.stageId}</span>
                    </div>
                    <span className="font-label text-[12px] text-ink-muted tabular-nums">
                      {doc.updatedAt}
                    </span>
                  </div>

                  <h2 className="font-headline text-title-md text-ink">{doc.title}</h2>
                  <p className="font-body text-body-sm text-ink-muted">{doc.summary}</p>
                  <p className="font-mono text-[12px] text-brand-ink truncate">{doc.urlOrRef}</p>

                  {doc.validationComment && (
                    <div className="rounded-xl border border-risk-border bg-risk-bg p-2.5 text-[12px] text-risk-ink">
                      <strong>Bug Me note ({doc.validatedBy}):</strong> {doc.validationComment}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-3">
                  <div className="text-[12px] font-body text-ink-muted">
                    {project ? (
                      <button
                        type="button"
                        onClick={() => onOpenProject(project.id)}
                        className="text-brand-ink font-label font-semibold hover:underline"
                      >
                        {project.name}
                      </button>
                    ) : (
                      <span>Project</span>
                    )}{' '}
                    · Author: {doc.authorName}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canValidateBugMe && doc.validationStatus !== 'Validated' && (
                      <button
                        type="button"
                        onClick={() => onUpdateValidation(doc.id, 'Validated')}
                        className="px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-sm font-semibold"
                      >
                        Validate (Bug Me)
                      </button>
                    )}
                    {canValidateBugMe && doc.validationStatus !== 'Revision Needed' && (
                      <button
                        type="button"
                        onClick={() => setRevisionTarget(doc)}
                        className="px-3 py-1.5 rounded-lg border border-risk-border text-risk-ink hover:bg-risk-bg font-label text-label-sm font-semibold"
                      >
                        Request Revision
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onArchiveDocument(doc.id)}
                      className="px-2.5 py-1.5 rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink font-label text-label-sm"
                    >
                      Archive
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Register Document Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="addDocModalTitle"
          className="fixed inset-0 z-50 bg-backdrop backdrop-blur-sm flex items-center justify-center p-4"
          onClick={requestClose}
        >
          <div
            className="pm-modal-surface rounded-xl w-full max-w-lg p-6 space-y-4 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 id="addDocModalTitle" className="font-headline text-headline-md text-ink">
                Register Project Document
              </h2>
              <button
                type="button"
                onClick={requestClose}
                aria-label="Close modal"
                className="inline-flex items-center justify-center min-h-[2.75rem] min-w-[2.75rem] p-1.5 rounded-lg text-ink-muted hover:bg-surface-subtle"
              >
                <span className="material-symbols-outlined text-headline-md">close</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block font-label text-label-md text-ink mb-1">
                  Document Title
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Clinical Triage Security Runbook"
                  className="w-full px-3.5 py-2 rounded-lg border border-line bg-surface text-body-md text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="docProjectSelect" className="block font-label text-label-sm text-ink mb-1">
                    Project
                  </label>
                  <Dropdown
                    id="docProjectSelect"
                    size="sm"
                    value={projectId}
                    onChange={(nextId) => {
                      setProjectId(nextId);
                      const proj = activeProjects.find((p) => p.id === nextId);
                      if (proj) setStageId(proj.currentStage);
                      setSubstageId('');
                    }}
                    emptyText="No active projects"
                    options={activeProjects.map((p) => ({
                      value: p.id,
                      label: p.name,
                      secondaryText: `${p.currentStage} · ${p.status}`,
                    }))}
                  />
                </div>

                <div>
                  <label htmlFor="docTypeSelect" className="block font-label text-label-sm text-ink mb-1">
                    Document Type
                  </label>
                  <Dropdown
                    id="docTypeSelect"
                    size="sm"
                    value={docType}
                    onChange={(next) => setDocType(next as ProjectDocument['docType'])}
                    options={DOC_TYPES.map((t) => ({
                      value: t,
                      label: t,
                    }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="docStageSelect" className="block font-label text-label-sm text-ink mb-1">
                    Stage
                  </label>
                  <Dropdown
                    id="docStageSelect"
                    size="sm"
                    value={stageId}
                    onChange={(next) => {
                      setStageId(next);
                      setSubstageId('');
                    }}
                    options={stages.map((s, idx) => ({
                      value: s.id,
                      label: `${idx + 1}. ${s.id}`,
                      secondaryText: `${s.slaWorkingDays}d SLA · ${s.defaultOwner}`,
                    }))}
                  />
                </div>

                <div>
                  <label htmlFor="docSubstageSelect" className="block font-label text-label-sm text-ink mb-1">
                    Link to Substage (Triggers Bug Me Validation)
                  </label>
                  <Dropdown
                    id="docSubstageSelect"
                    size="sm"
                    value={substageId}
                    onChange={setSubstageId}
                    options={[
                      {
                        value: '',
                        label: 'General stage doc',
                        secondaryText: 'Not linked to a specific substage',
                        isPlaceholder: true,
                      },
                      ...stageSubstages.map((sub) => ({
                        value: sub.id,
                        label: sub.title,
                        secondaryText: `${sub.ownerTeam} · ${sub.status}`,
                      })),
                    ]}
                  />
                </div>
              </div>

              <div>
                <label className="block font-label text-label-sm text-ink mb-1">
                  Repository / Link Reference
                </label>
                <input
                  type="text"
                  value={urlOrRef}
                  onChange={(e) => setUrlOrRef(e.target.value)}
                  placeholder="https://docs.liminalityglobal.com/..."
                  className="w-full px-3.5 py-2 rounded-lg border border-line bg-surface text-body-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-label text-label-sm text-ink mb-1">Summary</label>
                <textarea
                  rows={3}
                  required
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Key deliverable contents and validation scope..."
                  className="w-full px-3.5 py-2 rounded-lg border border-line bg-surface text-body-sm text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={requestClose}
                  className="px-4 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-md font-semibold"
                >
                  Submit for Bug Me Validation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialogModal
        isOpen={confirmDiscardOpen}
        title="Discard unsaved document?"
        message="You have unsaved changes in this document registration. Closing now will discard them."
        confirmLabel="Discard"
        cancelLabel="Keep Editing"
        onConfirm={handleConfirmDiscard}
        onCancel={() => setConfirmDiscardOpen(false)}
      />

      <ReasonModal
        isOpen={Boolean(revisionTarget)}
        title="Request Document Revision"
        subtitle={revisionTarget?.title}
        label="Corrections required by Bug Me"
        placeholder="Detail missing sections, inaccuracies, or compliance gaps..."
        confirmLabel="Request Revision"
        onClose={() => setRevisionTarget(null)}
        onConfirm={(comment) => {
          if (!revisionTarget) return;
          onUpdateValidation(revisionTarget.id, 'Revision Needed', comment);
        }}
      />
    </div>
  );
}
