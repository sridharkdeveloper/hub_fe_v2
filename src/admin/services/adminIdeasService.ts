import {
  ApiClientError,
  apiRequest,
  getApiBaseUrl,
  isAbortError,
} from '../../user/api/apiClient';
import { getInMemoryAccessToken, refreshSession } from '../../user/api/authApi';
import type { AttachmentFile } from '../../user/services/attachmentService';
import type {
  ChangeRequestMessageType,
  ChangeRequestStatus,
  FunctionalTeamId,
  IdeaChangeRequestHistory,
  IdeaChangeRequestMessage,
  IdeaChangeRequestRound,
  IdeaItem,
  IdeaStatus,
} from '../types';

export const ADMIN_ALL_IDEAS_ENDPOINT = '/api/auth/admin/ideas';
const MAX_ADMIN_IDEAS_PAGES = 100;

export interface IdeaStageCounts {
  all: number;
  Submitted: number;
  'Changes Requested': number;
  Rejected: number;
  Approved: number;
}

const VALID_TEAMS: readonly FunctionalTeamId[] = [
  'Spark Me',
  'Bug Me',
  'Ping Me',
  'Test Me',
  'Mute Me',
];

function formatTeamIfPresent(raw: unknown): FunctionalTeamId | undefined {
  if (raw === null || raw === undefined) return undefined;
  const trimmed = String(raw).trim();
  if (!trimmed) return undefined;
  const upper = trimmed.toUpperCase().replace(/[\s-]+/g, '_');
  if (upper === 'SPARK_ME' || upper === 'SPARKME') return 'Spark Me';
  if (upper === 'BUG_ME' || upper === 'BUGME') return 'Bug Me';
  if (upper === 'PING_ME' || upper === 'PINGME') return 'Ping Me';
  if (upper === 'TEST_ME' || upper === 'TESTME') return 'Test Me';
  if (upper === 'MUTE_ME' || upper === 'MUTEME') return 'Mute Me';
  return VALID_TEAMS.find((t) => t.toLowerCase() === trimmed.toLowerCase());
}

/**
 * Maps the backend `stage` string from GET /api/auth/admin/ideas into the Admin Idea Approvals status tabs.
 */
export function mapStageToIdeaStatus(rawStage: unknown): IdeaStatus {
  const key = String(rawStage ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  switch (key) {
    case 'CHANGES_REQUESTED':
      return 'Changes Requested';
    case 'REJECTED':
      return 'Rejected';
    case 'APPROVED':
    case 'APPROVED_BY_ADMIN':
    case 'ON_PROGRESS':
    case 'IN_PROGRESS':
    case 'LAUNCHED':
      return 'Approved';
    case 'SUBMITTED':
    case 'PENDING_APPROVAL':
    default:
      return 'Submitted';
  }
}

function toNonNegativeInt(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.trunc(num);
}

function formatIsoDateOnly(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return trimmed.length >= 10 ? trimmed.slice(0, 10) : trimmed;
}

function normalizeCollaborators(
  raw: unknown,
): Array<{ id: string | number; name: string }> {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === 'object' && !Array.isArray(entry)),
    )
    .map((entry, idx) => {
      const rawId = entry.id ?? entry.userId ?? entry.user_id ?? `collab-${idx}`;
      const id: string | number =
        typeof rawId === 'number' || typeof rawId === 'string' ? rawId : String(rawId);
      const name = String(entry.name ?? entry.userName ?? entry.user_name ?? 'Unknown').trim();
      return { id, name: name || 'Unknown' };
    });
}

