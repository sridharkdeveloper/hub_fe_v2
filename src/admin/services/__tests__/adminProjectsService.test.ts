import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiClientError } from '../../../user/api/apiClient.tsx';
import {
  ADMIN_CAPTAIN_OPTIONS_ENDPOINT,
  ADMIN_PROJECTS_ENDPOINT,
  AdminProjectsApiError,
  buildCreateAdminProjectPayload,
  buildProjectsByStagePath,
  createAdminProject,
  fetchAdminProjects,
  fetchProjectCaptainOptions,
  fetchProjectsByStage,
  formatCaptainOptionLabel,
  formatCreateStageOptionLabel,
  normalizeAdminProjectsResponse,
  normalizeCaptainOptionsResponse,
  normalizeProjectsByStageResponse,
  PROJECT_DESCRIPTION_MAX_LENGTH,
  PROJECT_NAME_MAX_LENGTH,
  PROJECTS_BY_STAGE_ENDPOINT,
  toAdminProjectsApiError,
  validateCreateAdminProjectInput,
} from '../adminProjectsService.ts';
import type { AdminWorkflowStage } from '../adminStagesService.ts';
import {
  findStageDefinitionForProject,
  getCurrentStageSubstages,
  getProjectSlaMetrics,
} from '../../utils/workflow.ts';
import type { StageDefinition } from '../../types.ts';

test('normalizes GET /api/auth/admin/project-captain-options and formats labels', () => {
  const options = normalizeCaptainOptionsResponse({
    options: [
      {
        userId: 42,
        name: 'Aarav Mehta',
        team: 'SPARK_ME',
        activeProjectCount: 2,
      },
      {
        user_id: 'usr-9',
        userName: 'Maya Lin',
        functional_team: 'BUG_ME',
        active_project_count: 0,
      },
    ],
  });

  assert.equal(options.length, 2);
  assert.deepEqual(options[0], {
    userId: 42,
    name: 'Aarav Mehta',
    team: 'SPARK_ME',
    teamLabel: 'Spark Me',
    activeProjectCount: 2,
  });
  assert.equal(formatCaptainOptionLabel(options[0]), 'Aarav Mehta · Spark Me (2 active)');

  assert.deepEqual(options[1], {
    userId: 'usr-9',
    name: 'Maya Lin',
    team: 'BUG_ME',
    teamLabel: 'Bug Me',
    activeProjectCount: 0,
  });
  assert.equal(formatCaptainOptionLabel(options[1]), 'Maya Lin · Bug Me (0 active)');
});

test('formats Create Project stage option labels as "order. name (SLA · owner team)"', () => {
  const teamStage: AdminWorkflowStage = {
    id: 101,
    name: 'Initiation',
    description: 'Scope & feasibility',
    slaWorkingDays: 7,
    defaultOwnerTeam: 'SPARK_ME',
    defaultOwnerLabel: 'Spark Me',
    gate: 'CAPTAIN',
    gateLabel: 'Captain',
    order: 0,
    substageTemplates: [],
    projectCount: 1,
  };

  const captainStage: AdminWorkflowStage = {
    id: 202,
    name: 'Closure',
    description: 'Sign-off',
    slaWorkingDays: 3,
    defaultOwnerTeam: null,
    defaultOwnerLabel: 'Captain',
    gate: 'ADMIN',
    gateLabel: 'Admin',
    order: 7,
    substageTemplates: [],
    projectCount: 0,
  };

  assert.equal(formatCreateStageOptionLabel(teamStage, 0), '1. Initiation (7d SLA · Spark Me)');
  assert.equal(formatCreateStageOptionLabel(captainStage, 7), '8. Closure (3d SLA · Captain)');
});

