import { ApiClientError } from '../../api/apiClient';
import { triggerSessionExpired, type AuthUser } from '../../api/authApi';
import type {
  ArticleStatus,
  IdeaStatus,
  ProjectHealth,
  ProjectStageNumber,
  ProjectStatus,
  SubstageStatus,
} from '../../types/workspace';
import { PROJECT_STAGES } from '../../types/workspace';

export type ScreenErrorKind = 'unauthorized' | 'forbidden' | 'generic';

export interface ScreenErrorInfo {
  kind: ScreenErrorKind;
  status?: number;
  message: string;
}

export function classifyScreenError(err: unknown): ScreenErrorInfo {
  if (err instanceof ApiClientError) {
    if (err.status === 401) {
      return {
        kind: 'unauthorized',
        status: 401,
        message: err.message || 'Your session has expired. Please log in again.',
      };
    }
    if (err.status === 403) {
      return {
        kind: 'forbidden',
        status: 403,
        message: err.message || 'You do not have permission to access this view or action.',
      };
    }
    return {
      kind: 'generic',
      status: err.status,
      message: err.message || 'Unable to load workspace data. Please try again.',
    };
  }

  if (err instanceof Error && err.message.trim()) {
    return { kind: 'generic', message: err.message };
  }

  return {
    kind: 'generic',
    message: 'Something went wrong while loading this screen.',
  };
}

export function handleSessionReauth(): void {
  triggerSessionExpired();
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatAuthorShort(
  authorEmail: string,
  authorName: string | undefined,
  currentUser: AuthUser,
): string {
  const cleanEmail = authorEmail.trim().toLowerCase();
  if (cleanEmail === currentUser.email.trim().toLowerCase()) {
    return currentUser.userName;
  }
  if (authorName?.trim()) {
    return authorName.trim();
  }
  const atIndex = authorEmail.indexOf('@');
  return atIndex > 0 ? authorEmail.slice(0, atIndex) : authorEmail;
}

export function getStageMeta(stageNumber: ProjectStageNumber) {
  return (
    PROJECT_STAGES.find((s) => s.stage === stageNumber) ?? {
      stage: stageNumber,
      label: `Stage ${stageNumber}`,
      shortLabel: `Stage ${stageNumber}`,
    }
  );
}

export function getIdeaStatusTextColor(status: IdeaStatus): string {
  switch (status) {
    case 'Launched':
      return 'text-cyan-deep';
    case 'On Progress':
    case 'Approved by Admin':
      return 'text-cyan-deep';
    case 'Pending Approval':
      return 'text-cyan-link';
    case 'Changes Requested':
      return 'text-[var(--warning-text)]';
    case 'Rejected':
      return 'text-light-error';
    case 'Draft':
    default:
      return 'text-light-on-surface-variant';
  }
}

export function getIdeaStatusBadgeClass(status: IdeaStatus): string {
  switch (status) {
    case 'Launched':
      return 'bg-cyan-primary/20 text-cyan-deep border border-cyan-primary/40';
    case 'On Progress':
      return 'bg-cyan-primary/12 text-cyan-deep border border-cyan-primary/30';
    case 'Approved by Admin':
      return 'bg-cyan-primary/15 text-cyan-deep border border-cyan-primary/35';
    case 'Pending Approval':
      return 'bg-light-surface-container-low text-cyan-link border border-cyan-link/30';
    case 'Changes Requested':
      return 'bg-warning/15 text-[var(--warning-text)] border border-warning/40';
    case 'Rejected':
      return 'bg-light-error-container/40 text-light-error border border-light-error/30';
    case 'Draft':
    default:
      return 'bg-light-surface-container-low text-light-on-surface-variant border border-light-outline-variant/60';
  }
}

export function getArticleStatusBadgeClass(status: ArticleStatus): string {
  switch (status) {
    case 'Published':
      return 'bg-cyan-primary/15 text-cyan-deep border border-cyan-primary/35';
    case 'Pending Approval':
      return 'bg-light-surface-container-low text-cyan-link border border-cyan-link/30';
    case 'Rejected':
    default:
      return 'bg-light-error-container/40 text-light-error border border-light-error/30';
  }
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getProjectStatusTextColor(status: ProjectStatus): string {
  switch (status) {
    case 'Launched':
    case 'Active':
      return 'text-cyan-link';
    case 'On Hold':
    default:
      return 'text-amber-700';
  }
}

export function getHealthTone(health: ProjectHealth): {
  dotClass: string;
  textClass: string;
} {
  switch (health) {
    case 'On Track':
      return { dotClass: 'bg-cyan-primary', textClass: 'text-cyan-deep' };
    case 'At Risk':
      return { dotClass: 'bg-warning', textClass: 'text-amber-700' };
    case 'Delayed':
    default:
      return { dotClass: 'bg-light-error', textClass: 'text-light-error' };
  }
}

export function getSubstageStatusTextColor(status: SubstageStatus): string {
  switch (status) {
    case 'Approved':
      return 'text-cyan-deep';
    case 'Submitted':
      return 'text-cyan-link';
    case 'Returned':
      return 'text-light-error';
    case 'In Progress':
      return 'text-light-on-surface';
    case 'Pending':
    default:
      return 'text-light-on-surface-variant';
  }
}