export function normalizeAdminIdeasResponse(payload: unknown): {
  ideas: IdeaItem[];
  nextCursor: string | number | null;
} {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    if (!Array.isArray(payload)) {
      throw new Error('Invalid ideas response format.');
    }
  }

  const root =
    payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : null;

  if (root?.success === false) {
    const errObj =
      root.error && typeof root.error === 'object' && !Array.isArray(root.error)
        ? (root.error as Record<string, unknown>)
        : null;
    const serverMessage =
      typeof errObj?.message === 'string' && errObj.message.trim()
        ? errObj.message.trim()
        : typeof root.message === 'string' && root.message.trim()
          ? root.message.trim()
          : 'Ideas request was unsuccessful.';
    throw new Error(serverMessage);
  }

  const rawList = Array.isArray(payload)
    ? payload
    : Array.isArray(root?.data)
      ? root.data
      : Array.isArray(root?.ideas)
        ? root.ideas
        : Array.isArray(root?.items)
          ? root.items
          : null;

  if (!rawList) {
    throw new Error('Invalid ideas response: missing "data" array.');
  }

  const ideas: IdeaItem[] = rawList
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === 'object' && !Array.isArray(entry)),
    )
    .map((entry, idx) => {
      const id = String(entry.id ?? entry.ideaId ?? entry.idea_id ?? `idea-${idx + 1}`);
      const title = String(entry.title ?? '').trim();
      const summary = String(entry.excerpt ?? entry.summary ?? entry.description ?? '').trim();
      const rawStage = String(entry.stage ?? entry.status ?? '').trim().toUpperCase();
      const status = mapStageToIdeaStatus(rawStage);

      const authorObj =
        entry.author && typeof entry.author === 'object' && !Array.isArray(entry.author)
          ? (entry.author as Record<string, unknown>)
          : null;
      const proposerName = String(
        authorObj?.name ?? entry.authorName ?? entry.proposerName ?? 'Unknown',
      ).trim() || 'Unknown';
      const proposerEmail =
        [
          authorObj?.email,
          entry.authorEmail,
          entry.author_email,
          entry.proposerEmail,
          entry.proposer_email,
          entry.userEmail,
          entry.user_email,
          entry.email,
        ].find((v): v is string => typeof v === 'string' && v.trim().length > 0)?.trim() ?? '';
      const authorTeam = formatTeamIfPresent(
        authorObj?.team ??
          authorObj?.functionalTeam ??
          entry.team ??
          entry.proposerTeam,
      );
      const domain = String(entry.domain ?? entry.category ?? '').trim();
      const likeCount = toNonNegativeInt(entry.likeCount ?? entry.like_count ?? 0);
      const likedByMe = Boolean(entry.likedByMe ?? entry.liked_by_me);
      const commentCount = toNonNegativeInt(entry.commentCount ?? entry.comment_count ?? 0);
      const fileCount = toNonNegativeInt(entry.fileCount ?? entry.file_count ?? 0);
      const collaborators = normalizeCollaborators(entry.collaborators);
      const collaboratorCount = toNonNegativeInt(
        entry.collaboratorCount ?? entry.collaborator_count ?? collaborators.length,
      );

      const reviewReasonRaw = entry.reviewReason ?? entry.review_reason ?? entry.reason;
      const reviewedByRaw = entry.reviewedBy ?? entry.reviewed_by;
      const reviewedAtRaw = entry.reviewedAt ?? entry.reviewed_at;
      const assignedCaptainNameRaw =
        entry.assignedCaptainName ?? entry.assigned_captain_name ?? entry.captainName;
      const assignedCaptainEmailRaw =
        entry.assignedCaptainEmail ??
        entry.assigned_captain_email ??
        entry.captainEmail ??
        entry.captain_email;
      const promotedProjectIdRaw = entry.promotedProjectId ?? entry.promoted_project_id ?? entry.projectId;

      return {
        id,
        title,
        summary,
        domain,
        proposerName,
        proposerDepartment: String(entry.proposerDepartment ?? '').trim(),
        proposerEmail,
        proposerTeam: authorTeam ?? 'Spark Me',
        authorTeam,
        status,
        rawStage,
        reviewReason:
          typeof reviewReasonRaw === 'string' && reviewReasonRaw.trim()
            ? reviewReasonRaw.trim()
            : undefined,
        reviewedBy:
          typeof reviewedByRaw === 'string' && reviewedByRaw.trim()
            ? reviewedByRaw.trim()
            : undefined,
        reviewedAt:
          typeof reviewedAtRaw === 'string' && reviewedAtRaw.trim()
            ? reviewedAtRaw.trim()
            : undefined,
        assignedCaptainName:
          typeof assignedCaptainNameRaw === 'string' && assignedCaptainNameRaw.trim()
            ? assignedCaptainNameRaw.trim()
            : undefined,
        assignedCaptainEmail:
          typeof assignedCaptainEmailRaw === 'string' && assignedCaptainEmailRaw.trim()
            ? assignedCaptainEmailRaw.trim()
            : undefined,
        promotedProjectId:
          promotedProjectIdRaw !== undefined &&
          promotedProjectIdRaw !== null &&
          String(promotedProjectIdRaw).trim() !== ''
            ? String(promotedProjectIdRaw).trim()
            : undefined,
        votes: likeCount,
        likedBy: [],
        likeCount,
        likedByMe,
        commentCount,
        fileCount,
        collaborationOpen: Boolean(entry.collaborationOpen ?? entry.collaboration_open),
        collaboratorCount,
        collaborators,
        isCollaborator: Boolean(entry.isCollaborator ?? entry.is_collaborator),
        isMine: Boolean(entry.isMine ?? entry.is_mine),
        createdAt: formatIsoDateOnly(entry.createdAt ?? entry.created_at),
        isArchived: Boolean(entry.isArchived ?? entry.is_archived),
      };
    });

  const rawCursor = root?.nextCursor ?? root?.next_cursor ?? null;
  const nextCursor =
    (typeof rawCursor === 'string' && rawCursor.trim() !== '') ||
    (typeof rawCursor === 'number' && Number.isFinite(rawCursor))
      ? rawCursor
      : null;

  return { ideas, nextCursor };
}

/**
 * Computes All / Submitted / Changes Requested / Rejected / Approved counts directly
 * from each non-archived idea's stage-mapped status.
 */
export function getIdeaStageCounts(ideas: readonly IdeaItem[]): IdeaStageCounts {
  const counts: IdeaStageCounts = {
    all: 0,
    Submitted: 0,
    'Changes Requested': 0,
    Rejected: 0,
    Approved: 0,
  };
  for (const idea of ideas) {
    if (idea.isArchived) continue;
    counts.all += 1;
    counts[idea.status] += 1;
  }
  return counts;
}

export async function fetchAdminIdeas(options?: {
  signal?: AbortSignal;
  limit?: number;
}): Promise<IdeaItem[]> {
  const merged: IdeaItem[] = [];
  const seenIds = new Set<string>();
  const seenCursors = new Set<string>();
  const clampedLimit =
    typeof options?.limit === 'number' && Number.isFinite(options.limit)
      ? Math.min(100, Math.max(1, Math.trunc(options.limit)))
      : null;

  const buildPagePath = (cursor?: string): string => {
    const params = new URLSearchParams();
    if (cursor !== undefined) {
      params.set('cursor', cursor);
    }
    if (clampedLimit !== null) {
      params.set('limit', String(clampedLimit));
    }
    const qs = params.toString();
    return qs ? `${ADMIN_ALL_IDEAS_ENDPOINT}?${qs}` : ADMIN_ALL_IDEAS_ENDPOINT;
  };

  let nextPath: string | null = buildPagePath();
  let pageNumber = 1;

  try {
    while (nextPath && pageNumber <= MAX_ADMIN_IDEAS_PAGES) {
      const payload = await apiRequest<unknown>(nextPath, {
        method: 'GET',
        signal: options?.signal,
      });
      const { ideas: batch, nextCursor } = normalizeAdminIdeasResponse(payload);
      let addedCount = 0;

      for (const idea of batch) {
        if (!seenIds.has(idea.id)) {
          seenIds.add(idea.id);
          merged.push(idea);
          addedCount += 1;
        }
      }

      if (pageNumber > 1 && addedCount === 0) {
        break;
      }

      if (nextCursor !== null) {
        const cursorKey = String(nextCursor);
        if (seenCursors.has(cursorKey)) {
          break;
        }
        seenCursors.add(cursorKey);
        nextPath = buildPagePath(cursorKey);
      } else {
        nextPath = null;
      }
      pageNumber += 1;
    }

    return merged;
  } catch (err) {
    if (isAbortError(err)) throw err;
    if (err instanceof ApiClientError) {
      throw new Error(err.message || 'Unable to load ideas.');
    }
    throw err instanceof Error ? err : new Error('Unable to load ideas.');
  }
}

