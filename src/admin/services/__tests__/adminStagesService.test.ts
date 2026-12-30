import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiClientError } from '../../../user/api/apiClient.tsx';
import {
  ADMIN_STAGES_ENDPOINT,
  AdminStagesApiError,
  buildCreateAdminStagePayload,
  buildSaveAdminStagesPayload,
  createAdminStage,
  fetchAdminStages,
  normalizeAdminStagesResponse,
  parseSubstageTemplatesInput,
  saveAdminStages,
  toAdminStagesApiError,
  validateSlaWorkingDays,
} from '../adminStagesService.ts';

test('normalizes and sorts GET /api/auth/admin/stages by order', () => {
  const payload = {
    stages: [
      {
        id: 'stg-3',
        name: 'Closure',
        description: 'Wrap up and sign off',
        slaWorkingDays: 3,
        defaultOwnerTeam: null,
        gate: 'ADMIN',
        order: 2,
        substageTemplates: ['Retrospective', 'Sign-off'],
        projectCount: 1,
      },
      {
        id: 'stg-1',
        name: 'Initiation',
        description: 'Define scope and feasibility',
        slaWorkingDays: 7,
        defaultOwnerTeam: 'SPARK_ME',
        gate: 'CAPTAIN',
        order: 0,
        substageTemplates: ['Proposal', 'Approval'],
        projectCount: 2,
      },
      {
        id: 'stg-2',
        name: 'Testing',
        description: 'QA validation',
        slaWorkingDays: 5,
        defaultOwnerTeam: 'TEST_ME',
        gate: 'CAPTAIN',
        order: 1,
        substageTemplates: ['Test Plan', 'UAT'],
        projectCount: 0,
      },
    ],
  };

  const result = normalizeAdminStagesResponse(payload);
  assert.equal(result.length, 3);
  assert.deepEqual(
    result.map((s) => s.name),
    ['Initiation', 'Testing', 'Closure'],
  );

  assert.equal(result[0].defaultOwnerTeam, 'SPARK_ME');
  assert.equal(result[0].defaultOwnerLabel, 'Spark Me');
  assert.equal(result[0].gate, 'CAPTAIN');
  assert.equal(result[0].gateLabel, 'Captain');

  assert.equal(result[1].defaultOwnerTeam, 'TEST_ME');
  assert.equal(result[1].defaultOwnerLabel, 'Test Me');

  assert.equal(result[2].defaultOwnerTeam, null);
  assert.equal(result[2].defaultOwnerLabel, 'Captain');
  assert.equal(result[2].gate, 'ADMIN');
  assert.equal(result[2].gateLabel, 'Admin');
  assert.equal(result[2].projectCount, 1);
});

test('splits comma-separated substages, trims, and drops blanks', () => {
  assert.deepEqual(
    parseSubstageTemplatesInput(' Threat Model , , Pen Test,  , Sign-off  '),
    ['Threat Model', 'Pen Test', 'Sign-off'],
  );
  assert.deepEqual(parseSubstageTemplatesInput(' ,   , '), []);
});

test('buildCreateAdminStagePayload maps enums and zero-based position accurately', () => {
  const captainPayload = buildCreateAdminStagePayload({
    name: '  Security Audit  ',
    description: '  Verify security controls  ',
    slaWorkingDays: 14,
    defaultOwner: 'Captain',
    gate: 'Admin',
    position: 0,
    substageTemplates: parseSubstageTemplatesInput(' Threat Model , , Sign-off '),
  });

  assert.deepEqual(captainPayload, {
    name: 'Security Audit',
    description: 'Verify security controls',
    slaWorkingDays: 14,
    defaultOwnerTeam: null,
    gate: 'ADMIN',
    position: 0,
    substageTemplates: ['Threat Model', 'Sign-off'],
  });

  const teamPayload = buildCreateAdminStagePayload({
    name: 'QA',
    description: 'Regression suite',
    slaWorkingDays: 5,
    defaultOwner: 'Bug Me',
    gate: 'Captain',
    position: 8,
    substageTemplates: [],
  });

  assert.equal(teamPayload.defaultOwnerTeam, 'BUG_ME');
  assert.equal(teamPayload.gate, 'CAPTAIN');
  assert.equal(teamPayload.position, 8);
});

test('buildSaveAdminStagesPayload omits order and substageTemplates and preserves array order', () => {
  const body = buildSaveAdminStagesPayload([
    {
      id: 2,
      name: '  Planning  ',
      description: '  Milestones and budget ',
      slaWorkingDays: 6,
      defaultOwner: 'Spark Me',
      gate: 'Captain',
    },
    {
      id: 1,
      name: 'Initiation',
      description: 'Feasibility',
      slaWorkingDays: 7,
      defaultOwner: 'Captain',
      gate: 'Admin',
    },
  ]);

  assert.equal(body.stages.length, 2);
  assert.deepEqual(body.stages[0], {
    id: 2,
    name: 'Planning',
    description: 'Milestones and budget',
    slaWorkingDays: 6,
    defaultOwnerTeam: 'SPARK_ME',
    gate: 'CAPTAIN',
  });
  assert.deepEqual(body.stages[1], {
    id: 1,
    name: 'Initiation',
    description: 'Feasibility',
    slaWorkingDays: 7,
    defaultOwnerTeam: null,
    gate: 'ADMIN',
  });

  for (const item of body.stages) {
    assert.equal('order' in item, false);
    assert.equal('substageTemplates' in item, false);
  }
});

