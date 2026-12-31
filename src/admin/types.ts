export type StageId = string;

export type FunctionalTeamId =
  | 'Spark Me'
  | 'Bug Me'
  | 'Ping Me'
  | 'Test Me'
  | 'Mute Me';

export type StageOwner = FunctionalTeamId | 'Captain';
export type GateApprover = 'Admin' | 'Captain';

export type UserRole = 'Admin' | 'Captain' | 'Member';

export interface RoleSession {
  role: UserRole;
  userName: string;
  userEmail: string;
  functionalTeam: FunctionalTeamId;
}

export interface StageDefinition {
  id: StageId;
  apiStageId?: string | number | null;
  description: string;
  slaWorkingDays: number;
  defaultOwner: StageOwner;
  gate: GateApprover;
  substageTemplates: string[];
  isCustom?: boolean;
}

export type SubstageStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Bug Me Validation'
  | 'Captain Review'
  | 'Approved';

export interface SubstageHistoryEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  comment?: string;
}

export interface ProjectSubstage {
  id: string;
  title: string;
  assignedToEmail?: string;
  assignedToName?: string;
  ownerTeam: StageOwner;
  status: SubstageStatus;
  documentId?: string;
  reworkComment?: string;
  reviewedBy?: string;
  updatedAt: string;
  history: SubstageHistoryEntry[];
}

export type ProjectStatus = 'Active' | 'On Hold' | 'Cancelled' | 'Completed';

export interface ProjectMember {
  id: string;
  employeeId: string;
  name: string;
  role: string;
  email: string;
  functionalTeam: FunctionalTeamId;
  isCaptain: boolean;
}

export interface StageOverrideRecord {
  id: string;
  fromStage: StageId;
  toStage: StageId;
  reason: string;
  overriddenBy: string;
  timestamp: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  currentStage: StageId;
  currentStageId?: string | number | null;
  version?: number;
  status: ProjectStatus;
  stageStartedAt: string;
  slaPausedDays: number;
  onHoldSince?: string;
  onHoldReason?: string;
  resumeDate?: string;
  cancelledReason?: string;
  completedAt?: string;
  gateStatus: 'Pending' | 'Approved';
  gateApprovedBy?: string;
  gateApprovedAt?: string;
  substagesByStage: Record<StageId, ProjectSubstage[]>;
  members: ProjectMember[];
  overrideLog: StageOverrideRecord[];
  sourceIdeaId?: string;
  createdAt: string;
  likedBy?: string[];
  likeCount?: number;
  likedByMe?: boolean;
  isArchived?: boolean;
  archivedAt?: string;
}

export type IdeaStatus = 'Submitted' | 'Changes Requested' | 'Rejected' | 'Approved';

export interface IdeaDetailAttachment {
  id: string;
  name: string;
  type: string;
  sizeBytes: number;
  url?: string;
  uploadedAt?: string;
}

export interface IdeaDetailComment {
  id: string;
  authorName: string;
  authorEmail?: string;
  body: string;
  createdAt: string;
}

export interface IdeaStatusHistoryEntry {
  id: string;
  status: IdeaStatus;
  actorName: string;
  timestamp: string;
  note?: string;
}

export interface IdeaItem {
  id: string;
  title: string;
  summary: string;
  fullDescription?: string;
  problemStatement?: string;
  proposedSolution?: string;
  expectedBenefits?: string;
  tags?: string[];
  attachments?: IdeaDetailAttachment[];
  comments?: IdeaDetailComment[];
  statusHistory?: IdeaStatusHistoryEntry[];
  domain: string;
  proposerName: string;
  proposerDepartment: string;
  proposerEmail: string;
  proposerTeam: FunctionalTeamId;
  status: IdeaStatus;
  reviewReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  assignedCaptainEmail?: string;
  assignedCaptainName?: string;
  promotedProjectId?: string;
  votes: number;
  likedBy: string[];
  rawStage?: string;
  authorTeam?: FunctionalTeamId;
  likeCount?: number;
  likedByMe?: boolean;
  commentCount?: number;
  fileCount?: number;
  collaborationOpen?: boolean;
  collaboratorCount?: number;
  collaborators?: Array<{ id: string | number; name: string }>;
  isCollaborator?: boolean;
  isMine?: boolean;
  createdAt: string;
  isArchived?: boolean;
  archivedAt?: string;
  archivedFromStatus?: IdeaStatus;
}

