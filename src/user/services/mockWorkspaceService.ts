import { ApiClientError } from '../api/apiClient';
import type { AuthUser } from '../api/authApi';
import type {
  AddIdeaThreadPostInput,
  ArticleCommentMutationResult,
  ArticleItem,
  ArticleLikeResult,
  ArticlesListParams,
  ArticlesListResult,
  AssignSubstageInput,
  CreateArticleInput,
  CreateIdeaInput,
  CreateIdeaResult,
  DashboardActionItem,
  DashboardData,
  DashboardProjectSummary,
  DecideIdeaSuggestionInput,
  DeleteArticleCommentResult,
  DeleteIdeaCommentResult,
  DeleteIdeaThreadPostInput,
  GetArticleCommentsResult,
  GetIdeaCommentsResult,
  IdeaCommentMutationResult,
  IdeaItem,
  IdeasListParams,
  IdeasListResult,
  IdeaStageCounts,
  LikeIdeaResult,
  ProjectFile,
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
import { PROJECT_STAGES } from '../types/workspace';
import {
  createInitialIdeas,
  createInitialProjects,
  MOCK_TEAM_DIRECTORY,
} from './mockWorkSpaceData';
import type { WorkspaceService } from './workspaceService';

const MOCK_LATENCY_MS = 140;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function offsetIsoDate(daysFromToday: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromToday);
  return date.toISOString().slice(0, 10);
}

function storageKey(prefix: string, user: AuthUser): string {
  return `ai_hub_v3_${prefix}_${String(user.id)}`;
}

function readStored<T>(key: string, fallback: () => T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      const initial = fallback();
      localStorage.setItem(key, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback();
  } catch {
    return fallback();
  }
}

function writeStored<T>(key: string, value: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in sandboxed frames
  }
}

