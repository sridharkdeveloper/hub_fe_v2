import { PageHeader } from './PageHeader';
import { useMemo } from 'react';
import {
  DirectoryEmployee,
  FunctionalTeamId,
  Project,
} from '../types';
import {
  FUNCTIONAL_TEAMS,
  getActiveProjectCountsByEmail,
} from '../utils/workflow';
import { Avatar, EmptyState, StatusChip } from './DesignPrimitives';

interface FunctionalTeamsViewProps {
  employees: DirectoryEmployee[];
  projects: Project[];
  onSwitchEmployeeTeam: (employeeId: string, team: FunctionalTeamId) => void;
  onOpenProject: (projectId: string) => void;
}

export function FunctionalTeamsView({
  employees,
  projects,
  onSwitchEmployeeTeam,
  onOpenProject,
}: FunctionalTeamsViewProps) {
  const activeEmployees = useMemo(
    () => employees.filter((e) => !e.isArchived),
    [employees],
  );
  const activeProjectsByEmail = useMemo(
    () => getActiveProjectCountsByEmail(projects),
    [projects],
  );

  const overloadedCount = useMemo(() => {
    let count = 0;
    for (const emp of activeEmployees) {
      if ((activeProjectsByEmail.get(emp.email.toLowerCase())?.length ?? 0) > 2) {
        count++;
      }
    }
    return count;
  }, [activeEmployees, activeProjectsByEmail]);

  return (
    <div className="space-y-6">
      <PageHeader
        icon="groups"
        title="Functional Teams"
        subtitle={<>Every employee belongs to one functional team. Projects draw captains and members from
            these five teams.</>}
      >
        <div className="pm-card px-4 py-2.5 flex flex-wrap items-center gap-3">
          <span className="font-label text-label-sm text-ink-muted tabular-nums">
            {activeEmployees.length} active staff
          </span>
          <span aria-hidden="true" className="text-ink-subtle">
            ·
          </span>
          <StatusChip
            tone={overloadedCount > 0 ? 'risk' : 'done'}
            icon={overloadedCount > 0 ? 'warning' : 'check_circle'}
            label={
              overloadedCount > 0
                ? `${overloadedCount} overloaded (>2 active)`
                : 'All within 2-project cap'
            }
          />
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {FUNCTIONAL_TEAMS.map((teamMeta) => {
          const members = activeEmployees
            .filter((e) => e.functionalTeam === teamMeta.id)
            .sort((a, b) => a.name.localeCompare(b.name));

          return (
            <section key={teamMeta.id} className="pm-card overflow-hidden flex flex-col">
              <div className="p-4 lg:p-5 border-b border-line flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-md font-label text-label-md font-semibold ${teamMeta.accentBg} ${teamMeta.accentText}`}
                    >
                      {teamMeta.id}
                    </span>
                    <span className="font-label text-label-sm text-ink-muted tabular-nums">
                      {members.length} {members.length === 1 ? 'member' : 'members'}
                    </span>
                  </div>
                  <p className="font-label text-label-md font-semibold text-ink pt-1">
                    {teamMeta.responsibility}
                  </p>
                  <p className="font-body text-body-sm text-ink-muted">{teamMeta.shortDesc}</p>
                </div>
              </div>

              <div className="divide-y divide-line flex-1">
                {members.length === 0 ? (
                  <EmptyState
                    icon="group"
                    title="No active members"
                    description={`No active employees assigned to ${teamMeta.id}.`}
                    compact
                  />
                ) : (
                  members.map((emp) => {
                    const assignedActive =
                      activeProjectsByEmail.get(emp.email.toLowerCase()) || [];
                    const isOverloaded = assignedActive.length > 2;

                    return (
                      <div
                        key={emp.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-subtle/50 transition-colors"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <Avatar
                            name={emp.name}
                            size="md"
                            accent={isOverloaded ? 'risk' : 'neutral'}
                          />
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-label text-label-md font-semibold text-ink">
                                {emp.name}
                              </p>
                              {isOverloaded && (
                                <StatusChip
                                  tone="breached"
                                  icon="warning"
                                  label={`${assignedActive.length} active (>2)`}
                                />
                              )}
                            </div>
                            <p className="font-body text-[12px] text-ink-muted truncate">
                              {emp.role} · {emp.email}
                            </p>
                            {assignedActive.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                {assignedActive.map((proj) => (
                                  <button
                                    key={proj.id}
                                    type="button"
                                    onClick={() => onOpenProject(proj.id)}
                                    className="px-2 py-0.5 rounded-md border border-line bg-surface-subtle hover:border-brand font-label text-[11px] text-brand-ink font-medium"
                                  >
                                    {proj.name}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <label className="shrink-0">
                          <span className="sr-only">Change functional team for {emp.name}</span>
                          <select
                            value={emp.functionalTeam}
                            onChange={(e) =>
                              onSwitchEmployeeTeam(emp.id, e.target.value as FunctionalTeamId)
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-line bg-surface font-label text-[12px] text-ink focus:border-brand focus:outline-none"
                          >
                            {FUNCTIONAL_TEAMS.map((ft) => (
                              <option key={ft.id} value={ft.id}>
                                {ft.id}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
