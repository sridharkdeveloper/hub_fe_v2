import {
  createSeedArticles,
  createSeedDocuments,
  createSeedIdeas,
  createSeedProjects,
  DEFAULT_HUB_SETTINGS,
  INITIAL_EMPLOYEES,
  ROLE_PRESETS,
  STAGES,
} from '../data/seedData';
import {
  ActivityLogEntry,
  AppPersistedState,
  ArticleAttachmentItem,
  ArticleCommentItem,
  ArticleItem,
  ArticleStatus,
  ArticleTopic,
  DirectoryEmployee,
  DocumentValidationStatus,
  HubSettings,
  IdeaItem,
  IdeaStatus,
  Project,
  ProjectDocument,
  ProjectMember,
  ProjectStatus,
  RoleSession,
  SimulatedEmail,
  StageDefinition,
  StageId,
  SubstageStatus,
} from '../types';
import {
  buildAllSubstagesMap,
  countWorkingDaysBetween,
  getCaptain,
  getTodayISO,
} from '../utils/workflow';

const STORAGE_KEY = 'ai-hub-tracker-state-v2';
const SESSION_KEY = 'ai-hub-role-session-v1';

export interface StorageAdapter {
  readState(): AppPersistedState | null;
  writeState(state: AppPersistedState): void;
  readSession(): RoleSession | null;
  writeSession(session: RoleSession): void;
}

class LocalStorageAdapter implements StorageAdapter {
  readState(): AppPersistedState | null {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as AppPersistedState;
    } catch {
      return null;
    }
  }

  writeState(state: AppPersistedState): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues
    }
  }

  readSession(): RoleSession | null {
    try {
      const raw = window.localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as RoleSession;
    } catch {
      return null;
    }
  }

  writeSession(session: RoleSession): void {
    try {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      // Ignore storage quota issues
    }
  }
}

const VALID_ARTICLE_TOPICS: readonly ArticleTopic[] = [
  'Engineering',
  'AI Workflows',
  'Product',
  'Architecture',
];

function categoryToArticleTopic(category?: ArticleItem['category']): ArticleTopic {
  switch (category) {
    case 'AI Evolution':
      return 'AI Workflows';
    case 'Release Update':
      return 'Product';
    case 'Architecture Note':
      return 'Architecture';
    case 'Retrospective':
    default:
      return 'Engineering';
  }
}

export function articleTopicToCategory(topic: ArticleTopic): ArticleItem['category'] {
  switch (topic) {
    case 'AI Workflows':
      return 'AI Evolution';
    case 'Product':
      return 'Release Update';
    case 'Architecture':
      return 'Architecture Note';
    case 'Engineering':
    default:
      return 'Retrospective';
  }
}

function normalizeArticle(article: ArticleItem): ArticleItem {
  const topic: ArticleTopic =
    article.topic && VALID_ARTICLE_TOPICS.includes(article.topic)
      ? article.topic
      : categoryToArticleTopic(article.category);
  const status: ArticleStatus =
    article.status === 'Pending Approval' ||
    article.status === 'Published' ||
    article.status === 'Rejected'
      ? article.status
      : 'Published';
  const likedBy = Array.isArray(article.likedBy)
    ? Array.from(new Set(article.likedBy.map((e) => e.trim().toLowerCase()).filter(Boolean)))
    : [];
  const comments: ArticleCommentItem[] = Array.isArray(article.comments)
    ? article.comments
    : [];
  const attachments: ArticleAttachmentItem[] = Array.isArray(article.attachments)
    ? article.attachments
    : [];
  return {
    ...article,
    topic,
    status,
    likedBy,
    comments,
    attachments,
    tags: Array.isArray(article.tags) ? article.tags : [],
  };
}

export function createDefaultState(): AppPersistedState {
  return {
    projects: createSeedProjects(),
    ideas: createSeedIdeas(),
    employees: structuredClone(INITIAL_EMPLOYEES),
    documents: createSeedDocuments(),
    articles: createSeedArticles(),
    settings: structuredClone(DEFAULT_HUB_SETTINGS),
    stages: structuredClone(STAGES),
    activityLog: [],
    simulatedEmails: [],
  };
}

class HubDataService {
  private adapter: StorageAdapter;

  constructor(adapter: StorageAdapter) {
    this.adapter = adapter;
  }

