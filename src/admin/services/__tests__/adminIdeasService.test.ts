import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_ALL_IDEAS_ENDPOINT,
  fetchAdminIdeas,
  getIdeaStageCounts,
  mapStageToIdeaStatus,
  normalizeAdminIdeasResponse,
} from '../adminIdeasService.ts';

test('mapStageToIdeaStatus maps backend stage strings to Idea Approvals tabs', () => {
  assert.equal(mapStageToIdeaStatus('PENDING_APPROVAL'), 'Submitted');
  assert.equal(mapStageToIdeaStatus('SUBMITTED'), 'Submitted');
  assert.equal(mapStageToIdeaStatus('CHANGES_REQUESTED'), 'Changes Requested');
  assert.equal(mapStageToIdeaStatus('REJECTED'), 'Rejected');
  assert.equal(mapStageToIdeaStatus('APPROVED_BY_ADMIN'), 'Approved');
  assert.equal(mapStageToIdeaStatus('APPROVED'), 'Approved');
  assert.equal(mapStageToIdeaStatus('ON_PROGRESS'), 'Approved');
  assert.equal(mapStageToIdeaStatus('LAUNCHED'), 'Approved');
});

test('normalizes GET /api/auth/all-ideas payload and derives tab counts strictly from stage', () => {
  const { ideas, nextCursor } = normalizeAdminIdeasResponse({
    data: [
      {
        id: 65,
        title: 'AI-Powered Smart Energy Management for Office Buildings',
        excerpt: 'Office buildings consume significant amounts of electricity.',
        stage: 'PENDING_APPROVAL',
        createdAt: '2026-12-30T10:40:30.978Z',
        author: { id: 8, name: 'sridhark' },
        likeCount: 0,
        likedByMe: false,
        commentCount: 0,
        fileCount: 0,
        collaborationOpen: false,
        collaboratorCount: 0,
        collaborators: [],
        isCollaborator: false,
        isMine: true,
      },
      {
        id: 64,
        title: 'AI-Powered Predictive Maintenance for IT Assets',
        excerpt: 'Employees frequently experience disruptions.',
        stage: 'APPROVED_BY_ADMIN',
        createdAt: '2026-12-30T09:52:27.116Z',
        author: { id: 2, name: 'dinesh' },
        likeCount: 1,
        likedByMe: true,
        commentCount: 1,
        fileCount: 0,
        collaborationOpen: true,
        collaboratorCount: 1,
        collaborators: [{ id: 8, name: 'sridhark' }],
        isCollaborator: true,
        isMine: false,
      },
      {
        id: 63,
        title: 'Smart Meeting Room Booking System',
        excerpt: 'Employees often struggle to find available meeting rooms.',
        stage: 'PENDING_APPROVAL',
        createdAt: '2026-12-30T09:49:04.951Z',
        author: { id: 2, name: 'dinesh' },
        likeCount: 1,
        likedByMe: false,
        commentCount: 0,
        fileCount: 0,
        collaborationOpen: false,
        collaboratorCount: 0,
        collaborators: [],
        isCollaborator: false,
        isMine: false,
      },
      {
        id: 58,
        title: 'AI-Powered Employee Skill Development Platform',
        excerpt: 'Tailored training programmes.',
        stage: 'PENDING_APPROVAL',
        createdAt: '2026-12-23T07:37:49.265Z',
        author: { id: 1, name: 'sridhar' },
        likeCount: 2,
        likedByMe: false,
        commentCount: 4,
        fileCount: 1,
        collaborationOpen: false,
        collaboratorCount: 0,
        collaborators: [],
        isCollaborator: false,
        isMine: false,
      },
      {
        id: 55,
        title: 'AI-Powered Internal Knowledge Gap Detector',
        excerpt: 'Searching for information across company documents.',
        stage: 'APPROVED_BY_ADMIN',
        createdAt: '2026-12-22T11:04:52.653Z',
        author: { id: 2, name: 'dinesh' },
        likeCount: 2,
        likedByMe: false,
        commentCount: 2,
        fileCount: 0,
        collaborationOpen: true,
        collaboratorCount: 1,
        collaborators: [{ id: 1, name: 'sridhar' }],
        isCollaborator: false,
        isMine: false,
      },
      {
        id: 54,
        title: 'AI-Powered Meeting Minutes and Action Track',
        excerpt: 'Manually preparing meeting minutes.',
        stage: 'APPROVED_BY_ADMIN',
        createdAt: '2026-12-22T07:39:27.612Z',
        author: { id: 1, name: 'sridhar' },
        likeCount: 2,
        likedByMe: false,
        commentCount: 3,
        fileCount: 2,
        collaborationOpen: true,
        collaboratorCount: 0,
        collaborators: [],
        isCollaborator: false,
        isMine: false,
      },
    ],
    nextCursor: null,
    // Deliberately mismatched server counts to verify we derive tab counts from `stage` itself
    counts: {
      APPROVED_BY_ADMIN: 99,
      PENDING_APPROVAL: 99,
      MINE: 1,
    },
  });

  assert.equal(nextCursor, null);
  assert.equal(ideas.length, 6);

  assert.equal(ideas[0].id, '65');
  assert.equal(ideas[0].status, 'Submitted');
  assert.equal(ideas[0].rawStage, 'PENDING_APPROVAL');
  assert.equal(ideas[0].proposerName, 'sridhark');
  assert.equal(ideas[0].proposerEmail, '');
  assert.equal(ideas[0].authorTeam, undefined);
  assert.equal(ideas[0].domain, '');
  assert.equal(ideas[0].createdAt, '2026-12-30');
  assert.equal(ideas[0].isMine, true);
  assert.equal(ideas[0].likeCount, 0);
  assert.equal(ideas[0].likedByMe, false);

  assert.equal(ideas[1].id, '64');
  assert.equal(ideas[1].status, 'Approved');
  assert.equal(ideas[1].rawStage, 'APPROVED_BY_ADMIN');
  assert.equal(ideas[1].likeCount, 1);
  assert.equal(ideas[1].likedByMe, true);
  assert.equal(ideas[1].commentCount, 1);
  assert.equal(ideas[1].collaborationOpen, true);
  assert.equal(ideas[1].collaboratorCount, 1);
  assert.deepEqual(ideas[1].collaborators, [{ id: 8, name: 'sridhark' }]);
  assert.equal(ideas[1].isCollaborator, true);

  assert.deepEqual(getIdeaStageCounts(ideas), {
    all: 6,
    Submitted: 3,
    'Changes Requested': 0,
    Rejected: 0,
    Approved: 3,
  });
});

