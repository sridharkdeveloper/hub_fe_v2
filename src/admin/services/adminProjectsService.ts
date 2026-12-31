import { ApiClientError, apiRequest, isAbortError } from '../../user/api/apiClient';
import {
  normalizeAdminStageOwnerTeam,
  type AdminWorkflowStage,
} from './adminStagesService';
import type {
  FunctionalTeamId,
  Project,
  ProjectMember,
  ProjectStatus,
  ProjectSubstage,
} from '../types';

export const ADMIN_CAPTAIN_OPTIONS_ENDPOINT = '/api/auth/admin/project-captain-options';
export const ADMIN_PROJECTS_ENDPOINT = '/api/auth/admin/projects';
export const PROJECTS_BY_STAGE_ENDPOINT = '/api/auth/get-projects-by-stage';

export interface StageProjectItem {
  id: string;
  projectName: string;
  description: string;
  currentStageId: string | number | null;
  stageCode: string;
  stageName: string;
  createdBy: string | number | null;
  createdAt: string | null;
  memberCount: number;
  captainName: string | null;
  captainEmail: string | null;
}

export const PROJECT_NAME_MAX_LENGTH = 255;
export const PROJECT_DESCRIPTION_MAX_LENGTH = 5000;

export interface ProjectCaptainOption {
  userId: string | number;
  name: string;
  email?: string;
  team: string;
  teamLabel: string;
  activeProjectCount: number;
}

export interface CreateAdminProjectInput {
  name: string;
  description: string;
  stageId: string | number;
  captainUserId?: string | number | null;
}

export interface CreateAdminProjectRequestBody {
  name: string;
  description: string;
  stageId: string | number;
  captainUserId?: string | number;
}

const VALID_FUNCTIONAL_TEAMS: readonly FunctionalTeamId[] = [
  'Spark Me',
  'Bug Me',
  'Ping Me',
  'Test Me',
  'Mute Me',
];

function formatTeamDisplay(rawTeam: unknown): string {
  if (rawTeam === null || rawTeam === undefined) return 'Unassigned';
  const trimmed = String(rawTeam).trim();
  if (!trimmed) return 'Unassigned';
  const upper = trimmed.toUpperCase().replace(/[\s-]+/g, '_');
  if (upper === 'SPARK_ME' || upper === 'SPARKME') return 'Spark Me';
  if (upper === 'BUG_ME' || upper === 'BUGME') return 'Bug Me';
  if (upper === 'PING_ME' || upper === 'PINGME') return 'Ping Me';
  if (upper === 'TEST_ME' || upper === 'TESTME') return 'Test Me';
  if (upper === 'MUTE_ME' || upper === 'MUTEME') return 'Mute Me';
  return trimmed;
}

function toFunctionalTeamId(rawTeam: unknown): FunctionalTeamId {
  const formatted = formatTeamDisplay(rawTeam);
  if (VALID_FUNCTIONAL_TEAMS.includes(formatted as FunctionalTeamId)) {
    return formatted as FunctionalTeamId;
  }
  return 'Spark Me';
}

export function normalizeCaptainOptionsResponse(
  payload: unknown,
): ProjectCaptainOption[] {
  const record =
    payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;

  const rawList = Array.isArray(payload)
    ? payload
    : Array.isArray(record?.options)
      ? record.options
      : Array.isArray(record?.captains)
        ? record.captains
        : Array.isArray(record?.projectCaptainOptions)
          ? record.projectCaptainOptions
          : Array.isArray(record?.project_captain_options)
            ? record.project_captain_options
            : Array.isArray(record?.users)
              ? record.users
              : Array.isArray(record?.data)
                ? record.data
                : [];

  return rawList
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === 'object'),
    )
    .map((entry) => {
      const rawId = entry.userId ?? entry.user_id ?? entry.id;
      const userId: string | number =
        typeof rawId === 'number' || typeof rawId === 'string'
          ? rawId
          : String(rawId ?? '');

      const name = String(
        entry.name ??
          entry.userName ??
          entry.user_name ??
          entry.fullName ??
          entry.full_name ??
          'Unknown User',
      ).trim();

      const rawTeam =
        entry.team ??
        entry.functionalTeam ??
        entry.functional_team ??
        entry.teamName ??
        entry.team_name ??
        entry.ownerTeam ??
        entry.owner_team ??
        '';
      const team = String(rawTeam ?? '').trim();
      const teamLabel = formatTeamDisplay(rawTeam);

      const rawCount = Number(
        entry.activeProjectCount ??
          entry.active_project_count ??
          entry.activeCount ??
          entry.active_count ??
          entry.activeProjects ??
          entry.active_projects ??
          entry.projectCount ??
          entry.project_count ??
          0,
      );
      const activeProjectCount =
        Number.isFinite(rawCount) && rawCount >= 0 ? Math.trunc(rawCount) : 0;

      const rawEmail = entry.email ?? entry.userEmail ?? entry.user_email;
      const email = typeof rawEmail === 'string' ? rawEmail.trim() : '';

      return {
        userId,
        name,
        ...(email ? { email } : {}),
        team,
        teamLabel,
        activeProjectCount,
      };
    })
    .filter((opt) => String(opt.userId).trim() !== '');
}

