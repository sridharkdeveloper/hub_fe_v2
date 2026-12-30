import { PageHeader } from './PageHeader';
import type { AdminWorkflowStage } from '../services/adminStagesService';
import type { RoleSession } from '../types';

interface WorkflowSettingsViewProps {
  stages: AdminWorkflowStage[];
  isLoading: boolean;
  error: string | null;
  isRouteNotFound?: boolean;
  session: RoleSession;
  canManageStages: boolean;
  onRetry: () => void;
  onOpenEditStages: () => void;
  onOpenAddStage: () => void;
}

export function WorkflowSettingsView({
  stages,
  isLoading,
  error,
  isRouteNotFound = false,
  session,
  canManageStages,
  onRetry,
  onOpenEditStages,
  onOpenAddStage,
}: WorkflowSettingsViewProps) {
  const editDisabled = isLoading || Boolean(error) || stages.length === 0;
  const addDisabled = isLoading || Boolean(error) || isRouteNotFound;

  return (
    <div className="space-y-6">
      <PageHeader
        icon="tune"
        title="Workflow Settings"
        subtitle={
          <>
            Configure the project pipeline stages, working-day SLA targets, default stage owners,
            gate approvers, and substage templates.
          </>
        }
      >
        {canManageStages && (
          <>
            <button
              type="button"
              onClick={onOpenEditStages}
              disabled={editDisabled}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-brand/40 bg-surface hover:bg-brand-tint/40 text-brand-ink font-label text-label-md transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-[18px]">drag_indicator</span>
              <span>Reorder &amp; Edit Stages</span>
            </button>
            <button
              type="button"
              onClick={onOpenAddStage}
              disabled={addDisabled}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-md shadow-sm transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Add Stage</span>
            </button>
          </>
        )}
      </PageHeader>

      {/* Governance Summary */}
      <section className="pm-card border-brand/35 bg-brand-tint/25 p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <p className="font-label text-label-sm text-brand-tint-ink font-semibold">
            Substage Progression
          </p>
          <p className="font-body text-body-sm text-ink-muted mt-1">
            Not Started → In Progress → Bug Me Validation (if doc linked) → Captain Review →
            Approved. Rework returns to In Progress with a mandatory comment.
          </p>
        </div>
        <div>
          <p className="font-label text-label-sm text-brand-tint-ink font-semibold">
            Conflict-of-Interest Rule
          </p>
          <p className="font-body text-body-sm text-ink-muted mt-1">
            A Project Captain&apos;s own deliverables are automatically routed for Admin approval
            rather than self-approval.
          </p>
        </div>
        <div>
          <p className="font-label text-label-sm text-brand-tint-ink font-semibold">
            Strict Stage Gating
          </p>
          <p className="font-body text-body-sm text-ink-muted mt-1">
            Stages advance only when all substages and the stage gate are Approved. Admins may
            override with a logged reason ({session.role} mode active).
          </p>
        </div>
      </section>

      {/* Stage Rules Matrix */}
      <section className="pm-card overflow-hidden">
        {isLoading ? (
          <div className="p-5 space-y-3" aria-busy="true" aria-label="Loading workflow stages">
            {Array.from({ length: 5 }, (_, idx) => (
              <div
                key={idx}
                className="animate-pulse rounded-lg border border-line bg-surface-subtle/40 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-2 flex-1 min-w-0">
                  <div className="h-4 w-44 rounded bg-surface-subtle" />
                  <div className="h-3 w-72 max-w-full rounded bg-surface-subtle" />
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <div className="h-4 w-12 rounded bg-surface-subtle" />
                  <div className="h-4 w-20 rounded bg-surface-subtle" />
                  <div className="h-4 w-16 rounded bg-surface-subtle" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div
            role="alert"
            className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-breached-bg/40 border-breached-border"
          >
            <div className="flex items-start gap-3 min-w-0">
              <span className="material-symbols-outlined text-[22px] text-breached-ink shrink-0 mt-0.5">
                error
              </span>
              <div className="space-y-1 min-w-0">
                <h2 className="font-headline text-headline-sm text-ink">
                  {isRouteNotFound
                    ? 'Workflow Stage API Route Not Found (404)'
                    : 'Unable to Load Workflow Stages'}
                </h2>
                <p className="font-body text-body-sm text-breached-ink">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-label-md transition-colors shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">refresh</span>
              <span>Retry</span>
            </button>
          </div>
        ) : stages.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="font-headline text-headline-sm text-ink">No Active Workflow Stages</p>
            <p className="font-body text-body-sm text-ink-muted">
              No workflow stages were returned by the server.
            </p>
            {canManageStages && (
              <button
                type="button"
                onClick={onOpenAddStage}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-md transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
                <span>Add Stage</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto stack-table">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-line bg-surface-subtle/75 font-label text-label-sm text-ink-muted">
                  <th className="py-3 px-4"># / Stage</th>
                  <th className="py-3 px-4">Substages</th>
                  <th className="py-3 px-4 text-right">SLA (Working Days)</th>
                  <th className="py-3 px-4">Default Owner</th>
                  <th className="py-3 px-4">Gate Approver</th>
                  <th className="py-3 px-4 text-right">Active Here</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line font-body text-body-sm">
                {stages.map((stage, idx) => (
                  <tr
                    key={String(stage.id)}
                    className="hover:bg-surface-subtle/45 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <p className="font-label text-label-md text-ink tabular-nums">
                        {idx + 1}. {stage.name}
                      </p>
                      <p className="text-[12px] text-ink-muted mt-0.5">{stage.description}</p>
                    </td>
                    <td data-label="Substages" className="py-3.5 px-4 text-ink">
                      {stage.substageTemplates.length > 0
                        ? stage.substageTemplates.join(' · ')
                        : '—'}
                    </td>
                    <td
                      data-label="SLA (working days)"
                      className="py-3.5 px-4 text-right font-label tabular-nums text-ink"
                    >
                      {stage.slaWorkingDays}d
                    </td>
                    <td data-label="Default owner" className="py-3.5 px-4 font-label text-brand-ink">
                      {stage.defaultOwnerLabel}
                    </td>
                    <td data-label="Gate approver" className="py-3.5 px-4 font-label text-ink">
                      {stage.gateLabel}
                    </td>
                    <td
                      data-label="Active here"
                      className="py-3.5 px-4 text-right font-label tabular-nums text-ink"
                    >
                      {typeof stage.projectCount === 'number' ? stage.projectCount : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
