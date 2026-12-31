import {
  ArticleItem,
  DirectoryEmployee,
  HubSettings,
  IdeaItem,
  Project,
  ProjectDocument,
  ProjectMember,
  ProjectSubstage,
  RoleSession,
  StageDefinition,
  StageId,
  SubstageStatus,
} from '../types';
import {
  addWorkingDaysISO,
  buildAllSubstagesMap,
  getTodayISO,
  subtractWorkingDaysISO,
} from '../utils/workflow';

export const AI_HUB_LOGO_URL =
  'https://lh3.googleusercontent.com/aida/ALJJyrBEjh3VfbNpJDsIG2kz9CV9RYiZuiuZvNA2BMcvz6_5Gr9-CnTLZSHsJ0vOw2vh-N13WdvfkNzsX9iysOmPrkU2Rcxt0YJ-t18WsRYrFEXTE7ViqLNDhWwzpOrp6cjda-mp6BOu0_wq3axiTmxZOfuB-K9BwBNHMGGncqt7NJadBzS3ijk0kZr9h7iMJIneedJ3oEzO_4PDKAVj0rD3Ur_k-lQ7RejEK3B2PzXJOrcd2kbPpiZy5aN5fIxn';

export const STAGES: StageDefinition[] = [
  {
    id: 'Initiation',
    description: 'Draft proposal, run team discussion, and secure management approval.',
    slaWorkingDays: 5,
    defaultOwner: 'Spark Me',
    gate: 'Admin',
    substageTemplates: ['Draft Proposal', 'Team Discussion', 'Management Approval'],
  },
  {
    id: 'Planning',
    description: 'Define requirements, delivery estimates, and complete plan review.',
    slaWorkingDays: 7,
    defaultOwner: 'Spark Me',
    gate: 'Admin',
    substageTemplates: ['Requirements', 'Estimates', 'Plan Review'],
  },
  {
    id: 'Design',
    description: 'Finalize system architecture, UX wireframes, and design review.',
    slaWorkingDays: 7,
    defaultOwner: 'Ping Me',
    gate: 'Captain',
    substageTemplates: ['Architecture', 'Wireframes', 'Design Review'],
  },
  {
    id: 'Development',
    description: 'Complete environment setup, build deliverables, code review, and unit tests.',
    slaWorkingDays: 20,
    defaultOwner: 'Ping Me',
    gate: 'Captain',
    substageTemplates: ['Setup', 'Build', 'Code Review', 'Unit Test'],
  },
  {
    id: 'Testing',
    description: 'Author test cases, run functional testing, verify retests, and pass UAT.',
    slaWorkingDays: 7,
    defaultOwner: 'Test Me',
    gate: 'Captain',
    substageTemplates: ['Test Cases', 'Functional Test', 'Retest', 'UAT'],
  },
  {
    id: 'Deployment',
    description: 'Demo to admin, get final approval, release to production, and smoke test.',
    slaWorkingDays: 3,
    defaultOwner: 'Ping Me',
    gate: 'Admin',
    substageTemplates: ['Demo to Admin', 'Final Approval', 'Release', 'Smoke Test'],
  },
  {
    id: 'Monitoring and Support',
    description: 'Run post-launch hypercare, triage issues, and execute operational handover.',
    slaWorkingDays: 10,
    defaultOwner: 'Ping Me',
    gate: 'Captain',
    substageTemplates: ['Hypercare', 'Issues', 'Handover'],
  },
  {
    id: 'Closure',
    description: 'Hold retrospective, publish final documentation, and capture sign-off.',
    slaWorkingDays: 3,
    defaultOwner: 'Captain',
    gate: 'Admin',
    substageTemplates: ['Retrospective', 'Final Docs', 'Sign-off'],
  },
];

