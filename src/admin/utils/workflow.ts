import {
  FunctionalTeamId,
  Project,
  ProjectMember,
  ProjectSubstage,
  RoleSession,
  StageDefinition,
  StageId,
  SubstageStatus,
} from '../types';

export const ALLOWED_EMAIL_DOMAINS = ['liminalityglobal.com', 'powersonic.net'] as const;

export interface FunctionalTeamMeta {
  id: FunctionalTeamId;
  responsibility: string;
  shortDesc: string;
  accentBg: string;
  accentText: string;
}

export const FUNCTIONAL_TEAMS: FunctionalTeamMeta[] = [
  {
    id: 'Spark Me',
    responsibility: 'Idea generation, initial documents',
    shortDesc: 'Initiates proposals, scoping briefs, and early discovery documentation.',
    accentBg: 'bg-team-spark-bg',
    accentText: 'text-team-spark-ink',
  },
  {
    id: 'Bug Me',
    responsibility: 'Document correction and validation',
    shortDesc: 'Validates specs, proposals, runbooks, and compliance accuracy before review.',
    accentBg: 'bg-team-bug-bg',
    accentText: 'text-team-bug-ink',
  },
  {
    id: 'Ping Me',
    responsibility: 'Design and development',
    shortDesc: 'Architects, builds, ships, and supports production AI engineering deliverables.',
    accentBg: 'bg-team-ping-bg',
    accentText: 'text-team-ping-ink',
  },
  {
    id: 'Test Me',
    responsibility: 'Testing',
    shortDesc: 'Authors test plans, validates functional quality, retests fixes, and runs UAT.',
    accentBg: 'bg-team-test-bg',
    accentText: 'text-team-test-ink',
  },
  {
    id: 'Mute Me',
    responsibility: 'AI evolution updates',
    shortDesc: 'Publishes model evolution articles, release briefs, and lessons learned.',
    accentBg: 'bg-team-mute-bg',
    accentText: 'text-team-mute-ink',
  },
];

export function isAllowedDomainEmail(
  email: string,
  allowedDomains: readonly string[] = ALLOWED_EMAIL_DOMAINS,
): boolean {
  const trimmed = email.trim().toLowerCase();
  const atIdx = trimmed.lastIndexOf('@');
  if (atIdx <= 0 || atIdx === trimmed.length - 1) return false;
  const domain = trimmed.slice(atIdx + 1);
  return allowedDomains.some((allowed) => domain === allowed.toLowerCase());
}

export function getAllowedDomainError(
  email: string,
  allowedDomains: readonly string[] = ALLOWED_EMAIL_DOMAINS,
): string | null {
  if (!email.trim()) return 'Company email is required.';
  if (!isAllowedDomainEmail(email, allowedDomains)) {
    return `Access is restricted to ${allowedDomains.join(' and ')} email addresses only.`;
  }
  return null;
}

export function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || 'AI'
  );
}

export function getCaptain(project: Project): ProjectMember | null {
  return project.members.find((m) => m.isCaptain) || null;
}

export function getTodayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

export function formatDateISO(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function isWeekend(date: Date): boolean {
  const day = date.getUTCDay();
  return day === 0 || day === 6;
}

export function countWorkingDaysBetween(startISO: string, endISO: string): number {
  const start = parseISODate(startISO);
  const end = parseISODate(endISO);
  if (end <= start) return 0;
  let count = 0;
  const cursor = new Date(start.getTime());
  while (cursor < end) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (!isWeekend(cursor)) {
      count++;
    }
  }
  return count;
}

export function subtractWorkingDaysISO(workingDaysAgo: number, fromISO = getTodayISO()): string {
  const cursor = parseISODate(fromISO);
  let remaining = Math.max(0, workingDaysAgo);
  while (remaining > 0) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    if (!isWeekend(cursor)) {
      remaining--;
    }
  }
  return formatDateISO(cursor);
}

export function addWorkingDaysISO(workingDaysAhead: number, fromISO = getTodayISO()): string {
  const cursor = parseISODate(fromISO);
  let remaining = Math.max(0, workingDaysAhead);
  while (remaining > 0) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (!isWeekend(cursor)) {
      remaining--;
    }
  }
  return formatDateISO(cursor);
}

export type SlaHealth = 'On Track' | 'At Risk' | 'Late' | 'Paused' | 'Completed' | 'Cancelled';

export interface ProjectSlaMetrics {
  slaDays: number;
  elapsedWorkingDays: number;
  remainingWorkingDays: number;
  overdueWorkingDays: number;
  health: SlaHealth;
  isLate: boolean;
  isPaused: boolean;
}

export function findStageDefinitionForProject(
  project: Project,
  stages: StageDefinition[],
): StageDefinition | undefined {
  if (project.currentStageId !== undefined && project.currentStageId !== null) {
    const byId = stages.find(
      (s) =>
        s.apiStageId !== undefined &&
        s.apiStageId !== null &&
        String(s.apiStageId) === String(project.currentStageId),
    );
    if (byId) return byId;
  }
  return stages.find((s) => s.id === project.currentStage);
}

