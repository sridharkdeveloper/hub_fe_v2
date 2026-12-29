import { ApiClientError, apiRequest, apiRequestWithStatus } from '../api/apiClient';
import type { AuthUser } from '../api/authApi';
import type {
  AddIdeaThreadPostInput,
  ArticleComment,
  ArticleCommentMutationResult,
  ArticleItem,
  ArticleLikeResult,
  ArticlesListCounts,
  ArticlesListParams,
  ArticlesListResult,
  ArticleStatus,
  ArticleTopic,
  AssignSubstageInput,
  CreateArticleInput,
  CreateIdeaDecision,
  CreateIdeaInput,
  CreateIdeaResult,
  DashboardData,
  DecideIdeaSuggestionInput,
  DeleteArticleCommentResult,
  DeleteIdeaCommentResult,
  DeleteIdeaThreadPostInput,
  GetArticleCommentsResult,
  GetIdeaCommentsResult,
  IdeaAttachment,
  IdeaCollaborator,
  IdeaComment,
  IdeaCommentMutationResult,
  IdeaItem,
  IdeasListParams,
  IdeasListResult,
  IdeaStageCounts,
  IdeaStatus,
  LikeIdeaResult,
  MatchingIdea,
  ProjectItem,
  ProjectRole,
  ProjectStageNumber,
  ReviewSubstageInput,
  SaveIdeaInput,
  SubmitSubstageWorkInput,
  TeamDirectoryMember,
  UpdateArticleInput,
  UpdateIdeaInput,
  UpdateIdeaThreadPostInput,
} from '../types/workspace';
import type { WorkspaceService } from './workspaceService';

const DEFAULT_IDEAS_LIMIT = 12;
const DEFAULT_ARTICLES_LIMIT = 12;
const ARTICLES_BASE = '/api/auth/articles';

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return fallback;
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function asBoolean(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === '1' || value === 'true') return true;
  if (value === 0 || value === '0' || value === 'false') return false;
  return undefined;
}

function formatIsoDate(value: unknown): string {
  const str = asString(value);
  if (!str) return '';
  return str.length >= 10 ? str.slice(0, 10) : str;
}

/**
 * Maps backend status codes (`DRAFT`, `SUBMITTED`, `CHANGES_REQUESTED`, `REJECTED`, `APPROVED`,
 * plus legacy names if ever returned) into the UI's IdeaStatus labels.
 */
export function mapBackendStatusToIdeaStatus(raw: unknown): IdeaStatus {
  const key = asString(raw).trim().toUpperCase();
  switch (key) {
    case 'DRAFT':
      return 'Draft';
    case 'SUBMITTED':
    case 'PENDING_APPROVAL':
    case 'PENDING APPROVAL':
      return 'Pending Approval';
    case 'APPROVED':
    case 'APPROVED_BY_ADMIN':
    case 'APPROVED BY ADMIN':
      return 'Approved by Admin';
    case 'ON_PROGRESS':
    case 'ON PROGRESS':
    case 'IN_PROGRESS':
      return 'On Progress';
    case 'LAUNCHED':
      return 'Launched';
    case 'CHANGES_REQUESTED':
    case 'CHANGES REQUESTED':
      return 'Changes Requested';
    case 'REJECTED':
      return 'Rejected';
    default:
      return 'Pending Approval';
  }
}

/**
 * Maps the UI's filter/tab IdeaStatus to the documented backend stage parameter.
 */
export function mapIdeaStatusToBackendStage(status: IdeaStatus): string {
  switch (status) {
    case 'Draft':
      return 'DRAFT';
    case 'Pending Approval':
      return 'PENDING_APPROVAL';
    case 'Approved by Admin':
      return 'APPROVED_BY_ADMIN';
    case 'Changes Requested':
      return 'CHANGES_REQUESTED';
    case 'Rejected':
      return 'REJECTED';
    case 'On Progress':
      return 'ON_PROGRESS';
    case 'Launched':
      return 'LAUNCHED';
  }
}

export function mapBackendStatusToArticleStatus(raw: unknown): ArticleStatus {
  const key = asString(raw).trim().toUpperCase();
  switch (key) {
    case 'APPROVED':
    case 'PUBLISHED':
      return 'Published';
    case 'REJECTED':
      return 'Rejected';
    case 'SUBMITTED':
    case 'PENDING_APPROVAL':
    case 'PENDING APPROVAL':
    default:
      return 'Pending Approval';
  }
}

function mapBackendTopicToArticleTopic(raw: unknown): ArticleTopic {
  const normalized = asString(raw).trim().toLowerCase();
  switch (normalized) {
    case 'ai workflows':
    case 'ai_workflows':
    case 'ai-workflows':
      return 'AI Workflows';
    case 'product':
      return 'Product';
    case 'architecture':
      return 'Architecture';
    case 'engineering':
    default:
      return 'Engineering';
  }
}