export const INITIAL_EMPLOYEES: DirectoryEmployee[] = [
  // Spark Me (idea generation, initial documents)
  {
    id: 'emp-1',
    name: 'Ananya Sharma',
    role: 'Product Discovery Lead',
    email: 'ananya.sharma@liminalityglobal.com',
    department: 'Product Strategy',
    functionalTeam: 'Spark Me',
  },
  {
    id: 'emp-2',
    name: 'Rohan Mehta',
    role: 'AI Solutions Strategist',
    email: 'rohan.mehta@powersonic.net',
    department: 'Innovation Lab',
    functionalTeam: 'Spark Me',
  },
  {
    id: 'emp-3',
    name: 'Chloe Bennett',
    role: 'Business Analyst',
    email: 'chloe.bennett@liminalityglobal.com',
    department: 'Operations',
    functionalTeam: 'Spark Me',
  },

  // Bug Me (document correction and validation)
  {
    id: 'emp-4',
    name: 'Laura Gomez',
    role: 'Document QA & Compliance Lead',
    email: 'laura.gomez@liminalityglobal.com',
    department: 'Governance & Risk',
    functionalTeam: 'Bug Me',
  },
  {
    id: 'emp-5',
    name: 'Liam Carter',
    role: 'Technical Spec Reviewer',
    email: 'liam.carter@powersonic.net',
    department: 'Quality & Governance',
    functionalTeam: 'Bug Me',
  },

  // Ping Me (design and development)
  {
    id: 'emp-6',
    name: 'Elena Rostova',
    role: 'Principal AI Architect',
    email: 'elena.rostova@powersonic.net',
    department: 'AI Core Engineering',
    functionalTeam: 'Ping Me',
  },
  {
    id: 'emp-7',
    name: 'Marcus Vance',
    role: 'Senior Full-Stack AI Engineer',
    email: 'marcus.vance@liminalityglobal.com',
    department: 'AI Core Engineering',
    functionalTeam: 'Ping Me',
  },
  {
    id: 'emp-8',
    name: 'Zoe Mercer',
    role: 'Principal UX Architect',
    email: 'zoe.mercer@liminalityglobal.com',
    department: 'Design Systems',
    functionalTeam: 'Ping Me',
  },
  {
    id: 'emp-9',
    name: 'Devon Brooks',
    role: 'Staff MLOps Engineer',
    email: 'devon.brooks@powersonic.net',
    department: 'Platform Infrastructure',
    functionalTeam: 'Ping Me',
  },
  {
    id: 'emp-10',
    name: 'Nadia Okafor',
    role: 'Computer Vision Engineer',
    email: 'nadia.okafor@liminalityglobal.com',
    department: 'Applied AI',
    functionalTeam: 'Ping Me',
  },
  {
    id: 'emp-11',
    name: 'Jordan Patel',
    role: 'Applied AI Engineer',
    email: 'jordan.patel@powersonic.net',
    department: 'AI Core Engineering',
    functionalTeam: 'Ping Me',
  },

  // Test Me (testing)
  {
    id: 'emp-12',
    name: 'Rachel Green',
    role: 'QA & Eval Lead',
    email: 'rachel.green@liminalityglobal.com',
    department: 'Quality Engineering',
    functionalTeam: 'Test Me',
  },
  {
    id: 'emp-13',
    name: 'Sora Takahashi',
    role: 'AI Test Automation Engineer',
    email: 'sora.takahashi@powersonic.net',
    department: 'Quality Engineering',
    functionalTeam: 'Test Me',
  },

  // Mute Me (AI evolution updates)
  {
    id: 'emp-14',
    name: 'Maya Lin-Torres',
    role: 'AI Research Editor',
    email: 'maya.lintorres@liminalityglobal.com',
    department: 'AI Knowledge & Comms',
    functionalTeam: 'Mute Me',
  },
  {
    id: 'emp-15',
    name: 'Caleb Foster',
    role: 'Model Benchmark Analyst',
    email: 'caleb.foster@powersonic.net',
    department: 'AI Knowledge & Comms',
    functionalTeam: 'Mute Me',
  },
];

function memberFromEmployee(empId: string, isCaptain = false): ProjectMember {
  const emp = INITIAL_EMPLOYEES.find((e) => e.id === empId) || INITIAL_EMPLOYEES[0];
  return {
    id: `pm-${emp.id}-${Math.random().toString(36).slice(2, 6)}`,
    employeeId: emp.id,
    name: emp.name,
    role: emp.role,
    email: emp.email,
    functionalTeam: emp.functionalTeam,
    isCaptain,
  };
}

function makeSubstage(
  stageId: StageId,
  title: string,
  status: SubstageStatus,
  member: ProjectMember,
  updatedAt: string,
  opts?: {
    documentId?: string;
    reworkComment?: string;
    reviewedBy?: string;
    ownerTeam?: ProjectSubstage['ownerTeam'];
  },
): ProjectSubstage {
  return {
    id: `sub-${stageId.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}`,
    title,
    assignedToEmail: member.email,
    assignedToName: member.name,
    ownerTeam: opts?.ownerTeam ?? member.functionalTeam,
    status,
    documentId: opts?.documentId,
    reworkComment: opts?.reworkComment,
    reviewedBy: opts?.reviewedBy,
    updatedAt,
    history: [
      {
        id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: updatedAt,
        actorName: member.name,
        actorRole: member.isCaptain ? 'Captain' : 'Member',
        action: `Updated to ${status}`,
        comment: opts?.reworkComment,
      },
    ],
  };
}