export function validateCreateAdminProjectInput(input: {
  name: string;
  description: string;
  stageId: string | number | null | undefined;
}): string | null {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    return 'Project name is required.';
  }
  if (trimmedName.length > PROJECT_NAME_MAX_LENGTH) {
    return `Project name must be ${PROJECT_NAME_MAX_LENGTH} characters or fewer.`;
  }

  const trimmedDescription = input.description.trim();
  if (!trimmedDescription) {
    return 'Project description is required.';
  }
  if (trimmedDescription.length > PROJECT_DESCRIPTION_MAX_LENGTH) {
    return `Project description must be ${PROJECT_DESCRIPTION_MAX_LENGTH} characters or fewer.`;
  }

  if (
    input.stageId === undefined ||
    input.stageId === null ||
    String(input.stageId).trim() === ''
  ) {
    return 'Initial lifecycle stage is required.';
  }

  return null;
}

export function buildCreateAdminProjectPayload(
  input: CreateAdminProjectInput,
): CreateAdminProjectRequestBody {
  const payload: CreateAdminProjectRequestBody = {
    name: input.name.trim(),
    description: input.description.trim(),
    stageId: input.stageId,
  };

  if (
    input.captainUserId !== undefined &&
    input.captainUserId !== null &&
    String(input.captainUserId).trim() !== ''
  ) {
    payload.captainUserId = input.captainUserId;
  }

  return payload;
}

function normalizeProjectStatus(raw: unknown): ProjectStatus {
  const upper = String(raw ?? 'ACTIVE').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (upper === 'ON_HOLD' || upper === 'PAUSED') return 'On Hold';
  if (upper === 'CANCELLED' || upper === 'CANCELED') return 'Cancelled';
  if (upper === 'COMPLETED' || upper === 'DONE') return 'Completed';
  return 'Active';
}

function normalizeISODateOnly(raw: unknown, fallbackISO: string): string {
  if (typeof raw === 'string' && raw.trim().length >= 10) {
    return raw.trim().slice(0, 10);
  }
  return fallbackISO;
}

function normalizeProjectMembers(entry: Record<string, unknown>): ProjectMember[] {
  const rawMembers = Array.isArray(entry.members)
    ? entry.members
    : Array.isArray(entry.team)
      ? entry.team
      : [];

  const members: ProjectMember[] = rawMembers
    .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
    .map((m, idx) => {
      const employeeId = String(
        m.employeeId ?? m.employee_id ?? m.userId ?? m.user_id ?? m.id ?? `emp-${idx}`,
      );
      const id = String(m.id ?? m.memberId ?? m.member_id ?? employeeId);
      const name = String(m.name ?? m.userName ?? m.user_name ?? 'Team Member').trim();
      const email = String(m.email ?? m.userEmail ?? m.user_email ?? '').trim();
      const role = String(m.role ?? m.title ?? (m.isCaptain ? 'Captain' : 'Contributor')).trim();
      const functionalTeam = toFunctionalTeamId(
        m.functionalTeam ?? m.functional_team ?? m.team,
      );
      const rawCap = m.isCaptain ?? m.is_captain;
      const isCaptain =
        rawCap === true ||
        rawCap === 1 ||
        String(rawCap ?? '').trim().toUpperCase() === 'Y' ||
        String(rawCap ?? '').trim().toUpperCase() === 'TRUE' ||
        String(m.memberRole ?? m.member_role ?? '').trim().toUpperCase() === 'CAPTAIN';

      return {
        id,
        employeeId,
        name,
        role,
        email,
        functionalTeam,
        isCaptain,
      };
    });

  if (!members.some((m) => m.isCaptain)) {
    const captainObj =
      entry.captain && typeof entry.captain === 'object'
        ? (entry.captain as Record<string, unknown>)
        : null;
    const captainName =
      captainObj?.name ??
      captainObj?.userName ??
      captainObj?.user_name ??
      entry.captainName ??
      entry.captain_name;
    const captainId =
      captainObj?.userId ??
      captainObj?.user_id ??
      captainObj?.id ??
      entry.captainUserId ??
      entry.captain_user_id;
    const captainEmail =
      captainObj?.email ??
      captainObj?.userEmail ??
      entry.captainEmail ??
      entry.captain_email ??
      '';
    const captainTeam =
      captainObj?.functionalTeam ??
      captainObj?.team ??
      entry.captainTeam ??
      entry.captain_team;

    if (typeof captainName === 'string' && captainName.trim()) {
      const capIdStr = String(captainId ?? `cap-${Date.now()}`);
      members.unshift({
        id: capIdStr,
        employeeId: capIdStr,
        name: captainName.trim(),
        role: 'Project Captain',
        email: String(captainEmail ?? '').trim(),
        functionalTeam: toFunctionalTeamId(captainTeam),
        isCaptain: true,
      });
    }
  }

  return members;
}

