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
  DashboardData,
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
  LikeIdeaResult,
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
import { httpWorkspaceService } from './httpWorkspaceService';
import { mockWorkspaceService } from './mockWorkspaceService';

export interface WorkspaceService {
  // Dashboard (mock until backend API is ready)
  getDashboardData(user: AuthUser): Promise<DashboardData>;

  // Ideas — Integrated with real backend APIs under /api/auth
  ideasList(user: AuthUser, params: IdeasListParams): Promise<IdeasListResult>;
  getIdeaById(user: AuthUser, ideaId: string, signal?: AbortSignal): Promise<IdeaItem>;
  createIdea(user: AuthUser, input: CreateIdeaInput): Promise<CreateIdeaResult>;
  updateIdea(user: AuthUser, ideaId: string, input: UpdateIdeaInput): Promise<IdeaItem>;
  toggleIdeaLikeState(user: AuthUser, ideaId: string): Promise<LikeIdeaResult>;
  getIdeaComments(
    user: AuthUser,
    ideaId: string,
    signal?: AbortSignal,
  ): Promise<GetIdeaCommentsResult>;
  postIdeaComment(
    user: AuthUser,
    ideaId: string,
    body: string,
  ): Promise<IdeaCommentMutationResult>;
  editIdeaComment(
    user: AuthUser,
    ideaId: string,
    commentId: string,
    body: string,
  ): Promise<IdeaCommentMutationResult>;
  removeIdeaComment(
    user: AuthUser,
    ideaId: string,
    commentId: string,
  ): Promise<DeleteIdeaCommentResult>;

  // Ideas — Features without backend APIs yet (isolated on mock)
  getIdeas(user: AuthUser): Promise<IdeaItem[]>;
  saveIdea(user: AuthUser, input: SaveIdeaInput): Promise<IdeaItem>;
  toggleIdeaLike(user: AuthUser, ideaId: string): Promise<IdeaItem>;
  addIdeaComment(user: AuthUser, ideaId: string, body: string): Promise<IdeaItem>;
  joinIdeaCollaboration(user: AuthUser, ideaId: string): Promise<IdeaItem>;
  leaveIdeaCollaboration(user: AuthUser, ideaId: string): Promise<IdeaItem>;
  addIdeaThreadPost(user: AuthUser, input: AddIdeaThreadPostInput): Promise<IdeaItem>;
  updateIdeaThreadPost(user: AuthUser, input: UpdateIdeaThreadPostInput): Promise<IdeaItem>;
  deleteIdeaThreadPost(user: AuthUser, input: DeleteIdeaThreadPostInput): Promise<IdeaItem>;
  decideIdeaSuggestion(user: AuthUser, input: DecideIdeaSuggestionInput): Promise<IdeaItem>;
  deleteIdea(user: AuthUser, ideaId: string): Promise<void>;

  // Projects (mock until backend APIs are integrated)
  getProjects(user: AuthUser): Promise<ProjectItem[]>;
  getProjectById(user: AuthUser, projectId: string): Promise<ProjectItem>;
  getTeamDirectory(user: AuthUser): Promise<TeamDirectoryMember[]>;
  addProjectTeamMember(
    user: AuthUser,
    projectId: string,
    member: { name: string; email: string; role: ProjectRole },
  ): Promise<ProjectItem>;
  removeProjectTeamMember(
    user: AuthUser,
    projectId: string,
    memberEmail: string,
  ): Promise<ProjectItem>;
  assignProjectSubstage(user: AuthUser, input: AssignSubstageInput): Promise<ProjectItem>;
  submitSubstageWork(user: AuthUser, input: SubmitSubstageWorkInput): Promise<ProjectItem>;
  reviewSubstage(user: AuthUser, input: ReviewSubstageInput): Promise<ProjectItem>;
  holdProject(user: AuthUser, projectId: string, reason: string): Promise<ProjectItem>;
  resumeProject(user: AuthUser, projectId: string): Promise<ProjectItem>;
  moveProjectStage(
    user: AuthUser,
    projectId: string,
    targetStage: ProjectStageNumber,
  ): Promise<ProjectItem>;
  addProjectComment(user: AuthUser, projectId: string, body: string): Promise<ProjectItem>;
  uploadProjectFile(
    user: AuthUser,
    projectId: string,
    file: { name: string; sizeBytes: number; type: string; stageNumber?: ProjectStageNumber },
  ): Promise<ProjectItem>;