export const ADMIN_IDEA_DETAIL_ENDPOINT = '/api/auth/idea';

function normalizeDetailAttachments(
  raw: unknown,
): NonNullable<IdeaItem['attachments']> {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === 'object' && !Array.isArray(entry)),
    )
    .map((entry, idx) => {
      const id = String(entry.id ?? `att-${idx + 1}`);
      const name = String(entry.name ?? entry.fileName ?? entry.filename ?? 'Attachment').trim() || 'Attachment';
      const type = String(entry.type ?? entry.mimeType ?? entry.mime_type ?? 'application/octet-stream').trim();
      const sizeBytes = toNonNegativeInt(entry.sizeBytes ?? entry.size_bytes ?? entry.size ?? 0);
      const rawUrl = entry.url ?? entry.downloadUrl ?? entry.download_url ?? entry.fileUrl ?? entry.file_url;
      const url = typeof rawUrl === 'string' && rawUrl.trim() ? rawUrl.trim() : undefined;
      const uploadedAtRaw = entry.uploadedAt ?? entry.uploaded_at ?? entry.createdAt ?? entry.created_at;
      const uploadedAt = formatIsoDateOnly(uploadedAtRaw) || undefined;
      return { id, name, type, sizeBytes, url, uploadedAt };
    });
}

function normalizeDetailComments(
  raw: unknown,
): NonNullable<IdeaItem['comments']> {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === 'object' && !Array.isArray(entry)),
    )
    .map((entry, idx) => {
      const authorObj =
        entry.author && typeof entry.author === 'object' && !Array.isArray(entry.author)
          ? (entry.author as Record<string, unknown>)
          : null;
      const id = String(entry.id ?? entry.commentId ?? entry.comment_id ?? `cmt-${idx + 1}`);
      const authorName =
        String(
          authorObj?.name ??
            authorObj?.userName ??
            authorObj?.user_name ??
            entry.authorName ??
            entry.author_name ??
            'Unknown',
        ).trim() || 'Unknown';
      const rawEmail = authorObj?.email ?? entry.authorEmail ?? entry.author_email;
      const authorEmail =
        typeof rawEmail === 'string' && rawEmail.trim() ? rawEmail.trim() : undefined;
      const body = String(entry.body ?? entry.comment ?? entry.content ?? entry.text ?? '').trim();
      const createdAt = formatIsoDateOnly(entry.createdAt ?? entry.created_at);
      return { id, authorName, authorEmail, body, createdAt };
    })
    .filter((c) => Boolean(c.body));
}

function normalizeStatusHistory(
  raw: unknown,
): NonNullable<IdeaItem['statusHistory']> {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === 'object' && !Array.isArray(entry)),
    )
    .map((entry, idx) => {
      const id = String(entry.id ?? `hist-${idx + 1}`);
      const status = mapStageToIdeaStatus(entry.status ?? entry.stage ?? entry.toStage);
      const actorName =
        String(
          entry.actorName ?? entry.actor_name ?? entry.changedBy ?? entry.changed_by ?? 'System',
        ).trim() || 'System';
      const timestamp = formatIsoDateOnly(entry.timestamp ?? entry.createdAt ?? entry.created_at);
      const noteRaw = entry.note ?? entry.reason ?? entry.comment;
      const note = typeof noteRaw === 'string' && noteRaw.trim() ? noteRaw.trim() : undefined;
      return { id, status, actorName, timestamp, note };
    });
}