export function normalizeAdminProjectsResponse(
  payload: unknown,
  knownStages: readonly AdminWorkflowStage[] = [],
): Project[] {
  const record =
    payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;

  const rawList = Array.isArray(payload)
    ? payload
    : Array.isArray(record?.projects)
      ? record.projects
      : Array.isArray(record?.data)
        ? record.data
        : Array.isArray(record?.items)
          ? record.items
          : [];

  const todayISO = new Date().toISOString().slice(0, 10);

  return rawList
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === 'object'),
    )
    .map((entry, idx) => {
      const id = String(entry.id ?? entry.projectId ?? entry.project_id ?? `proj-${idx + 1}`);
      const name = String(
        entry.name ?? entry.projectName ?? entry.project_name ?? `Project ${idx + 1}`,
      ).trim();
      const description = String(entry.description ?? '').trim();

      const stageObj =
        entry.stage && typeof entry.stage === 'object'
          ? (entry.stage as Record<string, unknown>)
          : null;
      const rawStageId =
        entry.currentStageId ??
        entry.current_stage_id ??
        entry.stageId ??
        entry.stage_id ??
        stageObj?.id ??
        stageObj?.stageId;
      const currentStageId: string | number | null =
        typeof rawStageId === 'number' || typeof rawStageId === 'string' ? rawStageId : null;
      const matchedStage =
        currentStageId !== null
          ? knownStages.find((s) => String(s.id) === String(currentStageId))
          : undefined;

      const rawStageName =
        entry.currentStage ??
        entry.current_stage ??
        entry.stageName ??
        entry.stage_name ??
        stageObj?.name ??
        stageObj?.stageName ??
        stageObj?.stage_name ??
        matchedStage?.name ??
        (typeof entry.stage === 'string' ? entry.stage : undefined);
      const currentStage =
        typeof rawStageName === 'string' && rawStageName.trim()
          ? rawStageName.trim()
          : matchedStage?.name ?? (currentStageId !== null ? `Stage ${currentStageId}` : 'Unassigned');

      const rawVersion = Number(entry.version);
      const version = Number.isFinite(rawVersion) ? Math.trunc(rawVersion) : undefined;

      const createdAt = normalizeISODateOnly(
        entry.createdAt ?? entry.created_at,
        todayISO,
      );
      const stageStartedAt = normalizeISODateOnly(
        entry.stageStartedAt ?? entry.stage_started_at,
        createdAt,
      );

      const holdObj =
        entry.hold && typeof entry.hold === 'object' && !Array.isArray(entry.hold)
          ? (entry.hold as Record<string, unknown>)
          : null;
      const onHoldSinceRaw =
        holdObj?.onHoldSince ??
        holdObj?.on_hold_since ??
        holdObj?.since ??
        holdObj?.startedAt ??
        holdObj?.started_at ??
        entry.onHoldSince ??
        entry.on_hold_since;
      const onHoldReasonRaw =
        holdObj?.reason ??
        holdObj?.onHoldReason ??
        holdObj?.on_hold_reason ??
        entry.onHoldReason ??
        entry.on_hold_reason;
      const resumeDateRaw =
        holdObj?.resumeDate ??
        holdObj?.resume_date ??
        entry.resumeDate ??
        entry.resume_date;

      const gateObj =
        entry.gate && typeof entry.gate === 'object' && !Array.isArray(entry.gate)
          ? (entry.gate as Record<string, unknown>)
          : null;
      const rawGate = String(
        gateObj?.status ?? entry.gateStatus ?? entry.gate_status ?? 'Pending',
      )
        .trim()
        .toUpperCase();
      const gateStatus = rawGate === 'APPROVED' ? 'Approved' : 'Pending';
      const gateApprovedByRaw =
        gateObj?.approvedBy ?? gateObj?.approved_by ?? entry.gateApprovedBy ?? entry.gate_approved_by;
      const gateApprovedAtRaw =
        gateObj?.approvedAt ?? gateObj?.approved_at ?? entry.gateApprovedAt ?? entry.gate_approved_at;

      const substagesByStage: Record<string, ProjectSubstage[]> =
        entry.substagesByStage &&
        typeof entry.substagesByStage === 'object' &&
        !Array.isArray(entry.substagesByStage)
          ? (entry.substagesByStage as Record<string, ProjectSubstage[]>)
          : {};

      const likedBy = Array.isArray(entry.likedBy)
        ? entry.likedBy.map((e) => String(e ?? '').trim().toLowerCase()).filter(Boolean)
        : [];
      const rawLikeCount = entry.likeCount ?? entry.like_count;
      const likeCount =
        typeof rawLikeCount === 'number' && Number.isFinite(rawLikeCount) && rawLikeCount >= 0
          ? Math.trunc(rawLikeCount)
          : undefined;
      const rawLikedByMe = entry.likedByMe ?? entry.liked_by_me;
      const likedByMe = typeof rawLikedByMe === 'boolean' ? rawLikedByMe : undefined;

      const rawPausedDays = Number(entry.slaPausedDays ?? entry.sla_paused_days ?? 0);

      return {
        id,
        name,
        description,
        currentStage,
        currentStageId,
        version,
        status: normalizeProjectStatus(entry.status),
        stageStartedAt,
        slaPausedDays: Number.isFinite(rawPausedDays) ? rawPausedDays : 0,
        onHoldSince: typeof onHoldSinceRaw === 'string' && onHoldSinceRaw.trim() ? onHoldSinceRaw.trim() : undefined,
        onHoldReason: typeof onHoldReasonRaw === 'string' && onHoldReasonRaw.trim() ? onHoldReasonRaw.trim() : undefined,
        resumeDate: typeof resumeDateRaw === 'string' && resumeDateRaw.trim() ? resumeDateRaw.trim() : undefined,
        cancelledReason:
          typeof entry.cancelledReason === 'string'
            ? entry.cancelledReason
            : typeof entry.cancelled_reason === 'string'
              ? entry.cancelled_reason
              : undefined,
        completedAt:
          typeof entry.completedAt === 'string'
            ? entry.completedAt
            : typeof entry.completed_at === 'string'
              ? entry.completed_at
              : undefined,
        gateStatus,
        gateApprovedBy:
          typeof gateApprovedByRaw === 'string' && gateApprovedByRaw.trim()
            ? gateApprovedByRaw.trim()
            : undefined,
        gateApprovedAt:
          typeof gateApprovedAtRaw === 'string' && gateApprovedAtRaw.trim()
            ? gateApprovedAtRaw.trim()
            : undefined,
        substagesByStage,
        members: normalizeProjectMembers(entry),
        overrideLog: Array.isArray(entry.overrideLog) ? entry.overrideLog : [],
        sourceIdeaId:
          entry.sourceIdeaId !== undefined && entry.sourceIdeaId !== null
            ? String(entry.sourceIdeaId)
            : entry.source_idea_id !== undefined && entry.source_idea_id !== null
              ? String(entry.source_idea_id)
              : undefined,
        createdAt,
        likedBy,
        likeCount,
        likedByMe,
        isArchived: Boolean(entry.isArchived ?? entry.is_archived),
        archivedAt:
          typeof entry.archivedAt === 'string'
            ? entry.archivedAt
            : typeof entry.archived_at === 'string'
              ? entry.archived_at
              : undefined,
      };
    });
}