test('validates Create Project inputs (trimmed required name <= 255, description <= 5000, stageId)', () => {
  assert.ok(
    validateCreateAdminProjectInput({
      name: '   ',
      description: 'Valid description',
      stageId: 1,
    }),
  );

  assert.ok(
    validateCreateAdminProjectInput({
      name: 'x'.repeat(PROJECT_NAME_MAX_LENGTH + 1),
      description: 'Valid description',
      stageId: 1,
    }),
  );

  assert.ok(
    validateCreateAdminProjectInput({
      name: 'Valid Name',
      description: '   ',
      stageId: 1,
    }),
  );

  assert.ok(
    validateCreateAdminProjectInput({
      name: 'Valid Name',
      description: 'y'.repeat(PROJECT_DESCRIPTION_MAX_LENGTH + 1),
      stageId: 1,
    }),
  );

  assert.ok(
    validateCreateAdminProjectInput({
      name: 'Valid Name',
      description: 'Valid description',
      stageId: '',
    }),
  );

  assert.equal(
    validateCreateAdminProjectInput({
      name: '  ' + 'a'.repeat(PROJECT_NAME_MAX_LENGTH) + '  ',
      description: '  ' + 'b'.repeat(PROJECT_DESCRIPTION_MAX_LENGTH) + '  ',
      stageId: 15,
    }),
    null,
  );
});

test('buildCreateAdminProjectPayload sends only allowed fields and omits captainUserId when unassigned', () => {
  const withCaptain = buildCreateAdminProjectPayload({
    name: '  AI Gateway  ',
    description: '  Central LLM routing proxy  ',
    stageId: 14,
    captainUserId: 99,
  });

  assert.deepEqual(withCaptain, {
    name: 'AI Gateway',
    description: 'Central LLM routing proxy',
    stageId: 14,
    captainUserId: 99,
  });
  assert.deepEqual(Object.keys(withCaptain).sort(), [
    'captainUserId',
    'description',
    'name',
    'stageId',
  ]);

  const assignLaterNull = buildCreateAdminProjectPayload({
    name: 'Knowledge Search',
    description: 'Internal semantic search',
    stageId: 15,
    captainUserId: null,
  });
  assert.deepEqual(assignLaterNull, {
    name: 'Knowledge Search',
    description: 'Internal semantic search',
    stageId: 15,
  });
  assert.equal('captainUserId' in assignLaterNull, false);

  const assignLaterEmpty = buildCreateAdminProjectPayload({
    name: 'Knowledge Search',
    description: 'Internal semantic search',
    stageId: 'stg-2',
    captainUserId: '  ',
  });
  assert.equal('captainUserId' in assignLaterEmpty, false);
});

test('maps API errors for PROJECT_NAME_TAKEN, validation details, STAGE_NOT_FOUND, USER_NOT_ELIGIBLE, and route 404', () => {
  const nameTaken = toAdminProjectsApiError(
    new ApiClientError(409, 'PROJECT_NAME_TAKEN', 'Project name already exists.', {
      data: { error: { code: 'PROJECT_NAME_TAKEN', message: 'Project name already exists.' } },
    }),
    ADMIN_PROJECTS_ENDPOINT,
  );
  assert.equal(nameTaken.code, 'PROJECT_NAME_TAKEN');
  assert.equal(nameTaken.shouldReloadOptions, false);
  assert.equal(nameTaken.isRouteNotFound, false);
  assert.match(nameTaken.message, /already exists/i);

  const validation = toAdminProjectsApiError(
    new ApiClientError(400, 'VALIDATION_ERROR', 'Invalid request payload', {
      details: [{ field: 'name', message: 'must not exceed 255 characters' }],
      data: { error: { code: 'VALIDATION_ERROR', message: 'Invalid request payload' } },
    }),
    ADMIN_PROJECTS_ENDPOINT,
  );
  assert.equal(validation.code, 'VALIDATION_ERROR');
  assert.equal(validation.shouldReloadOptions, false);
  assert.match(validation.message, /name: must not exceed 255 characters/);

  const stageNotFound = toAdminProjectsApiError(
    new ApiClientError(404, 'STAGE_NOT_FOUND', 'Stage was not found', {
      data: { error: { code: 'STAGE_NOT_FOUND', message: 'Stage was not found' } },
    }),
    ADMIN_PROJECTS_ENDPOINT,
  );
  assert.equal(stageNotFound.code, 'STAGE_NOT_FOUND');
  assert.equal(stageNotFound.shouldReloadOptions, true);
  assert.equal(stageNotFound.isRouteNotFound, false);

  const userNotEligible = toAdminProjectsApiError(
    new ApiClientError(400, 'USER_NOT_ELIGIBLE', 'User is not eligible to be Captain', {
      data: { error: { code: 'USER_NOT_ELIGIBLE', message: 'User is not eligible to be Captain' } },
    }),
    ADMIN_PROJECTS_ENDPOINT,
  );
  assert.equal(userNotEligible.code, 'USER_NOT_ELIGIBLE');
  assert.equal(userNotEligible.shouldReloadOptions, true);
  assert.equal(userNotEligible.isRouteNotFound, false);

  const route404 = toAdminProjectsApiError(
    new ApiClientError(404, 'API_ERROR', 'Not found', { data: null }),
    ADMIN_CAPTAIN_OPTIONS_ENDPOINT,
  );
  assert.equal(route404.isRouteNotFound, true);
  assert.equal(route404.shouldReloadOptions, false);
  assert.match(route404.message, /\/api\/auth\/admin\/project-captain-options/);
});

