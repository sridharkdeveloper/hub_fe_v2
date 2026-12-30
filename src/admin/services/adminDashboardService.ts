import { ApiClientError, apiRequest, isAbortError } from '../../user/api/apiClient';

export const ADMIN_DASHBOARD_SUMMARY_ENDPOINT = '/api/auth/admin/dashboard/summary';

export interface SlaBreakdown {
  late: number;
  atRisk: number;
}

export interface AwaitingBreakdown {
  pendingStageGates: number;
  captainWorkAwaitingAdmin: number;
  submittedIdeas: number;
}

export interface AdminDashboardSummary {
  trackedProjects: number;
  lateAndAtRiskSla: number;
  slaBreakdown: SlaBreakdown;
  awaitingGateAdmin: number;
  awaitingBreakdown: AwaitingBreakdown;
}

function readRequiredCount(
  source: Record<string, unknown>,
  field: string,
): number {
  const value = source[field];
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return Math.trunc(value);
  }
  throw new Error(`Invalid dashboard summary response: "${field}" must be a non-negative number.`);
}

export function normalizeDashboardSummaryResponse(
  payload: unknown,
): AdminDashboardSummary {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Invalid dashboard summary response format.');
  }

  const root = payload as Record<string, unknown>;
  if (root.success === false) {
    throw new Error('Dashboard summary request was unsuccessful.');
  }

  const data =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root;

  const rawSlaBreakdown =
    data.slaBreakdown && typeof data.slaBreakdown === 'object' && !Array.isArray(data.slaBreakdown)
      ? (data.slaBreakdown as Record<string, unknown>)
      : null;
  if (!rawSlaBreakdown) {
    throw new Error('Invalid dashboard summary response: missing "slaBreakdown".');
  }

  const rawAwaitingBreakdown =
    data.awaitingBreakdown &&
    typeof data.awaitingBreakdown === 'object' &&
    !Array.isArray(data.awaitingBreakdown)
      ? (data.awaitingBreakdown as Record<string, unknown>)
      : null;
  if (!rawAwaitingBreakdown) {
    throw new Error('Invalid dashboard summary response: missing "awaitingBreakdown".');
  }

  return {
    trackedProjects: readRequiredCount(data, 'trackedProjects'),
    lateAndAtRiskSla: readRequiredCount(data, 'lateAndAtRiskSla'),
    slaBreakdown: {
      late: readRequiredCount(rawSlaBreakdown, 'late'),
      atRisk: readRequiredCount(rawSlaBreakdown, 'atRisk'),
    },
    awaitingGateAdmin: readRequiredCount(data, 'awaitingGateAdmin'),
    awaitingBreakdown: {
      pendingStageGates: readRequiredCount(rawAwaitingBreakdown, 'pendingStageGates'),
      captainWorkAwaitingAdmin: readRequiredCount(
        rawAwaitingBreakdown,
        'captainWorkAwaitingAdmin',
      ),
      submittedIdeas: readRequiredCount(rawAwaitingBreakdown, 'submittedIdeas'),
    },
  };
}

export async function fetchAdminDashboardSummary(options?: {
  signal?: AbortSignal;
}): Promise<AdminDashboardSummary> {
  try {
    const payload = await apiRequest<unknown>(ADMIN_DASHBOARD_SUMMARY_ENDPOINT, {
      method: 'GET',
      signal: options?.signal,
    });
    return normalizeDashboardSummaryResponse(payload);
  } catch (err) {
    if (isAbortError(err)) throw err;
    if (err instanceof ApiClientError) {
      throw new Error(err.message || 'Unable to load dashboard summary.');
    }
    throw err instanceof Error
      ? err
      : new Error('Unable to load dashboard summary.');
  }
}

export { isAbortError };