  getInitialState(): AppPersistedState {
    const stored = this.adapter.readState();
    const defaults = createDefaultState();
    if (!stored) {
      this.adapter.writeState(defaults);
      return defaults;
    }
    const storedProjects =
      Array.isArray(stored.projects) && stored.projects.length > 0
        ? stored.projects
        : defaults.projects;
    const seedProjectsById = new Map(defaults.projects.map((p) => [p.id, p]));
    const normalizedProjects: Project[] = storedProjects.map((p) => {
      if (Array.isArray(p.likedBy)) {
        return {
          ...p,
          likedBy: Array.from(new Set(p.likedBy.map((e) => e.trim().toLowerCase()).filter(Boolean))),
        };
      }
      const fallback = seedProjectsById.get(p.id);
      return {
        ...p,
        likedBy: fallback?.likedBy ? [...fallback.likedBy] : [],
      };
    });

    const storedIdeas = Array.isArray(stored.ideas) ? stored.ideas : defaults.ideas;
    const seedIdeasById = new Map(defaults.ideas.map((i) => [i.id, i]));
    const normalizedIdeas: IdeaItem[] = storedIdeas.map((idea) => {
      if (Array.isArray(idea.likedBy)) {
        const cleanLikedBy = Array.from(
          new Set(idea.likedBy.map((e) => e.trim().toLowerCase()).filter(Boolean)),
        );
        return {
          ...idea,
          likedBy: cleanLikedBy,
          votes: cleanLikedBy.length,
        };
      }
      const fallback = seedIdeasById.get(idea.id);
      const resetLikedBy = fallback?.likedBy ? [...fallback.likedBy] : [];
      return {
        ...idea,
        likedBy: resetLikedBy,
        votes: resetLikedBy.length,
      };
    });

    const storedArticles = Array.isArray(stored.articles) ? stored.articles : defaults.articles;

    return {
      projects: normalizedProjects,
      ideas: normalizedIdeas,
      employees:
        Array.isArray(stored.employees) && stored.employees.length > 0
          ? stored.employees
          : defaults.employees,
      documents: Array.isArray(stored.documents) ? stored.documents : defaults.documents,
      articles: storedArticles.map(normalizeArticle),
      settings: stored.settings ? { ...DEFAULT_HUB_SETTINGS, ...stored.settings } : defaults.settings,
      stages: Array.isArray(stored.stages) && stored.stages.length > 0 ? stored.stages : defaults.stages,
      activityLog: Array.isArray(stored.activityLog) ? stored.activityLog : [],
      simulatedEmails: Array.isArray(stored.simulatedEmails) ? stored.simulatedEmails : [],
    };
  }

  persistState(state: AppPersistedState): void {
    this.adapter.writeState(state);
  }

  getSession(): RoleSession {
    const stored = this.adapter.readSession();
    if (stored && stored.role && stored.userEmail) return stored;
    return ROLE_PRESETS.Admin;
  }

  saveSession(session: RoleSession): void {
    this.adapter.writeSession(session);
  }

  // Domain helpers returning immutable updated AppPersistedState (ready for REST API calls)

  createProject(
    state: AppPersistedState,
    input: {
      name: string;
      description: string;
      stage: StageId;
      captain?: DirectoryEmployee;
      sourceIdeaId?: string;
    },
  ): { state: AppPersistedState; project: Project } {
    const now = getTodayISO();
    const members: ProjectMember[] = input.captain
      ? [
          {
            id: `pm-${Date.now()}`,
            employeeId: input.captain.id,
            name: input.captain.name,
            role: input.captain.role,
            email: input.captain.email,
            functionalTeam: input.captain.functionalTeam,
            isCaptain: true,
          },
        ]
      : [];

    const newProject: Project = {
      id: `proj-${Date.now()}`,
      name: input.name,
      description: input.description,
      currentStage: input.stage,
      status: 'Active',
      stageStartedAt: now,
      slaPausedDays: 0,
      gateStatus: 'Pending',
      substagesByStage: buildAllSubstagesMap(state.stages, input.stage, members, now),
      members,
      overrideLog: [],
      likedBy: [],
      sourceIdeaId: input.sourceIdeaId,
      createdAt: now,
    };

    const nextState: AppPersistedState = {
      ...state,
      projects: [newProject, ...state.projects],
    };
    this.persistState(nextState);
    return { state: nextState, project: newProject };
  }

  updateProjectMeta(
    state: AppPersistedState,
    projectId: string,
    updates: { name: string; description: string },
  ): AppPersistedState {
    const nextState: AppPersistedState = {
      ...state,
      projects: state.projects.map((p) =>
        p.id === projectId
          ? { ...p, name: updates.name, description: updates.description }
          : p,
      ),
    };
    this.persistState(nextState);
    return nextState;
  }

