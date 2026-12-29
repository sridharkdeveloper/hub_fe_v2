# AI Hub — Admin Portal REST API Specification

This document specifies the complete backend API contract required to replace the `localStorage` + seeded mock adapter (`src/admin/services/dataService.ts`) in the AI Hub Admin Portal (`src/admin`).

It is structured to match the existing Employee API conventions (Express + JWT Bearer auth + HTTP-only refresh cookie + uniform JSON error envelope) and is ready to feed directly into a backend generator or developer.

---

## 1. Conventions & Shared Contracts

### Base URL & Authentication
- **Prefix**: `/api/admin` (reuse existing `/api/auth` login, refresh, logout, and `/me` endpoints).
- **Auth header**: `Authorization: Bearer <accessToken>` on **every** `/api/admin/*` route.
- **Role-Based Access Control (RBAC)**:
  - Roles: `'Admin' | 'Captain' | 'Member'`
  - Enforce server-side using middleware (e.g., `requireAccessToken`, `requireRole('Admin')`, `requireRole('Admin', 'Captain')`).
  - Never trust client-supplied `actor`, `role`, `userEmail`, or `reviewedBy` fields — always derive the acting user from the verified JWT.
- **Date format**: ISO-8601 date (`YYYY-MM-DD`) or timestamp (`YYYY-MM-DDTHH:mm:ss.sssZ`). Prefer ISO-8601 UTC timestamps in the DB and responses.
- **IDs**: String or UUID (e.g., `proj-...`, `idea-...`, `emp-...`, `doc-...`, `art-...`, or UUID strings). Return IDs consistently as strings.
- **Soft delete (Archive)**: Projects, Ideas, Employees, Documents, and Articles are **archived** (`isArchived: true`), never hard-deleted.
- **Pagination (recommended for list endpoints)**: `?page=1&limit=25` returning `{ data: T[], meta?: { page, limit, total } }` (or plain array `{ data: T[] }` where lists are small, e.g., `stages`).

### Standard Error Envelope
Match the existing employee API error format:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable explanation.",
    "details": [
      { "field": "name", "message": "Name is required." }
    ]
  }
}
```

| HTTP Status | Code | Meaning |
|---|---|---|
| `400` | `BAD_REQUEST` / `BUSINESS_RULE_VIOLATION` | Gate blocked, duplicate stage, invalid transition |
| `401` | `UNAUTHORIZED` | Missing/expired access token |
| `403` | `FORBIDDEN` | Insufficient role or not resource owner |
| `404` | `NOT_FOUND` | Resource does not exist |
| `409` | `CONFLICT` | Duplicate email, duplicate stage name, duplicate membership |
| `422` | `VALIDATION_ERROR` | Invalid request body/params (`details[]` included) |
| `429` | `RATE_LIMITED` | Rate limit exceeded |
| `500` | `INTERNAL_ERROR` | Unexpected server error |

---

## 2. Core Enums & Data Models

```ts
export type FunctionalTeamId = 'Spark Me' | 'Bug Me' | 'Ping Me' | 'Test Me' | 'Mute Me';
export type StageOwner = FunctionalTeamId | 'Captain';
export type GateApprover = 'Admin' | 'Captain';
export type UserRole = 'Admin' | 'Captain' | 'Member';

export type ProjectStatus = 'Active' | 'On Hold' | 'Cancelled' | 'Completed';
export type SubstageStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Bug Me Validation'
  | 'Captain Review'
  | 'Approved';

export type IdeaStatus = 'Submitted' | 'Changes Requested' | 'Rejected' | 'Approved';
export type DocumentType = 'Proposal' | 'Specification' | 'Architecture' | 'Test Plan' | 'Runbook' | 'Other';
export type DocumentValidationStatus = 'Draft' | 'Pending Bug Me' | 'Validated' | 'Revision Needed';
export type ArticleCategory = 'AI Evolution' | 'Release Update' | 'Architecture Note' | 'Retrospective';

export interface StageDefinition {
  id: string;                 // Unique stage name, e.g. "Initiation"
  orderIndex: number;         // 0-based ordering
  description: string;
  slaWorkingDays: number;     // Positive integer
  defaultOwner: StageOwner;
  gate: GateApprover;
  substageTemplates: string[];
  isCustom?: boolean;
}

export interface SubstageHistoryEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: UserRole;
  action: string;             // e.g. "Moved to Captain Review", "Rework -> In Progress"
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