export function getProjectSlaMetrics(
  project: Project,
  stages: StageDefinition[],
  todayISO = getTodayISO(),
): ProjectSlaMetrics {
  const stageDef = findStageDefinitionForProject(project, stages);
  const slaDays = stageDef?.slaWorkingDays ?? 5;

  if (project.status === 'Completed') {
    const endISO = project.completedAt || todayISO;
    const rawElapsed = countWorkingDaysBetween(project.stageStartedAt, endISO);
    const elapsed = Math.max(0, rawElapsed - (project.slaPausedDays || 0));
    return {
      slaDays,
      elapsedWorkingDays: elapsed,
      remainingWorkingDays: Math.max(0, slaDays - elapsed),
      overdueWorkingDays: 0,
      health: 'Completed',
      isLate: false,
      isPaused: false,
    };
  }

  if (project.status === 'Cancelled') {
    return {
      slaDays,
      elapsedWorkingDays: 0,
      remainingWorkingDays: slaDays,
      overdueWorkingDays: 0,
      health: 'Cancelled',
      isLate: false,
      isPaused: false,
    };
  }

  if (project.status === 'On Hold') {
    const effectiveEnd = project.onHoldSince || todayISO;
    const rawElapsed = countWorkingDaysBetween(project.stageStartedAt, effectiveEnd);
    const elapsed = Math.max(0, rawElapsed - (project.slaPausedDays || 0));
    return {
      slaDays,
      elapsedWorkingDays: elapsed,
      remainingWorkingDays: Math.max(0, slaDays - elapsed),
      overdueWorkingDays: Math.max(0, elapsed - slaDays),
      health: 'Paused',
      isLate: false,
      isPaused: true,
    };
  }

  const rawElapsed = countWorkingDaysBetween(project.stageStartedAt, todayISO);
  const elapsed = Math.max(0, rawElapsed - (project.slaPausedDays || 0));
  const overdue = Math.max(0, elapsed - slaDays);
  const remaining = Math.max(0, slaDays - elapsed);

  let health: SlaHealth = 'On Track';
  if (overdue > 0) {
    health = 'Late';
  } else if (remaining <= 1 || elapsed >= Math.max(1, slaDays - 1)) {
    health = 'At Risk';
  }

  return {
    slaDays,
    elapsedWorkingDays: elapsed,
    remainingWorkingDays: remaining,
    overdueWorkingDays: overdue,
    health,
    isLate: overdue > 0,
    isPaused: false,
  };
}

export function getActiveProjectCountsByEmail(projects: Project[]): Map<string, Project[]> {
  const map = new Map<string, Project[]>();
  for (const project of projects) {
    if (project.isArchived || project.status !== 'Active') continue;
    for (const member of project.members) {
      const key = member.email.trim().toLowerCase();
      const existing = map.get(key) || [];
      if (!existing.some((p) => p.id === project.id)) {
        existing.push(project);
        map.set(key, existing);
      }
    }
  }
  return map;
}

export function isCaptainOwnWork(substage: ProjectSubstage, project: Project): boolean {
  const captain = getCaptain(project);
  if (!captain) return false;
  if (substage.ownerTeam === 'Captain') return true;
  if (
    substage.assignedToEmail &&
    substage.assignedToEmail.trim().toLowerCase() === captain.email.trim().toLowerCase()
  ) {
    return true;
  }
  return false;
}

export function getSubstageDisplayStatus(
  substage: ProjectSubstage,
  project: Project,
): string {
  if (substage.status === 'Captain Review' && isCaptainOwnWork(substage, project)) {
    return 'Admin Review (Captain Work)';
  }
  return substage.status;
}

export function getNextSubstageTransition(
  substage: ProjectSubstage,
  project: Project,
  session: RoleSession,
): {
  nextStatus: SubstageStatus | null;
  actionLabel: string | null;
  blockedReason?: string;
} {
  if (project.status !== 'Active') {
    return {
      nextStatus: null,
      actionLabel: null,
      blockedReason: `Project is ${project.status}`,
    };
  }

  switch (substage.status) {
    case 'Not Started':
      return {
        nextStatus: 'In Progress',
        actionLabel: 'Start Work',
      };
    case 'In Progress':
      if (substage.documentId) {
        return {
          nextStatus: 'Bug Me Validation',
          actionLabel: 'Send to Bug Me Validation',
        };
      }
      return {
        nextStatus: 'Captain Review',
        actionLabel: isCaptainOwnWork(substage, project)
          ? 'Submit for Admin Review'
          : 'Submit for Captain Review',
      };
    case 'Bug Me Validation': {
      const canValidate = session.role === 'Admin' || session.functionalTeam === 'Bug Me';
      return {
        nextStatus: 'Captain Review',
        actionLabel: isCaptainOwnWork(substage, project)
          ? 'Validate & Send to Admin Review'
          : 'Validate & Send to Captain Review',
        blockedReason: canValidate
          ? undefined
          : 'Only Bug Me or Admin can validate documented deliverables',
      };
    }
    case 'Captain Review': {
      const captainOwn = isCaptainOwnWork(substage, project);
      if (captainOwn) {
        const canApprove = session.role === 'Admin';
        return {
          nextStatus: 'Approved',
          actionLabel: 'Approve (Admin)',
          blockedReason: canApprove
            ? undefined
            : "Captain's own work must be approved by Admin",
        };
      }
      const captain = getCaptain(project);
      const isProjectCaptain =
        session.role === 'Captain' &&
        captain &&
        captain.email.toLowerCase() === session.userEmail.toLowerCase();
      const canApprove = session.role === 'Admin' || Boolean(isProjectCaptain) || session.role === 'Captain';
      return {
        nextStatus: 'Approved',
        actionLabel: session.role === 'Admin' ? 'Approve (Admin)' : 'Approve (Captain)',
        blockedReason: canApprove
          ? undefined
          : 'Only Project Captain or Admin can approve review',
      };
    }
    case 'Approved':
      return {
        nextStatus: null,
        actionLabel: null,
      };
  }
}