  setProjectStatus(
    state: AppPersistedState,
    projectId: string,
    nextStatus: ProjectStatus,
    details?: { reason?: string; resumeDate?: string },
  ): AppPersistedState {
    const today = getTodayISO();
    const nextState: AppPersistedState = {
      ...state,
      projects: state.projects.map((p) => {
        if (p.id !== projectId) return p;

        if (nextStatus === 'On Hold') {
          return {
            ...p,
            status: 'On Hold',
            onHoldSince: p.status === 'On Hold' ? p.onHoldSince || today : today,
            onHoldReason: details?.reason || p.onHoldReason || 'Paused by administrator',
            resumeDate: details?.resumeDate || p.resumeDate || today,
          };
        }

        if (nextStatus === 'Active') {
          const additionalPaused =
            p.status === 'On Hold' && p.onHoldSince
              ? countWorkingDaysBetween(p.onHoldSince, today)
              : 0;
          return {
            ...p,
            status: 'Active',
            slaPausedDays: (p.slaPausedDays || 0) + additionalPaused,
            onHoldSince: undefined,
            onHoldReason: undefined,
            resumeDate: undefined,
            cancelledReason: undefined,
            completedAt: undefined,
          };
        }

        if (nextStatus === 'Cancelled') {
          return {
            ...p,
            status: 'Cancelled',
            cancelledReason: details?.reason || 'Cancelled',
          };
        }

        return {
          ...p,
          status: 'Completed',
          completedAt: today,
        };
      }),
    };
    this.persistState(nextState);
    return nextState;
  }

  archiveProject(state: AppPersistedState, projectId: string): AppPersistedState {
    const today = getTodayISO();
    const nextState: AppPersistedState = {
      ...state,
      projects: state.projects.map((p) =>
        p.id === projectId ? { ...p, isArchived: true, archivedAt: today } : p,
      ),
    };
    this.persistState(nextState);
    return nextState;
  }

  restoreArchivedProject(state: AppPersistedState, projectId: string): AppPersistedState {
    const nextState: AppPersistedState = {
      ...state,
      projects: state.projects.map((p) =>
        p.id === projectId ? { ...p, isArchived: false, archivedAt: undefined } : p,
      ),
    };
    this.persistState(nextState);
    return nextState;
  }

  transitionSubstage(
    state: AppPersistedState,
    payload: {
      projectId: string;
      stageId: StageId;
      substageId: string;
      nextStatus: SubstageStatus;
      actor: RoleSession;
      comment?: string;
    },
  ): AppPersistedState {
    const today = getTodayISO();
    const nextState: AppPersistedState = {
      ...state,
      projects: state.projects.map((p) => {
        if (p.id !== payload.projectId) return p;
        const list = p.substagesByStage[payload.stageId] || [];
        const updatedList = list.map((sub) => {
          if (sub.id !== payload.substageId) return sub;
          return {
            ...sub,
            status: payload.nextStatus,
            reworkComment:
              payload.nextStatus === 'In Progress' && payload.comment
                ? payload.comment
                : payload.nextStatus === 'Approved'
                  ? undefined
                  : sub.reworkComment,
            reviewedBy: payload.nextStatus === 'Approved' ? payload.actor.userName : sub.reviewedBy,
            updatedAt: today,
            history: [
              {
                id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                timestamp: today,
                actorName: payload.actor.userName,
                actorRole: payload.actor.role,
                action: payload.comment
                  ? `Rework -> ${payload.nextStatus}`
                  : `Moved to ${payload.nextStatus}`,
                comment: payload.comment,
              },
              ...sub.history,
            ],
          };
        });

        const nextGateStatus =
          payload.nextStatus !== 'Approved' && p.gateStatus === 'Approved'
            ? 'Pending'
            : p.gateStatus;

        return {
          ...p,
          gateStatus: nextGateStatus,
          substagesByStage: {
            ...p.substagesByStage,
            [payload.stageId]: updatedList,
          },
        };
      }),
    };
    this.persistState(nextState);
    return nextState;
  }

  assignSubstageMember(
    state: AppPersistedState,
    payload: {
      projectId: string;
      stageId: StageId;
      substageId: string;
      member: ProjectMember | null;
    },
  ): AppPersistedState {
    const today = getTodayISO();
    const nextState: AppPersistedState = {
      ...state,
      projects: state.projects.map((p) => {
        if (p.id !== payload.projectId) return p;
        const list = p.substagesByStage[payload.stageId] || [];
        return {
          ...p,
          substagesByStage: {
            ...p.substagesByStage,
            [payload.stageId]: list.map((sub) =>
              sub.id === payload.substageId
                ? {
                    ...sub,
                    assignedToEmail: payload.member?.email,
                    assignedToName: payload.member?.name,
                    updatedAt: today,
                  }
                : sub,
            ),
          },
        };
      }),
    };
    this.persistState(nextState);
    return nextState;
  }

