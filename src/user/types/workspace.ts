export type NavTabKey =
  | 'dashboard'
  | 'all-ideas'
  | 'projects'
  | 'my-projects'
  | 'articles'
  | 'launched'
  | 'share-idea';

export type IdeaStage =
  | 'Pending Approval'
  | 'Approved by Admin'
  | 'On Progress'
  | 'Launched';

export type IdeaOutcome = 'Changes Requested' | 'Rejected';

export type IdeaStatus = 'Draft' | IdeaStage | IdeaOutcome;

export const IDEA_LIFECYCLE_STAGES: ReadonlyArray<{
  stage: IdeaStage;
  description: string;
}> = [
  { stage: 'Pending Approval', description: 'Submitted and waiting for admin review' },
  { stage: 'Approved by Admin', description: 'Approved and open for collaboration' },
  { stage: 'On Progress', description: 'Project created and actively being worked on' },
  { stage: 'Launched', description: 'Project has been deployed' },
];

export interface IdeaAttachment {
  id: string;
  name: string;
  sizeBytes: number;
  type: string;
  uploadedAt: string;
}

export interface IdeaCollaborator {
  userId: string;
  name: string;
  email: string;
  joinedAt: string;
}

export type IdeaPostType = 'comment' | 'suggestion';
export type SuggestionDecision = 'Accepted' | 'Not now';