function mapRawArticleCommentToArticleComment(
  raw: unknown,
  fallbackArticleId: string,
  user: AuthUser,
): ArticleComment {
  const rec = isRecord(raw) ? raw : {};
  const authorObj = isRecord(rec.author) ? rec.author : isRecord(rec.user) ? rec.user : null;

  const isMineFlag = asBoolean(rec.isMine ?? rec.is_mine ?? rec.canEdit ?? rec.can_edit);
  const authorId = asString(
    authorObj?.id ?? rec.authorId ?? rec.author_id ?? rec.userId ?? rec.user_id,
    isMineFlag ? String(user.id) : '',
  );
  const authorName = asString(
    authorObj?.userName ??
      authorObj?.user_name ??
      authorObj?.name ??
      rec.authorName ??
      rec.author_name ??
      rec.userName ??
      rec.user_name,
    isMineFlag ? user.userName : 'User',
  );
  const authorEmail = asString(
    authorObj?.email ?? rec.authorEmail ?? rec.author_email ?? rec.userEmail ?? rec.user_email,
    isMineFlag || authorId === String(user.id) ? user.email : '',
  );

  const createdRaw = rec.createdAt ?? rec.created_at;
  const updatedRaw = rec.updatedAt ?? rec.updated_at;
  const createdStr = asString(createdRaw);
  const updatedStr = asString(updatedRaw);
  const wasEdited = Boolean(updatedStr) && Boolean(createdStr) && updatedStr !== createdStr;

  return {
    id: asString(rec.id ?? rec.commentId ?? rec.comment_id),
    articleId: asString(rec.articleId ?? rec.article_id, fallbackArticleId),
    authorId,
    authorName,
    authorEmail,
    body: asString(rec.body ?? rec.comment ?? rec.content ?? rec.text),
    createdAt: formatIsoDate(createdRaw),
    updatedAt:
      wasEdited || asBoolean(rec.isEdited ?? rec.is_edited)
        ? formatIsoDate(updatedRaw || createdRaw)
        : undefined,
  };
}

function mapRawArticleToArticleItem(raw: unknown, user: AuthUser): ArticleItem {
  const rec = isRecord(raw) ? raw : {};
  const authorObj = isRecord(rec.author) ? rec.author : isRecord(rec.user) ? rec.user : null;

  const id = asString(rec.id ?? rec.articleId ?? rec.article_id);
  const userId = String(user.id);
  const status = mapBackendStatusToArticleStatus(rec.status);

  const authorId = asString(
    authorObj?.id ?? rec.authorId ?? rec.author_id ?? rec.userId ?? rec.user_id,
  );
  const isMineRaw = asBoolean(rec.isMine ?? rec.is_mine);
  const isMine = isMineRaw ?? (Boolean(authorId) && authorId === userId);

  const authorName = asString(
    authorObj?.userName ??
      authorObj?.user_name ??
      authorObj?.name ??
      rec.authorName ??
      rec.author_name ??
      rec.userName ??
      rec.user_name,
    isMine ? user.userName : 'Team member',
  );
  const authorEmail = asString(
    authorObj?.email ?? rec.authorEmail ?? rec.author_email,
    isMine ? user.email : '',
  );

  const content = asString(rec.body ?? rec.content);
  const excerptRaw = asString(rec.excerpt ?? rec.summary);
  const referenceUrl = asString(rec.linkUrl ?? rec.link_url ?? rec.referenceUrl).trim();
  const coverImageUrl = asString(rec.coverImageUrl ?? rec.cover_image_url).trim();
  const adminReason = asString(
    rec.adminReason ?? rec.admin_reason ?? rec.rejectionReason ?? rec.rejection_reason ?? rec.decisionReason ?? rec.decision_reason,
  ).trim();

  const likedByMe = asBoolean(rec.likedByMe ?? rec.liked_by_me) ?? false;
  const likesCount =
    asNumber(rec.likeCount ?? rec.like_count ?? rec.likesCount ?? rec.likes_count) ?? 0;

  const rawComments = Array.isArray(rec.comments) ? rec.comments : undefined;
  const comments = rawComments
    ? rawComments.map((item) => mapRawArticleCommentToArticleComment(item, id, user))
    : undefined;
  const commentCount =
    asNumber(rec.commentCount ?? rec.comment_count ?? rec.commentsCount) ??
    (comments ? comments.length : 0);

  const wordCount = content ? content.split(/\s+/).filter(Boolean).length : 0;
  const readMinutes =
    asNumber(rec.readMinutes ?? rec.read_minutes) ??
    (content ? Math.max(1, Math.round(wordCount / 180)) : 2);

  return {
    id,
    title: asString(rec.title),
    topic: mapBackendTopicToArticleTopic(rec.topic),
    summary: excerptRaw,
    content,
    referenceUrl: referenceUrl || undefined,
    coverImageUrl: coverImageUrl || undefined,
    status,
    adminReason: adminReason || undefined,
    authorId: authorId || undefined,
    authorName,
    authorEmail,
    isMine,
    attachments: Array.isArray(rec.attachments)
      ? normalizeAttachments(rec.attachments)
      : undefined,
    likedByUserIds: likedByMe ? [userId] : [],
    likesCount,
    comments,
    commentCount,
    createdAt: formatIsoDate(rec.createdAt ?? rec.created_at),
    readMinutes,
  };
}

function parseArticlesCounts(raw: unknown): ArticlesListCounts | undefined {
  if (!isRecord(raw)) return undefined;
  const published = asNumber(raw.PUBLISHED ?? raw.published);
  const mine = asNumber(raw.MINE ?? raw.mine);
  if (published === undefined && mine === undefined) return undefined;
  return {
    published: published ?? 0,
    mine: mine ?? 0,
  };
}

function normalizeCursor(raw: unknown): string | number | null {
  if (typeof raw === 'string' && raw.length > 0) return raw;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  return null;
}

