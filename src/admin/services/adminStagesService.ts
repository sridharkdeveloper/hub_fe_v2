import { ApiClientError, apiRequest, isAbortError } from '../../user/api/apiClient';
import type { GateApprover, StageOwner } from '../types';

export const ADMIN_STAGES_ENDPOINT = '/api/auth/admin/stages';

export type AdminStageOwnerTeam =
  | 'SPARK_ME'
  | 'BUG_ME'
  | 'PING_ME'
  | 'TEST_ME'
  | 'MUTE_ME'
  | null;

export type AdminStageGate = 'ADMIN' | 'CAPTAIN';

export interface AdminWorkflowStage {
  id: string | number;
  name: string;
  description: string;
  slaWorkingDays: number;
  defaultOwnerTeam: AdminStageOwnerTeam;
  defaultOwnerLabel: StageOwner;
  gate: AdminStageGate;
  gateLabel: GateApprover;
  order: number;
  substageTemplates: string[];
  projectCount?: number;
}

export interface CreateAdminStageInput {
  name: string;
  description: string;
  slaWorkingDays: number;
  defaultOwner: StageOwner;
  gate: GateApprover;
  position: number;
  substageTemplates: string[];
}

export interface CreateAdminStageRequestBody {
  name: string;
  description: string;
  slaWorkingDays: number;
  defaultOwnerTeam: AdminStageOwnerTeam;
  gate: AdminStageGate;
  position: number;
  substageTemplates: string[];
}

export interface SaveAdminStageItemInput {
  id: string | number;
  name: string;
  description: string;
  slaWorkingDays: number;
  defaultOwner: StageOwner;
  gate: GateApprover;
}

export interface SaveAdminStageRequestItem {
  id: string | number;
  name: string;
  description: string;
  slaWorkingDays: number;
  defaultOwnerTeam: AdminStageOwnerTeam;
  gate: AdminStageGate;
}

export interface SaveAdminStagesRequestBody {
  stages: SaveAdminStageRequestItem[];
}

const OWNER_LABEL_TO_TEAM: Record<StageOwner, AdminStageOwnerTeam> = {
  'Spark Me': 'SPARK_ME',
  'Bug Me': 'BUG_ME',
  'Ping Me': 'PING_ME',
  'Test Me': 'TEST_ME',
  'Mute Me': 'MUTE_ME',
  Captain: null,
};

const OWNER_TEAM_TO_LABEL: Record<Exclude<AdminStageOwnerTeam, null>, StageOwner> = {
  SPARK_ME: 'Spark Me',
  BUG_ME: 'Bug Me',
  PING_ME: 'Ping Me',
  TEST_ME: 'Test Me',
  MUTE_ME: 'Mute Me',
};

const GATE_LABEL_TO_API: Record<GateApprover, AdminStageGate> = {
  Admin: 'ADMIN',
  Captain: 'CAPTAIN',
};

export function toAdminStageOwnerTeam(owner: StageOwner): AdminStageOwnerTeam {
  return OWNER_LABEL_TO_TEAM[owner] ?? null;
}

export function normalizeAdminStageOwnerTeam(raw: unknown): {
  team: AdminStageOwnerTeam;
  label: StageOwner;
} {
  if (raw === null || raw === undefined || raw === '') {
    return { team: null, label: 'Captain' };
  }
  const normalized = String(raw).trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (normalized === 'CAPTAIN' || normalized === 'NULL' || normalized === 'NONE') {
    return { team: null, label: 'Captain' };
  }
  if (normalized === 'SPARK_ME' || normalized === 'SPARKME') {
    return { team: 'SPARK_ME', label: OWNER_TEAM_TO_LABEL.SPARK_ME };
  }
  if (normalized === 'BUG_ME' || normalized === 'BUGME') {
    return { team: 'BUG_ME', label: OWNER_TEAM_TO_LABEL.BUG_ME };
  }
  if (normalized === 'PING_ME' || normalized === 'PINGME') {
    return { team: 'PING_ME', label: OWNER_TEAM_TO_LABEL.PING_ME };
  }
  if (normalized === 'TEST_ME' || normalized === 'TESTME') {
    return { team: 'TEST_ME', label: OWNER_TEAM_TO_LABEL.TEST_ME };
  }
  if (normalized === 'MUTE_ME' || normalized === 'MUTEME') {
    return { team: 'MUTE_ME', label: OWNER_TEAM_TO_LABEL.MUTE_ME };
  }
  return { team: null, label: 'Captain' };
}