export function normalizeAdminIdeaDetailResponse(
  payload: unknown,
): Partial<IdeaItem> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Invalid idea detail response format.');
  }
  const root = payload as Record<string, unknown>;
  const rec =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root.idea && typeof root.idea === 'object' && !Array.isArray(root.idea)
        ? (root.idea as Record<string, unknown>)
        : root;

  const authorObj =
    rec.author && typeof rec.author === 'object' && !Array.isArray(rec.author)
      ? (rec.author as Record<string, unknown>)
      : null;

  const fullDescriptionRaw =
    rec.description ?? rec.fullDescription ?? rec.full_description ?? rec.summary;
  const problemRaw = rec.problem ?? rec.problemStatement ?? rec.problem_statement;
  const solutionRaw = rec.proposedSolution ?? rec.proposed_solution ?? rec.solution;
  const benefitRaw = rec.benefit ?? rec.expectedBenefit ?? rec.expected_benefit ?? rec.expectedBenefits;
  const domainRaw = rec.domain ?? rec.category;
  const deptRaw = authorObj?.department ?? rec.department ?? rec.proposerDepartment;
  const emailRaw = [
    authorObj?.email,
    rec.authorEmail,
    rec.author_email,
    rec.proposerEmail,
    rec.proposer_email,
    rec.userEmail,
    rec.user_email,
    rec.email,
  ].find((v): v is string => typeof v === 'string' && v.trim().length > 0);
  const team = formatTeamIfPresent(
    authorObj?.team ?? authorObj?.functionalTeam ?? rec.team ?? rec.proposerTeam,
  );
  const tags = Array.isArray(rec.tags)
    ? rec.tags.map((t) => String(t ?? '').trim()).filter(Boolean)
    : undefined;
  const reviewReasonRaw =
    rec.decisionReason ?? rec.adminReason ?? rec.admin_reason ?? rec.reviewReason ?? rec.review_reason;
  const reviewedByRaw = rec.reviewedBy ?? rec.reviewed_by;
  const reviewedAtRaw = rec.reviewedAt ?? rec.reviewed_at;
  const rawHistory = rec.statusHistory ?? rec.status_history ?? rec.history;
  const rawLikeCount = rec.likeCount ?? rec.likesCount ?? rec.like_count ?? rec.likes_count;
  const rawLikedByMe = rec.likedByMe ?? rec.liked_by_me ?? rec.liked;

  return {
    ...(typeof fullDescriptionRaw === 'string' && fullDescriptionRaw.trim()
      ? { fullDescription: fullDescriptionRaw.trim() }
      : {}),
    ...(typeof problemRaw === 'string' && problemRaw.trim()
      ? { problemStatement: problemRaw.trim() }
      : {}),
    ...(typeof solutionRaw === 'string' && solutionRaw.trim()
      ? { proposedSolution: solutionRaw.trim() }
      : {}),
    ...(typeof benefitRaw === 'string' && benefitRaw.trim()
      ? { expectedBenefits: benefitRaw.trim() }
      : {}),
    ...(typeof domainRaw === 'string' && domainRaw.trim()
      ? { domain: domainRaw.trim() }
      : {}),
    ...(typeof deptRaw === 'string' && deptRaw.trim()
      ? { proposerDepartment: deptRaw.trim() }
      : {}),
    ...(typeof emailRaw === 'string' && emailRaw.trim()
      ? { proposerEmail: emailRaw.trim() }
      : {}),
    ...(team ? { authorTeam: team, proposerTeam: team } : {}),
    ...(tags ? { tags } : {}),
    ...(Array.isArray(rec.attachments)
      ? { attachments: normalizeDetailAttachments(rec.attachments) }
      : {}),
    ...(Array.isArray(rec.comments)
      ? { comments: normalizeDetailComments(rec.comments) }
      : {}),
    ...(Array.isArray(rawHistory)
      ? { statusHistory: normalizeStatusHistory(rawHistory) }
      : {}),
    ...(typeof reviewReasonRaw === 'string' && reviewReasonRaw.trim()
      ? { reviewReason: reviewReasonRaw.trim() }
      : {}),
    ...(typeof reviewedByRaw === 'string' && reviewedByRaw.trim()
      ? { reviewedBy: reviewedByRaw.trim() }
      : {}),
    ...(typeof reviewedAtRaw === 'string' && reviewedAtRaw.trim()
      ? { reviewedAt: formatIsoDateOnly(reviewedAtRaw) }
      : {}),
    ...(rawLikeCount !== undefined ? { likeCount: toNonNegativeInt(rawLikeCount) } : {}),
    ...(typeof rawLikedByMe === 'boolean' ? { likedByMe: rawLikedByMe } : {}),
  };
}

export async function fetchAdminIdeaDetail(
  ideaId: string,
  options?: { signal?: AbortSignal },
): Promise<Partial<IdeaItem>> {
  const endpoint = `${ADMIN_IDEA_DETAIL_ENDPOINT}/${encodeURIComponent(ideaId)}`;
  try {
    const payload = await apiRequest<unknown>(endpoint, {
      method: 'GET',
      signal: options?.signal,
    });
    const detail = normalizeAdminIdeaDetailResponse(payload);
    if (!detail.comments) {
      try {
        const fetched = await fetchAdminIdeaComments(ideaId, { signal: options?.signal });
        detail.comments = fetched.comments;
      } catch (commentErr) {
        if (isAbortError(commentErr)) throw commentErr;
      }
    }
    return detail;
  } catch (err) {
    if (isAbortError(err)) throw err;
    if (err instanceof ApiClientError) {
      throw new Error(err.message || 'Unable to load idea details.');
    }
    throw err instanceof Error ? err : new Error('Unable to load idea details.');
  }
}

/**
 * Fetches full idea details specifically for the Admin Idea Approvals screen (/admin/idea-approvals)
 * via GET /api/auth/admin/ideas/:ideaId. Does not call the comments endpoint fallback because
 * attachments and comments are loaded separately by the modal.
 */
export async function fetchAdminIdeaApprovalDetail(
  ideaId: string,
  options?: { signal?: AbortSignal },
): Promise<Partial<IdeaItem>> {
  const endpoint = `${ADMIN_IDEAS_BASE_ENDPOINT}/${encodeURIComponent(ideaId)}`;
  try {
    const payload = await apiRequest<unknown>(endpoint, {
      method: 'GET',
      signal: options?.signal,
    });
    if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
      const root = payload as Record<string, unknown>;
      if (root.success === false) {
        const errObj =
          root.error && typeof root.error === 'object' && !Array.isArray(root.error)
            ? (root.error as Record<string, unknown>)
            : null;
        const serverMessage =
          typeof errObj?.message === 'string' && errObj.message.trim()
            ? errObj.message.trim()
            : typeof root.message === 'string' && root.message.trim()
              ? root.message.trim()
              : 'Unable to load idea details.';
        throw new Error(serverMessage);
      }
    }
    return normalizeAdminIdeaDetailResponse(payload);
  } catch (err) {
    if (isAbortError(err)) throw err;
    if (err instanceof ApiClientError) {
      throw new Error(err.message || 'Unable to load idea details.');
    }
    throw err instanceof Error ? err : new Error('Unable to load idea details.');
  }
}

/**
 * Fetches idea attachments specifically for the Admin Idea Approvals modal (/admin/idea-approvals)
 * via GET /api/auth/admin/ideas/:ideaId/attachments. Leaves the shared listFiles helper untouched.
 */