export interface IdeaComment {
  id: string;
  ideaId: string;
  authorId: string | number;
  authorName: string;
  authorEmail: string;
  postType: IdeaPostType;
  body: string;
  attachments: IdeaAttachment[];
  suggestionDecision?: SuggestionDecision;
  decisionAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface IdeaItem {
  id: string;
  title: string;
  problem: string;
  proposedSolution: string;
  benefit: string;
  attachments: IdeaAttachment[];
  status: IdeaStatus;
  adminReason?: string;
  authorId: string | number;
  authorName: string;
  authorEmail: string;
  collaborators: IdeaCollaborator[];
  collaboratorCount?: number;
  isCollaborator?: boolean;
  likedByUserIds: string[];
  likesCount: number;
  comments: IdeaComment[];
  commentCount?: number;
  isMine?: boolean;
  linkedProjectId?: string;
  createdAt: string;
  updatedAt: string;
}

export type ApiIdeaStage =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'CHANGES_REQUESTED'
  | 'REJECTED'
  | 'APPROVED'
  | 'PENDING_APPROVAL'
  | 'APPROVED_BY_ADMIN'
  | 'ON_PROGRESS'
  | 'LAUNCHED';

export interface ApiIdeaCard {
  id: string | number;
  title: string;
  excerpt: string;
  stage: ApiIdeaStage;
  createdAt: string;
  author: {
    id: string | number;
    name: string;
  };
  likeCount: number;
  likedByMe: boolean;
  commentCount: number;
  isMine: boolean;
}

export type IdeasListCounts = Partial<Record<ApiIdeaStage, number>>;

export interface IdeasListParams {
  stage?: IdeaStatus;
  mine: boolean;
  q?: string;
  cursor?: string | number | null;
  limit?: number;
  signal?: AbortSignal;
}

export interface ApiIdeasListResponse {
  data: ApiIdeaCard[];
  nextCursor: string | number | null;
  counts?: IdeasListCounts;
}

export interface IdeaStageCounts {
  'Pending Approval': number;
  'Approved by Admin': number;
  'On Progress': number;
  Launched: number;
  'Changes Requested': number;
  Rejected: number;
  Draft: number;
  Mine?: number;
}

export interface IdeasListResult {
  items: IdeaItem[];
  nextCursor: string | number | null;
  counts?: IdeaStageCounts;
}

export interface SaveIdeaInput {
  id?: string;
  title: string;
  problem: string;
  proposedSolution: string;
  benefit: string;
  attachments: IdeaAttachment[];
  submit: boolean;
}

export interface AddIdeaThreadPostInput {
  ideaId: string;
  postType: IdeaPostType;
  body: string;
  attachments?: IdeaAttachment[];
}

export interface UpdateIdeaThreadPostInput {
  ideaId: string;
  commentId: string;
  body: string;
  attachments?: IdeaAttachment[];
}

export interface DeleteIdeaThreadPostInput {
  ideaId: string;
  commentId: string;
}

export interface DecideIdeaSuggestionInput {
  ideaId: string;
  commentId: string;
  decision: SuggestionDecision;
}

export interface CreateIdeaInput {
  title: string;
  problem: string;
  proposedSolution: string;
  benefit: string;
  submit?: boolean;
}

export interface UpdateIdeaInput {
  title: string;
  problem: string;
  proposedSolution: string;
  benefit: string;
  submit?: boolean;
}

export type CreateIdeaDecision =
  | 'ALLOW'
  | 'SUGGEST_COLLABORATION'
  | 'STRONG_DUPLICATE_WARNING';

export interface MatchingIdea {
  id: string;
  title: string;
  status: IdeaStatus;
  rawStatus?: string;
  authorName: string;
  similarityScore?: number;
  similarityPercentage?: number;
}

export interface CreateIdeaResult {
  decision: CreateIdeaDecision;
  idea?: IdeaItem;
  matchingIdeas?: MatchingIdea[];
  message?: string;
}

export interface LikeIdeaResult {
  ideaId: string;
  liked: boolean;
  likesCount: number;
}

export interface GetIdeaCommentsResult {
  comments: IdeaComment[];
  commentCount?: number;
}

export interface IdeaCommentMutationResult {
  comment: IdeaComment;
  commentCount?: number;
}

export interface DeleteIdeaCommentResult {
  commentId: string;
  commentCount?: number;
}

export type ProjectStageNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export const PROJECT_STAGES: ReadonlyArray<{
  stage: ProjectStageNumber;
  label: string;
  shortLabel: string;
}> = [
  { stage: 1, label: 'Idea Approved', shortLabel: 'Approved' },
  { stage: 2, label: 'Scoping & Discovery', shortLabel: 'Scoping' },
  { stage: 3, label: 'Design & Architecture', shortLabel: 'Design' },
  { stage: 4, label: 'Prototype Build', shortLabel: 'Prototype' },
  { stage: 5, label: 'Security & AI Review', shortLabel: 'Review' },
  { stage: 6, label: 'Pilot Testing', shortLabel: 'Pilot' },
  { stage: 7, label: 'Production Rollout', shortLabel: 'Rollout' },
  { stage: 8, label: 'Launched', shortLabel: 'Launched' },
];

export type ProjectStatus = 'Active' | 'On Hold' | 'Launched';
export type ProjectHealth = 'On Track' | 'At Risk' | 'Delayed';
export type ProjectRole = 'Captain' | 'Assignee' | 'Contributor';

export type SubstageStatus =
  | 'Pending'
  | 'In Progress'
  | 'Submitted'
  | 'Approved'
  | 'Returned';

export type SubstageDueState = 'On Time' | 'Due Soon' | 'Late' | 'Returned' | 'Review';

export interface TeamDirectoryMember {
  id: string;
  name: string;
  email: string;
  roleTitle: string;
}

export interface ProjectTeamMember {
  userId: string;
  name: string;
  email: string;
  role: ProjectRole;
  joinedAt: string;
}

export interface ProjectFile {
  id: string;
  name: string;
  sizeBytes: number;
  type: string;
  uploadedByName: string;
  uploadedByEmail: string;
  uploadedAt: string;
  stageNumber?: ProjectStageNumber;
}

export interface ProjectSubstage {
  id: string;
  projectId: string;
  stageNumber: ProjectStageNumber;
  title: string;
  description: string;
  assigneeEmail: string;
  assigneeName: string;
  eta: string;
  status: SubstageStatus;
  requiresDocument: boolean;
  submissionComment?: string;
  submittedDocument?: ProjectFile;
  submittedAt?: string;
  reviewNote?: string;
  reviewedAt?: string;
}

export interface ProjectComment {
  id: string;
  projectId: string;
  authorName: string;
  authorEmail: string;
  body: string;
  createdAt: string;
}

export interface ProjectActivity {
  id: string;
  projectId: string;
  actorName: string;
  actorEmail: string;
  action: string;
  detail: string;
  createdAt: string;
}

export interface ProjectTimelineMilestone {
  stageNumber: ProjectStageNumber;
  stageName: string;
  targetDate: string;
  completedDate?: string;
}

export interface ProjectItem {
  id: string;
  title: string;
  summary: string;
  captainName: string;
  captainEmail: string;
  stage: ProjectStageNumber;
  status: ProjectStatus;
  health: ProjectHealth;
  startDate: string;
  eta: string;
  holdReason?: string;
  team: ProjectTeamMember[];
  substages: ProjectSubstage[];
  timeline: ProjectTimelineMilestone[];
  comments: ProjectComment[];
  files: ProjectFile[];
  activity: ProjectActivity[];
}

export interface DashboardActionItem {
  id: string;
  projectId: string;
  projectTitle: string;
  substageId: string;
  substageTitle: string;
  stageNumber: ProjectStageNumber;
  eta: string;
  actionType: 'due' | 'late' | 'returned' | 'captain-review';
  assigneeName: string;
  note?: string;
}

export interface DashboardProjectSummary {
  project: ProjectItem;
  userRole: ProjectRole;
}

export interface DashboardData {
  actions: DashboardActionItem[];
  myProjects: DashboardProjectSummary[];
  activeProjects: ProjectItem[];
}

export type ArticleTopic = 'Engineering' | 'AI Workflows' | 'Product' | 'Architecture';

export type ArticleStatus = 'Pending Approval' | 'Published' | 'Rejected';

export type ArticleTab = 'published' | 'mine';

export interface ArticleComment {
  id: string;
  articleId: string;
  authorId: string | number;
  authorName: string;
  authorEmail: string;
  body: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ArticleItem {
  id: string;
  title: string;
  topic: ArticleTopic;
  summary: string;
  content: string;
  referenceUrl?: string;
  coverImageUrl?: string;
  status: ArticleStatus;
  adminReason?: string;
  authorId?: string | number;
  authorName: string;
  authorEmail: string;
  isMine?: boolean;
  attachments?: IdeaAttachment[];
  likedByUserIds: string[];
  likesCount: number;
  comments?: ArticleComment[];
  commentCount?: number;
  createdAt: string;
  readMinutes: number;
}

export interface ArticlesListParams {
  tab: ArticleTab;
  topic?: ArticleTopic;
  q?: string;
  cursor?: string | number | null;
  limit?: number;
  signal?: AbortSignal;
}

export interface ArticlesListCounts {
  published: number;
  mine: number;
}

export interface ArticlesListResult {
  items: ArticleItem[];
  nextCursor: string | number | null;
  counts?: ArticlesListCounts;
}

export interface CreateArticleInput {
  title: string;
  topic: ArticleTopic;
  summary: string;
  referenceUrl?: string;
  coverImageUrl?: string;
  content: string;
  files?: File[];
}

export interface UpdateArticleInput {
  title: string;
  topic: ArticleTopic;
  body: string;
  excerpt: string;
  linkUrl: string;
  coverImageUrl: string;
}

export interface ArticleLikeResult {
  articleId: string;
  liked: boolean;
  likesCount: number;
}

export interface GetArticleCommentsResult {
  comments: ArticleComment[];
  nextCursor: string | number | null;
  commentCount?: number;
}

export interface ArticleCommentMutationResult {
  comment: ArticleComment;
  commentCount?: number;
}

export interface DeleteArticleCommentResult {
  commentId: string;
  commentCount?: number;
}

export interface AssignSubstageInput {
  projectId: string;
  substageId?: string;
  stageNumber: ProjectStageNumber;
  title: string;
  description: string;
  assigneeEmail: string;
  eta: string;
  requiresDocument: boolean;
}

export interface SubmitSubstageWorkInput {
  projectId: string;
  substageId: string;
  comment: string;
  document?: Omit<ProjectFile, 'uploadedByName' | 'uploadedByEmail' | 'uploadedAt'>;
}

export interface ReviewSubstageInput {
  projectId: string;
  substageId: string;
  decision: 'approve' | 'return';
  note: string;
}