  // Articles — Integrated with real backend APIs under /api/auth/articles
  listArticles(user: AuthUser, params: ArticlesListParams): Promise<ArticlesListResult>;
  getArticleById(
    user: AuthUser,
    articleId: string,
    signal?: AbortSignal,
  ): Promise<ArticleItem>;
  createArticle(user: AuthUser, input: CreateArticleInput): Promise<ArticleItem>;
  updateArticle(
    user: AuthUser,
    articleId: string,
    input: UpdateArticleInput,
  ): Promise<ArticleItem>;
  deleteArticle(user: AuthUser, articleId: string): Promise<void>;
  toggleArticleLikeState(user: AuthUser, articleId: string): Promise<ArticleLikeResult>;
  getArticleComments(
    user: AuthUser,
    articleId: string,
    signal?: AbortSignal,
  ): Promise<GetArticleCommentsResult>;
  postArticleComment(
    user: AuthUser,
    articleId: string,
    body: string,
  ): Promise<ArticleCommentMutationResult>;
  editArticleComment(
    user: AuthUser,
    articleId: string,
    commentId: string,
    body: string,
  ): Promise<ArticleCommentMutationResult>;
  removeArticleComment(
    user: AuthUser,
    articleId: string,
    commentId: string,
  ): Promise<DeleteArticleCommentResult>;
}

export const USE_WORKSPACE_MOCKS =
  (import.meta.env?.VITE_USE_MOCKS ?? 'false').toLowerCase() === 'true';

/**
 * Per-method switch controlling which methods call the real backend when
 * VITE_USE_MOCKS is not "true". All 8 documented Ideas/Likes/Comments APIs
 * are enabled; remaining features stay isolated on mocks until their APIs land.
 */
export const realApi: Record<keyof WorkspaceService, boolean> = {
  // Real backend APIs under /api/auth
  ideasList: true,
  getIdeaById: true,
  createIdea: true,
  updateIdea: true,
  toggleIdeaLikeState: true,
  getIdeaComments: true,
  postIdeaComment: true,
  editIdeaComment: true,
  removeIdeaComment: true,
  deleteIdea: true,

  // TODO: API pending — isolated on mock data until backend endpoints are provided
  getDashboardData: false,
  getIdeas: false,
  saveIdea: false,
  toggleIdeaLike: false,
  addIdeaComment: false,
  joinIdeaCollaboration: true,
  leaveIdeaCollaboration: true,
  addIdeaThreadPost: false,
  updateIdeaThreadPost: false,
  deleteIdeaThreadPost: false,
  decideIdeaSuggestion: false,
  getProjects: false,
  getProjectById: false,
  getTeamDirectory: false,
  addProjectTeamMember: false,
  removeProjectTeamMember: false,
  assignProjectSubstage: false,
  submitSubstageWork: false,
  reviewSubstage: false,
  holdProject: false,
  resumeProject: false,
  moveProjectStage: false,
  addProjectComment: false,
  uploadProjectFile: false,
  listArticles: true,
  getArticleById: true,
  createArticle: true,
  updateArticle: true,
  deleteArticle: true,
  toggleArticleLikeState: true,
  getArticleComments: true,
  postArticleComment: true,
  editArticleComment: true,
  removeArticleComment: true,
};

export function isUsingMock<K extends keyof WorkspaceService>(key: K): boolean {
  return USE_WORKSPACE_MOCKS || !realApi[key];
}