  approveStageGate(
    state: AppPersistedState,
    projectId: string,
    actor: RoleSession,
  ): AppPersistedState {
    const today = getTodayISO();
    const nextState: AppPersistedState = {
      ...state,
      projects: state.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              gateStatus: 'Approved',
              gateApprovedBy: actor.userName,
              gateApprovedAt: today,
            }
          : p,
      ),
    };
    this.persistState(nextState);
    return nextState;
  }

  advanceApprovedStage(state: AppPersistedState, projectId: string): AppPersistedState {
    const today = getTodayISO();
    const nextState: AppPersistedState = {
      ...state,
      projects: state.projects.map((p) => {
        if (p.id !== projectId) return p;
        const currentIdx = state.stages.findIndex((s) => s.id === p.currentStage);
        if (currentIdx === -1 || currentIdx >= state.stages.length - 1) return p;
        const nextStage = state.stages[currentIdx + 1];
        const existingNextSubs = p.substagesByStage[nextStage.id];
        return {
          ...p,
          currentStage: nextStage.id,
          stageStartedAt: today,
          slaPausedDays: 0,
          gateStatus: 'Pending',
          gateApprovedBy: undefined,
          gateApprovedAt: undefined,
          substagesByStage: existingNextSubs
            ? p.substagesByStage
            : {
                ...p.substagesByStage,
                [nextStage.id]: buildAllSubstagesMap([nextStage], nextStage.id, p.members, today)[
                  nextStage.id
                ],
              },
        };
      }),
    };
    this.persistState(nextState);
    return nextState;
  }

  adminOverrideStage(
    state: AppPersistedState,
    payload: {
      projectId: string;
      targetStage: StageId;
      reason: string;
      actor: RoleSession;
    },
  ): AppPersistedState {
    const today = getTodayISO();
    const nextState: AppPersistedState = {
      ...state,
      projects: state.projects.map((p) => {
        if (p.id !== payload.projectId) return p;
        const targetDef = state.stages.find((s) => s.id === payload.targetStage);
        const existingSubs = p.substagesByStage[payload.targetStage];
        return {
          ...p,
          currentStage: payload.targetStage,
          stageStartedAt: today,
          slaPausedDays: 0,
          gateStatus: 'Pending',
          gateApprovedBy: undefined,
          gateApprovedAt: undefined,
          substagesByStage:
            existingSubs || !targetDef
              ? p.substagesByStage
              : {
                  ...p.substagesByStage,
                  [payload.targetStage]: buildAllSubstagesMap(
                    [targetDef],
                    targetDef.id,
                    p.members,
                    today,
                  )[targetDef.id],
                },
          overrideLog: [
            {
              id: `ovr-${Date.now()}`,
              fromStage: p.currentStage,
              toStage: payload.targetStage,
              reason: payload.reason,
              overriddenBy: payload.actor.userName,
              timestamp: today,
            },
            ...p.overrideLog,
          ],
        };
      }),
    };
    this.persistState(nextState);
    return nextState;
  }

  submitIdea(
    state: AppPersistedState,
    input: Omit<IdeaItem, 'id' | 'status' | 'votes' | 'likedBy' | 'createdAt'>,
  ): { state: AppPersistedState; idea: IdeaItem } {
    const idea: IdeaItem = {
      ...input,
      id: `idea-${Date.now()}`,
      status: 'Submitted',
      votes: 0,
      likedBy: [],
      createdAt: getTodayISO(),
    };
    const nextState: AppPersistedState = {
      ...state,
      ideas: [idea, ...state.ideas],
    };
    this.persistState(nextState);
    return { state: nextState, idea };
  }

  reviewIdeaWithReason(
    state: AppPersistedState,
    payload: {
      ideaId: string;
      status: Extract<IdeaStatus, 'Changes Requested' | 'Rejected'>;
      reason: string;
      actor: RoleSession;
    },
  ): AppPersistedState {
    const today = getTodayISO();
    const nextState: AppPersistedState = {
      ...state,
      ideas: state.ideas.map((idea) =>
        idea.id === payload.ideaId
          ? {
              ...idea,
              status: payload.status,
              reviewReason: payload.reason,
              reviewedBy: payload.actor.userName,
              reviewedAt: today,
            }
          : idea,
      ),
    };
    this.persistState(nextState);
    return nextState;
  }

  resubmitIdea(state: AppPersistedState, ideaId: string): AppPersistedState {
    const nextState: AppPersistedState = {
      ...state,
      ideas: state.ideas.map((idea) =>
        idea.id === ideaId ? { ...idea, status: 'Submitted' } : idea,
      ),
    };
    this.persistState(nextState);
    return nextState;
  }

  approveIdeaToProject(
    state: AppPersistedState,
    payload: {
      idea: IdeaItem;
      captain: DirectoryEmployee;
      actor: RoleSession;
    },
  ): { state: AppPersistedState; project: Project } {
    const today = getTodayISO();
    const initialStage = state.stages[0]?.id || 'Initiation';
    const created = this.createProject(state, {
      name: payload.idea.title,
      description: payload.idea.summary,
      stage: initialStage,
      captain: payload.captain,
      sourceIdeaId: payload.idea.id,
    });

    const nextState: AppPersistedState = {
      ...created.state,
      ideas: created.state.ideas.map((idea) =>
        idea.id === payload.idea.id
          ? {
              ...idea,
              status: 'Approved',
              assignedCaptainEmail: payload.captain.email,
              assignedCaptainName: payload.captain.name,
              promotedProjectId: created.project.id,
              reviewedBy: payload.actor.userName,
              reviewedAt: today,
            }
          : idea,
      ),
    };
    this.persistState(nextState);
    return { state: nextState, project: created.project };
  }

  archiveIdea(
    state: AppPersistedState,
    payload: { ideaId: string; actor: RoleSession },
  ): { state: AppPersistedState; error?: string } {
    const target = state.ideas.find((i) => i.id === payload.ideaId);
    if (!target) return { state };

    const actorEmail = payload.actor.userEmail.trim().toLowerCase();
    const isOwner = target.proposerEmail.trim().toLowerCase() === actorEmail;
    const isAdmin = payload.actor.role === 'Admin';

    if (!isAdmin && !isOwner) {
      return {
        state,
        error: 'Only the idea owner or an Admin can archive this idea.',
      };
    }

    if (target.status === 'Approved' && !isAdmin) {
      return {
        state,
        error: 'Once an idea has been approved, the owner cannot archive or unarchive it.',
      };
    }

    const today = getTodayISO();
    const nextState: AppPersistedState = {
      ...state,
      ideas: state.ideas.map((i) =>
        i.id === payload.ideaId
          ? {
              ...i,
              isArchived: true,
              archivedAt: today,
              archivedFromStatus: i.archivedFromStatus || i.status,
            }
          : i,
      ),
    };
    this.persistState(nextState);
    return { state: nextState };
  }

  unarchiveIdea(
    state: AppPersistedState,
    payload: { ideaId: string; actor: RoleSession },
  ): { state: AppPersistedState; error?: string } {
    const target = state.ideas.find((i) => i.id === payload.ideaId);
    if (!target) return { state };

    const actorEmail = payload.actor.userEmail.trim().toLowerCase();
    const isOwner = target.proposerEmail.trim().toLowerCase() === actorEmail;
    const isAdmin = payload.actor.role === 'Admin';

    if (!isAdmin && !isOwner) {
      return {
        state,
        error: 'Only the idea owner or an Admin can unarchive this idea.',
      };
    }

    const restoredStatus: IdeaStatus = target.archivedFromStatus || target.status;
    if ((target.status === 'Approved' || restoredStatus === 'Approved') && !isAdmin) {
      return {
        state,
        error: 'Once an idea has been approved, the owner cannot archive or unarchive it.',
      };
    }

    const nextState: AppPersistedState = {
      ...state,
      ideas: state.ideas.map((i) =>
        i.id === payload.ideaId
          ? {
              ...i,
              status: restoredStatus,
              isArchived: false,
              archivedAt: undefined,
              archivedFromStatus: undefined,
            }
          : i,
      ),
    };
    this.persistState(nextState);
    return { state: nextState };
  }

  toggleIdeaLike(
    state: AppPersistedState,
    ideaId: string,
    userEmail: string,
  ): AppPersistedState {
    const userKey = userEmail.trim().toLowerCase();
    if (!userKey) return state;

    const nextState: AppPersistedState = {
      ...state,
      ideas: state.ideas.map((idea) => {
        if (idea.id !== ideaId) return idea;
        const current = Array.isArray(idea.likedBy) ? idea.likedBy : [];
        const hasLiked = current.includes(userKey);
        const nextLikedBy = hasLiked
          ? current.filter((u) => u !== userKey)
          : [...current, userKey];
        return {
          ...idea,
          likedBy: nextLikedBy,
          votes: nextLikedBy.length,
        };
      }),
    };
    this.persistState(nextState);
    return nextState;
  }

  toggleProjectLike(
    state: AppPersistedState,
    projectId: string,
    userEmail: string,
  ): AppPersistedState {
    const userKey = userEmail.trim().toLowerCase();
    if (!userKey) return state;

    const nextState: AppPersistedState = {
      ...state,
      projects: state.projects.map((project) => {
        if (project.id !== projectId) return project;
        const current = Array.isArray(project.likedBy) ? project.likedBy : [];
        const hasLiked = current.includes(userKey);
        const nextLikedBy = hasLiked
          ? current.filter((u) => u !== userKey)
          : [...current, userKey];
        return {
          ...project,
          likedBy: nextLikedBy,
        };
      }),
    };
    this.persistState(nextState);
    return nextState;
  }

  createDocument(
    state: AppPersistedState,
    docInput: Omit<ProjectDocument, 'id' | 'updatedAt'>,
  ): { state: AppPersistedState; document: ProjectDocument } {
    const today = getTodayISO();
    const document: ProjectDocument = {
      ...docInput,
      id: `doc-${Date.now()}`,
      updatedAt: today,
    };

    const nextProjects = docInput.substageId
      ? state.projects.map((p) => {
          if (p.id !== docInput.projectId) return p;
          const subs = p.substagesByStage[docInput.stageId] || [];
          return {
            ...p,
            substagesByStage: {
              ...p.substagesByStage,
              [docInput.stageId]: subs.map((s) =>
                s.id === docInput.substageId ? { ...s, documentId: document.id } : s,
              ),
            },
          };
        })
      : state.projects;

    const nextState: AppPersistedState = {
      ...state,
      documents: [document, ...state.documents],
      projects: nextProjects,
    };
    this.persistState(nextState);
    return { state: nextState, document };
  }

  updateDocumentValidation(
    state: AppPersistedState,
    payload: {
      documentId: string;
      status: DocumentValidationStatus;
      comment?: string;
      actor: RoleSession;
    },
  ): AppPersistedState {
    const today = getTodayISO();
    const nextState: AppPersistedState = {
      ...state,
      documents: state.documents.map((doc) =>
        doc.id === payload.documentId
          ? {
              ...doc,
              validationStatus: payload.status,
              validatedBy: payload.actor.userName,
              validationComment: payload.comment,
              updatedAt: today,
            }
          : doc,
      ),
    };
    this.persistState(nextState);
    return nextState;
  }

  archiveDocument(state: AppPersistedState, documentId: string): AppPersistedState {
    const nextState: AppPersistedState = {
      ...state,
      documents: state.documents.map((d) =>
        d.id === documentId ? { ...d, isArchived: true } : d,
      ),
    };
    this.persistState(nextState);
    return nextState;
  }

  createArticle(
    state: AppPersistedState,
    articleInput: Omit<ArticleItem, 'id' | 'publishedAt' | 'category'> & {
      category?: ArticleItem['category'];
      topic: ArticleTopic;
    },
  ): { state: AppPersistedState; article: ArticleItem } {
    const topic = articleInput.topic;
    const article: ArticleItem = normalizeArticle({
      ...articleInput,
      category: articleInput.category ?? articleTopicToCategory(topic),
      topic,
      status: articleInput.status ?? 'Published',
      likedBy: articleInput.likedBy ?? [],
      comments: articleInput.comments ?? [],
      attachments: articleInput.attachments ?? [],
      tags: articleInput.tags ?? [],
      id: `art-${Date.now()}`,
      publishedAt: getTodayISO(),
    });
    const nextState: AppPersistedState = {
      ...state,
      articles: [article, ...state.articles],
    };
    this.persistState(nextState);
    return { state: nextState, article };
  }

  updateArticle(
    state: AppPersistedState,
    articleId: string,
    updates: {
      title: string;
      topic: ArticleTopic;
      summary: string;
      content: string;
      referenceUrl?: string;
      coverImageUrl?: string;
      attachments?: ArticleAttachmentItem[];
    },
  ): AppPersistedState {
    const nextState: AppPersistedState = {
      ...state,
      articles: state.articles.map((a) =>
        a.id === articleId
          ? {
              ...a,
              title: updates.title,
              topic: updates.topic,
              category: articleTopicToCategory(updates.topic),
              summary: updates.summary,
              content: updates.content,
              referenceUrl: updates.referenceUrl || undefined,
              coverImageUrl: updates.coverImageUrl || undefined,
              ...(updates.attachments !== undefined ? { attachments: updates.attachments } : {}),
            }
          : a,
      ),
    };
    this.persistState(nextState);
    return nextState;
  }

  reviewArticle(
    state: AppPersistedState,
    payload: {
      articleId: string;
      status: Extract<ArticleStatus, 'Published' | 'Rejected'>;
      reason?: string;
    },
  ): AppPersistedState {
    const nextState: AppPersistedState = {
      ...state,
      articles: state.articles.map((a) =>
        a.id === payload.articleId
          ? {
              ...a,
              status: payload.status,
              adminReason:
                payload.status === 'Rejected'
                  ? payload.reason?.trim() || 'Rejected by administrator.'
                  : undefined,
            }
          : a,
      ),
    };
    this.persistState(nextState);
    return nextState;
  }

  deleteArticle(state: AppPersistedState, articleId: string): AppPersistedState {
    const nextState: AppPersistedState = {
      ...state,
      articles: state.articles.filter((a) => a.id !== articleId),
    };
    this.persistState(nextState);
    return nextState;
  }

  archiveArticle(state: AppPersistedState, articleId: string): AppPersistedState {
    const nextState: AppPersistedState = {
      ...state,
      articles: state.articles.map((a) =>
        a.id === articleId ? { ...a, isArchived: true } : a,
      ),
    };
    this.persistState(nextState);
    return nextState;
  }

  toggleArticleLike(
    state: AppPersistedState,
    articleId: string,
    userEmail: string,
  ): { state: AppPersistedState; liked: boolean } {
    const userKey = userEmail.trim().toLowerCase();
    if (!userKey) return { state, liked: false };

    let liked = false;
    const nextState: AppPersistedState = {
      ...state,
      articles: state.articles.map((article) => {
        if (article.id !== articleId) return article;
        const current = Array.isArray(article.likedBy) ? article.likedBy : [];
        const hasLiked = current.includes(userKey);
        liked = !hasLiked;
        const nextLikedBy = hasLiked
          ? current.filter((u) => u !== userKey)
          : [...current, userKey];
        return {
          ...article,
          likedBy: nextLikedBy,
        };
      }),
    };
    this.persistState(nextState);
    return { state: nextState, liked };
  }

  addArticleComment(
    state: AppPersistedState,
    payload: {
      articleId: string;
      authorName: string;
      authorEmail: string;
      body: string;
    },
  ): AppPersistedState {
    const today = getTodayISO();
    const comment: ArticleCommentItem = {
      id: `ac-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      articleId: payload.articleId,
      authorId: payload.authorEmail.trim().toLowerCase(),
      authorName: payload.authorName,
      authorEmail: payload.authorEmail,
      body: payload.body,
      createdAt: today,
    };
    const nextState: AppPersistedState = {
      ...state,
      articles: state.articles.map((a) =>
        a.id === payload.articleId
          ? {
              ...a,
              comments: [comment, ...(Array.isArray(a.comments) ? a.comments : [])],
            }
          : a,
      ),
    };
    this.persistState(nextState);
    return nextState;
  }

  editArticleComment(
    state: AppPersistedState,
    payload: {
      articleId: string;
      commentId: string;
      body: string;
    },
  ): AppPersistedState {
    const today = getTodayISO();
    const nextState: AppPersistedState = {
      ...state,
      articles: state.articles.map((a) =>
        a.id === payload.articleId
          ? {
              ...a,
              comments: (Array.isArray(a.comments) ? a.comments : []).map((c) =>
                c.id === payload.commentId
                  ? { ...c, body: payload.body, updatedAt: today }
                  : c,
              ),
            }
          : a,
      ),
    };
    this.persistState(nextState);
    return nextState;
  }

  deleteArticleComment(
    state: AppPersistedState,
    payload: {
      articleId: string;
      commentId: string;
    },
  ): AppPersistedState {
    const nextState: AppPersistedState = {
      ...state,
      articles: state.articles.map((a) =>
        a.id === payload.articleId
          ? {
              ...a,
              comments: (Array.isArray(a.comments) ? a.comments : []).filter(
                (c) => c.id !== payload.commentId,
              ),
            }
          : a,
      ),
    };
    this.persistState(nextState);
    return nextState;
  }

  updateSettings(state: AppPersistedState, settings: HubSettings): AppPersistedState {
    const nextState: AppPersistedState = {
      ...state,
      settings,
    };
    this.persistState(nextState);
    return nextState;
  }

  reassignOverloadedWork(
    state: AppPersistedState,
    payload: {
      projectId: string;
      fromEmployee: DirectoryEmployee;
      toEmployee: DirectoryEmployee;
      reason: string;
      actor: RoleSession;
      newCaptainEmail?: string;
    },
  ): {
    state: AppPersistedState;
    previousProjectSnapshot: Project | null;
    movedSubstages: string[];
  } {
    const targetProject = state.projects.find((p) => p.id === payload.projectId) || null;
    if (!targetProject) {
      return { state, previousProjectSnapshot: null, movedSubstages: [] };
    }

    const previousProjectSnapshot = structuredClone(targetProject);
    const today = getTodayISO();
    const nowTime = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const timestamp = `${today} ${nowTime}`;
    const fromEmailLower = payload.fromEmployee.email.trim().toLowerCase();
    const toEmailLower = payload.toEmployee.email.trim().toLowerCase();

    const fromMember = targetProject.members.find(
      (m) => m.email.trim().toLowerCase() === fromEmailLower,
    );
    const wasCaptain = Boolean(fromMember?.isCaptain);

    const movedSubstages: string[] = [];

    const nextProjects = state.projects.map((p) => {
      if (p.id !== payload.projectId) return p;

      let nextMembers = p.members.filter(
        (m) => m.email.trim().toLowerCase() !== fromEmailLower,
      );

      const receiverAlreadyIn = nextMembers.some(
        (m) => m.email.trim().toLowerCase() === toEmailLower,
      );
      if (!receiverAlreadyIn) {
        nextMembers.push({
          id: `pm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          employeeId: payload.toEmployee.id,
          name: payload.toEmployee.name,
          role: payload.toEmployee.role,
          email: payload.toEmployee.email,
          functionalTeam: payload.toEmployee.functionalTeam,
          isCaptain: false,
        });
      }

      if (wasCaptain && payload.newCaptainEmail) {
        const capLower = payload.newCaptainEmail.trim().toLowerCase();
        nextMembers = nextMembers.map((m) => ({
          ...m,
          isCaptain: m.email.trim().toLowerCase() === capLower,
        }));
      }

      const nextSubstagesByStage = { ...p.substagesByStage };
      for (const [stageKey, subList] of Object.entries(p.substagesByStage)) {
        nextSubstagesByStage[stageKey] = subList.map((sub) => {
          const isOpen = sub.status !== 'Approved';
          const matchesFrom =
            sub.assignedToEmail?.trim().toLowerCase() === fromEmailLower;
          if (!isOpen || !matchesFrom) return sub;

          movedSubstages.push(`${stageKey}: ${sub.title}`);
          return {
            ...sub,
            assignedToEmail: payload.toEmployee.email,
            assignedToName: payload.toEmployee.name,
            updatedAt: today,
            history: [
              {
                id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                timestamp: today,
                actorName: payload.actor.userName,
                actorRole: payload.actor.role,
                action: `Reassigned from ${payload.fromEmployee.name} to ${payload.toEmployee.name}`,
                comment: payload.reason,
              },
              ...sub.history,
            ],
          };
        });
      }

      return {
        ...p,
        members: nextMembers,
        substagesByStage: nextSubstagesByStage,
      };
    });

    const updatedProject = nextProjects.find((p) => p.id === payload.projectId)!;
    const projectCaptain = getCaptain(updatedProject);

    const logEntry: ActivityLogEntry = {
      id: `act-${Date.now()}`,
      timestamp,
      actorName: payload.actor.userName,
      actorRole: payload.actor.role,
      action: 'Work Reassigned',
      projectId: targetProject.id,
      projectName: targetProject.name,
      fromName: payload.fromEmployee.name,
      fromEmail: payload.fromEmployee.email,
      toName: payload.toEmployee.name,
      toEmail: payload.toEmployee.email,
      movedSubstages,
      reason: payload.reason,
      newCaptainName: wasCaptain && projectCaptain ? projectCaptain.name : undefined,
    };

    const movedText =
      movedSubstages.length > 0
        ? `Open substages moved: ${movedSubstages.join(', ')}.`
        : 'No open substages required transfer.';
    const captainText =
      wasCaptain && projectCaptain
        ? ` New Project Captain: ${projectCaptain.name}.`
        : '';

    const recipients: { name: string; email: string; role: string }[] = [
      {
        name: payload.fromEmployee.name,
        email: payload.fromEmployee.email,
        role: 'Previous Assignee',
      },
      {
        name: payload.toEmployee.name,
        email: payload.toEmployee.email,
        role: 'New Assignee',
      },
    ];
    if (projectCaptain) {
      const capLower = projectCaptain.email.trim().toLowerCase();
      const existing = recipients.find((r) => r.email.trim().toLowerCase() === capLower);
      if (existing) {
        existing.role = `${existing.role} & Project Captain`;
      } else {
        recipients.push({
          name: projectCaptain.name,
          email: projectCaptain.email,
          role: 'Project Captain',
        });
      }
    }

    const newEmails: SimulatedEmail[] = recipients.map((rec, idx) => ({
      id: `mail-${Date.now()}-${idx}`,
      timestamp,
      toName: rec.name,
      toEmail: rec.email,
      recipientRole: rec.role,
      subject: `[AI Hub] Work Reassigned on "${targetProject.name}"`,
      body: `Hi ${rec.name}, ${payload.actor.userName} (${payload.actor.role}) reassigned "${targetProject.name}" work from ${payload.fromEmployee.name} to ${payload.toEmployee.name}. ${movedText}${captainText} Reason: ${payload.reason}`,
      projectId: targetProject.id,
    }));

    const nextState: AppPersistedState = {
      ...state,
      projects: nextProjects,
      activityLog: [logEntry, ...(state.activityLog || [])],
      simulatedEmails: [...newEmails, ...(state.simulatedEmails || [])],
    };
    this.persistState(nextState);
    return { state: nextState, previousProjectSnapshot, movedSubstages };
  }

  undoReassignment(
    state: AppPersistedState,
    payload: {
      previousProjectSnapshot: Project;
      fromEmployee: DirectoryEmployee;
      toEmployee: DirectoryEmployee;
      actor: RoleSession;
    },
  ): AppPersistedState {
    const today = getTodayISO();
    const nowTime = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const timestamp = `${today} ${nowTime}`;

    const nextProjects = state.projects.map((p) =>
      p.id === payload.previousProjectSnapshot.id ? payload.previousProjectSnapshot : p,
    );

    const undoLogEntry: ActivityLogEntry = {
      id: `act-undo-${Date.now()}`,
      timestamp,
      actorName: payload.actor.userName,
      actorRole: payload.actor.role,
      action: 'Reassignment Undone',
      projectId: payload.previousProjectSnapshot.id,
      projectName: payload.previousProjectSnapshot.name,
      fromName: payload.toEmployee.name,
      fromEmail: payload.toEmployee.email,
      toName: payload.fromEmployee.name,
      toEmail: payload.fromEmployee.email,
      movedSubstages: [],
      reason: 'Undid reassignment via confirmation toast',
    };

    const nextState: AppPersistedState = {
      ...state,
      projects: nextProjects,
      activityLog: [undoLogEntry, ...(state.activityLog || [])],
    };
    this.persistState(nextState);
    return nextState;
  }
}

export const dataService = new HubDataService(new LocalStorageAdapter());