function sameEmail(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function isIdeaOwner(idea: IdeaItem, user: AuthUser): boolean {
  return (
    String(idea.authorId) === String(user.id) ||
    sameEmail(idea.authorEmail, user.email)
  );
}

function isIdeaCollaborator(idea: IdeaItem, user: AuthUser): boolean {
  const userId = String(user.id);
  return idea.collaborators.some(
    (c) => c.userId === userId || sameEmail(c.email, user.email),
  );
}

function resolveUserProjectRole(project: ProjectItem, user: AuthUser): ProjectRole | null {
  if (sameEmail(project.captainEmail, user.email)) {
    return 'Captain';
  }
  const member = project.team.find(
    (m) => sameEmail(m.email, user.email) || m.userId === String(user.id),
  );
  return member ? member.role : null;
}

function assertCaptain(project: ProjectItem, user: AuthUser): void {
  if (resolveUserProjectRole(project, user) !== 'Captain') {
    throw new ApiClientError(
      403,
      'FORBIDDEN',
      'Only the project captain can perform this action.',
    );
  }
}

function appendActivity(
  project: ProjectItem,
  user: AuthUser,
  action: string,
  detail: string,
): ProjectItem['activity'] {
  return [
    {
      id: `pa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      projectId: project.id,
      actorName: user.userName,
      actorEmail: user.email,
      action,
      detail,
      createdAt: todayIsoDate(),
    },
    ...project.activity,
  ];
}

function getStageLabel(stageNumber: ProjectStageNumber): string {
  return PROJECT_STAGES.find((s) => s.stage === stageNumber)?.label ?? `Stage ${stageNumber}`;
}

export const mockWorkspaceService: WorkspaceService = {
  async getDashboardData(user: AuthUser): Promise<DashboardData> {
    await delay(MOCK_LATENCY_MS);
    const projects = readStored(storageKey('projects', user), () =>
      createInitialProjects(user),
    );

    const today = todayIsoDate();
    const dueCutoff = offsetIsoDate(3);
    const actions: DashboardActionItem[] = [];

    for (const project of projects) {
      const isCaptain = resolveUserProjectRole(project, user) === 'Captain';
      for (const substage of project.substages) {
        if (project.status === 'Launched') continue;

        if (
          sameEmail(substage.assigneeEmail, user.email) &&
          (substage.status === 'Returned' ||
            substage.status === 'Pending' ||
            substage.status === 'In Progress')
        ) {
          if (substage.status === 'Returned') {
            actions.push({
              id: `act-ret-${substage.id}`,
              projectId: project.id,
              projectTitle: project.title,
              substageId: substage.id,
              substageTitle: substage.title,
              stageNumber: substage.stageNumber,
              eta: substage.eta,
              actionType: 'returned',
              assigneeName: substage.assigneeName,
              note: substage.reviewNote,
            });
          } else if (substage.eta < today) {
            actions.push({
              id: `act-late-${substage.id}`,
              projectId: project.id,
              projectTitle: project.title,
              substageId: substage.id,
              substageTitle: substage.title,
              stageNumber: substage.stageNumber,
              eta: substage.eta,
              actionType: 'late',
              assigneeName: substage.assigneeName,
            });
          } else if (substage.eta <= dueCutoff) {
            actions.push({
              id: `act-due-${substage.id}`,
              projectId: project.id,
              projectTitle: project.title,
              substageId: substage.id,
              substageTitle: substage.title,
              stageNumber: substage.stageNumber,
              eta: substage.eta,
              actionType: 'due',
              assigneeName: substage.assigneeName,
            });
          }
        }

        if (isCaptain && substage.status === 'Submitted') {
          actions.push({
            id: `act-rev-${substage.id}`,
            projectId: project.id,
            projectTitle: project.title,
            substageId: substage.id,
            substageTitle: substage.title,
            stageNumber: substage.stageNumber,
            eta: substage.eta,
            actionType: 'captain-review',
            assigneeName: substage.assigneeName,
            note: substage.submissionComment,
          });
        }
      }
    }

    const priorityOrder: Record<DashboardActionItem['actionType'], number> = {
      returned: 0,
      late: 1,
      'captain-review': 2,
      due: 3,
    };

    actions.sort((a, b) => {
      const pDiff = priorityOrder[a.actionType] - priorityOrder[b.actionType];
      return pDiff !== 0 ? pDiff : a.eta.localeCompare(b.eta);
    });

    const myProjects: DashboardProjectSummary[] = projects
      .map((project) => {
        const role = resolveUserProjectRole(project, user);
        return role ? { project, userRole: role } : null;
      })
      .filter((entry): entry is DashboardProjectSummary => Boolean(entry));

    const activeProjects = projects.filter((p) => p.status !== 'Launched');

    return {
      actions,
      myProjects,
      activeProjects,
    };
  },

  async ideasList(user: AuthUser, params: IdeasListParams): Promise<IdeasListResult> {
    if (params.signal?.aborted) {
      throw new ApiClientError(0, 'ABORTED', 'Request was cancelled.');
    }
    await delay(MOCK_LATENCY_MS);
    if (params.signal?.aborted) {
      throw new ApiClientError(0, 'ABORTED', 'Request was cancelled.');
    }

    const allStored = readStored(storageKey('ideas', user), () => createInitialIdeas(user));
    // Draft and separate outcome ideas appear only to their owner
    const visible = allStored.filter((item) => {
      const owner = isIdeaOwner(item, user);
      if (
        item.status === 'Draft' ||
        item.status === 'Changes Requested' ||
        item.status === 'Rejected'
      ) {
        return owner;
      }
      return true;
    });

    const isFirstPage =
      params.cursor === undefined || params.cursor === null || params.cursor === '';

    let counts: IdeaStageCounts | undefined;
    if (isFirstPage) {
      const base = params.mine ? visible.filter((item) => isIdeaOwner(item, user)) : visible;
      counts = {
        'Pending Approval': 0,
        'Approved by Admin': 0,
        'On Progress': 0,
        Launched: 0,
        'Changes Requested': 0,
        Rejected: 0,
        Draft: 0,
      };
      for (const item of base) {
        counts[item.status] += 1;
      }
    }

    const q = params.q?.trim().toLowerCase() ?? '';
    const filtered = visible.filter((item) => {
      if (params.mine && !isIdeaOwner(item, user)) return false;
      if (params.stage && item.status !== params.stage) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.problem.toLowerCase().includes(q) ||
        item.proposedSolution.toLowerCase().includes(q) ||
        item.benefit.toLowerCase().includes(q) ||
        item.authorName.toLowerCase().includes(q)
      );
    });

    const limit = params.limit && params.limit > 0 ? params.limit : 12;
    const startIndex = isFirstPage ? 0 : Math.max(0, Number(params.cursor) || 0);
    const slice = filtered.slice(startIndex, startIndex + limit).map((item) => ({
      ...item,
      commentCount: item.comments.length,
      isMine: isIdeaOwner(item, user),
    }));
    const nextOffset = startIndex + slice.length;
    const nextCursor = nextOffset < filtered.length ? nextOffset : null;

    return {
      items: slice,
      nextCursor,
      counts,
    };
  },

  async getIdeas(user: AuthUser): Promise<IdeaItem[]> {
    await delay(MOCK_LATENCY_MS);
    const ideas = readStored(storageKey('ideas', user), () => createInitialIdeas(user));
    // Draft ideas are visible only to their owner
    return ideas.filter((item) => item.status !== 'Draft' || isIdeaOwner(item, user));
  },

  async getIdeaById(
    user: AuthUser,
    ideaId: string,
    signal?: AbortSignal,
  ): Promise<IdeaItem> {
    if (signal?.aborted) {
      throw new ApiClientError(0, 'ABORTED', 'Request was cancelled.');
    }
    await delay(MOCK_LATENCY_MS);
    const ideas = readStored(storageKey('ideas', user), () => createInitialIdeas(user));
    const found = ideas.find((item) => String(item.id) === String(ideaId));
    if (!found) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Idea not found.');
    }
    return found;
  },

  async createIdea(user: AuthUser, input: CreateIdeaInput): Promise<CreateIdeaResult> {
    const created = await mockWorkspaceService.saveIdea(user, {
      title: input.title,
      problem: input.problem,
      proposedSolution: input.proposedSolution,
      benefit: input.benefit,
      attachments: [],
      submit: true,
    });
    return {
      decision: 'ALLOW',
      idea: created,
    };
  },

  async updateIdea(
    user: AuthUser,
    ideaId: string,
    input: UpdateIdeaInput,
  ): Promise<IdeaItem> {
    await delay(MOCK_LATENCY_MS);
    const cleanTitle = input.title.trim();
    if (!cleanTitle) {
      throw new ApiClientError(400, 'VALIDATION_ERROR', 'Title is required.');
    }
    if (cleanTitle.length > 255) {
      throw new ApiClientError(
        400,
        'VALIDATION_ERROR',
        'Title must be 255 characters or fewer.',
      );
    }

    const key = storageKey('ideas', user);
    const ideas = readStored(key, () => createInitialIdeas(user));
    const idx = ideas.findIndex((item) => String(item.id) === String(ideaId));
    if (idx === -1) {
      throw new ApiClientError(404, 'IDEA_NOT_FOUND', 'Idea not found.');
    }

    const existing = ideas[idx];
    const isOwner =
      Boolean(existing.isMine) ||
      String(existing.authorId) === String(user.id) ||
      existing.authorEmail.trim().toLowerCase() === user.email.trim().toLowerCase();
    if (!isOwner) {
      throw new ApiClientError(
        403,
        'FORBIDDEN',
        'You can only edit your own ideas.',
      );
    }

    const isEditable =
      existing.status === 'Draft' ||
      existing.status === 'Pending Approval' ||
      existing.status === 'Changes Requested';
    if (!isEditable) {
      throw new ApiClientError(
        409,
        'IDEA_NOT_EDITABLE',
        'This idea cannot be edited in its current status.',
      );
    }

    const duplicate = ideas.find(
      (item) =>
        String(item.id) !== String(ideaId) &&
        item.title.trim().toLowerCase() === cleanTitle.toLowerCase(),
    );
    if (duplicate) {
      throw new ApiClientError(
        409,
        'DUPLICATE_IDEA',
        'An idea with this title already exists.',
      );
    }

    const updated: IdeaItem = {
      ...existing,
      title: cleanTitle,
      problem: input.problem.trim(),
      proposedSolution: input.proposedSolution.trim(),
      benefit: input.benefit.trim(),
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    const next = [...ideas];
    next[idx] = updated;
    writeStored(key, next);
    return updated;
  },

  async toggleIdeaLikeState(user: AuthUser, ideaId: string): Promise<LikeIdeaResult> {
    const updated = await mockWorkspaceService.toggleIdeaLike(user, ideaId);
    return {
      ideaId: updated.id,
      liked: updated.likedByUserIds.includes(String(user.id)),
      likesCount: updated.likesCount,
    };
  },

  async getIdeaComments(
    user: AuthUser,
    ideaId: string,
    signal?: AbortSignal,
  ): Promise<GetIdeaCommentsResult> {
    if (signal?.aborted) {
      throw new ApiClientError(0, 'ABORTED', 'Request was cancelled.');
    }
    await delay(MOCK_LATENCY_MS);
    const ideas = readStored(storageKey('ideas', user), () => createInitialIdeas(user));
    const found = ideas.find((item) => String(item.id) === String(ideaId));
    if (!found) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Idea not found.');
    }
    return {
      comments: found.comments,
      commentCount: found.comments.length,
    };
  },

  async postIdeaComment(
    user: AuthUser,
    ideaId: string,
    body: string,
  ): Promise<IdeaCommentMutationResult> {
    const updated = await mockWorkspaceService.addIdeaThreadPost(user, {
      ideaId,
      postType: 'comment',
      body,
      attachments: [],
    });
    const created = updated.comments[updated.comments.length - 1];
    return {
      comment: created,
      commentCount: updated.comments.length,
    };
  },

  async editIdeaComment(
    user: AuthUser,
    ideaId: string,
    commentId: string,
    body: string,
  ): Promise<IdeaCommentMutationResult> {
    const updated = await mockWorkspaceService.updateIdeaThreadPost(user, {
      ideaId,
      commentId,
      body,
    });
    const edited = updated.comments.find((c) => c.id === commentId)!;
    return {
      comment: edited,
      commentCount: updated.comments.length,
    };
  },

  async removeIdeaComment(
    user: AuthUser,
    ideaId: string,
    commentId: string,
  ): Promise<DeleteIdeaCommentResult> {
    const updated = await mockWorkspaceService.deleteIdeaThreadPost(user, {
      ideaId,
      commentId,
    });
    return {
      commentId,
      commentCount: updated.comments.length,
    };
  },

  async saveIdea(user: AuthUser, input: SaveIdeaInput): Promise<IdeaItem> {
    await delay(MOCK_LATENCY_MS);
    const key = storageKey('ideas', user);
    const ideas = readStored(key, () => createInitialIdeas(user));
    const title = input.title.trim();
    const problem = input.problem.trim();
    const proposedSolution = input.proposedSolution.trim();
    const benefit = input.benefit.trim();

    if (!title || !problem || !proposedSolution || !benefit) {
      throw new ApiClientError(
        422,
        'VALIDATION_ERROR',
        'Title, problem, proposed solution, and benefit are all required.',
      );
    }

    const now = todayIsoDate();

    if (input.id) {
      const existing = ideas.find((i) => i.id === input.id);
      if (!existing) {
        throw new ApiClientError(404, 'NOT_FOUND', 'Idea not found.');
      }
      if (!isIdeaOwner(existing, user)) {
        throw new ApiClientError(
          403,
          'FORBIDDEN',
          'You can only edit or resubmit your own ideas.',
        );
      }
      if (
        existing.status === 'Approved by Admin' ||
        existing.status === 'On Progress' ||
        existing.status === 'Launched'
      ) {
        throw new ApiClientError(
          403,
          'FORBIDDEN',
          'Approved, in-progress, and launched ideas cannot be edited directly.',
        );
      }

      const nextStatus = input.submit
        ? 'Pending Approval'
        : existing.status === 'Changes Requested' || existing.status === 'Rejected'
          ? existing.status
          : 'Draft';

      const updated: IdeaItem = {
        ...existing,
        title,
        problem,
        proposedSolution,
        benefit,
        attachments: input.attachments,
        status: nextStatus,
        adminReason: input.submit ? undefined : existing.adminReason,
        updatedAt: now,
      };

      const nextIdeas = ideas.map((i) => (i.id === existing.id ? updated : i));
      writeStored(key, nextIdeas);
      return updated;
    }

    const created: IdeaItem = {
      id: `idea-${Date.now()}`,
      title,
      problem,
      proposedSolution,
      benefit,
      attachments: input.attachments,
      status: input.submit ? 'Pending Approval' : 'Draft',
      authorId: String(user.id),
      authorName: user.userName,
      authorEmail: user.email,
      collaborators: [],
      likedByUserIds: [],
      likesCount: 0,
      comments: [],
      createdAt: now,
      updatedAt: now,
    };

    writeStored(key, [created, ...ideas]);
    return created;
  },

  async toggleIdeaLike(user: AuthUser, ideaId: string): Promise<IdeaItem> {
    await delay(80);
    const key = storageKey('ideas', user);
    const ideas = readStored(key, () => createInitialIdeas(user));
    const userId = String(user.id);
    let updated: IdeaItem | null = null;

    const next = ideas.map((item) => {
      if (item.id !== ideaId) return item;
      const alreadyLiked = item.likedByUserIds.includes(userId);
      const likedByUserIds = alreadyLiked
        ? item.likedByUserIds.filter((id) => id !== userId)
        : [...item.likedByUserIds, userId];
      updated = {
        ...item,
        likedByUserIds,
        likesCount: likedByUserIds.length,
      };
      return updated;
    });

    if (!updated) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Idea not found.');
    }

    writeStored(key, next);
    return updated;
  },

  async addIdeaComment(user: AuthUser, ideaId: string, body: string): Promise<IdeaItem> {
    return mockWorkspaceService.addIdeaThreadPost(user, {
      ideaId,
      postType: 'comment',
      body,
      attachments: [],
    });
  },

  async joinIdeaCollaboration(user: AuthUser, ideaId: string): Promise<IdeaItem> {
    await delay(100);
    const key = storageKey('ideas', user);
    const ideas = readStored(key, () => createInitialIdeas(user));
    const target = ideas.find((i) => i.id === ideaId);
    if (!target) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Idea not found.');
    }
    if (target.status !== 'Approved by Admin') {
      throw new ApiClientError(
        403,
        'COLLABORATION_CLOSED',
        'Collaboration is only open while an idea is Approved by Admin.',
      );
    }
    if (isIdeaCollaborator(target, user)) {
      return target;
    }

    const updated: IdeaItem = {
      ...target,
      collaborators: [
        ...target.collaborators,
        {
          userId: String(user.id),
          name: user.userName,
          email: user.email,
          joinedAt: todayIsoDate(),
        },
      ],
      updatedAt: todayIsoDate(),
    };

    writeStored(
      key,
      ideas.map((i) => (i.id === ideaId ? updated : i)),
    );
    return updated;
  },

  async leaveIdeaCollaboration(user: AuthUser, ideaId: string): Promise<IdeaItem> {
    await delay(100);
    const key = storageKey('ideas', user);
    const ideas = readStored(key, () => createInitialIdeas(user));
    const target = ideas.find((i) => i.id === ideaId);
    if (!target) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Idea not found.');
    }
    if (target.status !== 'Approved by Admin') {
      throw new ApiClientError(
        403,
        'COLLABORATION_CLOSED',
        'Collaboration is closed once the idea moves to On Progress or Launched.',
      );
    }

    const userId = String(user.id);
    const updated: IdeaItem = {
      ...target,
      collaborators: target.collaborators.filter(
        (c) => c.userId !== userId && !sameEmail(c.email, user.email),
      ),
      updatedAt: todayIsoDate(),
    };

    writeStored(
      key,
      ideas.map((i) => (i.id === ideaId ? updated : i)),
    );
    return updated;
  },

  async addIdeaThreadPost(user: AuthUser, input: AddIdeaThreadPostInput): Promise<IdeaItem> {
    await delay(100);
    const trimmed = input.body.trim();
    const attachments = input.attachments ?? [];
    if (!trimmed && attachments.length === 0) {
      throw new ApiClientError(
        422,
        'VALIDATION_ERROR',
        'Please enter a message or attach a file.',
      );
    }

    const key = storageKey('ideas', user);
    const ideas = readStored(key, () => createInitialIdeas(user));
    const target = ideas.find((i) => i.id === input.ideaId);
    if (!target) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Idea not found.');
    }

    if (target.status === 'On Progress' || target.status === 'Launched') {
      throw new ApiClientError(
        403,
        'COLLABORATION_CLOSED',
        'Collaboration is closed for this idea. The thread remains readable.',
      );
    }

    if (
      target.status === 'Approved by Admin' &&
      !isIdeaOwner(target, user) &&
      !isIdeaCollaborator(target, user)
    ) {
      throw new ApiClientError(
        403,
        'FORBIDDEN',
        'Join as collaborator to post comments or suggestions on this idea.',
      );
    }

    const updated: IdeaItem = {
      ...target,
      comments: [
        ...target.comments,
        {
          id: `ic-${Date.now()}`,
          ideaId: target.id,
          authorId: String(user.id),
          authorName: user.userName,
          authorEmail: user.email,
          postType: input.postType,
          body: trimmed,
          attachments,
          createdAt: todayIsoDate(),
        },
      ],
      updatedAt: todayIsoDate(),
    };

    writeStored(
      key,
      ideas.map((i) => (i.id === target.id ? updated : i)),
    );
    return updated;
  },

  async updateIdeaThreadPost(
    user: AuthUser,
    input: UpdateIdeaThreadPostInput,
  ): Promise<IdeaItem> {
    await delay(100);
    const trimmed = input.body.trim();
    const key = storageKey('ideas', user);
    const ideas = readStored(key, () => createInitialIdeas(user));
    const target = ideas.find((i) => i.id === input.ideaId);
    if (!target) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Idea not found.');
    }

    if (target.status === 'On Progress' || target.status === 'Launched') {
      throw new ApiClientError(
        403,
        'COLLABORATION_CLOSED',
        'Collaboration is closed for this idea. Comments can no longer be edited.',
      );
    }

    const comment = target.comments.find((c) => c.id === input.commentId);
    if (!comment) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Comment not found.');
    }

    const isAuthor =
      String(comment.authorId) === String(user.id) ||
      sameEmail(comment.authorEmail, user.email);
    if (!isAuthor) {
      throw new ApiClientError(
        403,
        'FORBIDDEN',
        'You can only edit your own comments or suggestions.',
      );
    }

    const nextAttachments = input.attachments ?? comment.attachments;
    if (!trimmed && nextAttachments.length === 0) {
      throw new ApiClientError(
        422,
        'VALIDATION_ERROR',
        'Please enter a message or keep an attached file.',
      );
    }

    const today = todayIsoDate();
    const updated: IdeaItem = {
      ...target,
      comments: target.comments.map((c) =>
        c.id === input.commentId
          ? {
              ...c,
              body: trimmed,
              attachments: nextAttachments,
              updatedAt: today,
            }
          : c,
      ),
      updatedAt: today,
    };

    writeStored(
      key,
      ideas.map((i) => (i.id === target.id ? updated : i)),
    );
    return updated;
  },

  async deleteIdeaThreadPost(
    user: AuthUser,
    input: DeleteIdeaThreadPostInput,
  ): Promise<IdeaItem> {
    await delay(100);
    const key = storageKey('ideas', user);
    const ideas = readStored(key, () => createInitialIdeas(user));
    const target = ideas.find((i) => i.id === input.ideaId);
    if (!target) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Idea not found.');
    }

    if (target.status === 'On Progress' || target.status === 'Launched') {
      throw new ApiClientError(
        403,
        'COLLABORATION_CLOSED',
        'Collaboration is closed for this idea. Comments can no longer be deleted.',
      );
    }

    const comment = target.comments.find((c) => c.id === input.commentId);
    if (!comment) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Comment not found.');
    }

    const isAuthor =
      String(comment.authorId) === String(user.id) ||
      sameEmail(comment.authorEmail, user.email);
    if (!isAuthor) {
      throw new ApiClientError(
        403,
        'FORBIDDEN',
        'You can only delete your own comments or suggestions.',
      );
    }

    const updated: IdeaItem = {
      ...target,
      comments: target.comments.filter((c) => c.id !== input.commentId),
      updatedAt: todayIsoDate(),
    };

    writeStored(
      key,
      ideas.map((i) => (i.id === target.id ? updated : i)),
    );
    return updated;
  },

  async decideIdeaSuggestion(
    user: AuthUser,
    input: DecideIdeaSuggestionInput,
  ): Promise<IdeaItem> {
    await delay(100);
    const key = storageKey('ideas', user);
    const ideas = readStored(key, () => createInitialIdeas(user));
    const target = ideas.find((i) => i.id === input.ideaId);
    if (!target) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Idea not found.');
    }
    if (!isIdeaOwner(target, user)) {
      throw new ApiClientError(
        403,
        'FORBIDDEN',
        'Only the idea owner can accept or defer suggestions.',
      );
    }
    if (target.status !== 'Approved by Admin') {
      throw new ApiClientError(
        403,
        'COLLABORATION_CLOSED',
        'Suggestion decisions can only be updated while collaboration is open.',
      );
    }

    const commentExists = target.comments.some(
      (c) => c.id === input.commentId && c.postType === 'suggestion',
    );
    if (!commentExists) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Suggestion not found.');
    }

    const updated: IdeaItem = {
      ...target,
      comments: target.comments.map((c) =>
        c.id === input.commentId
          ? {
              ...c,
              suggestionDecision: input.decision,
              decisionAt: todayIsoDate(),
            }
          : c,
      ),
      updatedAt: todayIsoDate(),
    };

    writeStored(
      key,
      ideas.map((i) => (i.id === target.id ? updated : i)),
    );
    return updated;
  },

  async deleteIdea(user: AuthUser, ideaId: string): Promise<void> {
    await delay(100);
    const key = storageKey('ideas', user);
    const ideas = readStored(key, () => createInitialIdeas(user));
    const target = ideas.find((i) => i.id === ideaId);
    if (!target) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Idea not found.');
    }
    if (!isIdeaOwner(target, user)) {
      throw new ApiClientError(403, 'FORBIDDEN', 'You can only delete your own ideas.');
    }
    if (
      target.status === 'Approved by Admin' ||
      target.status === 'On Progress' ||
      target.status === 'Launched'
    ) {
      throw new ApiClientError(
        403,
        'FORBIDDEN',
        'Approved, in-progress, and launched ideas cannot be deleted.',
      );
    }
    writeStored(
      key,
      ideas.filter((i) => i.id !== ideaId),
    );
  },

  async getProjects(user: AuthUser): Promise<ProjectItem[]> {
    await delay(MOCK_LATENCY_MS);
    return readStored(storageKey('projects', user), () =>
      createInitialProjects(user),
    );
  },

  async getProjectById(user: AuthUser, projectId: string): Promise<ProjectItem> {
    await delay(MOCK_LATENCY_MS);
    const projects = readStored(storageKey('projects', user), () =>
      createInitialProjects(user),
    );
    const project = projects.find((p) => p.id === projectId);
    if (!project) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Project could not be found.');
    }
    return project;
  },

  async getTeamDirectory(_user: AuthUser): Promise<TeamDirectoryMember[]> {
    await delay(60);
    return MOCK_TEAM_DIRECTORY;
  },

  async addProjectTeamMember(
    user: AuthUser,
    projectId: string,
    member: { name: string; email: string; role: ProjectRole },
  ): Promise<ProjectItem> {
    await delay(100);
    const key = storageKey('projects', user);
    const projects = readStored(key, () => createInitialProjects(user));
    const project = projects.find((p) => p.id === projectId);
    if (!project) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Project not found.');
    }
    assertCaptain(project, user);

    const cleanEmail = member.email.trim();
    const cleanName = member.name.trim();
    if (!cleanEmail || !cleanName) {
      throw new ApiClientError(422, 'VALIDATION_ERROR', 'Member name and email are required.');
    }

    const exists = project.team.some((m) => sameEmail(m.email, cleanEmail));
    if (exists) {
      throw new ApiClientError(409, 'DUPLICATE_MEMBER', 'This teammate is already on the project.');
    }

    const updated: ProjectItem = {
      ...project,
      team: [
        ...project.team,
        {
          userId: `usr-${Date.now()}`,
          name: cleanName,
          email: cleanEmail,
          role: member.role === 'Captain' ? 'Assignee' : member.role,
          joinedAt: todayIsoDate(),
        },
      ],
      activity: appendActivity(
        project,
        user,
        'Team updated',
        `Added ${cleanName} (${member.role === 'Captain' ? 'Assignee' : member.role}) to the project team.`,
      ),
    };

    writeStored(
      key,
      projects.map((p) => (p.id === projectId ? updated : p)),
    );
    return updated;
  },

  async removeProjectTeamMember(
    user: AuthUser,
    projectId: string,
    memberEmail: string,
  ): Promise<ProjectItem> {
    await delay(100);
    const key = storageKey('projects', user);
    const projects = readStored(key, () => createInitialProjects(user));
    const project = projects.find((p) => p.id === projectId);
    if (!project) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Project not found.');
    }
    assertCaptain(project, user);

    if (sameEmail(project.captainEmail, memberEmail)) {
      throw new ApiClientError(
        422,
        'INVALID_OPERATION',
        'Project captain cannot be removed from the team.',
      );
    }

    const target = project.team.find((m) => sameEmail(m.email, memberEmail));
    const updated: ProjectItem = {
      ...project,
      team: project.team.filter((m) => !sameEmail(m.email, memberEmail)),
      activity: appendActivity(
        project,
        user,
        'Team updated',
        `Removed ${target?.name ?? memberEmail} from the project team.`,
      ),
    };

    writeStored(
      key,
      projects.map((p) => (p.id === projectId ? updated : p)),
    );
    return updated;
  },

  async assignProjectSubstage(
    user: AuthUser,
    input: AssignSubstageInput,
  ): Promise<ProjectItem> {
    await delay(120);
    const key = storageKey('projects', user);
    const projects = readStored(key, () => createInitialProjects(user));
    const project = projects.find((p) => p.id === input.projectId);
    if (!project) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Project not found.');
    }
    assertCaptain(project, user);

    const title = input.title.trim();
    if (!title || !input.assigneeEmail.trim() || !input.eta) {
      throw new ApiClientError(
        422,
        'VALIDATION_ERROR',
        'Substage title, assignee, and ETA date are required.',
      );
    }

    const assignee =
      project.team.find((m) => sameEmail(m.email, input.assigneeEmail)) ??
      MOCK_TEAM_DIRECTORY.find((d) => sameEmail(d.email, input.assigneeEmail));
    const assigneeName = assignee?.name ?? input.assigneeEmail.split('@')[0];

    let nextSubstages = project.substages;
    let detailText = '';

    if (input.substageId) {
      nextSubstages = project.substages.map((s) =>
        s.id === input.substageId
          ? {
              ...s,
              stageNumber: input.stageNumber,
              title,
              description: input.description.trim(),
              assigneeEmail: input.assigneeEmail.trim(),
              assigneeName,
              eta: input.eta,
              requiresDocument: input.requiresDocument,
              status: s.status === 'Pending' ? 'In Progress' : s.status,
            }
          : s,
      );
      detailText = `Reassigned "${title}" to ${assigneeName} (ETA ${input.eta}).`;
    } else {
      nextSubstages = [
        ...project.substages,
        {
          id: `sub-${Date.now()}`,
          projectId: project.id,
          stageNumber: input.stageNumber,
          title,
          description: input.description.trim(),
          assigneeEmail: input.assigneeEmail.trim(),
          assigneeName,
          eta: input.eta,
          status: 'In Progress',
          requiresDocument: input.requiresDocument,
        },
      ];
      detailText = `Assigned "${title}" (Stage ${input.stageNumber}) to ${assigneeName}, due ${input.eta}.`;
    }

    const updated: ProjectItem = {
      ...project,
      substages: nextSubstages,
      activity: appendActivity(project, user, 'Substage assigned', detailText),
    };

    writeStored(
      key,
      projects.map((p) => (p.id === project.id ? updated : p)),
    );
    return updated;
  },

  async submitSubstageWork(
    user: AuthUser,
    input: SubmitSubstageWorkInput,
  ): Promise<ProjectItem> {
    await delay(120);
    const key = storageKey('projects', user);
    const projects = readStored(key, () => createInitialProjects(user));
    const project = projects.find((p) => p.id === input.projectId);
    if (!project) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Project not found.');
    }

    const substage = project.substages.find((s) => s.id === input.substageId);
    if (!substage) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Substage not found.');
    }

    const isAssignee = sameEmail(substage.assigneeEmail, user.email);
    const isCaptain = resolveUserProjectRole(project, user) === 'Captain';
    if (!isAssignee && !isCaptain) {
      throw new ApiClientError(
        403,
        'FORBIDDEN',
        'Only the assigned teammate can submit work for this substage.',
      );
    }

    const cleanComment = input.comment.trim();
    if (substage.requiresDocument && !input.document) {
      throw new ApiClientError(
        422,
        'VALIDATION_ERROR',
        'This substage requires uploading the required document before submitting.',
      );
    }
    if (!input.document && !cleanComment) {
      throw new ApiClientError(
        422,
        'VALIDATION_ERROR',
        'Please upload the required document or include a work comment.',
      );
    }

    const now = todayIsoDate();
    let nextFiles = project.files;
    let submittedFile: ProjectFile | undefined = substage.submittedDocument;

    if (input.document) {
      submittedFile = {
        ...input.document,
        uploadedByName: user.userName,
        uploadedByEmail: user.email,
        uploadedAt: now,
        stageNumber: substage.stageNumber,
      };
      nextFiles = [submittedFile, ...project.files];
    }

    const nextSubstages = project.substages.map((s) =>
      s.id === substage.id
        ? {
            ...s,
            status: 'Submitted' as const,
            submissionComment: cleanComment || undefined,
            submittedDocument: submittedFile,
            submittedAt: now,
          }
        : s,
    );

    const updated: ProjectItem = {
      ...project,
      substages: nextSubstages,
      files: nextFiles,
      activity: appendActivity(
        project,
        user,
        'Work submitted',
        `Submitted "${substage.title}"${submittedFile ? ` with ${submittedFile.name}` : ''}.`,
      ),
    };

    writeStored(
      key,
      projects.map((p) => (p.id === project.id ? updated : p)),
    );
    return updated;
  },

  async reviewSubstage(user: AuthUser, input: ReviewSubstageInput): Promise<ProjectItem> {
    await delay(120);
    const key = storageKey('projects', user);
    const projects = readStored(key, () => createInitialProjects(user));
    const project = projects.find((p) => p.id === input.projectId);
    if (!project) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Project not found.');
    }
    assertCaptain(project, user);

    const substage = project.substages.find((s) => s.id === input.substageId);
    if (!substage) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Substage not found.');
    }

    const cleanNote = input.note.trim();
    if (input.decision === 'return' && !cleanNote) {
      throw new ApiClientError(
        422,
        'VALIDATION_ERROR',
        'Please include feedback explaining what changes are needed when returning work.',
      );
    }

    const now = todayIsoDate();
    const nextStatus = input.decision === 'approve' ? 'Approved' : 'Returned';

    const updated: ProjectItem = {
      ...project,
      substages: project.substages.map((s) =>
        s.id === substage.id
          ? {
              ...s,
              status: nextStatus,
              reviewNote: cleanNote || undefined,
              reviewedAt: now,
            }
          : s,
      ),
      activity: appendActivity(
        project,
        user,
        input.decision === 'approve' ? 'Substage approved' : 'Substage returned',
        `${input.decision === 'approve' ? 'Approved' : 'Returned'} "${substage.title}"${cleanNote ? `: ${cleanNote}` : '.'}`,
      ),
    };

    writeStored(
      key,
      projects.map((p) => (p.id === project.id ? updated : p)),
    );
    return updated;
  },

  async holdProject(user: AuthUser, projectId: string, reason: string): Promise<ProjectItem> {
    await delay(100);
    const key = storageKey('projects', user);
    const projects = readStored(key, () => createInitialProjects(user));
    const project = projects.find((p) => p.id === projectId);
    if (!project) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Project not found.');
    }
    assertCaptain(project, user);

    const cleanReason = reason.trim();
    if (!cleanReason) {
      throw new ApiClientError(
        422,
        'VALIDATION_ERROR',
        'Please enter a short reason for placing the project on hold.',
      );
    }

    const updated: ProjectItem = {
      ...project,
      status: 'On Hold',
      health: 'Delayed',
      holdReason: cleanReason,
      activity: appendActivity(project, user, 'Project placed on hold', cleanReason),
    };

    writeStored(
      key,
      projects.map((p) => (p.id === projectId ? updated : p)),
    );
    return updated;
  },

  async resumeProject(user: AuthUser, projectId: string): Promise<ProjectItem> {
    await delay(100);
    const key = storageKey('projects', user);
    const projects = readStored(key, () => createInitialProjects(user));
    const project = projects.find((p) => p.id === projectId);
    if (!project) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Project not found.');
    }
    assertCaptain(project, user);

    const updated: ProjectItem = {
      ...project,
      status: project.stage === 8 ? 'Launched' : 'Active',
      health: 'On Track',
      holdReason: undefined,
      activity: appendActivity(
        project,
        user,
        'Project resumed',
        `Resumed project execution in Stage ${project.stage} (${getStageLabel(project.stage)}).`,
      ),
    };

    writeStored(
      key,
      projects.map((p) => (p.id === projectId ? updated : p)),
    );
    return updated;
  },

  async moveProjectStage(
    user: AuthUser,
    projectId: string,
    targetStage: ProjectStageNumber,
  ): Promise<ProjectItem> {
    await delay(120);
    const key = storageKey('projects', user);
    const projects = readStored(key, () => createInitialProjects(user));
    const project = projects.find((p) => p.id === projectId);
    if (!project) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Project not found.');
    }
    assertCaptain(project, user);

    const today = todayIsoDate();
    const nextStatus =
      targetStage === 8
        ? 'Launched'
        : project.status === 'On Hold'
          ? 'On Hold'
          : 'Active';

    const updated: ProjectItem = {
      ...project,
      stage: targetStage,
      status: nextStatus,
      health: targetStage === 8 ? 'On Track' : project.health,
      timeline: project.timeline.map((m) => ({
        ...m,
        completedDate:
          m.stageNumber < targetStage || (targetStage === 8 && m.stageNumber === 8)
            ? m.completedDate ?? today
            : undefined,
      })),
      activity: appendActivity(
        project,
        user,
        'Stage moved',
        `Moved project to Stage ${targetStage} (${getStageLabel(targetStage)}).`,
      ),
    };

    writeStored(
      key,
      projects.map((p) => (p.id === projectId ? updated : p)),
    );
    return updated;
  },

  async addProjectComment(user: AuthUser, projectId: string, body: string): Promise<ProjectItem> {
    await delay(100);
    const trimmed = body.trim();
    if (!trimmed) {
      throw new ApiClientError(422, 'VALIDATION_ERROR', 'Please enter a comment.');
    }

    const key = storageKey('projects', user);
    const projects = readStored(key, () => createInitialProjects(user));
    const project = projects.find((p) => p.id === projectId);
    if (!project) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Project not found.');
    }

    const updated: ProjectItem = {
      ...project,
      comments: [
        ...project.comments,
        {
          id: `pc-${Date.now()}`,
          projectId,
          authorName: user.userName,
          authorEmail: user.email,
          body: trimmed,
          createdAt: todayIsoDate(),
        },
      ],
      activity: appendActivity(project, user, 'Comment posted', trimmed),
    };

    writeStored(
      key,
      projects.map((p) => (p.id === projectId ? updated : p)),
    );
    return updated;
  },

  async uploadProjectFile(
    user: AuthUser,
    projectId: string,
    file: { name: string; sizeBytes: number; type: string; stageNumber?: ProjectStageNumber },
  ): Promise<ProjectItem> {
    await delay(100);
    const key = storageKey('projects', user);
    const projects = readStored(key, () => createInitialProjects(user));
    const project = projects.find((p) => p.id === projectId);
    if (!project) {
      throw new ApiClientError(404, 'NOT_FOUND', 'Project not found.');
    }

    const newFile: ProjectFile = {
      id: `pf-${Date.now()}`,
      name: file.name,
      sizeBytes: file.sizeBytes,
      type: file.type || 'application/octet-stream',
      uploadedByName: user.userName,
      uploadedByEmail: user.email,
      uploadedAt: todayIsoDate(),
      stageNumber: file.stageNumber ?? project.stage,
    };

    const updated: ProjectItem = {
      ...project,
      files: [newFile, ...project.files],
      activity: appendActivity(
        project,
        user,
        'File uploaded',
        `Uploaded ${newFile.name} to Stage ${newFile.stageNumber}.`,
      ),
    };

    writeStored(
      key,
      projects.map((p) => (p.id === projectId ? updated : p)),
    );
    return updated;
  },

  async listArticles(_user: AuthUser, _params: ArticlesListParams): Promise<ArticlesListResult> {
    throw new ApiClientError(501, 'NOT_IMPLEMENTED', 'Articles require the real backend API.');
  },

  async getArticleById(
    _user: AuthUser,
    _articleId: string,
    _signal?: AbortSignal,
  ): Promise<ArticleItem> {
    throw new ApiClientError(501, 'NOT_IMPLEMENTED', 'Articles require the real backend API.');
  },

  async createArticle(_user: AuthUser, _input: CreateArticleInput): Promise<ArticleItem> {
    throw new ApiClientError(501, 'NOT_IMPLEMENTED', 'Articles require the real backend API.');
  },

  async updateArticle(
    _user: AuthUser,
    _articleId: string,
    _input: UpdateArticleInput,
  ): Promise<ArticleItem> {
    throw new ApiClientError(501, 'NOT_IMPLEMENTED', 'Articles require the real backend API.');
  },

  async deleteArticle(_user: AuthUser, _articleId: string): Promise<void> {
    throw new ApiClientError(501, 'NOT_IMPLEMENTED', 'Articles require the real backend API.');
  },

  async toggleArticleLikeState(
    _user: AuthUser,
    _articleId: string,
  ): Promise<ArticleLikeResult> {
    throw new ApiClientError(501, 'NOT_IMPLEMENTED', 'Articles require the real backend API.');
  },

  async getArticleComments(
    _user: AuthUser,
    _articleId: string,
    _signal?: AbortSignal,
  ): Promise<GetArticleCommentsResult> {
    throw new ApiClientError(501, 'NOT_IMPLEMENTED', 'Articles require the real backend API.');
  },

  async postArticleComment(
    _user: AuthUser,
    _articleId: string,
    _body: string,
  ): Promise<ArticleCommentMutationResult> {
    throw new ApiClientError(501, 'NOT_IMPLEMENTED', 'Articles require the real backend API.');
  },

  async editArticleComment(
    _user: AuthUser,
    _articleId: string,
    _commentId: string,
    _body: string,
  ): Promise<ArticleCommentMutationResult> {
    throw new ApiClientError(501, 'NOT_IMPLEMENTED', 'Articles require the real backend API.');
  },

  async removeArticleComment(
    _user: AuthUser,
    _articleId: string,
    _commentId: string,
  ): Promise<DeleteArticleCommentResult> {
    throw new ApiClientError(501, 'NOT_IMPLEMENTED', 'Articles require the real backend API.');
  },
};