function pickService<K extends keyof WorkspaceService>(key: K): WorkspaceService[K] {
  return !isUsingMock(key) ? httpWorkspaceService[key] : mockWorkspaceService[key];
}

export const workspaceService: WorkspaceService = {
  getDashboardData: (...args) => pickService('getDashboardData')(...args),

  // Real Ideas / Likes / Comments APIs
  ideasList: (...args) => pickService('ideasList')(...args),
  getIdeaById: (...args) => pickService('getIdeaById')(...args),
  createIdea: (...args) => pickService('createIdea')(...args),
  updateIdea: (...args) => pickService('updateIdea')(...args),
  toggleIdeaLikeState: (...args) => pickService('toggleIdeaLikeState')(...args),
  getIdeaComments: (...args) => pickService('getIdeaComments')(...args),
  postIdeaComment: (...args) => pickService('postIdeaComment')(...args),
  editIdeaComment: (...args) => pickService('editIdeaComment')(...args),
  removeIdeaComment: (...args) => pickService('removeIdeaComment')(...args),

  // Legacy / unimplemented endpoints (isolated on mock)
  getIdeas: (...args) => pickService('getIdeas')(...args),
  saveIdea: (...args) => pickService('saveIdea')(...args),
  toggleIdeaLike: (...args) => pickService('toggleIdeaLike')(...args),
  addIdeaComment: (...args) => pickService('addIdeaComment')(...args),
  joinIdeaCollaboration: (...args) => pickService('joinIdeaCollaboration')(...args),
  leaveIdeaCollaboration: (...args) => pickService('leaveIdeaCollaboration')(...args),
  addIdeaThreadPost: (...args) => pickService('addIdeaThreadPost')(...args),
  updateIdeaThreadPost: (...args) => pickService('updateIdeaThreadPost')(...args),
  deleteIdeaThreadPost: (...args) => pickService('deleteIdeaThreadPost')(...args),
  decideIdeaSuggestion: (...args) => pickService('decideIdeaSuggestion')(...args),
  deleteIdea: (...args) => pickService('deleteIdea')(...args),

  getProjects: (...args) => pickService('getProjects')(...args),
  getProjectById: (...args) => pickService('getProjectById')(...args),
  getTeamDirectory: (...args) => pickService('getTeamDirectory')(...args),
  addProjectTeamMember: (...args) => pickService('addProjectTeamMember')(...args),
  removeProjectTeamMember: (...args) => pickService('removeProjectTeamMember')(...args),
  assignProjectSubstage: (...args) => pickService('assignProjectSubstage')(...args),
  submitSubstageWork: (...args) => pickService('submitSubstageWork')(...args),
  reviewSubstage: (...args) => pickService('reviewSubstage')(...args),
  holdProject: (...args) => pickService('holdProject')(...args),
  resumeProject: (...args) => pickService('resumeProject')(...args),
  moveProjectStage: (...args) => pickService('moveProjectStage')(...args),
  addProjectComment: (...args) => pickService('addProjectComment')(...args),
  uploadProjectFile: (...args) => pickService('uploadProjectFile')(...args),

  listArticles: (...args) => pickService('listArticles')(...args),
  getArticleById: (...args) => pickService('getArticleById')(...args),
  createArticle: (...args) => pickService('createArticle')(...args),
  updateArticle: (...args) => pickService('updateArticle')(...args),
  deleteArticle: (...args) => pickService('deleteArticle')(...args),
  toggleArticleLikeState: (...args) => pickService('toggleArticleLikeState')(...args),
  getArticleComments: (...args) => pickService('getArticleComments')(...args),
  postArticleComment: (...args) => pickService('postArticleComment')(...args),
  editArticleComment: (...args) => pickService('editArticleComment')(...args),
  removeArticleComment: (...args) => pickService('removeArticleComment')(...args),
};