function extractArticleDataEnvelope(res: unknown): UnknownRecord | null {
  if (!isRecord(res)) return null;
  if (isRecord(res.data)) {
    const merged: UnknownRecord = { ...res.data };
    if (res.isMine !== undefined && merged.isMine === undefined) merged.isMine = res.isMine;
    if (res.attachments !== undefined && merged.attachments === undefined) {
      merged.attachments = res.attachments;
    }
    return merged;
  }
  return res;
}

function normalizeArticleDetailResponse(res: unknown, user: AuthUser): ArticleItem {
  const payload = extractArticleDataEnvelope(res);
  return mapRawArticleToArticleItem(payload ?? {}, user);
}

function normalizeArticleMutationResponse(res: unknown, user: AuthUser): ArticleItem {
  const payload = extractArticleDataEnvelope(res);
  return mapRawArticleToArticleItem(payload ?? {}, user);
}

function normalizeArticleCommentMutationResponse(
  res: unknown,
  articleId: string,
  user: AuthUser,
): ArticleCommentMutationResult {
  if (isRecord(res) && isRecord(res.data)) {
    const data = res.data;
    return {
      comment: mapRawArticleCommentToArticleComment(data, articleId, user),
      commentCount: asNumber(res.commentCount ?? res.comment_count ?? data.commentCount),
    };
  }
  const rec = isRecord(res) ? res : {};
  return {
    comment: mapRawArticleCommentToArticleComment(rec, articleId, user),
    commentCount: asNumber(rec.commentCount ?? rec.comment_count),
  };
}

function normalizeDeleteArticleCommentResponse(
  res: unknown,
  commentId: string,
): DeleteArticleCommentResult {
  const rec = isRecord(res) ? res : {};
  const data = isRecord(rec.data) ? rec.data : rec;
  return {
    commentId: asString(data.id ?? data.commentId, commentId),
    commentCount: asNumber(rec.commentCount ?? rec.comment_count ?? data.commentCount),
  };
}

function normalizeAttachments(raw: unknown): IdeaAttachment[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isRecord)
    .map((item, idx) => ({
      id: asString(item.id, `att-${idx}`),
      name: asString(item.name ?? item.fileName ?? item.filename, 'Attachment'),
      sizeBytes: asNumber(item.sizeBytes ?? item.size_bytes ?? item.size) ?? 0,
      type: asString(item.type ?? item.mimeType ?? item.mime_type, 'application/octet-stream'),
      uploadedAt: formatIsoDate(item.uploadedAt ?? item.uploaded_at ?? item.createdAt ?? item.created_at),
    }));
}

function normalizeCollaborators(raw: unknown): IdeaCollaborator[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isRecord)
    .map((item, idx) => ({
      userId: asString(item.userId ?? item.user_id ?? item.id, `collab-${idx}`),
      name: asString(item.name ?? item.userName ?? item.user_name, 'Collaborator'),
      email: asString(item.email),
      joinedAt: formatIsoDate(item.joinedAt ?? item.joined_at ?? item.createdAt ?? item.created_at),
    }));
}

function mapRawCommentToIdeaComment(
  raw: unknown,
  fallbackIdeaId: string,
  user: AuthUser,
): IdeaComment {
  const rec = isRecord(raw) ? raw : {};
  const authorObj = isRecord(rec.author) ? rec.author : isRecord(rec.user) ? rec.user : null;

  const isMineFlag = asBoolean(rec.isMine ?? rec.is_mine ?? rec.canEdit ?? rec.can_edit);
  const authorId =
    asString(
      authorObj?.id ?? rec.authorId ?? rec.author_id ?? rec.userId ?? rec.user_id,
      isMineFlag ? String(user.id) : '',
    );
  const authorName = asString(
    authorObj?.userName ??
      authorObj?.user_name ??
      authorObj?.name ??
      rec.authorName ??
      rec.author_name ??
      rec.userName ??
      rec.user_name,
    isMineFlag ? user.userName : 'User',
  );
  const authorEmail = asString(
    authorObj?.email ?? rec.authorEmail ?? rec.author_email ?? rec.userEmail ?? rec.user_email,
    isMineFlag || authorId === String(user.id) ? user.email : '',
  );

  const createdRaw = rec.createdAt ?? rec.created_at;
  const updatedRaw = rec.updatedAt ?? rec.updated_at;
  const createdStr = asString(createdRaw);
  const updatedStr = asString(updatedRaw);
  const wasEdited =
    Boolean(updatedStr) &&
    Boolean(createdStr) &&
    updatedStr !== createdStr;

  const rawPostType = asString(rec.postType ?? rec.post_type).toLowerCase();
  const postType = rawPostType === 'suggestion' ? 'suggestion' : 'comment';

  const rawDecision = asString(rec.suggestionDecision ?? rec.suggestion_decision);
  const suggestionDecision =
    rawDecision === 'Accepted' || rawDecision === 'Not now' ? rawDecision : undefined;

  return {
    id: asString(rec.id ?? rec.commentId ?? rec.comment_id),
    ideaId: asString(rec.ideaId ?? rec.idea_id, fallbackIdeaId),
    authorId,
    authorName,
    authorEmail,
    postType,
    body: asString(rec.body ?? rec.comment ?? rec.content ?? rec.text),
    attachments: normalizeAttachments(rec.attachments),
    suggestionDecision,
    decisionAt: rec.decisionAt || rec.decision_at
      ? formatIsoDate(rec.decisionAt ?? rec.decision_at)
      : undefined,
    createdAt: formatIsoDate(createdRaw),
    updatedAt: wasEdited || asBoolean(rec.isEdited ?? rec.is_edited)
      ? formatIsoDate(updatedRaw || createdRaw)
      : undefined,
  };
}