test('getIdeaStageCounts counts Changes Requested, Rejected, and excludes archived items', () => {
  const { ideas } = normalizeAdminIdeasResponse({
    data: [
      { id: 1, title: 'A', stage: 'PENDING_APPROVAL' },
      { id: 2, title: 'B', stage: 'CHANGES_REQUESTED' },
      { id: 3, title: 'C', stage: 'REJECTED' },
      { id: 4, title: 'D', stage: 'APPROVED_BY_ADMIN' },
      { id: 5, title: 'E', stage: 'REJECTED', isArchived: true },
    ],
    nextCursor: null,
  });

  assert.deepEqual(getIdeaStageCounts(ideas), {
    all: 4,
    Submitted: 1,
    'Changes Requested': 1,
    Rejected: 1,
    Approved: 1,
  });
});

test('fetchAdminIdeas follows nextCursor pagination, deduplicates IDs, and propagates errors', async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    requestedUrls.push(url);

    if (!url.includes('cursor=')) {
      return new Response(
        JSON.stringify({
          data: [{ id: 10, title: 'First', excerpt: 'One', stage: 'PENDING_APPROVAL' }],
          nextCursor: 'cursor+2',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response(
      JSON.stringify({
        data: [
          { id: 10, title: 'Duplicate', excerpt: 'One', stage: 'PENDING_APPROVAL' },
          { id: 11, title: 'Second', excerpt: 'Two', stage: 'APPROVED_BY_ADMIN' },
        ],
        nextCursor: null,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const ideas = await fetchAdminIdeas();
    assert.equal(ADMIN_ALL_IDEAS_ENDPOINT, '/api/auth/all-ideas');
    assert.equal(requestedUrls.length, 2);
    assert.match(requestedUrls[0], /\/api\/auth\/all-ideas$/);
    assert.match(requestedUrls[1], /\/api\/auth\/all-ideas\?cursor=cursor%2B2$/);
    assert.deepEqual(
      ideas.map((i) => i.id),
      ['10', '11'],
    );

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ message: 'Forbidden' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await assert.rejects(() => fetchAdminIdeas(), /Forbidden/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