export function createSeedProjects(): Project[] {
  const today = getTodayISO();

  // 1. LATE Project (Development: SLA 20 working days, started 26 working days ago => 6d overdue)
  const p1Members: ProjectMember[] = [
    memberFromEmployee('emp-6', true), // Elena Rostova (Ping Me, Captain)
    memberFromEmployee('emp-7', false), // Marcus Vance (Ping Me — on 3 active projects => triggers >2 warning)
    memberFromEmployee('emp-4', false), // Laura Gomez (Bug Me)
    memberFromEmployee('emp-12', false), // Rachel Green (Test Me)
  ];
  const p1Start = subtractWorkingDaysISO(26, today);
  const p1Subs = buildAllSubstagesMap(STAGES, 'Development', p1Members, p1Start);
  p1Subs['Development'] = [
    makeSubstage('Development', 'Setup', 'Approved', p1Members[1], subtractWorkingDaysISO(18, today), {
      reviewedBy: 'Elena Rostova',
    }),
    makeSubstage('Development', 'Build', 'In Progress', p1Members[1], subtractWorkingDaysISO(2, today), {
      documentId: 'doc-1',
      reworkComment: 'Redline diff serializer timed out on >120-page PDFs; chunking fix underway.',
    }),
    makeSubstage('Development', 'Code Review', 'Not Started', p1Members[0], p1Start),
    makeSubstage('Development', 'Unit Test', 'Not Started', p1Members[3], p1Start),
  ];

  // 2. ON HOLD Project (Planning: SLA 7 working days, SLA Paused with reason + resume date)
  const p2Members: ProjectMember[] = [
    memberFromEmployee('emp-1', true), // Ananya Sharma (Spark Me, Captain)
    memberFromEmployee('emp-7', false), // Marcus Vance (Ping Me — On Hold does not count as Active, or wait — let's put Marcus on 3 Active projects too!)
    memberFromEmployee('emp-5', false), // Liam Carter (Bug Me)
  ];
  const p2Start = subtractWorkingDaysISO(6, today);
  const p2HoldSince = subtractWorkingDaysISO(2, today);
  const p2Subs = buildAllSubstagesMap(STAGES, 'Planning', p2Members, p2Start);
  p2Subs['Planning'] = [
    makeSubstage('Planning', 'Requirements', 'Approved', p2Members[0], subtractWorkingDaysISO(4, today), {
      documentId: 'doc-2',
      reviewedBy: 'Priya Nair',
    }),
    makeSubstage('Planning', 'Estimates', 'Bug Me Validation', p2Members[2], p2HoldSince, {
      documentId: 'doc-3',
    }),
    makeSubstage('Planning', 'Plan Review', 'Not Started', p2Members[0], p2Start),
  ];

  // 3. AWAITING APPROVAL Project (Deployment: SLA 3d, all 4 substages Approved, Admin Gate Pending)
  const p3Members: ProjectMember[] = [
    memberFromEmployee('emp-9', true), // Devon Brooks (Ping Me, Captain)
    memberFromEmployee('emp-7', false), // Marcus Vance (Ping Me — Active #2)
    memberFromEmployee('emp-13', false), // Sora Takahashi (Test Me)
    memberFromEmployee('emp-14', false), // Maya Lin-Torres (Mute Me)
  ];
  const p3Start = subtractWorkingDaysISO(2, today);
  const p3Subs = buildAllSubstagesMap(STAGES, 'Deployment', p3Members, p3Start);
  p3Subs['Deployment'] = [
    makeSubstage('Deployment', 'Demo to Admin', 'Approved', p3Members[0], subtractWorkingDaysISO(1, today), {
      reviewedBy: 'Priya Nair',
      ownerTeam: 'Captain',
    }),
    makeSubstage('Deployment', 'Final Approval', 'Approved', p3Members[0], subtractWorkingDaysISO(1, today), {
      documentId: 'doc-4',
      reviewedBy: 'Priya Nair',
    }),
    makeSubstage('Deployment', 'Release', 'Approved', p3Members[1], today, {
      reviewedBy: 'Devon Brooks',
    }),
    makeSubstage('Deployment', 'Smoke Test', 'Approved', p3Members[2], today, {
      reviewedBy: 'Devon Brooks',
    }),
  ];

  // 4. ACTIVE ON-TRACK Project (Testing: SLA 7d, 3d elapsed)
  const p4Members: ProjectMember[] = [
    memberFromEmployee('emp-12', true), // Rachel Green (Test Me, Captain)
    memberFromEmployee('emp-7', false), // Marcus Vance (Ping Me — Active #3 -> triggers >2 active projects warning!)
    memberFromEmployee('emp-4', false), // Laura Gomez (Bug Me)
    memberFromEmployee('emp-13', false), // Sora Takahashi (Test Me)
  ];
  const p4Start = subtractWorkingDaysISO(3, today);
  const p4Subs = buildAllSubstagesMap(STAGES, 'Testing', p4Members, p4Start);
  p4Subs['Testing'] = [
    makeSubstage('Testing', 'Test Cases', 'Approved', p4Members[3], subtractWorkingDaysISO(2, today), {
      documentId: 'doc-5',
      reviewedBy: 'Rachel Green',
    }),
    makeSubstage('Testing', 'Functional Test', 'Bug Me Validation', p4Members[2], subtractWorkingDaysISO(1, today), {
      documentId: 'doc-6',
    }),
    makeSubstage('Testing', 'Retest', 'Captain Review', p4Members[1], today),
    makeSubstage('Testing', 'UAT', 'In Progress', p4Members[3], today),
  ];

  // 5. ACTIVE AT-RISK Project (Design: SLA 7d, 6d elapsed — Captain's own substage pending Admin review)
  const p5Members: ProjectMember[] = [
    memberFromEmployee('emp-8', true), // Zoe Mercer (Ping Me, Captain)
    memberFromEmployee('emp-10', false), // Nadia Okafor (Ping Me)
    memberFromEmployee('emp-2', false), // Rohan Mehta (Spark Me)
  ];
  const p5Start = subtractWorkingDaysISO(6, today);
  const p5Subs = buildAllSubstagesMap(STAGES, 'Design', p5Members, p5Start);
  p5Subs['Design'] = [
    makeSubstage('Design', 'Architecture', 'Approved', p5Members[1], subtractWorkingDaysISO(3, today), {
      documentId: 'doc-7',
      reviewedBy: 'Zoe Mercer',
    }),
    makeSubstage('Design', 'Wireframes', 'Approved', p5Members[1], subtractWorkingDaysISO(2, today), {
      reviewedBy: 'Zoe Mercer',
    }),
    makeSubstage('Design', 'Design Review', 'Captain Review', p5Members[0], subtractWorkingDaysISO(1, today), {
      ownerTeam: 'Captain',
    }),
  ];

  // 6. COMPLETED Project (Closure: Completed, Admin gate approved)
  const p6Members: ProjectMember[] = [
    memberFromEmployee('emp-4', true), // Laura Gomez (Bug Me, Captain)
    memberFromEmployee('emp-11', false), // Jordan Patel (Ping Me)
    memberFromEmployee('emp-15', false), // Caleb Foster (Mute Me)
  ];
  const p6Start = subtractWorkingDaysISO(3, today);
  const p6Subs = buildAllSubstagesMap(STAGES, 'Closure', p6Members, p6Start);
  p6Subs['Closure'] = [
    makeSubstage('Closure', 'Retrospective', 'Approved', p6Members[2], subtractWorkingDaysISO(2, today), {
      reviewedBy: 'Laura Gomez',
    }),
    makeSubstage('Closure', 'Final Docs', 'Approved', p6Members[0], subtractWorkingDaysISO(1, today), {
      documentId: 'doc-8',
      reviewedBy: 'Priya Nair',
    }),
    makeSubstage('Closure', 'Sign-off', 'Approved', p6Members[0], today, {
      ownerTeam: 'Captain',
      reviewedBy: 'Priya Nair',
    }),
  ];

  return [
    {
      id: 'proj-1',
      name: 'Contract Clause Redline Engine',
      description:
        'Automated NDA & MSA clause diffing, risk scoring, and fallback language drafting for legal ops.',
      currentStage: 'Development',
      status: 'Active',
      stageStartedAt: p1Start,
      slaPausedDays: 0,
      gateStatus: 'Pending',
      substagesByStage: p1Subs,
      members: p1Members,
      overrideLog: [],
      likedBy: ['elena.rostova@powersonic.net'],
      createdAt: subtractWorkingDaysISO(44, today),
    },
    {
      id: 'proj-2',
      name: 'ERP Invoice Anomaly Predictor',
      description:
        'Detect duplicate POs, anomalous vendor rate spikes, and forecast quarterly departmental spend.',
      currentStage: 'Planning',
      status: 'On Hold',
      stageStartedAt: p2Start,
      slaPausedDays: 0,
      onHoldSince: p2HoldSince,
      onHoldReason: 'Waiting on SAP OAuth sandbox credentials from Finance IT.',
      resumeDate: addWorkingDaysISO(5, today),
      gateStatus: 'Pending',
      substagesByStage: p2Subs,
      members: p2Members,
      overrideLog: [],
      likedBy: [],
      createdAt: subtractWorkingDaysISO(14, today),
    },
    {
      id: 'proj-3',
      name: 'Enterprise RAG Knowledge Copilot',
      description:
        'Unified vector + citation assistant indexing engineering ADRs, RFCs, and security policies.',
      currentStage: 'Deployment',
      status: 'Active',
      stageStartedAt: p3Start,
      slaPausedDays: 0,
      gateStatus: 'Pending',
      substagesByStage: p3Subs,
      members: p3Members,
      overrideLog: [],
      likedBy: ['devon.brooks@powersonic.net', 'sora.takahashi@powersonic.net'],
      sourceIdeaId: 'idea-1',
      createdAt: subtractWorkingDaysISO(48, today),
    },
    {
      id: 'proj-4',
      name: 'Support Ticket Auto-Triage',
      description:
        'Classify inbound Zendesk tickets by urgency, link root-cause KB articles, and draft agent replies.',
      currentStage: 'Testing',
      status: 'Active',
      stageStartedAt: p4Start,
      slaPausedDays: 0,
      gateStatus: 'Pending',
      substagesByStage: p4Subs,
      members: p4Members,
      overrideLog: [],
      likedBy: ['rachel.green@liminalityglobal.com'],
      createdAt: subtractWorkingDaysISO(36, today),
    },
    {
      id: 'proj-5',
      name: 'Voice Call Action Extractor',
      description:
        'Real-time speaker diarization and automatic Jira/Linear task extraction from sprint calls.',
      currentStage: 'Design',
      status: 'Active',
      stageStartedAt: p5Start,
      slaPausedDays: 0,
      gateStatus: 'Pending',
      substagesByStage: p5Subs,
      members: p5Members,
      overrideLog: [],
      likedBy: ['zoe.mercer@liminalityglobal.com'],
      createdAt: subtractWorkingDaysISO(19, today),
    },
    {
      id: 'proj-6',
      name: 'SOC2 Evidence Collector',
      description:
        'Continuous compliance evidence harvesting from GitHub, Okta, and AWS CloudTrail logs.',
      currentStage: 'Closure',
      status: 'Completed',
      stageStartedAt: p6Start,
      slaPausedDays: 0,
      completedAt: today,
      gateStatus: 'Approved',
      gateApprovedBy: 'Priya Nair',
      gateApprovedAt: today,
      substagesByStage: p6Subs,
      members: p6Members,
      overrideLog: [],
      likedBy: [],
      createdAt: subtractWorkingDaysISO(60, today),
    },
  ];
}