export function toAdminStageGate(gate: GateApprover): AdminStageGate {
  return GATE_LABEL_TO_API[gate] ?? 'CAPTAIN';
}

export function normalizeAdminStageGate(raw: unknown): {
  gate: AdminStageGate;
  label: GateApprover;
} {
  const normalized = String(raw ?? '').trim().toUpperCase();
  if (normalized === 'ADMIN') {
    return { gate: 'ADMIN', label: 'Admin' };
  }
  return { gate: 'CAPTAIN', label: 'Captain' };
}

export function parseSubstageTemplatesInput(rawText: string): string[] {
  return rawText
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

function normalizeSubstageTemplates(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item ?? '').trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    return parseSubstageTemplatesInput(raw);
  }
  return [];
}

export function validateSlaWorkingDays(value: number): string | null {
  if (!Number.isFinite(value) || !Number.isInteger(value)) {
    return 'SLA working days must be a whole number between 1 and 90.';
  }
  if (value < 1 || value > 90) {
    return 'SLA working days must be between 1 and 90.';
  }
  return null;
}

export function buildCreateAdminStagePayload(
  input: CreateAdminStageInput,
): CreateAdminStageRequestBody {
  const position = Number.isFinite(input.position)
    ? Math.max(0, Math.trunc(input.position))
    : 0;
  return {
    name: input.name.trim(),
    description: input.description.trim(),
    slaWorkingDays: Math.trunc(input.slaWorkingDays),
    defaultOwnerTeam: toAdminStageOwnerTeam(input.defaultOwner),
    gate: toAdminStageGate(input.gate),
    position,
    substageTemplates: input.substageTemplates
      .map((item) => item.trim())
      .filter(Boolean),
  };
}

export function buildSaveAdminStagesPayload(
  items: readonly SaveAdminStageItemInput[],
): SaveAdminStagesRequestBody {
  return {
    stages: items.map((item) => ({
      id: item.id,
      name: item.name.trim(),
      description: item.description.trim(),
      slaWorkingDays: Math.trunc(item.slaWorkingDays),
      defaultOwnerTeam: toAdminStageOwnerTeam(item.defaultOwner),
      gate: toAdminStageGate(item.gate),
    })),
  };
}