export class AdminProjectsApiError extends Error {
  status: number;
  code: string;
  endpointPath: string;
  isRouteNotFound: boolean;
  shouldReloadOptions: boolean;
  details: string[];

  constructor(options: {
    status: number;
    code: string;
    endpointPath: string;
    message: string;
    isRouteNotFound?: boolean;
    shouldReloadOptions?: boolean;
    details?: string[];
  }) {
    super(options.message);
    this.name = 'AdminProjectsApiError';
    this.status = options.status;
    this.code = options.code;
    this.endpointPath = options.endpointPath;
    this.isRouteNotFound = Boolean(options.isRouteNotFound);
    this.shouldReloadOptions = Boolean(options.shouldReloadOptions);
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

export function toAdminProjectsApiError(
  err: unknown,
  endpointPath: string,
): AdminProjectsApiError {
  if (err instanceof AdminProjectsApiError) {
    return err;
  }

  if (err instanceof ApiClientError) {
    const code = String(err.code || 'API_ERROR').trim().toUpperCase();
    const serverMessage = getServerErrorMessage(err);
    const detailMessages = extractValidationDetails(err.details);

    const isDomainNotFound =
      code === 'STAGE_NOT_FOUND' ||
      code === 'USER_NOT_ELIGIBLE' ||
      code === 'PROJECT_NOT_FOUND';

    if (err.status === 404 && !isDomainNotFound) {
      return new AdminProjectsApiError({
        status: 404,
        code,
        endpointPath,
        isRouteNotFound: true,
        shouldReloadOptions: false,
        message: `Endpoint ${endpointPath} does not exist or returned 404 (not found).`,
      });
    }

    if (code === 'PROJECT_NAME_TAKEN') {
      return new AdminProjectsApiError({
        status: err.status,
        code,
        endpointPath,
        message:
          serverMessage ??
          'A project with this name already exists. Please choose a different name.',
        details: detailMessages,
      });
    }

    if (code === 'STAGE_NOT_FOUND') {
      return new AdminProjectsApiError({
        status: err.status,
        code,
        endpointPath,
        shouldReloadOptions: true,
        message:
          serverMessage ??
          'The selected initial stage no longer exists. Reloading the latest stages and captain options.',
        details: detailMessages,
      });
    }

    if (code === 'USER_NOT_ELIGIBLE') {
      return new AdminProjectsApiError({
        status: err.status,
        code,
        endpointPath,
        shouldReloadOptions: true,
        message:
          serverMessage ??
          'The selected user is not eligible to be assigned as captain. Reloading the latest options.',
        details: detailMessages,
      });
    }

    const baseMessage =
      serverMessage ??
      (err.status === 400 || err.status === 422 || code === 'VALIDATION_ERROR'
        ? 'Please fix the validation errors and try again.'
        : err.message || 'Project request failed. Please try again.');

    const combinedMessage =
      detailMessages.length > 0 &&
      !detailMessages.every((d) => baseMessage.includes(d))
        ? `${baseMessage} (${detailMessages.join('; ')})`
        : baseMessage;

    return new AdminProjectsApiError({
      status: err.status,
      code,
      endpointPath,
      message: combinedMessage,
      details: detailMessages,
    });
  }

  return new AdminProjectsApiError({
    status: 0,
    code: 'UNKNOWN_ERROR',
    endpointPath,
    message:
      err instanceof Error && err.message
        ? err.message
        : 'Unable to complete the project request.',
  });
}

export async function fetchProjectCaptainOptions(options?: {
  signal?: AbortSignal;
}): Promise<ProjectCaptainOption[]> {
  try {
    const payload = await apiRequest<unknown>(ADMIN_CAPTAIN_OPTIONS_ENDPOINT, {
      method: 'GET',
      signal: options?.signal,
    });
    return normalizeCaptainOptionsResponse(payload);
  } catch (err) {
    if (isAbortError(err)) throw err;
    throw toAdminProjectsApiError(err, ADMIN_CAPTAIN_OPTIONS_ENDPOINT);
  }
}

export async function createAdminProject(
  input: CreateAdminProjectInput,
): Promise<unknown> {
  try {
    const body = buildCreateAdminProjectPayload(input);
    return await apiRequest<unknown>(ADMIN_PROJECTS_ENDPOINT, {
      method: 'POST',
      body,
    });
  } catch (err) {
    throw toAdminProjectsApiError(err, ADMIN_PROJECTS_ENDPOINT);
  }
}

const MAX_ADMIN_PROJECT_PAGES = 100;

interface ParsedPaginationMeta {
  page: number;
  totalPages?: number;
  total?: number;
  limit?: number;
  hasMore?: boolean;
  nextPage?: number;
  nextCursor?: string;
}

function toPositiveInt(value: unknown): number | undefined {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 1) return undefined;
  return Math.trunc(num);
}

function toNonNegativeInt(value: unknown): number | undefined {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.trunc(num);
}

function extractProjectsPaginationMeta(
  payload: unknown,
  fallbackPage: number,
): ParsedPaginationMeta {
  const root =
    payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : null;
  const source =
    root?.pagination && typeof root.pagination === 'object' && !Array.isArray(root.pagination)
      ? (root.pagination as Record<string, unknown>)
      : root?.meta && typeof root.meta === 'object' && !Array.isArray(root.meta)
        ? (root.meta as Record<string, unknown>)
        : root;

  if (!source) {
    return { page: fallbackPage };
  }

  const page =
    toPositiveInt(source.page ?? source.currentPage ?? source.current_page) ?? fallbackPage;
  const totalPages = toPositiveInt(
    source.totalPages ?? source.total_pages ?? source.pageCount ?? source.page_count,
  );
  const total = toNonNegativeInt(
    source.total ?? source.totalCount ?? source.total_count ?? source.totalItems ?? source.total_items,
  );
  const limit = toPositiveInt(
    source.limit ?? source.pageSize ?? source.page_size ?? source.perPage ?? source.per_page,
  );
  const rawHasMore =
    source.hasMore ??
    source.has_more ??
    source.hasNext ??
    source.has_next ??
    source.hasNextPage ??
    source.has_next_page;
  const hasMore = typeof rawHasMore === 'boolean' ? rawHasMore : undefined;
  const nextPage = toPositiveInt(source.nextPage ?? source.next_page);
  const rawCursor = source.nextCursor ?? source.next_cursor;
  const nextCursor =
    typeof rawCursor === 'string' && rawCursor.trim() ? rawCursor.trim() : undefined;

  return { page, totalPages, total, limit, hasMore, nextPage, nextCursor };
}

function buildNextProjectsPagePath(
  meta: ParsedPaginationMeta,
  lastBatchLength: number,
  seenCursors: Set<string>,
): string | null {
  if (meta.nextCursor && !seenCursors.has(meta.nextCursor)) {
    seenCursors.add(meta.nextCursor);
    return `${ADMIN_PROJECTS_ENDPOINT}?cursor=${encodeURIComponent(meta.nextCursor)}`;
  }

  const limitParam = meta.limit ? `&limit=${encodeURIComponent(String(meta.limit))}` : '';

  if (meta.nextPage && meta.nextPage > meta.page) {
    return `${ADMIN_PROJECTS_ENDPOINT}?page=${encodeURIComponent(String(meta.nextPage))}${limitParam}`;
  }

  if (meta.totalPages && meta.page < meta.totalPages) {
    return `${ADMIN_PROJECTS_ENDPOINT}?page=${encodeURIComponent(String(meta.page + 1))}${limitParam}`;
  }

  if (
    meta.total !== undefined &&
    meta.limit &&
    lastBatchLength > 0 &&
    meta.page * meta.limit < meta.total
  ) {
    return `${ADMIN_PROJECTS_ENDPOINT}?page=${encodeURIComponent(String(meta.page + 1))}${limitParam}`;
  }

  if (meta.hasMore === true && lastBatchLength > 0) {
    return `${ADMIN_PROJECTS_ENDPOINT}?page=${encodeURIComponent(String(meta.page + 1))}${limitParam}`;
  }

  return null;
}

export function buildProjectsByStagePath(stageCode: string): string {
  const cleaned = stageCode.trim();
  if (!cleaned) {
    throw new Error('Stage code is required to fetch projects by stage.');
  }
  return `${PROJECTS_BY_STAGE_ENDPOINT}/${encodeURIComponent(cleaned)}`;
}

export function normalizeProjectsByStageResponse(payload: unknown): StageProjectItem[] {
  const record =
    payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : null;
  const rawList = Array.isArray(payload)
    ? payload
    : Array.isArray(record?.projects)
      ? record.projects
      : [];

  return rawList
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === 'object'),
    )
    .map((entry, idx) => {
      const id = String(entry.id ?? `stage-proj-${idx + 1}`);
      const projectName = String(entry.project_name ?? '').trim();
      const description = String(entry.description ?? '').trim();
      const rawStageId = entry.current_stage_id;
      const currentStageId: string | number | null =
        typeof rawStageId === 'number' || typeof rawStageId === 'string' ? rawStageId : null;
      const stageCode = String(entry.stage_code ?? '').trim();
      const stageName = String(entry.stage_name ?? '').trim();
      const rawCreatedBy = entry.created_by;
      const createdBy: string | number | null =
        typeof rawCreatedBy === 'number' || typeof rawCreatedBy === 'string' ? rawCreatedBy : null;
      const createdAt =
        typeof entry.created_at === 'string' && entry.created_at.trim()
          ? entry.created_at.trim()
          : null;
      const rawMemberCount = Number(entry.member_count ?? 0);
      const memberCount =
        Number.isFinite(rawMemberCount) && rawMemberCount >= 0 ? Math.trunc(rawMemberCount) : 0;
      const rawCaptainName = entry.captain_name;
      const captainName =
        typeof rawCaptainName === 'string' && rawCaptainName.trim()
          ? rawCaptainName.trim()
          : null;
      const rawCaptainEmail = entry.captain_email;
      const captainEmail =
        typeof rawCaptainEmail === 'string' && rawCaptainEmail.trim()
          ? rawCaptainEmail.trim()
          : null;

      return {
        id,
        projectName,
        description,
        currentStageId,
        stageCode,
        stageName,
        createdBy,
        createdAt,
        memberCount,
        captainName,
        captainEmail,
      };
    });
}

