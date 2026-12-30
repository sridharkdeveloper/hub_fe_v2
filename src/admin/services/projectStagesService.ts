import { apiRequest, isAbortError } from '../../user/api/apiClient';
import type { GateApprover, StageDefinition, StageId, StageOwner } from '../types';

export interface BackendProjectStageDto {
  id: number | string;
  stage_code?: string;
  code?: string;
  stage_name: string;
  description: string;
  stage_order: number;
  sla_days: number;
  gate_type: string;
  project_count: number;
  default_owner?: string;
}

export interface ProjectStageCardItem {
  id: string;
  stageCode: string;
  stageName: string;
  description: string;
  stageOrder: number;
  slaDays: number;
  gateType: string;
  gateDisplay: string;
  gate: GateApprover;
  defaultOwner?: StageOwner;
  projectCount: number;
  filterStageId: StageId;
}

const STAGE_CODE_TO_LOCAL_STAGE_ID: Record<string, StageId> = {
  INITIATION: 'Initiation',
  PLANNING: 'Planning',
  DESIGN: 'Design',
  EXECUTION: 'Development',
  DEVELOPMENT: 'Development',
  TESTING: 'Testing',
  DEPLOYMENT: 'Deployment',
  MONITORING: 'Monitoring and Support',
  CLOSURE: 'Closure',
};

const STAGE_CODE_TO_DEFAULT_OWNER: Record<string, StageOwner> = {
  INITIATION: 'Spark Me',
  PLANNING: 'Spark Me',
  DESIGN: 'Ping Me',
  EXECUTION: 'Ping Me',
  DEVELOPMENT: 'Ping Me',
  TESTING: 'Test Me',
  DEPLOYMENT: 'Ping Me',
  MONITORING: 'Ping Me',
  CLOSURE: 'Captain',
};

function formatGateDisplay(rawGate: string): { gate: GateApprover; gateDisplay: string } {
  const cleaned = rawGate.trim();
  const upper = cleaned.toUpperCase();
  if (upper === 'ADMIN') {
    return { gate: 'Admin', gateDisplay: 'Admin' };
  }
  if (upper === 'CAPTAIN') {
    return { gate: 'Captain', gateDisplay: 'Captain' };
  }
  const formatted = cleaned
    ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase()
    : 'Captain';
  return { gate: 'Captain', gateDisplay: formatted };
}

function normalizeDefaultOwner(
  rawOwner: unknown,
  stageCode: string,
  localMatch?: StageDefinition,
): StageOwner | undefined {
  if (typeof rawOwner === 'string' && rawOwner.trim()) {
    const cleaned = rawOwner.trim();
    if (
      cleaned === 'Spark Me' ||
      cleaned === 'Bug Me' ||
      cleaned === 'Ping Me' ||
      cleaned === 'Test Me' ||
      cleaned === 'Mute Me' ||
      cleaned === 'Captain'
    ) {
      return cleaned;
    }
  }
  if (localMatch?.defaultOwner) {
    return localMatch.defaultOwner;
  }
  return STAGE_CODE_TO_DEFAULT_OWNER[stageCode.toUpperCase()];
}

export function normalizeProjectStagesResponse(
  payload: unknown,
  localStages: readonly StageDefinition[] = [],
): ProjectStageCardItem[] {
  const record =
    payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
  const rawList = Array.isArray(payload)
    ? payload
    : Array.isArray(record?.projectstages)
      ? record.projectstages
      : Array.isArray(record?.projectStages)
        ? record.projectStages
        : Array.isArray(record?.data)
          ? record.data
          : [];

  return rawList
    .filter((entry): entry is BackendProjectStageDto =>
      Boolean(entry && typeof entry === 'object'),
    )
    .map((entry, idx) => {
      const stageCode = String(entry.stage_code ?? entry.code ?? '').trim();
      const stageName = String(entry.stage_name ?? '').trim() || stageCode || `Stage ${idx + 1}`;
      const description = String(entry.description ?? '').trim();
      const rawOrder = Number(entry.stage_order);
      const stageOrder = Number.isFinite(rawOrder) ? rawOrder : idx + 1;
      const rawSla = Number(entry.sla_days);
      const slaDays = Number.isFinite(rawSla) && rawSla >= 0 ? rawSla : 0;
      const rawCount = Number(entry.project_count);
      const projectCount = Number.isFinite(rawCount) && rawCount >= 0 ? rawCount : 0;
      const gateType = String(entry.gate_type ?? 'CAPTAIN').trim();
      const { gate, gateDisplay } = formatGateDisplay(gateType);
      const filterStageId = STAGE_CODE_TO_LOCAL_STAGE_ID[stageCode.toUpperCase()] ?? stageName;
      const localMatch = localStages.find(
        (s) =>
          s.id.toLowerCase() === filterStageId.toLowerCase() ||
          s.id.toLowerCase() === stageName.toLowerCase(),
      );

      return {
        id: String(entry.id ?? (stageCode || stageOrder)),
        stageCode,
        stageName,
        description,
        stageOrder,
        slaDays,
        gateType,
        gateDisplay,
        gate,
        defaultOwner: normalizeDefaultOwner(entry.default_owner, stageCode, localMatch),
        projectCount,
        filterStageId,
      };
    })
    .sort((a, b) => a.stageOrder - b.stageOrder);
}

export async function fetchProjectStages(options?: {
  signal?: AbortSignal;
  localStages?: readonly StageDefinition[];
}): Promise<ProjectStageCardItem[]> {
  const payload = await apiRequest<unknown>('/api/auth/project-stages', {
    method: 'GET',
    signal: options?.signal,
  });
  return normalizeProjectStagesResponse(payload, options?.localStages);
}

export { isAbortError };