export interface ProjectMember {
  id: string;
  employeeId: string;
  name: string;
  role: string;               // Job title
  email: string;
  functionalTeam: FunctionalTeamId;
  isCaptain: boolean;
}

export interface StageOverrideRecord {
  id: string;
  fromStage: string;
  toStage: string;
  reason: string;
  overriddenBy: string;
  timestamp: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  currentStage: string;       // References StageDefinition.id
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
  substagesByStage: Record<string, ProjectSubstage[]>;
  members: ProjectMember[];
  overrideLog: StageOverrideRecord[];
  sourceIdeaId?: string;
  likedBy: string[];          // Lowercase emails
  likesCount: number;
  createdAt: string;
  isArchived?: boolean;
  archivedAt?: string;
}

export interface IdeaItem {
  id: string;
  title: string;
  summary: string;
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
  votes: number;              // Always equals likedBy.length
  likedBy: string[];          // Lowercase emails
  createdAt: string;
  isArchived?: boolean;
  archivedAt?: string;
  archivedFromStatus?: IdeaStatus;
}

export interface DirectoryEmployee {
  id: string;
  name: string;
  role: string;
  email: string;              // Unique, lowercase, validated against allowedDomains
  department: string;
  functionalTeam: FunctionalTeamId;
  isArchived?: boolean;
}