export async function fetchAdminIdeaAttachments(
  ideaId: string,
  options?: { signal?: AbortSignal },
): Promise<AttachmentFile[]> {
  const endpoint = `${ADMIN_IDEAS_BASE_ENDPOINT}/${encodeURIComponent(ideaId)}/attachments`;
  try {
    const payload = await apiRequest<unknown>(endpoint, {
      method: 'GET',
      signal: options?.signal,
    });
    if (Array.isArray(payload)) {
      return payload as AttachmentFile[];
    }
    if (payload && typeof payload === 'object') {
      const root = payload as Record<string, unknown>;
      if (root.success === false) {
        const errObj =
          root.error && typeof root.error === 'object' && !Array.isArray(root.error)
            ? (root.error as Record<string, unknown>)
            : null;
        const serverMessage =
          typeof errObj?.message === 'string' && errObj.message.trim()
            ? errObj.message.trim()
            : typeof root.message === 'string' && root.message.trim()
              ? root.message.trim()
              : 'Unable to load attachments.';
        throw new Error(serverMessage);
      }
      return Array.isArray(root.data) ? (root.data as AttachmentFile[]) : [];
    }
    return [];
  } catch (err) {
    if (isAbortError(err)) throw err;
    if (err instanceof ApiClientError) {
      throw new Error(err.message || 'Unable to load attachments.');
    }
    throw err instanceof Error ? err : new Error('Unable to load attachments.');
  }
}

/**
 * Fetches an attachment binary blob specifically for the Admin Idea Approvals modal
 * (/admin/idea-approvals) via GET /api/auth/admin/ideas/:ideaId/attachments/:fileId/download.
 * Leaves the shared attachmentService helpers untouched.
 */
export async function fetchAdminIdeaAttachmentBlob(
  ideaId: string,
  fileId: number | string,
  signal?: AbortSignal,
): Promise<Blob> {
  const url = `${getApiBaseUrl()}${ADMIN_IDEAS_BASE_ENDPOINT}/${encodeURIComponent(ideaId)}/attachments/${encodeURIComponent(String(fileId))}/download`;
  const request = () => {
    const token = getInMemoryAccessToken();
    return fetch(url, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      credentials: 'include',
      signal,
    });
  };

  let res = await request();
  if (res.status === 401) {
    await refreshSession();
    res = await request();
  }
  if (!res.ok) {
    throw new Error('Unable to load the file.');
  }

  return res.blob();
}

export async function downloadAdminIdeaAttachment(
  ideaId: string,
  file: AttachmentFile,
): Promise<void> {
  const blob = await fetchAdminIdeaAttachmentBlob(ideaId, file.id);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface ToggleAdminIdeaLikeResult {
  ideaId: string;
  liked: boolean;
  likeCount: number | null;
}

function toBooleanIfPresent(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === 'true') return true;
  if (value === 0 || value === 'false') return false;
  return null;
}

function toNonNegativeIntIfPresent(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.trunc(num);
}

export function normalizeToggleIdeaLikeResponse(
  payload: unknown,
  fallbackIdeaId: string,
): ToggleAdminIdeaLikeResult {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Invalid like response format.');
  }
  const root = payload as Record<string, unknown>;
  if (root.success === false) {
    throw new Error(
      typeof root.message === 'string' && root.message.trim()
        ? root.message.trim()
        : 'Unable to update like.',
    );
  }
  const rec =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root;

  const liked = toBooleanIfPresent(
    rec.liked ?? rec.likedByMe ?? rec.liked_by_me ?? rec.isLiked ?? rec.is_liked,
  );
  if (liked === null) {
    throw new Error('Invalid like response: missing liked status.');
  }

  const likeCount = toNonNegativeIntIfPresent(
    rec.likeCount ?? rec.likesCount ?? rec.like_count ?? rec.likes_count,
  );
  const rawIdeaId = rec.ideaId ?? rec.idea_id ?? rec.id;
  const ideaId =
    rawIdeaId !== undefined && rawIdeaId !== null && String(rawIdeaId).trim()
      ? String(rawIdeaId).trim()
      : fallbackIdeaId;

  return { ideaId, liked, likeCount };
}

export async function toggleAdminIdeaLike(
  ideaId: string,
  options?: { signal?: AbortSignal },
): Promise<ToggleAdminIdeaLikeResult> {
  const endpoint = `${ADMIN_IDEAS_BASE_ENDPOINT}/${encodeURIComponent(ideaId)}/like`;
  try {
    const payload = await apiRequest<unknown>(endpoint, {
      method: 'POST',
      signal: options?.signal,
    });
    return normalizeToggleIdeaLikeResponse(payload, ideaId);
  } catch (err) {
    if (isAbortError(err)) throw err;
    if (err instanceof ApiClientError) {
      throw new Error(err.message || 'Unable to update like.');
    }
    throw err instanceof Error ? err : new Error('Unable to update like.');
  }
}

export interface PostAdminIdeaCommentResult {
  comment: NonNullable<IdeaItem['comments']>[number];
  commentCount: number | null;
}

export async function fetchAdminIdeaComments(
  ideaId: string,
  options?: { signal?: AbortSignal },
): Promise<{
  comments: NonNullable<IdeaItem['comments']>;
  commentCount: number | null;
}> {
  const endpoint = `${ADMIN_IDEA_DETAIL_ENDPOINT}/${encodeURIComponent(ideaId)}/comments?limit=100`;
  try {
    const payload = await apiRequest<unknown>(endpoint, {
      method: 'GET',
      signal: options?.signal,
    });
    const rec =
      payload && typeof payload === 'object' && !Array.isArray(payload)
        ? (payload as Record<string, unknown>)
        : null;
    const rawComments = Array.isArray(payload)
      ? payload
      : Array.isArray(rec?.data)
        ? rec.data
        : Array.isArray(rec?.comments)
          ? rec.comments
          : Array.isArray(rec?.items)
            ? rec.items
            : [];
    // API returns newest first; show oldest first in thread order.
    const comments = normalizeDetailComments(rawComments).reverse();
    const commentCount = toNonNegativeIntIfPresent(
      rec?.commentCount ?? rec?.commentsCount ?? rec?.comment_count ?? rec?.total,
    );
    return { comments, commentCount };
  } catch (err) {
    if (isAbortError(err)) throw err;
    if (err instanceof ApiClientError) {
      throw new Error(err.message || 'Unable to load comments.');
    }
    throw err instanceof Error ? err : new Error('Unable to load comments.');
  }
}