export function createSeedIdeas(): IdeaItem[] {
  const today = getTodayISO();
  return [
    {
      id: 'idea-1',
      title: 'Enterprise RAG Knowledge Copilot',
      summary:
        'Index internal ADRs, security runbooks, and release RFCs with verified source citations for engineering teams.',
      fullDescription:
        'A company-wide retrieval-augmented generation copilot that continuously indexes architecture decision records, operational runbooks, post-mortems, and release RFCs. Every answer links directly to the canonical document revision and respects existing role-based access controls.',
      problemStatement:
        'Engineers spend an estimated 4–6 hours per week searching across Confluence, Git repositories, and Slack threads to locate current architectural standards and incident recovery steps.',
      proposedSolution:
        'Build an incremental ingestion pipeline with hybrid semantic + keyword retrieval, citation enforcement, and automated freshness flags whenever a source document is updated.',
      expectedBenefits:
        'Reduce onboarding lookup time by 45%, cut duplicate architecture questions during PR reviews, and improve incident response time by surfacing verified runbooks immediately.',
      tags: ['RAG', 'Knowledge Base', 'Developer Productivity', 'Citations'],
      attachments: [
        {
          id: 'att-101',
          name: 'rag-copilot-architecture-v1.pdf',
          type: 'application/pdf',
          sizeBytes: 1_482_240,
          uploadedAt: subtractWorkingDaysISO(50, today),
        },
        {
          id: 'att-102',
          name: 'retrieval-benchmark-notes.csv',
          type: 'text/csv',
          sizeBytes: 48_120,
          uploadedAt: subtractWorkingDaysISO(49, today),
        },
      ],
      comments: [
        {
          id: 'cmt-101',
          authorName: 'Maya Lin-Torres',
          authorEmail: 'maya.lintorres@liminalityglobal.com',
          body: 'Strong fit for platform onboarding. Please make sure superseded RFCs are weighted down in retrieval.',
          createdAt: subtractWorkingDaysISO(49, today),
        },
      ],
      statusHistory: [
        {
          id: 'hist-101',
          status: 'Submitted',
          actorName: 'Devon Brooks',
          timestamp: subtractWorkingDaysISO(50, today),
          note: 'Initial proposal submitted for review.',
        },
        {
          id: 'hist-102',
          status: 'Approved',
          actorName: 'Priya Nair',
          timestamp: subtractWorkingDaysISO(48, today),
          note: 'Approved and promoted to Stage 1 · Initiation with Devon Brooks as Captain.',
        },
      ],
      domain: 'Knowledge Automation',
      proposerName: 'Devon Brooks',
      proposerDepartment: 'Platform Infrastructure',
      proposerEmail: 'devon.brooks@powersonic.net',
      proposerTeam: 'Ping Me',
      status: 'Approved',
      assignedCaptainEmail: 'devon.brooks@powersonic.net',
      assignedCaptainName: 'Devon Brooks',
      promotedProjectId: 'proj-3',
      reviewedBy: 'Priya Nair',
      reviewedAt: subtractWorkingDaysISO(48, today),
      votes: 2,
      likedBy: ['devon.brooks@powersonic.net', 'maya.lintorres@liminalityglobal.com'],
      createdAt: subtractWorkingDaysISO(50, today),
    },
    {
      id: 'idea-2',
      title: 'Accessibility Audit PR Copilot',
      summary:
        'Automatically scan pull request diffs for WCAG AA contrast violations, missing ARIA landmarks, and keyboard focus traps.',
      fullDescription:
        'A lightweight CI assistant that reviews frontend pull request diffs and posts targeted accessibility feedback directly inline before human code review begins.',
      problemStatement:
        'Accessibility regressions are frequently caught late during QA or post-release audits when fixes are more expensive and block deployments.',
      proposedSolution:
        'Combine static AST checks on JSX/HTML diffs with automated contrast checks and LLM-assisted remediation suggestions scoped strictly to changed lines.',
      expectedBenefits:
        'Catch 80% of common WCAG AA issues before merge, shorten QA accessibility retest cycles, and upskill developers with contextual fix examples.',
      tags: ['Accessibility', 'WCAG AA', 'CI/CD', 'Code Review'],
      attachments: [
        {
          id: 'att-201',
          name: 'pr-copilot-sample-comment.png',
          type: 'image/png',
          sizeBytes: 312_450,
          uploadedAt: subtractWorkingDaysISO(2, today),
        },
      ],
      comments: [
        {
          id: 'cmt-201',
          authorName: 'Zoe Mercer',
          authorEmail: 'zoe.mercer@liminalityglobal.com',
          body: 'Happy to pilot this on the design-system component library first.',
          createdAt: subtractWorkingDaysISO(1, today),
        },
      ],
      statusHistory: [
        {
          id: 'hist-201',
          status: 'Submitted',
          actorName: 'Zoe Mercer',
          timestamp: subtractWorkingDaysISO(2, today),
          note: 'Submitted for admin review.',
        },
      ],
      domain: 'Design Systems',
      proposerName: 'Zoe Mercer',
      proposerDepartment: 'Design Systems',
      proposerEmail: 'zoe.mercer@liminalityglobal.com',
      proposerTeam: 'Ping Me',
      status: 'Submitted',
      votes: 1,
      likedBy: ['zoe.mercer@liminalityglobal.com'],
      createdAt: subtractWorkingDaysISO(2, today),
    },
    {
      id: 'idea-3',
      title: 'Warehouse SQL Cost Advisor',
      summary:
        'Inspect BigQuery & Snowflake query plans to flag missing partition filters and estimate monthly savings.',
      fullDescription:
        'An automated FinOps advisor that analyses scheduled analytics queries and ad-hoc dashboards, highlights expensive full-table scans, and recommends partitioning or clustering improvements.',
      problemStatement:
        'Cloud data warehouse spend grew 28% last quarter, driven largely by unpartitioned recurring SQL jobs and redundant CTE materialisations.',
      proposedSolution:
        'Parse EXPLAIN plans nightly, rank top cost drivers by bytes scanned, and generate ready-to-review SQL rewrite suggestions with projected monthly savings.',
      expectedBenefits:
        'Target a 15–25% reduction in warehouse compute spend within two quarters and provide clear cost visibility to analytics owners.',
      tags: ['FinOps', 'SQL', 'BigQuery', 'Snowflake'],
      attachments: [],
      comments: [],
      statusHistory: [
        {
          id: 'hist-301',
          status: 'Submitted',
          actorName: 'Rohan Mehta',
          timestamp: subtractWorkingDaysISO(1, today),
          note: 'Submitted for admin review.',
        },
      ],
      domain: 'FinOps & Data',
      proposerName: 'Rohan Mehta',
      proposerDepartment: 'Innovation Lab',
      proposerEmail: 'rohan.mehta@powersonic.net',
      proposerTeam: 'Spark Me',
      status: 'Submitted',
      votes: 1,
      likedBy: ['rohan.mehta@powersonic.net'],
      createdAt: subtractWorkingDaysISO(1, today),
    },
    {
      id: 'idea-4',
      title: 'Multilingual Helpdesk Glossaries',
      summary:
        'Maintain domain-locked terminology glossaries across EN, DE, JA, and ES support macros.',
      fullDescription:
        'A glossary-aware translation helper integrated with customer support macros so product names, compliance clauses, and technical terms remain consistent across all supported locales.',
      problemStatement:
        'Support replies translated with general-purpose tools intermittently alter product terminology and legal disclaimers, leading to customer confusion and rework.',
      proposedSolution:
        'Pair a curated terminology table owned by Operations with a pre-send verification check that enforces approved translations per locale.',
      expectedBenefits:
        'Cut localisation QA edits by 60% and maintain consistent brand terminology across EN, DE, JA, and ES customer responses.',
      tags: ['Localisation', 'Support', 'Glossaries'],
      attachments: [
        {
          id: 'att-401',
          name: 'locale-glossary-draft.xlsx',
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          sizeBytes: 94_720,
          uploadedAt: subtractWorkingDaysISO(6, today),
        },
      ],
      comments: [
        {
          id: 'cmt-401',
          authorName: 'Priya Nair',
          authorEmail: 'priya.nair@liminalityglobal.com',
          body: 'Please confirm Phase 1 Zendesk locale list and attach token-cost estimate before re-review.',
          createdAt: subtractWorkingDaysISO(3, today),
        },
      ],
      statusHistory: [
        {
          id: 'hist-401',
          status: 'Submitted',
          actorName: 'Chloe Bennett',
          timestamp: subtractWorkingDaysISO(6, today),
          note: 'Initial proposal submitted.',
        },
        {
          id: 'hist-402',
          status: 'Changes Requested',
          actorName: 'Priya Nair',
          timestamp: subtractWorkingDaysISO(3, today),
          note: 'Clarify supported Zendesk locales in Phase 1 and attach rough token-cost estimate from Spark Me.',
        },
      ],
      domain: 'Customer Operations',
      proposerName: 'Chloe Bennett',
      proposerDepartment: 'Operations',
      proposerEmail: 'chloe.bennett@liminalityglobal.com',
      proposerTeam: 'Spark Me',
      status: 'Changes Requested',
      reviewReason:
        'Clarify supported Zendesk locales in Phase 1 and attach rough token-cost estimate from Spark Me.',
      reviewedBy: 'Priya Nair',
      reviewedAt: subtractWorkingDaysISO(3, today),
      votes: 0,
      likedBy: [],
      createdAt: subtractWorkingDaysISO(6, today),
    },
    {
      id: 'idea-5',
      title: 'Autonomous Expense Auto-Approver',
      summary:
        'Approve corporate card receipts under $500 automatically without manager review.',
      fullDescription:
        'Proposal to automatically approve low-value corporate card expense reports below $500 based on receipt OCR and merchant category checks.',
      problemStatement:
        'Managers review a high volume of routine receipts under $500 each month, delaying employee reimbursements.',
      proposedSolution:
        'Extract receipt totals and merchant categories automatically and bypass manager sign-off for compliant claims under $500.',
      expectedBenefits:
        'Faster reimbursement turnaround and reduced administrative review time for people managers.',
      tags: ['Finance', 'Automation', 'Policy'],
      attachments: [],
      comments: [],
      statusHistory: [
        {
          id: 'hist-501',
          status: 'Submitted',
          actorName: 'Liam Carter',
          timestamp: subtractWorkingDaysISO(12, today),
          note: 'Submitted for governance review.',
        },
        {
          id: 'hist-502',
          status: 'Rejected',
          actorName: 'Priya Nair',
          timestamp: subtractWorkingDaysISO(8, today),
          note: 'Conflicts with dual-control SOX finance audit policy; human approval remains mandatory for reimbursements.',
        },
      ],
      domain: 'Finance Policy',
      proposerName: 'Liam Carter',
      proposerDepartment: 'Quality & Governance',
      proposerEmail: 'liam.carter@powersonic.net',
      proposerTeam: 'Bug Me',
      status: 'Rejected',
      reviewReason:
        'Conflicts with dual-control SOX finance audit policy; human approval remains mandatory for reimbursements.',
      reviewedBy: 'Priya Nair',
      reviewedAt: subtractWorkingDaysISO(8, today),
      votes: 0,
      likedBy: [],
      createdAt: subtractWorkingDaysISO(12, today),
    },
  ];
}

