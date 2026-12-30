import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_DASHBOARD_SUMMARY_ENDPOINT,
  fetchAdminDashboardSummary,
  normalizeDashboardSummaryResponse,
} from '../adminDashboardService.ts';

test('normalizes valid wrapped dashboard summary response', () => {
  const result = normalizeDashboardSummaryResponse({
    success: true,
    data: {
      trackedProjects: 12,
      lateAndAtRiskSla: 4,
      slaBreakdown: { late: 2, atRisk: 2 },
      awaitingGateAdmin: 5,
      awaitingBreakdown: {
        pendingStageGates: 2,
        captainWorkAwaitingAdmin: 1,
        submittedIdeas: 2,
      },
    },
  });

  assert.deepEqual(result, {
    trackedProjects: 12,
    lateAndAtRiskSla: 4,
    slaBreakdown: { late: 2, atRisk: 2 },
    awaitingGateAdmin: 5,
    awaitingBreakdown: {
      pendingStageGates: 2,
      captainWorkAwaitingAdmin: 1,
      submittedIdeas: 2,
    },
  });
});

test('preserves real zero counts in dashboard summary response', () => {
  const result = normalizeDashboardSummaryResponse({
    success: true,
    data: {
      trackedProjects: 0,
      lateAndAtRiskSla: 0,
      slaBreakdown: { late: 0, atRisk: 0 },
      awaitingGateAdmin: 0,
      awaitingBreakdown: {
        pendingStageGates: 0,
        captainWorkAwaitingAdmin: 0,
        submittedIdeas: 0,
      },
    },
  });

  assert.equal(result.trackedProjects, 0);
  assert.equal(result.lateAndAtRiskSla, 0);
  assert.deepEqual(result.slaBreakdown, { late: 0, atRisk: 0 });
  assert.equal(result.awaitingGateAdmin, 0);
  assert.deepEqual(result.awaitingBreakdown, {
    pendingStageGates: 0,
    captainWorkAwaitingAdmin: 0,
    submittedIdeas: 0,
  });
});

test('rejects invalid dashboard summary responses and success: false', () => {
  assert.throws(() => normalizeDashboardSummaryResponse(null), /Invalid dashboard summary/);
  assert.throws(() => normalizeDashboardSummaryResponse([]), /Invalid dashboard summary/);
  assert.throws(
    () =>
      normalizeDashboardSummaryResponse({
        success: false,
        data: {},
      }),
    /unsuccessful/i,
  );
  assert.throws(
    () =>
      normalizeDashboardSummaryResponse({
        success: true,
        data: {
          trackedProjects: 1,
          lateAndAtRiskSla: 0,
          awaitingGateAdmin: 0,
          awaitingBreakdown: {
            pendingStageGates: 0,
            captainWorkAwaitingAdmin: 0,
            submittedIdeas: 0,
          },
        },
      }),
    /slaBreakdown/,
  );
  assert.throws(
    () =>
      normalizeDashboardSummaryResponse({
        success: true,
        data: {
          trackedProjects: 1,
          lateAndAtRiskSla: 0,
          slaBreakdown: { late: 0, atRisk: 0 },
          awaitingGateAdmin: 0,
        },
      }),
    /awaitingBreakdown/,
  );
  assert.throws(
    () =>
      normalizeDashboardSummaryResponse({
        success: true,
        data: {
          trackedProjects: -1,
          lateAndAtRiskSla: 0,
          slaBreakdown: { late: 0, atRisk: 0 },
          awaitingGateAdmin: 0,
          awaitingBreakdown: {
            pendingStageGates: 0,
            captainWorkAwaitingAdmin: 0,
            submittedIdeas: 0,
          },
        },
      }),
    /trackedProjects/,
  );
  assert.throws(
    () =>
      normalizeDashboardSummaryResponse({
        success: true,
        data: {
          trackedProjects: '3',
          lateAndAtRiskSla: 0,
          slaBreakdown: { late: 0, atRisk: 0 },
          awaitingGateAdmin: 0,
          awaitingBreakdown: {
            pendingStageGates: 0,
            captainWorkAwaitingAdmin: 0,
            submittedIdeas: 0,
          },
        },
      }),
    /trackedProjects/,
  );
});

test('fetchAdminDashboardSummary calls GET /api/auth/admin/dashboard/summary and propagates errors', async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; method: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ url: String(input), method: init?.method ?? 'GET' });
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          trackedProjects: 6,
          lateAndAtRiskSla: 2,
          slaBreakdown: { late: 1, atRisk: 1 },
          awaitingGateAdmin: 3,
          awaitingBreakdown: {
            pendingStageGates: 1,
            captainWorkAwaitingAdmin: 1,
            submittedIdeas: 1,
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const summary = await fetchAdminDashboardSummary();
    assert.equal(requests.length, 1);
    assert.match(requests[0].url, /\/api\/auth\/admin\/dashboard\/summary$/);
    assert.equal(requests[0].method, 'GET');
    assert.equal(ADMIN_DASHBOARD_SUMMARY_ENDPOINT, '/api/auth/admin/dashboard/summary');
    assert.equal(summary.trackedProjects, 6);
    assert.equal(summary.slaBreakdown.late, 1);
    assert.equal(summary.awaitingBreakdown.submittedIdeas, 1);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ message: 'Service unavailable' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await assert.rejects(() => fetchAdminDashboardSummary(), /Service unavailable/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