export function normalizePostIdeaCommentResponse(
  payload: unknown,
  fallback: { body: string; authorName: string; authorEmail?: string },
): PostAdminIdeaCommentResult {
  const root =
    payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : {};
  if (root.success === false) {
    throw new Error(
      typeof root.message === 'string' && root.message.trim()
        ? root.message.trim()
        : 'Unable to post comment.',
    );
  }
  const rec =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root.comment && typeof root.comment === 'object' && !Array.isArray(root.comment)
        ? (root.comment as Record<string, unknown>)
        : root;

  const authorObj =
    rec.author && typeof rec.author === 'object' && !Array.isArray(rec.author)
      ? (rec.author as Record<string, unknown>)
      : null;

  const rawId = rec.id ?? rec.commentId ?? rec.comment_id;
  const id =
    rawId !== undefined && rawId !== null && String(rawId).trim()
      ? String(rawId).trim()
      : `cmt-${Date.now()}`;

  const rawAuthorName =
    authorObj?.name ??
    authorObj?.userName ??
    authorObj?.user_name ??
    rec.authorName ??
    rec.author_name;
  const authorName =
    typeof rawAuthorName === 'string' && rawAuthorName.trim()
      ? rawAuthorName.trim()
      : fallback.authorName || 'Admin';

  const rawEmail = authorObj?.email ?? rec.authorEmail ?? rec.author_email;
  const authorEmail =
    typeof rawEmail === 'string' && rawEmail.trim()
      ? rawEmail.trim()
      : fallback.authorEmail || undefined;

  const rawBody = rec.body ?? rec.comment ?? rec.content ?? rec.text;
  const body =
    typeof rawBody === 'string' && rawBody.trim() ? rawBody.trim() : fallback.body;

  const createdAt =
    formatIsoDateOnly(rec.createdAt ?? rec.created_at) ||
    new Date().toISOString().slice(0, 10);

  const commentCount = toNonNegativeIntIfPresent(
    root.commentCount ??
      root.commentsCount ??
      root.comment_count ??
      rec.commentCount ??
      rec.commentsCount ??
      rec.comment_count,
  );

  return {
    comment: { id, authorName, authorEmail, body, createdAt },
    commentCount,
  };
}

export async function postAdminIdeaComment(
  ideaId: string,
  body: string,
  fallbackAuthor: { authorName: string; authorEmail?: string },
  options?: { signal?: AbortSignal },
): Promise<PostAdminIdeaCommentResult> {
  const trimmed = body.trim();
  if (!trimmed) {
    throw new Error('Please enter a comment.');
  }
  const endpoint = `${ADMIN_IDEA_DETAIL_ENDPOINT}/${encodeURIComponent(ideaId)}/comments`;
  try {
    const payload = await apiRequest<unknown>(endpoint, {
      method: 'POST',
      body: { comment: trimmed },
      signal: options?.signal,
    });
    return normalizePostIdeaCommentResponse(payload, {
      body: trimmed,
      authorName: fallbackAuthor.authorName,
      authorEmail: fallbackAuthor.authorEmail,
    });
  } catch (err) {
    if (isAbortError(err)) throw err;
    if (err instanceof ApiClientError) {
      throw new Error(err.message || 'Unable to post comment.');
    }
    throw err instanceof Error ? err : new Error('Unable to post comment.');
  }
}

export const ADMIN_IDEAS_BASE_ENDPOINT = '/api/auth/admin/ideas';
export const IDEAS_HISTORY_BASE_ENDPOINT = '/api/auth/ideas';

export interface CreateIdeaChangeRequestResult {
  changeRequestId: string;
  ideaId: string;
  requestNumber: number;
  status: ChangeRequestStatus;
  message: IdeaChangeRequestMessage | null;
}

function normalizeChangeRequestStatus(raw: unknown): ChangeRequestStatus {
  const key = String(raw ?? '').trim().toUpperCase();
  if (key === 'RESOLVED') return 'RESOLVED';
  if (key === 'CLOSED') return 'CLOSED';
  return 'OPEN';
}

function normalizeChangeRequestMessageType(raw: unknown): ChangeRequestMessageType {
  const key = String(raw ?? '').trim().toUpperCase();
  return key === 'REQUEST' ? 'REQUEST' : 'MESSAGE';
}

