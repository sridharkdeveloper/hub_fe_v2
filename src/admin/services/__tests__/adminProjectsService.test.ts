import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiClientError } from '../../../user/api/apiClient.tsx';
import {
  ADMIN_CAPTAIN_OPTIONS_ENDPOINT,
  ADMIN_PROJECTS_ENDPOINT,
  AdminProjectsApiError,
  buildCreateAdminProjectPayload,
  createAdminProject,
  fetchAdminProjects,
  fetchProjectCaptainOptions,
  formatCaptainOptionLabel,
  formatCreateStageOptionLabel,
  normalizeAdminProjectsResponse,
  normalizeCaptainOptionsResponse,
  PROJECT_DESCRIPTION_MAX_LENGTH,
  PROJECT_NAME_MAX_LENGTH,
  toAdminProjectsApiError,
  validateCreateAdminProjectInput,
} from '../adminProjectsService.ts';
import type { AdminWorkflowStage } from '../adminStagesService.ts';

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