export function normalizeAdminStagesResponse(payload: unknown): AdminWorkflowStage[] {
  const record =
    payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;

  const rawList = Array.isArray(payload)
    ? payload
    : Array.isArray(record?.stages)
      ? record.stages
      : Array.isArray(record?.data)
        ? record.data
        : Array.isArray(record?.items)
          ? record.items
          : Array.isArray(record?.projectstages)
            ? record.projectstages
            : [];

  return rawList
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === 'object'),
    )
    .map((entry, idx) => {
      const rawId = entry.id ?? entry.stageId ?? entry.stage_id ?? idx + 1;
      const id: string | number =
        typeof rawId === 'number' || typeof rawId === 'string'
          ? rawId
          : String(rawId);
      const name = String(
        entry.name ?? entry.stageName ?? entry.stage_name ?? `Stage ${idx + 1}`,
      ).trim();
      const description = String(entry.description ?? '').trim();

      const rawSla = Number(
        entry.slaWorkingDays ??
          entry.sla_working_days ??
          entry.slaDays ??
          entry.sla_days ??
          5,
      );
      const slaWorkingDays = Number.isFinite(rawSla)
        ? Math.min(90, Math.max(1, Math.round(rawSla)))
        : 5;

      const rawOwner =
        entry.defaultOwnerTeam !== undefined
          ? entry.defaultOwnerTeam
          : entry.default_owner_team !== undefined
            ? entry.default_owner_team
            : entry.defaultOwner !== undefined
              ? entry.defaultOwner
              : entry.default_owner;
      const { team: defaultOwnerTeam, label: defaultOwnerLabel } =
        normalizeAdminStageOwnerTeam(rawOwner);

      const rawGate = entry.gate ?? entry.gateType ?? entry.gate_type ?? 'CAPTAIN';
      const { gate, label: gateLabel } = normalizeAdminStageGate(rawGate);

      const rawOrder = Number(
        entry.order ??
          entry.stageOrder ??
          entry.stage_order ??
          entry.position ??
          idx,
      );
      const order = Number.isFinite(rawOrder) ? rawOrder : idx;

      const substageTemplates = normalizeSubstageTemplates(
        entry.substageTemplates ?? entry.substage_templates ?? entry.substages,
      );

      const rawCount =
        entry.projectCount ??
        entry.project_count ??
        entry.activeProjectCount ??
        entry.active_project_count;
      const parsedCount = Number(rawCount);
      const projectCount =
        rawCount !== undefined &&
        rawCount !== null &&
        Number.isFinite(parsedCount) &&
        parsedCount >= 0
          ? parsedCount
          : undefined;

      return {
        id,
        name,
        description,
        slaWorkingDays,
        defaultOwnerTeam,
        defaultOwnerLabel,
        gate,
        gateLabel,
        order,
        substageTemplates,
        projectCount,
        _sourceIdx: idx,
      };
    })
    .sort((a, b) => a.order - b.order || a._sourceIdx - b._sourceIdx)
    .map(({ _sourceIdx: _ignored, ...stage }) => stage);
}

export class AdminStagesApiError extends Error {
  status: number;
  code: string;
  isRouteNotFound: boolean;
  shouldReloadStages: boolean;
  details: string[];

  constructor(options: {
    status: number;
    code: string;
    message: string;
    isRouteNotFound?: boolean;
    shouldReloadStages?: boolean;
    details?: string[];
  }) {
    super(options.message);
    this.name = 'AdminStagesApiError';
    this.status = options.status;
    this.code = options.code;
    this.isRouteNotFound = Boolean(options.isRouteNotFound);
    this.shouldReloadStages = Boolean(options.shouldReloadStages);
    this.details = options.details ?? [];
  }
}

function extractValidationDetails(details: unknown): string[] {
  if (!details) return [];
  if (typeof details === 'string') {
    return details.trim() ? [details.trim()] : [];
  }
  if (Array.isArray(details)) {
    const messages: string[] = [];
    for (const item of details) {
      if (typeof item === 'string' && item.trim()) {
        messages.push(item.trim());
      } else if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        const field = rec.field ?? rec.path ?? rec.param;
        const msg = rec.message ?? rec.msg ?? rec.error;
        if (typeof msg === 'string' && msg.trim()) {
          messages.push(
            typeof field === 'string' && field.trim()
              ? `${field.trim()}: ${msg.trim()}`
              : msg.trim(),
          );
        }
      }
    }
    return messages;
  }
  if (typeof details === 'object') {
    const messages: string[] = [];
    for (const [field, val] of Object.entries(details as Record<string, unknown>)) {
      if (typeof val === 'string' && val.trim()) {
        messages.push(`${field}: ${val.trim()}`);
      } else if (Array.isArray(val)) {
        for (const entry of val) {
          if (typeof entry === 'string' && entry.trim()) {
            messages.push(`${field}: ${entry.trim()}`);
          }
        }
      }
    }
    return messages;
  }
  return [];
}

function getServerErrorMessage(err: ApiClientError): string | null {
  const data = err.data as
    | { error?: { message?: unknown }; message?: unknown }
    | null
    | undefined;
  const candidate = data?.error?.message ?? data?.message;
  if (typeof candidate === 'string' && candidate.trim()) {
    return candidate.trim();
  }
  return null;
}