function mapRawIdeaToIdeaItem(raw: unknown, user: AuthUser): IdeaItem {
  const rec = isRecord(raw) ? raw : {};
  const authorObj = isRecord(rec.author) ? rec.author : isRecord(rec.user) ? rec.user : null;

  const id = asString(rec.id ?? rec.ideaId ?? rec.idea_id);
  const userId = String(user.id);

  const rawStatus = rec.stage ?? rec.status; // stage includes On Progress / Launched
  const status = mapBackendStatusToIdeaStatus(rawStatus);

  const authorId = asString(
    authorObj?.id ?? rec.authorId ?? rec.author_id ?? rec.userId ?? rec.user_id ?? rec.createdBy ?? rec.created_by,
  );
  const isMineRaw = asBoolean(rec.isMine ?? rec.is_mine);
  const isMine = isMineRaw ?? (Boolean(authorId) && authorId === userId);

  const authorName = asString(
    authorObj?.userName ??
      authorObj?.user_name ??
      authorObj?.name ??
      rec.authorName ??
      rec.author_name ??
      rec.userName ??
      rec.user_name,
    isMine ? user.userName : 'Team member',
  );
  const authorEmail = asString(
    authorObj?.email ?? rec.authorEmail ?? rec.author_email,
    isMine ? user.email : '',
  );

  const likedByMe = asBoolean(rec.likedByMe ?? rec.liked_by_me ?? rec.liked) ?? false;
  const likesCount = asNumber(rec.likeCount ?? rec.likesCount ?? rec.like_count ?? rec.likes_count) ?? 0;
  const commentsArr = Array.isArray(rec.comments)
    ? rec.comments.map((c) => mapRawCommentToIdeaComment(c, id, user))
    : [];
  const commentCount =
    asNumber(rec.commentCount ?? rec.commentsCount ?? rec.comment_count ?? rec.comments_count) ??
    commentsArr.length;

  const likedByUserIds = Array.isArray(rec.likedByUserIds)
    ? rec.likedByUserIds.map((entry) => String(entry))
    : likedByMe
      ? [userId]
      : [];

  const createdAt = formatIsoDate(rec.createdAt ?? rec.created_at);
  const updatedAt = formatIsoDate(rec.updatedAt ?? rec.updated_at ?? rec.createdAt ?? rec.created_at);

  return {
    id,
    title: asString(rec.title),
    problem: asString(rec.problem ?? rec.excerpt ?? rec.summary),
    proposedSolution: asString(rec.proposedSolution ?? rec.proposed_solution),
    benefit: asString(rec.benefit ?? rec.expectedBenefit ?? rec.expected_benefit),
    attachments: normalizeAttachments(rec.attachments),
    status,
    adminReason:
      asString(rec.decisionReason ?? rec.adminReason ?? rec.admin_reason ?? rec.reviewNote ?? rec.review_note) || undefined,
    authorId,
    authorName,
    authorEmail,
    collaborators: normalizeCollaborators(rec.collaborators),
    collaboratorCount: asNumber(rec.collaboratorCount ?? rec.collaborator_count),
    isCollaborator: asBoolean(rec.isCollaborator ?? rec.is_collaborator),
    likedByUserIds,
    likesCount,
    comments: commentsArr,
    commentCount,
    isMine,
    linkedProjectId:
      asString(rec.linkedProjectId ?? rec.linked_project_id ?? rec.projectId ?? rec.project_id) ||
      undefined,
    createdAt,
    updatedAt,
  };
}

function normalizeCounts(raw: unknown): IdeaStageCounts | undefined {
  if (!isRecord(raw)) return undefined;

  const counts: IdeaStageCounts = {
    'Pending Approval': 0,
    'Approved by Admin': 0,
    'On Progress': 0,
    Launched: 0,
    'Changes Requested': 0,
    Rejected: 0,
    Draft: 0,
  };

  for (const [key, value] of Object.entries(raw)) {
    const num = asNumber(value);
    if (num === undefined || num < 0) continue;
    const upper = key.trim().toUpperCase();
    if (upper === 'MINE') {
      counts.Mine = num;
      continue;
    }
    if (upper === 'TOTAL' || upper === 'ALL') continue;
    const mapped = mapBackendStatusToIdeaStatus(upper);
    counts[mapped] = num;
  }

  return counts;
}

function extractMatchingIdeas(raw: unknown): MatchingIdea[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isRecord)
    .map((item) => {
      const sim = isRecord(item.similarity) ? item.similarity : null;
      const score = asNumber(sim?.score ?? item.similarityScore ?? item.score);
      const percentage =
        asNumber(sim?.percentage ?? item.similarityPercentage ?? item.percentage) ??
        (score !== undefined ? Math.round(score * 100) : undefined);

      const rawStatus = asString(item.status ?? item.stage);
      const authorObj = isRecord(item.author) ? item.author : null;

      return {
        id: asString(item.id ?? item.ideaId ?? item.idea_id),
        title: asString(item.title, 'Untitled idea'),
        status: mapBackendStatusToIdeaStatus(rawStatus),
        rawStatus: rawStatus || undefined,
        authorName: asString(
          item.authorName ?? item.author_name ?? authorObj?.userName ?? authorObj?.name,
          'Team member',
        ),
        similarityScore: score,
        similarityPercentage: percentage,
      };
    })
    .filter((item) => Boolean(item.id) || Boolean(item.title));
}