export interface ProjectDocument {
  id: string;
  projectId: string;
  stageId: string;
  substageId?: string;
  title: string;
  docType: DocumentType;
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

export interface ArticleItem {
  id: string;
  title: string;
  summary: string;
  content: string;
  category: ArticleCategory;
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
  defaultStage: string;
  requireCaptainForLaunch: boolean;
  emailNotifications: boolean;
  allowedDomains: string[];   // e.g. ["company.com"]
}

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

export interface NotificationEmailLog {
  id: string;
  timestamp: string;
  toName: string;
  toEmail: string;
  recipientRole: string;
  subject: string;
  body: string;
  projectId: string;
  deliveryStatus?: 'queued' | 'sent' | 'failed';
}
```

---

## 3. Endpoints

### 3.1 Session & Bootstrap

#### `GET /api/admin/me`
- **Auth**: Any authenticated role.
- **Returns**: Current user profile + role + functional team.
```json
{
  "user": {
    "id": "emp-1",
    "role": "Admin",
    "userName": "Alex Rivera",
    "userEmail": "alex@company.com",
    "functionalTeam": "Spark Me"
  }
}
```

#### `GET /api/admin/bootstrap`
- **Auth**: `Admin | Captain | Member`
- **Purpose**: Optional single-call initial payload for faster dashboard boot.
- **Query**: `?includeArchived=false`
- **Returns**: `{ projects, ideas, employees, documents, articles, settings, stages, navBadges }`.

#### `GET /api/admin/overview`
- **Auth**: `Admin | Captain | Member`
- **Purpose**: Computed KPI summary + SLA radar metrics + overloaded employee counts.
- **Returns**:
```json
{
  "badges": {
    "lateProjects": 2,
    "pendingIdeas": 4,
    "activeProjects": 12,
    "pendingBugMeDocs": 3
  },
  "overloadedEmployees": [
    {
      "employeeId": "emp-12",
      "name": "Priya Nair",
      "email": "priya@company.com",
      "functionalTeam": "Spark Me",
      "activeProjectCount": 3,
      "projectIds": ["proj-1", "proj-4", "proj-9"]
    }
  ],
  "activityLog": []
}
```

---

### 3.2 Workflow Stages (`/api/admin/stages`)

#### `GET /api/admin/stages`
- **Auth**: `Admin | Captain | Member`
- **Returns**: Ordered array `{ data: StageDefinition[] }`.

#### `POST /api/admin/stages`
- **Auth**: `Admin`
- **Body**:
```json
{
  "name": "Security Review",
  "description": "Assess threats, auth, and compliance before launch.",
  "positionIndex": 4,
  "slaWorkingDays": 5,
  "defaultOwner": "Bug Me",
  "gate": "Admin",
  "substageTemplates": ["Threat model", "Pen-test signoff"]
}
```
- **Rules**:
  - Case-insensitive duplicate `name` → `409 CONFLICT`.
  - Insert at `positionIndex` (clamped `0..length`) and re-index all stages.
  - Initialize substages for this new stage on every existing project (`substagesByStage[newStage.id]`).
- **Returns**: `201 Created` `{ stage: StageDefinition, stages: StageDefinition[] }`.

#### `PUT /api/admin/stages` (Batch Reorder / Rename / Update)
- **Auth**: `Admin`
- **Body**:
```json
{
  "stages": [
    {
      "originalId": "Initiation",
      "title": "Discovery & Initiation",
      "description": "Validate scope and align captain.",
      "slaWorkingDays": 5,
      "defaultOwner": "Spark Me",
      "gate": "Admin",
      "substageTemplates": ["Problem brief", "Stakeholder signoff"],
      "isCustom": false
    }
  ]
}
```
- **Rules (execute inside a DB transaction)**:
  - Reject empty list or duplicate case-insensitive `title` (`409` / `422`).
  - For any stage where `originalId !== title`, cascade rename across:
    - `projects.currentStage`
    - `projects.substagesByStage` keys
    - `documents.stageId`
    - `settings.defaultStage` (fallback to `stages[0].id` if removed/missing).
- **Returns**: `{ stages: StageDefinition[] }`.

---

### 3.3 Projects (`/api/admin/projects`)

#### `GET /api/admin/projects`
- **Auth**: `Admin | Captain | Member`
- **Query**: `?status=Active|On Hold|Cancelled|Completed&stage=<stageId>&search=<q>&archived=false&page=1&limit=25`
- **Returns**: `{ data: Project[] }`.

#### `GET /api/admin/projects/:projectId`
- **Auth**: `Admin | Captain | Member`
- **Returns**: `{ project: Project }`.

#### `POST /api/admin/projects`
- **Auth**: `Admin`
- **Body**:
```json
{
  "name": "AI Triage Assistant",
  "description": "Auto-classify inbound tickets.",
  "stage": "Initiation",
  "captainEmployeeId": "emp-3",
  "sourceIdeaId": "idea-10"
}
```
- **Rules**:
  - `stage` defaults to `settings.defaultStage`.
  - If `settings.requireCaptainForLaunch` is true, require valid `captainEmployeeId`.
  - Add captain to `members` with `isCaptain: true`.
  - Generate `substagesByStage` from `stages` templates.
- **Returns**: `201 Created` `{ project: Project }`.

#### `PATCH /api/admin/projects/:projectId`
- **Auth**: `Admin | Captain`
- **Body**: `{ "name": "New Name", "description": "Updated description" }`
- **Returns**: `{ project: Project }`.

#### `PATCH /api/admin/projects/:projectId/status`
- **Auth**: `Admin`
- **Body**:
```json
{
  "status": "On Hold",
  "reason": "Waiting on legal approval",
  "resumeDate": "2027-01-15"
}
```
- **Rules**:
  - `Active → On Hold`: set `onHoldSince = today`, save `onHoldReason` and `resumeDate` (pauses SLA timer).
  - `On Hold → Active`: compute working days between `onHoldSince` and `today`, add to `slaPausedDays`, clear `onHold*` fields.
  - `→ Cancelled`: save `cancelledReason`.
  - `→ Completed`: set `completedAt = today`.
- **Returns**: `{ project: Project }`.

#### `POST /api/admin/projects/:projectId/archive`
- **Auth**: `Admin`
- **Sets**: `isArchived = true`, `archivedAt = today`.
- **Returns**: `{ project: Project }`.

#### `POST /api/admin/projects/:projectId/restore`
- **Auth**: `Admin`
- **Sets**: `isArchived = false`, `archivedAt = null`.
- **Returns**: `{ project: Project }`.

#### `POST /api/admin/projects/:projectId/like`
- **Auth**: Any authenticated role.
- **Behavior**: Toggle authenticated user's lowercase email in `likedBy`.
- **Returns**: `{ projectId: string, likedByMe: boolean, likesCount: number }`.

---

### 3.4 Project Members & Captaincy

#### `POST /api/admin/projects/:projectId/members`
- **Auth**: `Admin | Captain` (for their own project)
- **Body**: `{ "employeeId": "emp-7", "makeCaptain": false }`
- **Rules**:
  - Validate employee exists and is not archived.
  - If already in project and `makeCaptain: true`, demote previous captain and promote this member.
  - If new member and `makeCaptain: true`, demote previous captain first.
  - Compute and return overload warning if employee is now on `>= 3` active projects.
- **Returns**:
```json
{
  "project": { "...": "..." },
  "warning": "Employee is now assigned to 3 active projects."
}
```

#### `PATCH /api/admin/projects/:projectId/members/:memberId/captain`
- **Auth**: `Admin`
- **Behavior**: Atomically set `isCaptain = (id === memberId)` for all members of this project.
- **Returns**: `{ project: Project }`.

#### `DELETE /api/admin/projects/:projectId/members/:memberId`
- **Auth**: `Admin | Captain`
- **Behavior**: Remove member from project (employee remains active in directory).
- **Returns**: `{ project: Project }`.

---

### 3.5 Substages, Gates & Stage Overrides

#### `PATCH /api/admin/projects/:projectId/stages/:stageId/substages/:substageId/status`
- **Auth**: `Admin | Captain | Member` (enforce team/assignment rules server-side)
- **Body**: `{ "status": "In Progress", "comment": "Please add load-test metrics." }`
- **Rules**:
  - Append a `SubstageHistoryEntry` using the authenticated user's `name` and `role`.
  - If `status === 'In Progress'` and `comment` is present, set `reworkComment = comment`.
  - If `status === 'Approved'`, clear `reworkComment` and set `reviewedBy`.
  - If a substage moves away from `'Approved'` while `project.gateStatus === 'Approved'`, reset `project.gateStatus = 'Pending'`.
- **Returns**: `{ project: Project }`.

#### `PATCH /api/admin/projects/:projectId/stages/:stageId/substages/:substageId/assignee`
- **Auth**: `Admin | Captain`
- **Body**: `{ "memberId": "pm-4" }` (or `{ "memberId": null }` to unassign)
- **Returns**: `{ project: Project }`.

#### `POST /api/admin/projects/:projectId/gate/approve`
- **Auth**: Must satisfy the current stage's `gate` (`Admin` or project `Captain` if `gate === 'Captain'`).
- **Rules**:
  - All substages in `project.currentStage` must have `status === 'Approved'`; otherwise `400 BUSINESS_RULE_VIOLATION`.
  - Sets `gateStatus = 'Approved'`, `gateApprovedBy`, `gateApprovedAt = today`.
- **Returns**: `{ project: Project }`.

#### `POST /api/admin/projects/:projectId/stage/advance`
- **Auth**: `Admin | Captain`
- **Rules**:
  - All substages in current stage must be `'Approved'` AND `gateStatus === 'Approved'`; otherwise `400 BUSINESS_RULE_VIOLATION`.
  - Must not already be on the final stage.
  - Moves `currentStage` to next ordered stage, resets `stageStartedAt = today`, `slaPausedDays = 0`, `gateStatus = 'Pending'`, initializes next stage substages if missing.
- **Returns**: `{ project: Project }`.

#### `POST /api/admin/projects/:projectId/stage/override`
- **Auth**: `Admin` **only** (`403 FORBIDDEN` otherwise).
- **Body**: `{ "targetStage": "Launch", "reason": "Executive fast-track approved." }`
- **Rules**:
  - `reason` is required (non-empty).
  - Moves `currentStage` to `targetStage`, resets `stageStartedAt`, `slaPausedDays = 0`, `gateStatus = 'Pending'`, initializes target substages if missing.
  - Prepends a `StageOverrideRecord` to `overrideLog`.
- **Returns**: `{ project: Project }`.

---

### 3.6 Ideas Pipeline (`/api/admin/ideas`)

> Note: Keep consistent with employee `/api/auth/idea` table so ideas submitted by employees automatically appear in the admin pipeline.

#### `GET /api/admin/ideas`
- **Auth**: `Admin | Captain | Member`
- **Query**: `?status=Submitted|Changes Requested|Rejected|Approved&search=<q>&archived=false&page=1&limit=25`
- **Returns**: `{ data: IdeaItem[] }`.

#### `POST /api/admin/ideas`
- **Auth**: Any authenticated role.
- **Body**:
```json
{
  "title": "Automated QA Summary",
  "summary": "Summarize nightly test failures into Slack.",
  "domain": "Engineering"
}
```
- **Returns**: `201 Created` `{ idea: IdeaItem }`.

#### `PATCH /api/admin/ideas/:ideaId/review`
- **Auth**: `Admin`
- **Body**:
```json
{
  "status": "Changes Requested",
  "reason": "Clarify expected cost savings and target team."
}
```
- **Rules**: `status` must be `'Changes Requested'` or `'Rejected'`; `reason` is required.
- **Returns**: `{ idea: IdeaItem }`.

#### `POST /api/admin/ideas/:ideaId/resubmit`
- **Auth**: Idea owner or `Admin`.
- **Behavior**: Sets `status = 'Submitted'`.
- **Returns**: `{ idea: IdeaItem }`.

#### `POST /api/admin/ideas/:ideaId/approve`
- **Auth**: `Admin`
- **Body**: `{ "captainEmployeeId": "emp-3" }`
- **Rules (execute inside a DB transaction)**:
  1. Validate idea is not already `'Approved'` and captain employee exists and is active.
  2. Create a new Stage-1 `Project` (`name = idea.title`, `description = idea.summary`, `sourceIdeaId = idea.id`, assigned captain).
  3. Update idea: `status = 'Approved'`, `assignedCaptainEmail`, `assignedCaptainName`, `promotedProjectId = project.id`, `reviewedBy`, `reviewedAt = today`.
- **Returns**: `{ idea: IdeaItem, project: Project }`.

#### `POST /api/admin/ideas/:ideaId/archive`
- **Auth**: Idea owner or `Admin`.
- **Rules**:
  - If `idea.status === 'Approved'` and caller is not `Admin` → `403 FORBIDDEN`.
  - Sets `isArchived = true`, `archivedAt = today`, `archivedFromStatus = idea.status`.
- **Returns**: `{ idea: IdeaItem }`.

#### `POST /api/admin/ideas/:ideaId/unarchive`
- **Auth**: Idea owner or `Admin`.
- **Rules**:
  - If `status === 'Approved'` or `archivedFromStatus === 'Approved'` and caller is not `Admin` → `403 FORBIDDEN`.
  - Restores `status = archivedFromStatus || status`, clears `isArchived`, `archivedAt`, `archivedFromStatus`.
- **Returns**: `{ idea: IdeaItem }`.

#### `POST /api/admin/ideas/:ideaId/like`
- **Auth**: Any authenticated role.
- **Behavior**: Toggle authenticated user's email in `likedBy` and recompute `votes = likedBy.length`.
- **Returns**: `{ ideaId: string, likedByMe: boolean, votes: number }`.

---

### 3.7 Functional Teams & Workload Rebalancing

#### `GET /api/admin/teams`
- **Auth**: `Admin | Captain | Member`
- **Returns**: Aggregated employees and active project counts per `FunctionalTeamId`.

#### `POST /api/admin/rebalance`
- **Auth**: `Admin`
- **Body**:
```json
{
  "projectId": "proj-1",
  "fromEmployeeId": "emp-4",
  "toEmployeeId": "emp-8",
  "reason": "Rebalancing workload (3 active projects).",
  "newCaptainEmail": "maya@company.com"
}
```
- **Rules (execute inside a DB transaction)**:
  1. Snapshot previous project state (or store moved substage IDs + previous captain) so undo works.
  2. Remove `fromEmployee` from `project.members`; add `toEmployee` if not already a member.
  3. If `fromEmployee` was Captain, require `newCaptainEmail` and assign captaincy to that member.
  4. Move all **open** substages (`status !== 'Approved'`) assigned to `fromEmployee` over to `toEmployee`, appending a `SubstageHistoryEntry` to each.
  5. Insert an `ActivityLogEntry` (`action: 'Work Reassigned'`).
  6. If `settings.emailNotifications` is true, queue/send notification emails to previous assignee, new assignee, and project captain, and record them in `NotificationEmailLog`.
- **Returns**:
```json
{
  "project": { "...": "..." },
  "movedSubstages": ["Initiation: Problem brief"],
  "activityLogEntry": { "...": "..." },
  "reassignmentId": "act-170..."
}
```

#### `POST /api/admin/rebalance/:reassignmentId/undo`
- **Auth**: `Admin`
- **Behavior**: Restores the snapshotted project state and logs an `ActivityLogEntry` with `action: 'Reassignment Undone'`.
- **Returns**: `{ project: Project, activityLogEntry: ActivityLogEntry }`.

#### `GET /api/admin/activity-log`
- **Auth**: `Admin | Captain`
- **Query**: `?projectId=<id>&page=1&limit=50`
- **Returns**: `{ data: ActivityLogEntry[] }`.

#### `GET /api/admin/notifications/log`
- **Auth**: `Admin`
- **Returns**: `{ data: NotificationEmailLog[] }`.

---

### 3.8 Documents (`/api/admin/documents`)

#### `GET /api/admin/documents`
- **Auth**: `Admin | Captain | Member`
- **Query**: `?projectId=<id>&stageId=<id>&validationStatus=Pending Bug Me&archived=false`
- **Returns**: `{ data: ProjectDocument[] }`.

#### `POST /api/admin/documents`
- **Auth**: `Admin | Captain | Member`
- **Body**:
```json
{
  "projectId": "proj-1",
  "stageId": "Design",
  "substageId": "sub-3",
  "title": "Architecture Spec v1",
  "docType": "Architecture",
  "urlOrRef": "https://docs.company.com/arch-v1",
  "summary": "System topology and API contracts.",
  "validationStatus": "Pending Bug Me"
}
```
- **Rules**: If `substageId` is provided, also link `substage.documentId = newDocument.id`. Derive `authorName`/`authorEmail` from JWT.
- **Returns**: `201 Created` `{ document: ProjectDocument }`.

#### `PATCH /api/admin/documents/:documentId/validation`
- **Auth**: `Admin` or `Bug Me` team member / `Captain`
- **Body**: `{ "status": "Validated", "comment": "Meets security checklist." }`
- **Returns**: `{ document: ProjectDocument }`.

#### `POST /api/admin/documents/:documentId/archive`
- **Auth**: `Admin` or author.
- **Returns**: `{ document: ProjectDocument }`.

---

### 3.9 Articles (`/api/admin/articles`)

#### `GET /api/admin/articles`
- **Auth**: `Admin | Captain | Member`
- **Query**: `?category=Release Update&projectId=<id>&search=<q>&archived=false`
- **Returns**: `{ data: ArticleItem[] }`.

#### `POST /api/admin/articles`
- **Auth**: `Admin | Captain`
- **Body**:
```json
{
  "title": "Q4 AI Hub Release Notes",
  "summary": "Highlights of shipped features.",
  "content": "Full markdown or text body...",
  "category": "Release Update",
  "projectId": "proj-1",
  "tags": ["release", "ai"]
}
```
- **Rules**: Derive `authorName`, `authorEmail`, `authorTeam`, `publishedAt` server-side.
- **Returns**: `201 Created` `{ article: ArticleItem }`.

#### `POST /api/admin/articles/:articleId/archive`
- **Auth**: `Admin` or author.
- **Returns**: `{ article: ArticleItem }`.

> Note: Attachment management for Articles and Ideas already uses:
> - `DELETE /api/auth/idea/:ideaId/attachments/:attachmentId`
> - `DELETE /api/auth/articles/:articleId/attachments/:attachmentId`

---

### 3.10 Employee Directory (`/api/admin/employees`)

#### `GET /api/admin/employees`
- **Auth**: `Admin | Captain | Member`
- **Query**: `?functionalTeam=Spark Me&search=<q>&archived=false`
- **Returns**: `{ data: DirectoryEmployee[] }`.

#### `POST /api/admin/employees`
- **Auth**: `Admin`
- **Body**:
```json
{
  "name": "Priya Nair",
  "role": "ML Engineer",
  "email": "priya@company.com",
  "department": "AI Platform",
  "functionalTeam": "Spark Me"
}
```
- **Rules**:
  - Validate email domain is listed in `settings.allowedDomains` (`422 VALIDATION_ERROR` otherwise).
  - Enforce unique lowercase email (`409 CONFLICT`).
- **Returns**: `201 Created` `{ employee: DirectoryEmployee }`.

#### `PATCH /api/admin/employees/:employeeId/team`
- **Auth**: `Admin`
- **Body**: `{ "functionalTeam": "Bug Me" }`
- **Rules**: Cascade update `functionalTeam` on matching `project_members` rows (by lowercase email) inside a DB transaction.
- **Returns**: `{ employee: DirectoryEmployee }`.

#### `POST /api/admin/employees/:employeeId/archive`
- **Auth**: `Admin`
- **Sets**: `isArchived = true`.
- **Returns**: `{ employee: DirectoryEmployee }`.

---

### 3.11 Hub Settings (`/api/admin/settings`)

#### `GET /api/admin/settings`
- **Auth**: `Admin | Captain | Member`
- **Returns**: `{ settings: HubSettings }`.

#### `PUT /api/admin/settings`
- **Auth**: `Admin`
- **Body**: `HubSettings`
- **Rules**:
  - `defaultStage` must match an existing `StageDefinition.id`.
  - Normalize `allowedDomains` (trim, lowercase, strip leading `@`, deduplicate, require at least one domain).
- **Returns**: `{ settings: HubSettings }`.

---

## 4. Suggested Database Tables (PostgreSQL)

- `employees` (`id`, `name`, `role`, `email UNIQUE`, `department`, `functional_team`, `is_archived`, `created_at`)
- `stages` (`id`, `order_index`, `description`, `sla_working_days`, `default_owner`, `gate`, `substage_templates JSONB`, `is_custom`)
- `projects` (`id`, `name`, `description`, `current_stage REFERENCES stages`, `status`, `stage_started_at`, `sla_paused_days`, `on_hold_since`, `on_hold_reason`, `resume_date`, `cancelled_reason`, `completed_at`, `gate_status`, `gate_approved_by`, `gate_approved_at`, `source_idea_id`, `is_archived`, `archived_at`, `created_at`)
- `project_members` (`id`, `project_id`, `employee_id`, `name`, `role`, `email`, `functional_team`, `is_captain`)
- `project_likes` (`project_id`, `user_email`, PRIMARY KEY `(project_id, user_email)`)
- `project_substages` (`id`, `project_id`, `stage_id`, `title`, `assigned_to_email`, `assigned_to_name`, `owner_team`, `status`, `document_id`, `rework_comment`, `reviewed_by`, `updated_at`)
- `substage_history` (`id`, `substage_id`, `timestamp`, `actor_name`, `actor_role`, `action`, `comment`)
- `stage_overrides` (`id`, `project_id`, `from_stage`, `to_stage`, `reason`, `overridden_by`, `timestamp`)
- `ideas` (`id`, `title`, `summary`, `domain`, `proposer_name`, `proposer_department`, `proposer_email`, `proposer_team`, `status`, `review_reason`, `reviewed_by`, `reviewed_at`, `assigned_captain_email`, `assigned_captain_name`, `promoted_project_id`, `is_archived`, `archived_at`, `archived_from_status`, `created_at`)
- `idea_likes` (`idea_id`, `user_email`, PRIMARY KEY `(idea_id, user_email)`)
- `documents` (`id`, `project_id`, `stage_id`, `substage_id`, `title`, `doc_type`, `url_or_ref`, `summary`, `author_name`, `author_email`, `validation_status`, `validated_by`, `validation_comment`, `is_archived`, `updated_at`)
- `articles` (`id`, `title`, `summary`, `content`, `category`, `project_id`, `author_name`, `author_email`, `author_team`, `published_at`, `tags JSONB`, `is_archived`)
- `hub_settings` (`id = 1`, `hub_name`, `logo_url`, `admin_name`, `admin_email`, `admin_title`, `default_stage`, `require_captain_for_launch`, `email_notifications`, `allowed_domains JSONB`)
- `activity_log` (`id`, `timestamp`, `actor_name`, `actor_role`, `action`, `project_id`, `project_name`, `from_name`, `from_email`, `to_name`, `to_email`, `moved_substages JSONB`, `reason`, `new_captain_name`, `undo_snapshot JSONB`)
- `notification_email_log` (`id`, `timestamp`, `to_name`, `to_email`, `recipient_role`, `subject`, `body`, `project_id`, `delivery_status`)

---

## 5. Security Checklist for Implementation

1. Apply `requireAccessToken` to all `/api/admin/*` routes and enforce role checks (`requireRole('Admin')`, owner checks) server-side.
2. Derive actor identity (`name`, `email`, `role`, `functionalTeam`) strictly from the authenticated user record/JWT.
3. Wrap multi-table mutations (`PUT /stages`, `POST /ideas/:id/approve`, `POST /rebalance`, `POST /rebalance/:id/undo`, `PATCH /employees/:id/team`) in database transactions.
4. Use parameterized queries / ORM bindings everywhere — never interpolate user input into SQL.
5. Validate every request body (e.g., with Zod/Joi) and return `422 VALIDATION_ERROR` with `details[]`.
6. Rate-limit mutating endpoints and keep CORS restricted to exact frontend origins with `credentials: true`.
7. Add audit logs for stage overrides, reassignments, gate approvals, and idea review decisions.