export function canRequestSubstageRework(
  substage: ProjectSubstage,
  project: Project,
  session: RoleSession,
): boolean {
  if (project.status !== 'Active') return false;
  if (substage.status === 'Bug Me Validation') {
    return session.role === 'Admin' || session.functionalTeam === 'Bug Me';
  }
  if (substage.status === 'Captain Review') {
    if (isCaptainOwnWork(substage, project)) return session.role === 'Admin';
    return session.role === 'Admin' || session.role === 'Captain';
  }
  if (substage.status === 'Approved' && project.gateStatus === 'Pending') {
    return session.role === 'Admin' || session.role === 'Captain';
  }
  return false;
}

export function getCurrentStageSubstages(project: Project): ProjectSubstage[] {
  if (project.substagesByStage[project.currentStage]) {
    return project.substagesByStage[project.currentStage];
  }
  if (
    project.currentStageId !== undefined &&
    project.currentStageId !== null &&
    project.substagesByStage[String(project.currentStageId)]
  ) {
    return project.substagesByStage[String(project.currentStageId)];
  }
  return [];
}

export function areAllSubstagesApproved(project: Project): boolean {
  const subs = getCurrentStageSubstages(project);
  return subs.length > 0 && subs.every((s) => s.status === 'Approved');
}

export function canApproveStageGate(
  project: Project,
  stageDef: StageDefinition | undefined,
  session: RoleSession,
): { allowed: boolean; reason?: string } {
  if (project.status !== 'Active') {
    return { allowed: false, reason: `Project must be Active (currently ${project.status}).` };
  }
  if (project.gateStatus === 'Approved') {
    return { allowed: false, reason: 'Stage gate is already approved.' };
  }
  if (!areAllSubstagesApproved(project)) {
    return { allowed: false, reason: 'All substages must be Approved before approving the stage gate.' };
  }
  const gateOwner = stageDef?.gate ?? 'Admin';
  if (gateOwner === 'Admin' && session.role !== 'Admin') {
    return { allowed: false, reason: 'This stage gate requires Admin approval.' };
  }
  if (gateOwner === 'Captain' && session.role === 'Member') {
    return { allowed: false, reason: 'This stage gate requires Captain or Admin approval.' };
  }
  return { allowed: true };
}

export function buildSubstagesForStage(
  stage: StageDefinition,
  members: ProjectMember[] = [],
  nowISO = getTodayISO(),
  initialStatus: SubstageStatus = 'Not Started',
): ProjectSubstage[] {
  const captain = members.find((m) => m.isCaptain);
  const matchingMember =
    stage.defaultOwner === 'Captain'
      ? captain
      : members.find((m) => m.functionalTeam === stage.defaultOwner) || captain;

  const templates =
    stage.substageTemplates?.length > 0 ? stage.substageTemplates : [`${stage.id} Deliverable`];

  return templates.map((title, idx) => ({
    id: `sub-${stage.id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${idx + 1}-${Math.random()
      .toString(36)
      .slice(2, 6)}`,
    title,
    ownerTeam: stage.defaultOwner,
    assignedToEmail: matchingMember?.email,
    assignedToName: matchingMember?.name,
    status: initialStatus,
    updatedAt: nowISO,
    history: [
      {
        id: `hist-${Date.now()}-${idx}`,
        timestamp: nowISO,
        actorName: 'System',
        actorRole: 'Admin',
        action: `Initialized as ${initialStatus}`,
      },
    ],
  }));
}

export function buildAllSubstagesMap(
  stages: StageDefinition[],
  currentStageId: StageId,
  members: ProjectMember[] = [],
  nowISO = getTodayISO(),
): Record<StageId, ProjectSubstage[]> {
  const currentIdx = Math.max(0, stages.findIndex((s) => s.id === currentStageId));
  const map: Record<StageId, ProjectSubstage[]> = {};
  stages.forEach((stage, idx) => {
    const initialStatus: SubstageStatus = idx < currentIdx ? 'Approved' : 'Not Started';
    map[stage.id] = buildSubstagesForStage(stage, members, nowISO, initialStatus);
  });
  return map;
}
