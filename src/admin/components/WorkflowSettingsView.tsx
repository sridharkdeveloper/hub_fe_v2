import { PageHeader } from './PageHeader';
import { Project, RoleSession, StageDefinition } from '../types';

interface WorkflowSettingsViewProps {
  stages: StageDefinition[];
  projects: Project[];
  session: RoleSession;
  onOpenEditStages: () => void;
  onOpenAddStage: () => void;
}

export function WorkflowSettingsView({
  stages,
  projects,
  session,
  onOpenEditStages,
  onOpenAddStage,
}: WorkflowSettingsViewProps) {
  const activeProjects = projects.filter((p) => !p.isArchived);

  return (
    <div className="space-y-6">
      <PageHeader
        icon="tune"
        title="Workflow Settings"
        subtitle={<>Configure the 8-stage project pipeline, working-day SLA targets, default stage owners, gate approvers, and substage templates.</>}
      >
          <button
            type="button"
            onClick={onOpenEditStages}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-brand/40 bg-surface hover:bg-brand-tint/40 text-brand-ink font-label text-label-md transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]">drag_indicator</span>
            <span>Reorder &amp; Edit Stages</span>
          </button>
          <button
            type="button"
            onClick={onOpenAddStage}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-md shadow-sm transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Add Stage</span>
          </button>
      </PageHeader>

      {/* Governance Summary */}
      <section className="pm-card border-brand/35 bg-brand-tint/25 p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <p className="font-label text-label-sm text-brand-tint-ink font-semibold">
            Substage Progression
          </p>
          <p className="font-body text-body-sm text-ink-muted mt-1">
            Not Started → In Progress → Bug Me Validation (if doc linked) → Captain Review → Approved. Rework returns to In Progress with a mandatory comment.
          </p>
        </div>
        <div>
          <p className="font-label text-label-sm text-brand-tint-ink font-semibold">
            Conflict-of-Interest Rule
          </p>
          <p className="font-body text-body-sm text-ink-muted mt-1">
            A Project Captain&apos;s own deliverables are automatically routed for Admin approval rather than self-approval.
          </p>
        </div>
        <div>
          <p className="font-label text-label-sm text-brand-tint-ink font-semibold">
            Strict Stage Gating
          </p>
          <p className="font-body text-body-sm text-ink-muted mt-1">
            Stages advance only when all substages and the stage gate are Approved. Admins may override with a logged reason ({session.role} mode active).
          </p>
        </div>
      </section>

      {/* Stage Rules Matrix */}
      <section className="pm-card overflow-hidden">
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
              {stages.map((stage, idx) => {
                const count = activeProjects.filter(
                  (p) => p.currentStage === stage.id,
                ).length;
                return (
                  <tr key={stage.id} className="hover:bg-surface-subtle/45 transition-colors">
                    <td className="py-3.5 px-4">
                      <p className="font-label text-label-md text-ink tabular-nums">
                        {idx + 1}. {stage.id}
                      </p>
                      <p className="text-[12px] text-ink-muted mt-0.5">
                        {stage.description}
                      </p>
                    </td>
                    <td data-label="Substages" className="py-3.5 px-4 text-ink">
                      {stage.substageTemplates.join(' · ')}
                    </td>
                    <td data-label="SLA (working days)" className="py-3.5 px-4 text-right font-label tabular-nums text-ink">
                      {stage.slaWorkingDays}d
                    </td>
                    <td data-label="Default owner" className="py-3.5 px-4 font-label text-brand-ink">
                      {stage.defaultOwner}
                    </td>
                    <td data-label="Gate approver" className="py-3.5 px-4 font-label text-ink">
                      {stage.gate}
                    </td>
                    <td data-label="Active here" className="py-3.5 px-4 text-right font-label tabular-nums text-ink">
                      {count}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