export function createSeedDocuments(): ProjectDocument[] {
  const today = getTodayISO();
  return [
    {
      id: 'doc-1',
      projectId: 'proj-1',
      stageId: 'Development',
      substageId: 'sub-development-build',
      title: 'Chunked PDF Redline Streaming Spec v2.1',
      docType: 'Specification',
      urlOrRef: 'https://docs.liminalityglobal.com/specs/redline-streaming-v2',
      summary: 'Streaming parser design addressing memory spikes on >120-page vendor MSAs.',
      authorName: 'Marcus Vance',
      authorEmail: 'marcus.vance@liminalityglobal.com',
      validationStatus: 'Revision Needed',
      validatedBy: 'Laura Gomez',
      validationComment: 'Add fallback error codes for encrypted PDFs in Section 4.',
      updatedAt: subtractWorkingDaysISO(2, today),
    },
    {
      id: 'doc-2',
      projectId: 'proj-2',
      stageId: 'Planning',
      substageId: 'sub-planning-requirements',
      title: 'ERP Invoice Anomaly PRD',
      docType: 'Proposal',
      urlOrRef: 'https://docs.powersonic.net/prd/erp-invoice-anomaly',
      summary: 'Functional requirements, SAP connector scopes, and accuracy KPIs.',
      authorName: 'Ananya Sharma',
      authorEmail: 'ananya.sharma@liminalityglobal.com',
      validationStatus: 'Validated',
      validatedBy: 'Liam Carter',
      updatedAt: subtractWorkingDaysISO(4, today),
    },
    {
      id: 'doc-3',
      projectId: 'proj-2',
      stageId: 'Planning',
      substageId: 'sub-planning-estimates',
      title: 'SAP Sandbox Token & Infra Estimate',
      docType: 'Specification',
      urlOrRef: 'https://docs.powersonic.net/estimates/erp-infra',
      summary: 'Monthly inference budget and batch ETL schedule breakdown.',
      authorName: 'Liam Carter',
      authorEmail: 'liam.carter@powersonic.net',
      validationStatus: 'Pending Bug Me',
      updatedAt: subtractWorkingDaysISO(2, today),
    },
    {
      id: 'doc-4',
      projectId: 'proj-3',
      stageId: 'Deployment',
      substageId: 'sub-deployment-final-approval',
      title: 'Enterprise RAG Production Release Runbook',
      docType: 'Runbook',
      urlOrRef: 'https://docs.liminalityglobal.com/runbooks/rag-copilot-prod',
      summary: 'Rollback steps, vector index warm-up checklist, and PagerDuty escalation matrix.',
      authorName: 'Devon Brooks',
      authorEmail: 'devon.brooks@powersonic.net',
      validationStatus: 'Validated',
      validatedBy: 'Laura Gomez',
      updatedAt: subtractWorkingDaysISO(1, today),
    },
    {
      id: 'doc-5',
      projectId: 'proj-4',
      stageId: 'Testing',
      substageId: 'sub-testing-test-cases',
      title: 'Support Triage Golden Eval Suite (320 Tickets)',
      docType: 'Test Plan',
      urlOrRef: 'https://docs.liminalityglobal.com/qa/ticket-triage-evals',
      summary: 'Labeled precision/recall benchmark across billing, SSO, and outage categories.',
      authorName: 'Sora Takahashi',
      authorEmail: 'sora.takahashi@powersonic.net',
      validationStatus: 'Validated',
      validatedBy: 'Laura Gomez',
      updatedAt: subtractWorkingDaysISO(2, today),
    },
    {
      id: 'doc-6',
      projectId: 'proj-4',
      stageId: 'Testing',
      substageId: 'sub-testing-functional-test',
      title: 'Zendesk Webhook Functional Test Report',
      docType: 'Test Plan',
      urlOrRef: 'https://docs.powersonic.net/qa/zendesk-functional-report',
      summary: 'Latency, idempotency, and PII redaction test log awaiting Bug Me sign-off.',
      authorName: 'Laura Gomez',
      authorEmail: 'laura.gomez@liminalityglobal.com',
      validationStatus: 'Pending Bug Me',
      updatedAt: subtractWorkingDaysISO(1, today),
    },
    {
      id: 'doc-7',
      projectId: 'proj-5',
      stageId: 'Design',
      substageId: 'sub-design-architecture',
      title: 'Diarization Pipeline Architecture ADR',
      docType: 'Architecture',
      urlOrRef: 'https://docs.liminalityglobal.com/adr/voice-diarization-01',
      summary: 'WebRTC audio chunking, Whisper-v3 batching, and Jira OAuth integration.',
      authorName: 'Nadia Okafor',
      authorEmail: 'nadia.okafor@liminalityglobal.com',
      validationStatus: 'Validated',
      validatedBy: 'Liam Carter',
      updatedAt: subtractWorkingDaysISO(3, today),
    },
    {
      id: 'doc-8',
      projectId: 'proj-6',
      stageId: 'Closure',
      substageId: 'sub-closure-final-docs',
      title: 'SOC2 Evidence Collector Handover & Audit Sign-off',
      docType: 'Runbook',
      urlOrRef: 'https://docs.liminalityglobal.com/closure/soc2-collector-final',
      summary: 'Final compliance attestation and automated cron monitoring guide.',
      authorName: 'Laura Gomez',
      authorEmail: 'laura.gomez@liminalityglobal.com',
      validationStatus: 'Validated',
      validatedBy: 'Liam Carter',
      updatedAt: subtractWorkingDaysISO(1, today),
    },
  ];
}