test('validateSlaWorkingDays enforces integer range 1-90', () => {
  assert.equal(validateSlaWorkingDays(1), null);
  assert.equal(validateSlaWorkingDays(90), null);
  assert.ok(validateSlaWorkingDays(0));
  assert.ok(validateSlaWorkingDays(91));
  assert.ok(validateSlaWorkingDays(5.5));
  assert.ok(validateSlaWorkingDays(Number.NaN));
});

test('maps API errors for STAGE_NAME_TAKEN, validation details, STAGE_IN_USE, STAGE_NOT_FOUND, and route 404', () => {
  const nameTaken = toAdminStagesApiError(
    new ApiClientError(409, 'STAGE_NAME_TAKEN', 'Stage name "Design" is already in use.', {
      data: { error: { code: 'STAGE_NAME_TAKEN', message: 'Stage name "Design" is already in use.' } },
    }),
  );
  assert.equal(nameTaken.code, 'STAGE_NAME_TAKEN');
  assert.equal(nameTaken.shouldReloadStages, false);
  assert.equal(nameTaken.isRouteNotFound, false);
  assert.match(nameTaken.message, /Design/);

  const validation = toAdminStagesApiError(
    new ApiClientError(400, 'VALIDATION_ERROR', 'Validation failed', {
      details: [{ field: 'slaWorkingDays', message: 'must be <= 90' }],
      data: { error: { code: 'VALIDATION_ERROR', message: 'Validation failed' } },
    }),
  );
  assert.equal(validation.code, 'VALIDATION_ERROR');
  assert.match(validation.message, /slaWorkingDays: must be <= 90/);

  const inUse = toAdminStagesApiError(
    new ApiClientError(409, 'STAGE_IN_USE', 'Stage has active projects', {
      data: { error: { code: 'STAGE_IN_USE', message: 'Stage has active projects' } },
    }),
  );
  assert.equal(inUse.shouldReloadStages, true);
  assert.equal(inUse.isRouteNotFound, false);

  const stageMissing = toAdminStagesApiError(
    new ApiClientError(404, 'STAGE_NOT_FOUND', 'Stage was not found', {
      data: { error: { code: 'STAGE_NOT_FOUND', message: 'Stage was not found' } },
    }),
  );
  assert.equal(stageMissing.shouldReloadStages, true);
  assert.equal(stageMissing.isRouteNotFound, false);

  const routeMissing = toAdminStagesApiError(
    new ApiClientError(404, 'API_ERROR', 'The requested resource could not be found.', {
      data: null,
    }),
  );
  assert.equal(routeMissing.isRouteNotFound, true);
  assert.equal(routeMissing.shouldReloadStages, false);
  assert.match(routeMissing.message, /404/);
});

test('fetchAdminStages, createAdminStage, and saveAdminStages call /api/auth/admin/stages cleanly', async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; method: string; body?: unknown }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    requests.push({ url, method, body });

    if (method === 'GET') {
      return new Response(
        JSON.stringify({
          stages: [
            {
              id: 10,
              name: 'Initiation',
              description: 'Kickoff',
              slaWorkingDays: 5,
              defaultOwnerTeam: 'PING_ME',
              gate: 'CAPTAIN',
              order: 0,
              substageTemplates: ['Draft'],
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const loaded = await fetchAdminStages();
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].defaultOwnerLabel, 'Ping Me');

    await createAdminStage({
      name: 'Review',
      description: 'Peer check',
      slaWorkingDays: 4,
      defaultOwner: 'Mute Me',
      gate: 'Admin',
      position: 1,
      substageTemplates: ['Checklist'],
    });

    await saveAdminStages([
      {
        id: 10,
        name: 'Initiation',
        description: 'Kickoff updated',
        slaWorkingDays: 6,
        defaultOwner: 'Test Me',
        gate: 'Captain',
      },
    ]);

    assert.equal(requests.length, 3);
    assert.ok(requests[0].url.endsWith(ADMIN_STAGES_ENDPOINT));
    assert.equal(requests[0].method, 'GET');

    assert.ok(requests[1].url.endsWith(ADMIN_STAGES_ENDPOINT));
    assert.equal(requests[1].method, 'POST');
    assert.deepEqual(requests[1].body, {
      name: 'Review',
      description: 'Peer check',
      slaWorkingDays: 4,
      defaultOwnerTeam: 'MUTE_ME',
      gate: 'ADMIN',
      position: 1,
      substageTemplates: ['Checklist'],
    });

    assert.ok(requests[2].url.endsWith(ADMIN_STAGES_ENDPOINT));
    assert.equal(requests[2].method, 'PUT');
    assert.deepEqual(requests[2].body, {
      stages: [
        {
          id: 10,
          name: 'Initiation',
          description: 'Kickoff updated',
          slaWorkingDays: 6,
          defaultOwnerTeam: 'TEST_ME',
          gate: 'CAPTAIN',
        },
      ],
    });

    // Verify 404 route error propagation
    globalThis.fetch = (async () =>
      new Response('Cannot GET /api/auth/admin/stages', {
        status: 404,
      })) as typeof fetch;

    await assert.rejects(
      () => fetchAdminStages(),
      (err: unknown) =>
        err instanceof AdminStagesApiError && err.isRouteNotFound && err.status === 404,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