export type ChangeRequestStatus = 'OPEN' | 'RESOLVED' | 'CLOSED';
export type ChangeRequestMessageType = 'REQUEST' | 'MESSAGE';

export interface IdeaChangeRequestMessage {
  id: string;
  senderUserId?: string;
  senderName: string;
  senderRole?: string;
  messageType: ChangeRequestMessageType;
  message: string;
  createdAt: string;
  isMine: boolean;
}

export interface IdeaChangeRequestRound {
  id: string;
  requestNumber: number;
  status: ChangeRequestStatus;
  createdAt: string;
  createdBy: { id: string; name: string };
  messages: IdeaChangeRequestMessage[];
}

export interface IdeaChangeRequestHistory {
  ideaId: string;
  historyCount: number;
  requestCount: number;
  requests: IdeaChangeRequestRound[];
}

export interface DirectoryEmployee {
  id: string;
  name: string;
  role: string;
  email: string;
  department: string;
  functionalTeam: FunctionalTeamId;
  isArchived?: boolean;
}

export type DocumentValidationStatus =
  | 'Draft'
  | 'Pending Bug Me'
  | 'Validated'
  | 'Revision Needed';

export interface ProjectDocument {
  id: string;
  projectId: string;
  stageId: StageId;
  substageId?: string;
  title: string;
  docType: 'Proposal' | 'Specification' | 'Architecture' | 'Test Plan' | 'Runbook' | 'Other';
  urlOrRef: string;
  summary: string;
  authorName: string;
  authorEmail: string;
  validationStatus: DocumentValidationStatus;
  validatedBy?: string;
  validationComment?: string;
  updatedAt: string;
  isArchived?: boolean;
}

export type ArticleTopic = 'Engineering' | 'AI Workflows' | 'Product' | 'Architecture';
export type ArticleStatus = 'Pending Approval' | 'Published' | 'Rejected';

export interface ArticleCommentItem {
  id: string;
  articleId: string;
  authorId: string;
  authorName: string;
  authorEmail: string;
  body: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ArticleAttachmentItem {
  id: string;
  name: string;
  type: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface ArticleItem {
  id: string;
  title: string;
  summary: string;
  content: string;
  category: 'AI Evolution' | 'Release Update' | 'Architecture Note' | 'Retrospective';
  topic?: ArticleTopic;
  status?: ArticleStatus;
  adminReason?: string;
  referenceUrl?: string;
  coverImageUrl?: string;
  likedBy?: string[];
  comments?: ArticleCommentItem[];
  attachments?: ArticleAttachmentItem[];
  projectId?: string;
  authorName: string;
  authorEmail: string;
  authorTeam: FunctionalTeamId;
  publishedAt: string;
  tags: string[];
  isArchived?: boolean;
}

export interface HubSettings {
  hubName: string;
  logoUrl?: string;
  adminName: string;
  adminEmail: string;
  adminTitle: string;
  defaultStage: StageId;
  requireCaptainForLaunch: boolean;
  emailNotifications: boolean;
  allowedDomains: string[];
}

export type NavSection =
  | 'overview'
  | 'ideas'
  | 'projects'
  | 'teams'
  | 'documents'
  | 'directory'
  | 'workflow'
  | 'settings';

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: UserRole;
  action: 'Work Reassigned' | 'Reassignment Undone';
  projectId: string;
  projectName: string;
  fromName: string;
  fromEmail: string;
  toName: string;
  toEmail: string;
  movedSubstages: string[];
  reason: string;
  newCaptainName?: string;
}

export interface SimulatedEmail {
  id: string;
  timestamp: string;
  toName: string;
  toEmail: string;
  recipientRole: string;
  subject: string;
  body: string;
  projectId: string;
}

export interface AppPersistedState {
  projects: Project[];
  ideas: IdeaItem[];
  employees: DirectoryEmployee[];
  documents: ProjectDocument[];
  articles: ArticleItem[];
  settings: HubSettings;
  stages: StageDefinition[];
  activityLog?: ActivityLogEntry[];
  simulatedEmails?: SimulatedEmail[];
}