test('normalizes GET /api/auth/admin/projects response into Project list items', () => {
  const knownStages: AdminWorkflowStage[] = [
    {
      id: 10,
      name: 'Planning',
      description: 'Plan milestones',
      slaWorkingDays: 6,
      defaultOwnerTeam: 'SPARK_ME',
      defaultOwnerLabel: 'Spark Me',
      gate: 'CAPTAIN',
      gateLabel: 'Captain',
      order: 0,
      substageTemplates: [],
      projectCount: 1,
    },
  ];

  const projects = normalizeAdminProjectsResponse(
    {
      projects: [
        {
          id: 501,
          name: 'Copilot Onboarding',
          description: 'Employee onboarding workflow',
          stageId: 10,
          status: 'ACTIVE',
          createdAt: '2026-12-30T10:15:00.000Z',
          captainUserId: 42,
          captainName: 'Aarav Mehta',
          captainTeam: 'SPARK_ME',
        },
        {
          id: 502,
          name: 'Unassigned Intake',
          description: 'Pending captain assignment',
          currentStage: 'Initiation',
          status: 'ON_HOLD',
          createdAt: '2026-12-29T08:00:00.000Z',
          captainUserId: null,
        },
      ],
    },
    knownStages,
  );

  assert.equal(projects.length, 2);
  assert.equal(projects[0].id, '501');
  assert.equal(projects[0].currentStage, 'Planning');
  assert.equal(projects[0].status, 'Active');
  assert.equal(projects[0].members.length, 1);
  assert.equal(projects[0].members[0].isCaptain, true);
  assert.equal(projects[0].members[0].name, 'Aarav Mehta');
  assert.equal(projects[0].members[0].functionalTeam, 'Spark Me');

  assert.equal(projects[1].id, '502');
  assert.equal(projects[1].currentStage, 'Initiation');
  assert.equal(projects[1].status, 'On Hold');
  assert.equal(projects[1].members.length, 0);
});