function pendingEndpointError(methodName: string): ApiClientError {
  return new ApiClientError(
    501,
    'ENDPOINT_PENDING',
    `API endpoint for ${methodName} is not configured yet.`,
  );
}

export const httpWorkspaceService: WorkspaceService = {
  async getDashboardData(_user: AuthUser): Promise<DashboardData> {
    // TODO: API pending
    throw pendingEndpointError('getDashboardData');
  },

  /**
   * 1. GET /api/auth/all-ideas
   * Supports mine, stage, q, limit, cursor
   */
  async ideasList(user: AuthUser, params: IdeasListParams): Promise<IdeasListResult> {
    const query = new URLSearchParams();
    if (params.stage) {
      query.set('stage', mapIdeaStatusToBackendStage(params.stage));
    }
    query.set('mine', String(Boolean(params.mine)));
    const trimmedQ = params.q?.trim();
    if (trimmedQ) {
      query.set('q', trimmedQ);
    }
    if (params.cursor !== undefined && params.cursor !== null && params.cursor !== '') {
      query.set('cursor', String(params.cursor));
    }
    query.set('limit', String(params.limit ?? DEFAULT_IDEAS_LIMIT));

    const response = await apiRequest<unknown>(`/api/auth/all-ideas?${query.toString()}`, {
      method: 'GET',
      signal: params.signal,
    });

    const rec = isRecord(response) ? response : {};
    const rawList = Array.isArray(response)
      ? response
      : Array.isArray(rec.data)
        ? rec.data
        : Array.isArray(rec.ideas)
          ? rec.ideas
          : Array.isArray(rec.items)
            ? rec.items
            : [];

    const rawCursor = rec.nextCursor ?? rec.next_cursor ?? null;
    const nextCursor =
      typeof rawCursor === 'string' || typeof rawCursor === 'number'
        ? rawCursor === ''
          ? null
          : rawCursor
        : null;

    return {
      items: rawList.map((card) => mapRawIdeaToIdeaItem(card, user)),
      nextCursor,
      counts: normalizeCounts(rec.counts ?? rec.stageCounts ?? rec.stage_counts),
    };
  },

  /**
   * 2. GET /api/auth/idea/:ideaid
   */
  async getIdeaById(
    user: AuthUser,
    ideaId: string,
    signal?: AbortSignal,
  ): Promise<IdeaItem> {
    const response = await apiRequest<unknown>(
      `/api/auth/idea/${encodeURIComponent(ideaId)}`,
      { method: 'GET', signal },
    );

    const rec = isRecord(response) ? response : {};
    const payload = isRecord(rec.data)
      ? rec.data
      : isRecord(rec.idea)
        ? rec.idea
        : response;

    return mapRawIdeaToIdeaItem(payload, user);
  },

  /**
   * 3. POST /api/auth/ideas
   * Handles ALLOW (201), SUGGEST_COLLABORATION (200), STRONG_DUPLICATE_WARNING (200),
   * and exact duplicate HTTP 409 DUPLICATE_IDEA (thrown as ApiClientError with details).
   */
  async createIdea(user: AuthUser, input: CreateIdeaInput): Promise<CreateIdeaResult> {
    const { status, data } = await apiRequestWithStatus<unknown>('/api/auth/ideas', {
      method: 'POST',
      body: {
        title: input.title.trim(),
        problem: input.problem.trim(),
        proposed_solution: input.proposedSolution.trim(),
        benefit: input.benefit.trim(),
        submit: input.submit ?? true,
      },
    });

    const rec = isRecord(data) ? data : {};
    const rawDecision = asString(rec.decision ?? rec.action).trim().toUpperCase();
    const message = asString(rec.message) || undefined;
    const matchingIdeas = extractMatchingIdeas(rec.matchingIdeas ?? rec.matching_ideas);

    if (rawDecision === 'STRONG_DUPLICATE_WARNING') {
      return {
        decision: 'STRONG_DUPLICATE_WARNING',
        matchingIdeas,
        message,
      };
    }

    if (rawDecision === 'SUGGEST_COLLABORATION') {
      return {
        decision: 'SUGGEST_COLLABORATION',
        matchingIdeas,
        message,
      };
    }

    if (status === 201 || rawDecision === 'ALLOW' || isRecord(rec.data) || isRecord(rec.idea)) {
      const ideaPayload = isRecord(rec.data)
        ? rec.data
        : isRecord(rec.idea)
          ? rec.idea
          : data;
      return {
        decision: 'ALLOW' as CreateIdeaDecision,
        idea: mapRawIdeaToIdeaItem(ideaPayload, user),
        message,
      };
    }

    if (matchingIdeas.length > 0) {
      return {
        decision: 'SUGGEST_COLLABORATION',
        matchingIdeas,
        message,
      };
    }

    return {
      decision: 'ALLOW',
      idea: mapRawIdeaToIdeaItem(data, user),
      message,
    };
  },

  /**
   * 3b. PUT /api/auth/idea/:ideaid
   * Updates an existing idea owned by the authenticated user.
   */
  async updateIdea(
    user: AuthUser,
    ideaId: string,
    input: UpdateIdeaInput,
  ): Promise<IdeaItem> {
    const body: Record<string, unknown> = {
      title: input.title.trim(),
      problem: input.problem.trim(),
      proposed_solution: input.proposedSolution.trim(),
      benefit: input.benefit.trim(),
    };
    if (typeof input.submit === 'boolean') {
      body.submit = input.submit;
    }

    const response = await apiRequest<unknown>(
      `/api/auth/idea/${encodeURIComponent(ideaId)}`,
      {
        method: 'PUT',
        body,
      },
    );

    const rec = isRecord(response) ? response : {};
    const payload = isRecord(rec.data)
      ? rec.data
      : isRecord(rec.idea)
        ? rec.idea
        : response;

    return mapRawIdeaToIdeaItem(payload, user);
  },

  /**
   * 4. POST /api/auth/idea/:ideaid/like
   * Toggle endpoint for liking / unliking an idea.
   */
  async toggleIdeaLikeState(_user: AuthUser, ideaId: string): Promise<LikeIdeaResult> {
    const response = await apiRequest<unknown>(
      `/api/auth/idea/${encodeURIComponent(ideaId)}/like`,
      { method: 'POST' },
    );

    const rec = isRecord(response) ? response : {};
    const payload = isRecord(rec.data) ? rec.data : rec;

    const liked = asBoolean(payload.liked ?? payload.likedByMe ?? payload.liked_by_me ?? payload.isLiked) ?? false;
    const likesCount =
      asNumber(payload.likeCount ?? payload.likesCount ?? payload.like_count ?? payload.likes_count) ?? 0;

    return {
      ideaId: asString(payload.ideaId ?? payload.idea_id, ideaId),
      liked,
      likesCount,
    };
  },

  /**
   * 5. GET /api/auth/idea/:ideaid/comments
   */
  async getIdeaComments(
    user: AuthUser,
    ideaId: string,
    signal?: AbortSignal,
  ): Promise<GetIdeaCommentsResult> {
    const response = await apiRequest<unknown>(
      `/api/auth/idea/${encodeURIComponent(ideaId)}/comments?limit=100`,
      { method: 'GET', signal },
    );

    const rec = isRecord(response) ? response : {};
    const rawList = Array.isArray(response)
      ? response
      : Array.isArray(rec.data)
        ? rec.data
        : Array.isArray(rec.comments)
          ? rec.comments
          : Array.isArray(rec.items)
            ? rec.items
            : [];

    // API returns newest first; the thread shows oldest first.
    const comments = rawList
      .map((entry) => mapRawCommentToIdeaComment(entry, ideaId, user))
      .reverse();
    const commentCount = asNumber(
      rec.commentCount ?? rec.commentsCount ?? rec.comment_count ?? rec.total,
    );

    return {
      comments,
      commentCount,
    };
  },

  /**
   * 6. POST /api/auth/idea/:ideaid/comments
   */
  async postIdeaComment(
    user: AuthUser,
    ideaId: string,
    body: string,
  ): Promise<IdeaCommentMutationResult> {
    const response = await apiRequest<unknown>(
      `/api/auth/idea/${encodeURIComponent(ideaId)}/comments`,
      {
        method: 'POST',
        body: { comment: body.trim() },
      },
    );

    const rec = isRecord(response) ? response : {};
    const commentPayload = isRecord(rec.data)
      ? rec.data
      : isRecord(rec.comment)
        ? rec.comment
        : rec;

    const mapped = mapRawCommentToIdeaComment(commentPayload, ideaId, user);
    const commentCount = asNumber(
      rec.commentCount ?? rec.commentsCount ?? rec.comment_count ?? (isRecord(rec.data) ? rec.data.commentCount : undefined),
    );

    return {
      comment: {
        ...mapped,
        body: mapped.body || body.trim(),
        authorId: mapped.authorId || String(user.id),
        authorName: mapped.authorName || user.userName,
        authorEmail: mapped.authorEmail || user.email,
      },
      commentCount,
    };
  },

  /**
   * 7. PUT /api/auth/idea/:ideaid/comments/:commentId
   */
  async editIdeaComment(
    user: AuthUser,
    ideaId: string,
    commentId: string,
    body: string,
  ): Promise<IdeaCommentMutationResult> {
    const response = await apiRequest<unknown>(
      `/api/auth/idea/${encodeURIComponent(ideaId)}/comments/${encodeURIComponent(commentId)}`,
      {
        method: 'PUT',
        body: { comment: body.trim() },
      },
    );

    const rec = isRecord(response) ? response : {};
    const commentPayload = isRecord(rec.data)
      ? rec.data
      : isRecord(rec.comment)
        ? rec.comment
        : rec;

    const mapped = mapRawCommentToIdeaComment(commentPayload, ideaId, user);
    const commentCount = asNumber(
      rec.commentCount ?? rec.commentsCount ?? rec.comment_count,
    );

    return {
      comment: {
        ...mapped,
        id: mapped.id || commentId,
        body: mapped.body || body.trim(),
        updatedAt: mapped.updatedAt || new Date().toISOString().slice(0, 10),
      },
      commentCount,
    };
  },

  /**
   * 8. DELETE /api/auth/idea/:ideaid/comments/:commentId
   */
  async removeIdeaComment(
    _user: AuthUser,
    ideaId: string,
    commentId: string,
  ): Promise<DeleteIdeaCommentResult> {
    const response = await apiRequest<unknown>(
      `/api/auth/idea/${encodeURIComponent(ideaId)}/comments/${encodeURIComponent(commentId)}`,
      { method: 'DELETE' },
    );

    const rec = isRecord(response) ? response : {};
    const commentCount = asNumber(
      rec.commentCount ?? rec.commentsCount ?? rec.comment_count,
    );

    return {
      commentId,
      commentCount,
    };
  },

  // --- Endpoints without documented backend APIs yet ---
  async getIdeas(_user: AuthUser): Promise<IdeaItem[]> {
    throw pendingEndpointError('getIdeas');
  },

  async saveIdea(_user: AuthUser, _input: SaveIdeaInput): Promise<IdeaItem> {
    throw pendingEndpointError('saveIdea');
  },

  async toggleIdeaLike(_user: AuthUser, _ideaId: string): Promise<IdeaItem> {
    throw pendingEndpointError('toggleIdeaLike');
  },

  async addIdeaComment(_user: AuthUser, _ideaId: string, _body: string): Promise<IdeaItem> {
    throw pendingEndpointError('addIdeaComment');
  },

  async joinIdeaCollaboration(user: AuthUser, ideaId: string): Promise<IdeaItem> {
    await apiRequest<unknown>(
      `/api/auth/idea/${encodeURIComponent(ideaId)}/collaborators`,
      { method: 'POST' },
    );
    return httpWorkspaceService.getIdeaById(user, ideaId);
  },

  async leaveIdeaCollaboration(user: AuthUser, ideaId: string): Promise<IdeaItem> {
    await apiRequest<unknown>(
      `/api/auth/idea/${encodeURIComponent(ideaId)}/collaborators`,
      { method: 'DELETE' },
    );
    return httpWorkspaceService.getIdeaById(user, ideaId);
  },

  async addIdeaThreadPost(_user: AuthUser, _input: AddIdeaThreadPostInput): Promise<IdeaItem> {
    throw pendingEndpointError('addIdeaThreadPost');
  },

  async updateIdeaThreadPost(
    _user: AuthUser,
    _input: UpdateIdeaThreadPostInput,
  ): Promise<IdeaItem> {
    throw pendingEndpointError('updateIdeaThreadPost');
  },

  async deleteIdeaThreadPost(
    _user: AuthUser,
    _input: DeleteIdeaThreadPostInput,
  ): Promise<IdeaItem> {
    throw pendingEndpointError('deleteIdeaThreadPost');
  },

  async decideIdeaSuggestion(
    _user: AuthUser,
    _input: DecideIdeaSuggestionInput,
  ): Promise<IdeaItem> {
    throw pendingEndpointError('decideIdeaSuggestion');
  },

  async deleteIdea(_user: AuthUser, ideaId: string): Promise<void> {
    await apiRequest<void>(`/api/auth/idea/${encodeURIComponent(ideaId)}`, {
      method: 'DELETE',
    });
  },

  async getProjects(_user: AuthUser): Promise<ProjectItem[]> {
    throw pendingEndpointError('getProjects');
  },

  async getProjectById(_user: AuthUser, _projectId: string): Promise<ProjectItem> {
    throw pendingEndpointError('getProjectById');
  },

  async getTeamDirectory(_user: AuthUser): Promise<TeamDirectoryMember[]> {
    throw pendingEndpointError('getTeamDirectory');
  },

  async addProjectTeamMember(
    _user: AuthUser,
    _projectId: string,
    _member: { name: string; email: string; role: ProjectRole },
  ): Promise<ProjectItem> {
    throw pendingEndpointError('addProjectTeamMember');
  },

  async removeProjectTeamMember(
    _user: AuthUser,
    _projectId: string,
    _memberEmail: string,
  ): Promise<ProjectItem> {
    throw pendingEndpointError('removeProjectTeamMember');
  },

  async assignProjectSubstage(_user: AuthUser, _input: AssignSubstageInput): Promise<ProjectItem> {
    throw pendingEndpointError('assignProjectSubstage');
  },

  async submitSubstageWork(_user: AuthUser, _input: SubmitSubstageWorkInput): Promise<ProjectItem> {
    throw pendingEndpointError('submitSubstageWork');
  },

  async reviewSubstage(_user: AuthUser, _input: ReviewSubstageInput): Promise<ProjectItem> {
    throw pendingEndpointError('reviewSubstage');
  },

  async holdProject(_user: AuthUser, _projectId: string, _reason: string): Promise<ProjectItem> {
    throw pendingEndpointError('holdProject');
  },

  async resumeProject(_user: AuthUser, _projectId: string): Promise<ProjectItem> {
    throw pendingEndpointError('resumeProject');
  },

  async moveProjectStage(
    _user: AuthUser,
    _projectId: string,
    _targetStage: ProjectStageNumber,
  ): Promise<ProjectItem> {
    throw pendingEndpointError('moveProjectStage');
  },

  async addProjectComment(_user: AuthUser, _projectId: string, _body: string): Promise<ProjectItem> {
    throw pendingEndpointError('addProjectComment');
  },

  async uploadProjectFile(
    _user: AuthUser,
    _projectId: string,
    _file: { name: string; sizeBytes: number; type: string; stageNumber?: ProjectStageNumber },
  ): Promise<ProjectItem> {
    throw pendingEndpointError('uploadProjectFile');
  },

  async listArticles(user: AuthUser, params: ArticlesListParams): Promise<ArticlesListResult> {
    const search = new URLSearchParams();
    search.set('tab', params.tab);
    if (params.topic) search.set('topic', params.topic);
    if (params.q && params.q.trim()) search.set('q', params.q.trim());
    if (params.cursor !== undefined && params.cursor !== null && String(params.cursor) !== '') {
      search.set('cursor', String(params.cursor));
    }
    search.set('limit', String(params.limit ?? DEFAULT_ARTICLES_LIMIT));

    const res = await apiRequest<UnknownRecord>(
      `${ARTICLES_BASE}?${search.toString()}`,
      { method: 'GET', signal: params.signal },
    );

    const rawItems = Array.isArray(res?.data) ? res.data : [];
    return {
      items: rawItems.map((item) => mapRawArticleToArticleItem(item, user)),
      nextCursor: normalizeCursor(res?.nextCursor ?? res?.next_cursor),
      counts: parseArticlesCounts(res?.counts),
    };
  },

  async getArticleById(
    user: AuthUser,
    articleId: string,
    signal?: AbortSignal,
  ): Promise<ArticleItem> {
    const res = await apiRequest<UnknownRecord>(
      `${ARTICLES_BASE}/${encodeURIComponent(articleId)}`,
      { method: 'GET', signal },
    );
    return normalizeArticleDetailResponse(res, user);
  },

  async createArticle(user: AuthUser, input: CreateArticleInput): Promise<ArticleItem> {
    const form = new FormData();
    form.append('title', input.title.trim());
    form.append('topic', input.topic);
    form.append('body', input.content.trim());
    form.append('excerpt', input.summary.trim());
    form.append('link_url', input.referenceUrl?.trim() ?? '');
    form.append('cover_image_url', input.coverImageUrl?.trim() ?? '');
    if (input.files && input.files.length > 0) {
      for (const file of input.files) {
        form.append('files', file);
      }
    }

    const res = await apiRequest<UnknownRecord>(ARTICLES_BASE, {
      method: 'POST',
      body: form,
    });
    return normalizeArticleMutationResponse(res, user);
  },

  async updateArticle(
    user: AuthUser,
    articleId: string,
    input: UpdateArticleInput,
  ): Promise<ArticleItem> {
    const res = await apiRequest<UnknownRecord>(
      `${ARTICLES_BASE}/${encodeURIComponent(articleId)}`,
      {
        method: 'PUT',
        body: {
          title: input.title.trim(),
          topic: input.topic,
          body: input.body.trim(),
          excerpt: input.excerpt.trim(),
          link_url: input.linkUrl.trim(),
          cover_image_url: input.coverImageUrl.trim(),
        },
      },
    );
    return normalizeArticleMutationResponse(res, user);
  },

  async deleteArticle(_user: AuthUser, articleId: string): Promise<void> {
    await apiRequest<void>(`${ARTICLES_BASE}/${encodeURIComponent(articleId)}`, {
      method: 'DELETE',
    });
  },

  async toggleArticleLikeState(
    _user: AuthUser,
    articleId: string,
  ): Promise<ArticleLikeResult> {
    const res = await apiRequest<UnknownRecord>(
      `${ARTICLES_BASE}/${encodeURIComponent(articleId)}/like`,
      { method: 'POST' },
    );
    const data = isRecord(res?.data) ? res.data : res ?? {};
    return {
      articleId,
      liked: asBoolean(data.likedByMe ?? data.liked_by_me ?? data.liked) ?? false,
      likesCount: asNumber(data.likeCount ?? data.like_count ?? data.likesCount) ?? 0,
    };
  },

  async getArticleComments(
    user: AuthUser,
    articleId: string,
    signal?: AbortSignal,
  ): Promise<GetArticleCommentsResult> {
    const res = await apiRequest<UnknownRecord>(
      `${ARTICLES_BASE}/${encodeURIComponent(articleId)}/comments?limit=100`,
      { method: 'GET', signal },
    );
    const rawComments = Array.isArray(res?.data) ? res.data : [];
    return {
      comments: rawComments.map((item) =>
        mapRawArticleCommentToArticleComment(item, articleId, user),
      ),
      nextCursor: normalizeCursor(res?.nextCursor ?? res?.next_cursor),
      commentCount: asNumber(res?.commentCount ?? res?.comment_count),
    };
  },

  async postArticleComment(
    user: AuthUser,
    articleId: string,
    body: string,
  ): Promise<ArticleCommentMutationResult> {
    const res = await apiRequest<UnknownRecord>(
      `${ARTICLES_BASE}/${encodeURIComponent(articleId)}/comments`,
      {
        method: 'POST',
        body: { comment: body.trim() },
      },
    );
    return normalizeArticleCommentMutationResponse(res, articleId, user);
  },

  async editArticleComment(
    user: AuthUser,
    articleId: string,
    commentId: string,
    body: string,
  ): Promise<ArticleCommentMutationResult> {
    const res = await apiRequest<UnknownRecord>(
      `${ARTICLES_BASE}/${encodeURIComponent(articleId)}/comments/${encodeURIComponent(commentId)}`,
      {
        method: 'PUT',
        body: { comment: body.trim() },
      },
    );
    return normalizeArticleCommentMutationResponse(res, articleId, user);
  },

  async removeArticleComment(
    _user: AuthUser,
    articleId: string,
    commentId: string,
  ): Promise<DeleteArticleCommentResult> {
    const res = await apiRequest<UnknownRecord | undefined>(
      `${ARTICLES_BASE}/${encodeURIComponent(articleId)}/comments/${encodeURIComponent(commentId)}`,
      { method: 'DELETE' },
    );
    return normalizeDeleteArticleCommentResponse(res, commentId);
  },
};