function normalizeChangeRequestMessage(
  raw: unknown,
  fallbackId: string,
  options?: { defaultIsMine?: boolean; defaultSenderName?: string },
): IdeaChangeRequestMessage | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const entry = raw as Record<string, unknown>;
  const messageText = String(entry.message ?? entry.body ?? entry.text ?? '').trim();
  const rawId = entry.id ?? entry.messageId ?? entry.message_id;
  const id =
    rawId !== undefined && rawId !== null && String(rawId).trim()
      ? String(rawId).trim()
      : fallbackId;
  const rawSenderId = entry.senderUserId ?? entry.sender_user_id;
  const senderUserId =
    rawSenderId !== undefined && rawSenderId !== null && String(rawSenderId).trim()
      ? String(rawSenderId).trim()
      : undefined;
  const rawSenderName = entry.senderName ?? entry.sender_name;
  const senderName =
    typeof rawSenderName === 'string' && rawSenderName.trim()
      ? rawSenderName.trim()
      : options?.defaultSenderName || 'Unknown';
  const rawRole = entry.senderRole ?? entry.sender_role;
  const senderRole =
    typeof rawRole === 'string' && rawRole.trim() ? rawRole.trim() : undefined;
  const messageType = normalizeChangeRequestMessageType(
    entry.messageType ?? entry.message_type,
  );
  const createdAtRaw = entry.createdAt ?? entry.created_at;
  const createdAt = typeof createdAtRaw === 'string' ? createdAtRaw.trim() : '';
  const hasExplicitIsMine =
    typeof entry.isMine === 'boolean' || typeof entry.is_mine === 'boolean';
  const isMine = hasExplicitIsMine
    ? Boolean(entry.isMine ?? entry.is_mine)
    : Boolean(options?.defaultIsMine);

  return {
    id,
    senderUserId,
    senderName,
    senderRole,
    messageType,
    message: messageText,
    createdAt,
    isMine,
  };
}

function sortByTimestampAsc<T extends { createdAt: string; id: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aTime = a.createdAt ? Date.parse(a.createdAt) : NaN;
    const bTime = b.createdAt ? Date.parse(b.createdAt) : NaN;
    if (Number.isFinite(aTime) && Number.isFinite(bTime) && aTime !== bTime) {
      return aTime - bTime;
    }
    if (a.createdAt && b.createdAt && a.createdAt !== b.createdAt) {
      return a.createdAt.localeCompare(b.createdAt);
    }
    return a.id.localeCompare(b.id);
  });
}

export function normalizeIdeaHistoryResponse(
  payload: unknown,
  fallbackIdeaId: string,
): IdeaChangeRequestHistory {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Invalid history response format.');
  }
  const root = payload as Record<string, unknown>;
  if (root.success === false) {
    throw new Error(
      typeof root.message === 'string' && root.message.trim()
        ? root.message.trim()
        : 'Unable to load change-request history.',
    );
  }
  const data =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root;

  const rawIdeaId = data.ideaId ?? data.idea_id;
  const ideaId =
    rawIdeaId !== undefined && rawIdeaId !== null && String(rawIdeaId).trim()
      ? String(rawIdeaId).trim()
      : fallbackIdeaId;

  const rawRequests = Array.isArray(data.requests) ? data.requests : [];
  const requests: IdeaChangeRequestRound[] = rawRequests
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === 'object' && !Array.isArray(entry)),
    )
    .map((entry, idx) => {
      const rawId = entry.id ?? entry.changeRequestId ?? entry.change_request_id;
      const id =
        rawId !== undefined && rawId !== null && String(rawId).trim()
          ? String(rawId).trim()
          : `cr-${idx + 1}`;
      const rawNum = Number(entry.requestNumber ?? entry.request_number);
      const requestNumber =
        Number.isFinite(rawNum) && rawNum > 0 ? Math.trunc(rawNum) : idx + 1;
      const status = normalizeChangeRequestStatus(entry.status);
      const createdAtRaw = entry.createdAt ?? entry.created_at;
      const createdAt = typeof createdAtRaw === 'string' ? createdAtRaw.trim() : '';

      const createdByObj =
        entry.createdBy && typeof entry.createdBy === 'object' && !Array.isArray(entry.createdBy)
          ? (entry.createdBy as Record<string, unknown>)
          : null;
      const createdBy = {
        id:
          createdByObj?.id !== undefined && createdByObj?.id !== null
            ? String(createdByObj.id).trim()
            : '',
        name:
          typeof createdByObj?.name === 'string' && createdByObj.name.trim()
            ? createdByObj.name.trim()
            : 'Admin',
      };

      const rawMessages = Array.isArray(entry.messages) ? entry.messages : [];
      const normalizedMessages = rawMessages
        .map((msg, msgIdx) =>
          normalizeChangeRequestMessage(msg, `${id}-msg-${msgIdx + 1}`),
        )
        .filter((msg): msg is IdeaChangeRequestMessage => Boolean(msg));

      return {
        id,
        requestNumber,
        status,
        createdAt,
        createdBy,
        messages: sortByTimestampAsc(normalizedMessages),
      };
    })
    .sort((a, b) => {
      if (a.requestNumber !== b.requestNumber) return a.requestNumber - b.requestNumber;
      const aTime = a.createdAt ? Date.parse(a.createdAt) : NaN;
      const bTime = b.createdAt ? Date.parse(b.createdAt) : NaN;
      if (Number.isFinite(aTime) && Number.isFinite(bTime) && aTime !== bTime) {
        return aTime - bTime;
      }
      return a.id.localeCompare(b.id);
    });

  const computedMessageCount = requests.reduce((sum, r) => sum + r.messages.length, 0);
  const rawHistoryCount = toNonNegativeIntIfPresent(data.historyCount ?? data.history_count);
  const rawRequestCount = toNonNegativeIntIfPresent(data.requestCount ?? data.request_count);

  return {
    ideaId,
    historyCount: rawHistoryCount ?? computedMessageCount,
    requestCount: rawRequestCount ?? requests.length,
    requests,
  };
}

export async function fetchIdeaHistory(
  ideaId: string,
  options?: { signal?: AbortSignal },
): Promise<IdeaChangeRequestHistory> {
  const endpoint = `${IDEAS_HISTORY_BASE_ENDPOINT}/${encodeURIComponent(ideaId)}/history`;
  try {
    const payload = await apiRequest<unknown>(endpoint, {
      method: 'GET',
      signal: options?.signal,
    });
    return normalizeIdeaHistoryResponse(payload, ideaId);
  } catch (err) {
    if (isAbortError(err)) throw err;
    if (err instanceof ApiClientError) {
      throw new Error(err.message || 'Unable to load change-request history.');
    }
    throw err instanceof Error ? err : new Error('Unable to load change-request history.');
  }
}