export function createSeedArticles(): ArticleItem[] {
  const today = getTodayISO();
  return [
    {
      id: 'art-1',
      title: 'Q4 AI Evolution Brief: Hybrid Reranking Cuts RAG Hallucinations by 38%',
      summary:
        'Benchmark findings from Enterprise RAG Knowledge Copilot production shadow traffic across 1,400 internal queries.',
      content:
        'Mute Me evaluated cross-encoder reranking combined with BM25 + dense embeddings on internal Liminality Global & Powersonic technical RFCs. Citation precision improved from 79% to 94% while staying within a 680ms p95 budget.',
      category: 'AI Evolution',
      topic: 'AI Workflows',
      status: 'Published',
      projectId: 'proj-3',
      authorName: 'Maya Lin-Torres',
      authorEmail: 'maya.lintorres@liminalityglobal.com',
      authorTeam: 'Mute Me',
      publishedAt: subtractWorkingDaysISO(1, today),
      tags: ['RAG', 'Benchmarks', 'Enterprise Search'],
      likedBy: ['priya.nair@liminalityglobal.com', 'elena.rostova@powersonic.net'],
      comments: [
        {
          id: 'ac-1',
          articleId: 'art-1',
          authorId: 'priya.nair@liminalityglobal.com',
          authorName: 'Priya Nair',
          authorEmail: 'priya.nair@liminalityglobal.com',
          body: 'Great latency breakdown — keeping p95 under 680ms makes this safe for customer-facing copilots.',
          createdAt: subtractWorkingDaysISO(1, today),
        },
      ],
    },
    {
      id: 'art-2',
      title: 'SOC2 Evidence Collector Closure Retrospective & Prompt Patterns',
      summary:
        'Lessons learned from taking automated compliance evidence harvesting from Initiation to Closure within SLA.',
      content:
        'Deterministic schema validation + Bug Me pre-checks cut late-stage UAT rework in half. Read the full retrospective on schema-first extraction for Okta and AWS CloudTrail audits.',
      category: 'Retrospective',
      topic: 'Engineering',
      status: 'Published',
      projectId: 'proj-6',
      authorName: 'Caleb Foster',
      authorEmail: 'caleb.foster@powersonic.net',
      authorTeam: 'Mute Me',
      publishedAt: subtractWorkingDaysISO(2, today),
      tags: ['SOC2', 'Closure', 'Best Practices'],
      likedBy: ['priya.nair@liminalityglobal.com'],
      comments: [],
    },
    {
      id: 'art-3',
      title: 'Structured Long-Context Streaming Patterns for Contract Redlining',
      summary:
        'Architectural guide on preventing timeout failures in large legal document diff pipelines.',
      content:
        'Following the Stage 4 bottleneck on Contract Clause Redline Engine, Ping Me and Mute Me documented clause-boundary streaming checkpoints so multi-hundred-page agreements process reliably under 15 seconds.',
      category: 'Architecture Note',
      topic: 'Architecture',
      status: 'Published',
      projectId: 'proj-1',
      authorName: 'Maya Lin-Torres',
      authorEmail: 'maya.lintorres@liminalityglobal.com',
      authorTeam: 'Mute Me',
      publishedAt: subtractWorkingDaysISO(4, today),
      tags: ['Legal AI', 'Streaming', 'Architecture'],
      likedBy: [],
      comments: [],
    },
  ];
}

export const DEFAULT_HUB_SETTINGS: HubSettings = {
  hubName: 'AI Hub',
  logoUrl: '',
  adminName: 'Priya Nair',
  adminEmail: 'priya.nair@liminalityglobal.com',
  adminTitle: 'Hub Administrator',
  defaultStage: 'Initiation',
  requireCaptainForLaunch: true,
  emailNotifications: true,
  allowedDomains: ['liminalityglobal.com', 'powersonic.net'],
};

export const ROLE_PRESETS: Record<RoleSession['role'], RoleSession> = {
  Admin: {
    role: 'Admin',
    userName: 'Priya Nair',
    userEmail: 'priya.nair@liminalityglobal.com',
    functionalTeam: 'Spark Me',
  },
  Captain: {
    role: 'Captain',
    userName: 'Elena Rostova',
    userEmail: 'elena.rostova@powersonic.net',
    functionalTeam: 'Ping Me',
  },
  Member: {
    role: 'Member',
    userName: 'Laura Gomez',
    userEmail: 'laura.gomez@liminalityglobal.com',
    functionalTeam: 'Bug Me',
  },
};