export async function fetchProjectsByStage(
  stageCode: string,
  options?: { signal?: AbortSignal },
): Promise<StageProjectItem[]> {
  const endpointPath = buildProjectsByStagePath(stageCode);
  try {
    const payload = await apiRequest<unknown>(endpointPath, {
      method: 'GET',
      signal: options?.signal,
    });
    return normalizeProjectsByStageResponse(payload);
  } catch (err) {
    if (isAbortError(err)) throw err;
    throw toAdminProjectsApiError(err, endpointPath);
  }
}

export async function fetchAdminProjects(options?: {
  signal?: AbortSignal;
  knownStages?: readonly AdminWorkflowStage[];
}): Promise<Project[]> {
  const merged: Project[] = [];
  const seenIds = new Set<string>();
  const seenCursors = new Set<string>();
  let nextPath: string | null = ADMIN_PROJECTS_ENDPOINT;
  let pageNumber = 1;

  try {
    while (nextPath && pageNumber <= MAX_ADMIN_PROJECT_PAGES) {
      const payload = await apiRequest<unknown>(nextPath, {
        method: 'GET',
        signal: options?.signal,
      });
      const batch = normalizeAdminProjectsResponse(payload, options?.knownStages);
      let addedCount = 0;

      for (const project of batch) {
        if (!seenIds.has(project.id)) {
          seenIds.add(project.id);
          merged.push(project);
          addedCount += 1;
        }
      }

      if (pageNumber > 1 && addedCount === 0) {
        break;
      }

      const meta = extractProjectsPaginationMeta(payload, pageNumber);
      nextPath = buildNextProjectsPagePath(meta, batch.length, seenCursors);
      pageNumber += 1;
    }

    return merged;
  } catch (err) {
    if (isAbortError(err)) throw err;
    throw toAdminProjectsApiError(err, nextPath ?? ADMIN_PROJECTS_ENDPOINT);
  }
}

export function formatCreateStageOptionLabel(
  stage: AdminWorkflowStage,
  index: number,
): string {
  const { label: ownerLabel } =
    stage.defaultOwnerLabel
      ? { label: stage.defaultOwnerLabel }
      : normalizeAdminStageOwnerTeam(stage.defaultOwnerTeam);
  return `${index + 1}. ${stage.name} (${stage.slaWorkingDays}d SLA · ${ownerLabel})`;
}

export function formatCaptainOptionLabel(option: ProjectCaptainOption): string {
  return `${option.name} · ${option.teamLabel} (${option.activeProjectCount} active)`;
}

export { isAbortError };