export function normalizeCreateChangeRequestResponse(
  payload: unknown,
  fallbackIdeaId: string,
  fallbackSenderName = 'Admin',
): CreateIdeaChangeRequestResult {
  const root =
    payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : {};
  if (root.success === false) {
    throw new Error(
      typeof root.message === 'string' && root.message.trim()
        ? root.message.trim()
        : 'Unable to create change request.',
    );
  }
  const data =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root;

  const rawCrId = data.changeRequestId ?? data.change_request_id ?? data.id;
  const changeRequestId =
    rawCrId !== undefined && rawCrId !== null && String(rawCrId).trim()
      ? String(rawCrId).trim()
      : '';
  const rawIdeaId = data.ideaId ?? data.idea_id;
  const ideaId =
    rawIdeaId !== undefined && rawIdeaId !== null && String(rawIdeaId).trim()
      ? String(rawIdeaId).trim()
      : fallbackIdeaId;
  const rawNum = Number(data.requestNumber ?? data.request_number);
  const requestNumber = Number.isFinite(rawNum) && rawNum > 0 ? Math.trunc(rawNum) : 1;
  const status = normalizeChangeRequestStatus(data.status);
  const message = normalizeChangeRequestMessage(
    data.message,
    `${changeRequestId || 'cr'}-req`,
    { defaultIsMine: true, defaultSenderName: fallbackSenderName },
  );

  return { changeRequestId, ideaId, requestNumber, status, message };
}

export async function createIdeaChangeRequest(
  ideaId: string,
  message: string,
  options?: { signal?: AbortSignal; fallbackSenderName?: string },
): Promise<CreateIdeaChangeRequestResult> {
  const trimmed = message.trim();
  if (!trimmed) {
    throw new Error('Please enter a message for the change request.');
  }
  const endpoint = `${ADMIN_IDEAS_BASE_ENDPOINT}/${encodeURIComponent(ideaId)}/change-requests`;
  try {
    const payload = await apiRequest<unknown>(endpoint, {
      method: 'POST',
      body: { message: trimmed },
      signal: options?.signal,
    });
    return normalizeCreateChangeRequestResponse(
      payload,
      ideaId,
      options?.fallbackSenderName,
    );
  } catch (err) {
    if (isAbortError(err)) throw err;
    if (err instanceof ApiClientError) {
      throw new Error(err.message || 'Unable to create change request.');
    }
    throw err instanceof Error ? err : new Error('Unable to create change request.');
  }
}

export async function resolveAdminIdea(
  ideaId: string,
  options?: { signal?: AbortSignal },
): Promise<void> {
  const endpoint = `${ADMIN_IDEAS_BASE_ENDPOINT}/${encodeURIComponent(ideaId)}/resolve`;
  try {
    const payload = await apiRequest<unknown>(endpoint, {
      method: 'POST',
      signal: options?.signal,
    });
    if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
      const root = payload as Record<string, unknown>;
      if (root.success === false) {
        throw new Error(
          typeof root.message === 'string' && root.message.trim()
            ? root.message.trim()
            : 'Unable to resolve idea.',
        );
      }
    }
  } catch (err) {
    if (isAbortError(err)) throw err;
    if (err instanceof ApiClientError) {
      throw new Error(err.message || 'Unable to resolve idea.');
    }
    throw err instanceof Error ? err : new Error('Unable to resolve idea.');
  }
}

export function normalizePostChangeRequestMessageResponse(
  payload: unknown,
  fallbackMessage: string,
  fallbackSenderName = 'Admin',
): IdeaChangeRequestMessage {
  const root =
    payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : {};
  if (root.success === false) {
    throw new Error(
      typeof root.message === 'string' && root.message.trim()
        ? root.message.trim()
        : 'Unable to send message.',
    );
  }
  const data =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root;
  const candidate =
    data.message && typeof data.message === 'object' && !Array.isArray(data.message)
      ? data.message
      : data;

  const normalized = normalizeChangeRequestMessage(candidate, `msg-${Date.now()}`, {
    defaultIsMine: true,
    defaultSenderName: fallbackSenderName,
  });
  if (normalized) {
    return {
      ...normalized,
      message: normalized.message || fallbackMessage,
    };
  }
  return {
    id: `msg-${Date.now()}`,
    senderName: fallbackSenderName,
    messageType: 'MESSAGE',
    message: fallbackMessage,
    createdAt: new Date().toISOString(),
    isMine: true,
  };
}

export async function postChangeRequestMessage(
  ideaId: string,
  changeRequestId: string,
  message: string,
  options?: {
    signal?: AbortSignal;
    messageType?: ChangeRequestMessageType;
    fallbackSenderName?: string;
  },
): Promise<IdeaChangeRequestMessage> {
  const trimmed = message.trim();
  if (!trimmed) {
    throw new Error('Please enter a message.');
  }
  const messageType: ChangeRequestMessageType = options?.messageType ?? 'MESSAGE';
  const endpoint = `${IDEAS_HISTORY_BASE_ENDPOINT}/${encodeURIComponent(ideaId)}/change-requests/${encodeURIComponent(changeRequestId)}/messages`;
  try {
    const payload = await apiRequest<unknown>(endpoint, {
      method: 'POST',
      body: {
        message: trimmed,
        messageType,
      },
      signal: options?.signal,
    });
    return normalizePostChangeRequestMessageResponse(
      payload,
      trimmed,
      options?.fallbackSenderName,
    );
  } catch (err) {
    if (isAbortError(err)) throw err;
    if (err instanceof ApiClientError) {
      throw new Error(err.message || 'Unable to send message.');
    }
    throw err instanceof Error ? err : new Error('Unable to send message.');
  }
}

export { isAbortError };