export function toAdminStagesApiError(
  err: unknown,
  endpointPath = ADMIN_STAGES_ENDPOINT,
): AdminStagesApiError {
  if (err instanceof AdminStagesApiError) {
    return err;
  }

  if (err instanceof ApiClientError) {
    const code = String(err.code || 'API_ERROR').trim().toUpperCase();
    const serverMessage = getServerErrorMessage(err);
    const detailMessages = extractValidationDetails(err.details);

    if (err.status === 404 && code !== 'STAGE_NOT_FOUND') {
      return new AdminStagesApiError({
        status: 404,
        code,
        isRouteNotFound: true,
        shouldReloadStages: false,
        message: `Endpoint ${endpointPath} returned 404 (route not found). Stage requests were stopped until the backend route is available.`,
      });
    }

    if (code === 'STAGE_NAME_TAKEN') {
      return new AdminStagesApiError({
        status: err.status,
        code,
        message:
          serverMessage ??
          'A workflow stage with this name already exists. Choose a different stage name.',
        details: detailMessages,
      });
    }

    if (code === 'STAGE_IN_USE') {
      return new AdminStagesApiError({
        status: err.status,
        code,
        shouldReloadStages: true,
        message:
          serverMessage ??
          'Cannot archive a stage that still has projects assigned. The latest workflow stages have been reloaded.',
        details: detailMessages,
      });
    }

    if (code === 'STAGE_NOT_FOUND') {
      return new AdminStagesApiError({
        status: err.status,
        code,
        shouldReloadStages: true,
        message:
          serverMessage ??
          'One or more stages could not be found because the workflow changed. The latest workflow stages have been reloaded.',
        details: detailMessages,
      });
    }

    const baseMessage =
      serverMessage ??
      (err.status === 400 || err.status === 422 || code === 'VALIDATION_ERROR'
        ? 'Please fix the stage validation errors and try again.'
        : err.message || 'Stage request failed. Please try again.');

    const combinedMessage =
      detailMessages.length > 0 &&
      !detailMessages.every((d) => baseMessage.includes(d))
        ? `${baseMessage} (${detailMessages.join('; ')})`
        : baseMessage;

    return new AdminStagesApiError({
      status: err.status,
      code,
      message: combinedMessage,
      details: detailMessages,
    });
  }

  return new AdminStagesApiError({
    status: 0,
    code: 'UNKNOWN_ERROR',
    message:
      err instanceof Error && err.message
        ? err.message
        : 'Unable to complete the workflow stage request.',
  });
}

export async function fetchAdminStages(options?: {
  signal?: AbortSignal;
}): Promise<AdminWorkflowStage[]> {
  try {
    const payload = await apiRequest<unknown>(ADMIN_STAGES_ENDPOINT, {
      method: 'GET',
      signal: options?.signal,
    });
    return normalizeAdminStagesResponse(payload);
  } catch (err) {
    if (isAbortError(err)) throw err;
    throw toAdminStagesApiError(err, ADMIN_STAGES_ENDPOINT);
  }
}

export async function createAdminStage(
  input: CreateAdminStageInput,
): Promise<unknown> {
  try {
    const body = buildCreateAdminStagePayload(input);
    return await apiRequest<unknown>(ADMIN_STAGES_ENDPOINT, {
      method: 'POST',
      body,
    });
  } catch (err) {
    throw toAdminStagesApiError(err, ADMIN_STAGES_ENDPOINT);
  }
}

export async function saveAdminStages(
  items: readonly SaveAdminStageItemInput[],
): Promise<unknown> {
  try {
    const body = buildSaveAdminStagesPayload(items);
    return await apiRequest<unknown>(ADMIN_STAGES_ENDPOINT, {
      method: 'PUT',
      body,
    });
  } catch (err) {
    throw toAdminStagesApiError(err, ADMIN_STAGES_ENDPOINT);
  }
}

export { isAbortError };