test('fetchProjectCaptainOptions, createAdminProject, and fetchAdminProjects call the exact endpoints and payloads', async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; method: string; body?: Record<string, unknown> }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body =
      typeof init?.body === 'string'
        ? (JSON.parse(init.body) as Record<string, unknown>)
        : undefined;
    requests.push({ url, method, body });

    if (url.endsWith(ADMIN_CAPTAIN_OPTIONS_ENDPOINT) && method === 'GET') {
      return new Response(
        JSON.stringify({
          options: [{ userId: 7, name: 'Riya Kapoor', team: 'PING_ME', activeProjectCount: 1 }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.endsWith(ADMIN_PROJECTS_ENDPOINT) && method === 'POST') {
      return new Response(
        JSON.stringify({ project: { id: 88, name: body?.name } }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.endsWith(ADMIN_PROJECTS_ENDPOINT) && method === 'GET') {
      return new Response(
        JSON.stringify({
          projects: [
            {
              id: 88,
              name: 'New AI Project',
              description: 'Real API project',
              stageName: 'Initiation',
              status: 'ACTIVE',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response(JSON.stringify({ message: 'Not Found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const captains = await fetchProjectCaptainOptions();
    assert.equal(captains.length, 1);
    assert.equal(captains[0].userId, 7);

    await createAdminProject({
      name: '  New AI Project  ',
      description: '  Real API project  ',
      stageId: 10,
      captainUserId: null,
    });

    const projects = await fetchAdminProjects();
    assert.equal(projects.length, 1);
    assert.equal(projects[0].name, 'New AI Project');

    assert.equal(requests.length, 3);
    assert.match(requests[0].url, /\/api\/auth\/admin\/project-captain-options$/);
    assert.equal(requests[0].method, 'GET');

    assert.match(requests[1].url, /\/api\/auth\/admin\/projects$/);
    assert.equal(requests[1].method, 'POST');
    assert.deepEqual(requests[1].body, {
      name: 'New AI Project',
      description: 'Real API project',
      stageId: 10,
    });
    assert.equal('captainUserId' in (requests[1].body ?? {}), false);

    assert.match(requests[2].url, /\/api\/auth\/admin\/projects$/);
    assert.equal(requests[2].method, 'GET');

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ message: 'Cannot POST' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await assert.rejects(
      () => fetchProjectCaptainOptions(),
      (err: unknown) =>
        err instanceof AdminProjectsApiError &&
        err.status === 404 &&
        err.isRouteNotFound === true,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('buildProjectsByStagePath encodes stage codes and rejects empty values', () => {
  assert.equal(
    buildProjectsByStagePath('PLANNING'),
    `${PROJECTS_BY_STAGE_ENDPOINT}/PLANNING`,
  );
  assert.equal(
    buildProjectsByStagePath('  Legal Review/v2  '),
    `${PROJECTS_BY_STAGE_ENDPOINT}/Legal%20Review%2Fv2`,
  );
  assert.throws(() => buildProjectsByStagePath('   '), /Stage code is required/);
});

test('normalizeProjectsByStageResponse preserves returned fields and null captain_name', () => {
  const result = normalizeProjectsByStageResponse({
    projects: [
      {
        id: 12,
        project_name: 'Support Copilot',
        description: 'Answers Tier-1 support tickets.',
        current_stage_id: 3,
        stage_code: 'DESIGN',
        stage_name: 'Design',
        created_by: 4,
        created_at: '2026-12-20T09:30:00.000Z',
        member_count: 5,
        captain_name: 'Aarav Mehta',
        captain_email: 'aarav.mehta@example.com',
      },
      {
        id: 13,
        project_name: 'Policy Digest',
        description: 'Summarizes weekly compliance memos.',
        current_stage_id: 3,
        stage_code: 'DESIGN',
        stage_name: 'Design',
        created_by: 4,
        created_at: '2026-12-21T11:00:00.000Z',
        member_count: 0,
        captain_name: null,
        captain_email: null,
      },
    ],
  });

  assert.equal(result.length, 2);
  assert.deepEqual(result[0], {
    id: '12',
    projectName: 'Support Copilot',
    description: 'Answers Tier-1 support tickets.',
    currentStageId: 3,
    stageCode: 'DESIGN',
    stageName: 'Design',
    createdBy: 4,
    createdAt: '2026-12-20T09:30:00.000Z',
    memberCount: 5,
    captainName: 'Aarav Mehta',
    captainEmail: 'aarav.mehta@example.com',
  });
  assert.equal(result[1].captainName, null);
  assert.equal(result[1].captainEmail, null);
  assert.equal(result[1].memberCount, 0);
});

test('fetchProjectsByStage calls GET /api/auth/get-projects-by-stage/{stageCode}', async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    requestedUrls.push(String(input));
    return new Response(
      JSON.stringify({
        projects: [
          {
            id: 77,
            project_name: 'Contract Reviewer',
            description: 'Flags risky clauses.',
            current_stage_id: 9,
            stage_code: 'LEGAL_REVIEW',
            stage_name: 'Legal Review',
            created_by: 1,
            created_at: '2026-12-25T10:00:00.000Z',
            member_count: 3,
            captain_name: null,
            captain_email: null,
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const items = await fetchProjectsByStage('LEGAL_REVIEW');
    assert.equal(requestedUrls.length, 1);
    assert.match(requestedUrls[0], /\/api\/auth\/get-projects-by-stage\/LEGAL_REVIEW$/);
    assert.equal(items.length, 1);
    assert.equal(items[0].projectName, 'Contract Reviewer');
    assert.equal(items[0].captainName, null);
    assert.equal(items[0].captainEmail, null);
    assert.equal(items[0].memberCount, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchAdminProjects fetches all pages for page-based and cursor-based pagination', async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    requestedUrls.push(url);

    if (url.endsWith('/api/auth/admin/projects')) {
      return new Response(
        JSON.stringify({
          projects: [
            { id: 1, name: 'Project One', description: 'First', stageName: 'Initiation' },
          ],
          pagination: { page: 1, totalPages: 2, limit: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.includes('page=2')) {
      return new Response(
        JSON.stringify({
          projects: [
            { id: 1, name: 'Project One', description: 'Duplicate', stageName: 'Initiation' },
            { id: 2, name: 'Project Two', description: 'Second', stageName: 'Planning' },
          ],
          pagination: { page: 2, totalPages: 2, limit: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response(JSON.stringify({ projects: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const pageResults = await fetchAdminProjects();
    assert.equal(pageResults.length, 2);
    assert.deepEqual(pageResults.map((p) => p.id), ['1', '2']);
    assert.equal(requestedUrls.length, 2);
    assert.match(requestedUrls[0], /\/api\/auth\/admin\/projects$/);
    assert.match(requestedUrls[1], /\/api\/auth\/admin\/projects\?page=2&limit=1$/);

    const cursorUrls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      cursorUrls.push(url);
      if (!url.includes('cursor=')) {
        return new Response(
          JSON.stringify({
            projects: [{ id: 10, name: 'Cursor One', description: 'A', stageName: 'Design' }],
            nextCursor: 'abc+123',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          projects: [{ id: 11, name: 'Cursor Two', description: 'B', stageName: 'Testing' }],
          nextCursor: null,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    const cursorResults = await fetchAdminProjects();
    assert.equal(cursorResults.length, 2);
    assert.deepEqual(cursorResults.map((p) => p.id), ['10', '11']);
    assert.equal(cursorUrls.length, 2);
    assert.match(cursorUrls[1], /\/api\/auth\/admin\/projects\?cursor=abc%2B123$/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('normalizes full real GET /api/auth/admin/projects payload without inventing captain or stage', () => {
  const knownStages: AdminWorkflowStage[] = [
    {
      id: 3,
      name: 'Design',
      description: 'Architecture and UX',
      slaWorkingDays: 5,
      defaultOwnerTeam: 'PING_ME',
      defaultOwnerLabel: 'Ping Me',
      gate: 'CAPTAIN',
      gateLabel: 'Captain',
      order: 2,
      substageTemplates: [],
      projectCount: 1,
    },
  ];

  const projects = normalizeAdminProjectsResponse(
    {
      projects: [
        {
          id: 901,
          name: 'Prompt Registry',
          description: 'Versioned prompt catalog',
          currentStageId: 3,
          status: 'ON_HOLD',
          version: 4,
          createdAt: '2026-12-01T09:00:00.000Z',
          stageStartedAt: '2026-12-10T09:00:00.000Z',
          slaPausedDays: 2,
          hold: {
            onHoldSince: '2026-12-18',
            reason: 'Waiting for legal sign-off',
            resumeDate: '2026-12-28',
          },
          gate: {
            status: 'APPROVED',
            approvedBy: 'Admin User',
            approvedAt: '2026-12-19',
          },
          likeCount: 7,
          likedByMe: true,
          members: [
            {
              id: 'm1',
              userId: 'u1',
              name: 'Neha Verma',
              email: 'neha@example.com',
              team: 'PING_ME',
              isCaptain: true,
            },
            {
              id: 'm2',
              userId: 'u2',
              name: 'Karan Rao',
              email: 'karan@example.com',
              team: 'TEST_ME',
              isCaptain: false,
            },
          ],
          substagesByStage: {
            '3': [
              {
                id: 'sub-1',
                title: 'Architecture Review',
                ownerTeam: 'Ping Me',
                status: 'Approved',
                updatedAt: '2026-12-15',
                history: [],
              },
            ],
          },
          isArchived: false,
        },
        {
          id: 902,
          name: 'Orphan Stage Project',
          description: 'No captain and unknown stage id',
          currentStageId: 99,
          status: 'ACTIVE',
          version: 1,
          createdAt: '2026-12-20T09:00:00.000Z',
          stageStartedAt: '2026-12-20T09:00:00.000Z',
          slaPausedDays: 0,
          hold: null,
          gate: { status: 'PENDING' },
          likeCount: 0,
          likedByMe: false,
          members: [
            {
              id: 'm3',
              userId: 'u3',
              name: 'Dev Patel',
              email: 'dev@example.com',
              team: 'SPARK_ME',
              isCaptain: false,
            },
          ],
          substagesByStage: {},
          isArchived: true,
        },
      ],
    },
    knownStages,
  );

  assert.equal(projects.length, 2);

  const first = projects[0];
  assert.equal(first.currentStageId, 3);
  assert.equal(first.currentStage, 'Design');
  assert.equal(first.version, 4);
  assert.equal(first.status, 'On Hold');
  assert.equal(first.slaPausedDays, 2);
  assert.equal(first.onHoldSince, '2026-12-18');
  assert.equal(first.onHoldReason, 'Waiting for legal sign-off');
  assert.equal(first.resumeDate, '2026-12-28');
  assert.equal(first.gateStatus, 'Approved');
  assert.equal(first.gateApprovedBy, 'Admin User');
  assert.equal(first.gateApprovedAt, '2026-12-19');
  assert.equal(first.likeCount, 7);
  assert.equal(first.likedByMe, true);
  assert.equal(first.isArchived, false);
  assert.equal(first.members.filter((m) => m.isCaptain).length, 1);
  assert.equal(getCurrentStageSubstages(first).length, 1);

  const stageDefs: StageDefinition[] = [
    {
      apiStageId: 3,
      id: 'Design',
      description: 'Architecture and UX',
      slaWorkingDays: 5,
      defaultOwner: 'Ping Me',
      gate: 'Captain',
      substageTemplates: [],
    },
  ];
  assert.equal(findStageDefinitionForProject(first, stageDefs)?.id, 'Design');
  assert.equal(getProjectSlaMetrics(first, stageDefs, '2026-12-25').health, 'Paused');

  const second = projects[1];
  assert.equal(second.currentStageId, 99);
  assert.equal(second.currentStage, 'Stage 99');
  assert.equal(second.likeCount, 0);
  assert.equal(second.likedByMe, false);
  assert.equal(second.gateStatus, 'Pending');
  assert.equal(second.isArchived, true);
  assert.equal(second.members.some((m) => m.isCaptain), false);
});

