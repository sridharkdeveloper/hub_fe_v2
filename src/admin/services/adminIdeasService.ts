import { ApiClientError, apiRequest, isAbortError } from '../../user/api/apiClient';
import type { FunctionalTeamId, IdeaItem, IdeaStatus } from '../types';

export const ADMIN_ALL_IDEAS_ENDPOINT = '/api/auth/all-ideas';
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
 * Maps the backend `stage` string from GET /api/auth/all-ideas into the Admin Idea Approvals status tabs.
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
    throw new Error('Ideas request was unsuccessful.');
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
      const proposerEmail = String(
        authorObj?.email ?? entry.authorEmail ?? entry.proposerEmail ?? '',
      ).trim();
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
        entry.assignedCaptainEmail ?? entry.assigned_captain_email ?? entry.captainEmail;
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
          promotedProjectIdRaw !== undefined && promotedProjectIdRaw !== null
            ? String(promotedProjectIdRaw)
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
}): Promise<IdeaItem[]> {
  const merged: IdeaItem[] = [];
  const seenIds = new Set<string>();
  const seenCursors = new Set<string>();
  let nextPath: string | null = ADMIN_ALL_IDEAS_ENDPOINT;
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
        nextPath = `${ADMIN_ALL_IDEAS_ENDPOINT}?cursor=${encodeURIComponent(cursorKey)}`;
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

export { isAbortError };
