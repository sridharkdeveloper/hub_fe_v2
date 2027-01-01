import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_ALL_IDEAS_ENDPOINT,
  ADMIN_IDEAS_BASE_ENDPOINT,
  ADMIN_IDEA_DETAIL_ENDPOINT,
  IDEAS_HISTORY_BASE_ENDPOINT,
  createIdeaChangeRequest,
  fetchAdminIdeaApprovalDetail,
  fetchAdminIdeaAttachmentBlob,
  fetchAdminIdeaAttachments,
  fetchAdminIdeaComments,
  fetchAdminIdeaDetail,
  fetchAdminIdeas,
  fetchIdeaHistory,
  getIdeaStageCounts,
  mapStageToIdeaStatus,
  normalizeAdminIdeaDetailResponse,
  normalizeAdminIdeasResponse,
  normalizeCreateChangeRequestResponse,
  normalizeIdeaHistoryResponse,
  normalizePostIdeaCommentResponse,
  normalizeToggleIdeaLikeResponse,
  postAdminIdeaComment,
  postChangeRequestMessage,
  resolveAdminIdea,
  toggleAdminIdeaLike,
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

test('normalizes GET /api/auth/admin/ideas payload and derives tab counts strictly from stage', () => {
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
    assert.equal(ADMIN_ALL_IDEAS_ENDPOINT, '/api/auth/admin/ideas');
    assert.equal(requestedUrls.length, 2);
    assert.match(requestedUrls[0], /\/api\/auth\/admin\/ideas$/);
    assert.match(requestedUrls[1], /\/api\/auth\/admin\/ideas\?cursor=cursor%2B2$/);
    assert.deepEqual(
      ideas.map((i) => i.id),
      ['10', '11'],
    );

    const nullFields = normalizeAdminIdeasResponse({
      success: true,
      data: [
        {
          id: 70,
          title: 'Null test',
          excerpt: 'Testing nullable fields',
          stage: 'PENDING_APPROVAL',
          createdAt: '2027-01-01T12:21:03.020Z',
          author: { id: 2, name: 'dinesh', email: 'dinesh@example.com', team: null },
          domain: null,
          likeCount: 1,
          likedByMe: true,
          commentCount: 0,
          fileCount: 1,
          collaborationOpen: false,
          collaboratorCount: 0,
          collaborators: [{ id: 8, name: 'sridhark' }],
          isCollaborator: false,
          isMine: false,
          isArchived: false,
          reviewReason: null,
          reviewedBy: null,
          reviewedAt: null,
          assignedCaptainName: null,
          assignedCaptainEmail: null,
          promotedProjectId: null,
        },
      ],
      nextCursor: null,
    });
    assert.equal(nullFields.ideas[0].authorTeam, undefined);
    assert.equal(nullFields.ideas[0].domain, '');
    assert.equal(nullFields.ideas[0].proposerEmail, 'dinesh@example.com');
    assert.equal(nullFields.ideas[0].reviewReason, undefined);
    assert.equal(nullFields.ideas[0].reviewedBy, undefined);
    assert.equal(nullFields.ideas[0].reviewedAt, undefined);
    assert.equal(nullFields.ideas[0].assignedCaptainName, undefined);
    assert.equal(nullFields.ideas[0].assignedCaptainEmail, undefined);
    assert.equal(nullFields.ideas[0].promotedProjectId, undefined);

    assert.throws(
      () =>
        normalizeAdminIdeasResponse({
          success: false,
          error: { message: 'Unknown query parameter' },
        }),
      /Unknown query parameter/i,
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

test('normalizeAdminIdeaDetailResponse maps full fields, author metadata, attachments, comments, and history', () => {
  const detail = normalizeAdminIdeaDetailResponse({
    data: {
      id: 65,
      description: 'Full description without truncation.',
      problem: 'High energy usage across floors.',
      proposedSolution: 'Install IoT sensors and ML forecasting.',
      benefit: '20% reduction in monthly electricity cost.',
      category: 'Operations',
      tags: ['energy', '  iot ', ''],
      author: {
        name: 'sridhark',
        email: 'sridhark@liminalityglobal.com',
        department: 'Facilities',
        team: 'PING_ME',
      },
      attachments: [
        {
          id: 9,
          fileName: 'audit.pdf',
          mimeType: 'application/pdf',
          size: 4096,
          downloadUrl: 'https://example.com/audit.pdf',
          createdAt: '2026-12-29T12:00:00Z',
        },
      ],
      comments: [
        {
          id: 1,
          author: { name: 'dinesh', email: 'dinesh@liminalityglobal.com' },
          body: 'Great ROI estimate.',
          createdAt: '2026-12-30T08:00:00Z',
        },
        {
          id: 2,
          authorName: 'empty',
          body: '   ',
        },
      ],
      statusHistory: [
        {
          id: 'h1',
          stage: 'PENDING_APPROVAL',
          actorName: 'sridhark',
          createdAt: '2026-12-28T10:00:00Z',
          reason: 'Initial submission',
        },
      ],
      decisionReason: 'Needs sensor budget breakdown.',
      reviewedBy: 'Admin User',
      reviewedAt: '2026-12-30T09:00:00Z',
      likeCount: 5,
      likedByMe: true,
    },
  });

  assert.equal(detail.fullDescription, 'Full description without truncation.');
  assert.equal(detail.problemStatement, 'High energy usage across floors.');
  assert.equal(detail.proposedSolution, 'Install IoT sensors and ML forecasting.');
  assert.equal(detail.expectedBenefits, '20% reduction in monthly electricity cost.');
  assert.equal(detail.domain, 'Operations');
  assert.deepEqual(detail.tags, ['energy', 'iot']);
  assert.equal(detail.proposerEmail, 'sridhark@liminalityglobal.com');
  assert.equal(detail.proposerDepartment, 'Facilities');
  assert.equal(detail.authorTeam, 'Ping Me');
  assert.equal(detail.proposerTeam, 'Ping Me');
  assert.equal(detail.reviewReason, 'Needs sensor budget breakdown.');
  assert.equal(detail.reviewedBy, 'Admin User');
  assert.equal(detail.reviewedAt, '2026-12-30');
  assert.equal(detail.likeCount, 5);
  assert.equal(detail.likedByMe, true);
  assert.deepEqual(detail.attachments, [
    {
      id: '9',
      name: 'audit.pdf',
      type: 'application/pdf',
      sizeBytes: 4096,
      url: 'https://example.com/audit.pdf',
      uploadedAt: '2026-12-29',
    },
  ]);
  assert.deepEqual(detail.comments, [
    {
      id: '1',
      authorName: 'dinesh',
      authorEmail: 'dinesh@liminalityglobal.com',
      body: 'Great ROI estimate.',
      createdAt: '2026-12-30',
    },
  ]);
  assert.deepEqual(detail.statusHistory, [
    {
      id: 'h1',
      status: 'Submitted',
      actorName: 'sridhark',
      timestamp: '2026-12-28',
      note: 'Initial submission',
    },
  ]);

  const fromEmailColumn = normalizeAdminIdeaDetailResponse({
    id: 70,
    email: 'sridhark.developer@example.com',
    author: { name: 'sridhark', email: '' },
  });
  assert.equal(fromEmailColumn.proposerEmail, 'sridhark.developer@example.com');
});

test('fetchAdminIdeaDetail fetches detail and falls back to comments endpoint when comments are absent', async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    requestedUrls.push(url);
    if (url.endsWith('/comments?limit=100')) {
      return new Response(
        JSON.stringify({
          data: [
            {
              id: 101,
              author: { name: 'dinesh' },
              content: 'Follow-up comment',
              createdAt: '2026-12-30T11:00:00Z',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response(
      JSON.stringify({
        data: {
          id: 65,
          description: 'Detailed text',
          problem: 'Problem text',
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    assert.equal(ADMIN_IDEA_DETAIL_ENDPOINT, '/api/auth/idea');
    const detail = await fetchAdminIdeaDetail('65');
    assert.equal(requestedUrls.length, 2);
    assert.match(requestedUrls[0], /\/api\/auth\/idea\/65$/);
    assert.match(requestedUrls[1], /\/api\/auth\/idea\/65\/comments\?limit=100$/);
    assert.equal(detail.fullDescription, 'Detailed text');
    assert.equal(detail.problemStatement, 'Problem text');
    assert.deepEqual(detail.comments, [
      {
        id: '101',
        authorName: 'dinesh',
        authorEmail: undefined,
        body: 'Follow-up comment',
        createdAt: '2026-12-30',
      },
    ]);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ message: 'Idea not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await assert.rejects(() => fetchAdminIdeaDetail('999'), /Idea not found/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchAdminIdeaApprovalDetail calls GET /api/auth/admin/ideas/:ideaId, handles nulls, skips comments fallback, and surfaces 403/404 errors', async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    requestedUrls.push(String(input));
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          id: 70,
          title: 'Energy Tracker',
          description: 'Full description',
          problem: 'High energy usage',
          proposedSolution: 'Install sensors',
          benefit: 'Lower bills',
          stage: 'PENDING_APPROVAL',
          createdAt: '2027-01-01T12:21:03.020Z',
          category: null,
          tags: [],
          email: 'owner@example.com',
          author: { id: 2, name: 'dinesh', email: 'owner@example.com', team: null },
          decisionReason: null,
          reviewedBy: null,
          reviewedAt: null,
          statusHistory: [
            {
              id: 'submitted',
              stage: 'PENDING_APPROVAL',
              actorName: 'dinesh',
              createdAt: '2027-01-01T12:21:03.020Z',
              reason: null,
            },
          ],
          likeCount: 1,
          likedByMe: true,
          commentCount: 0,
          collaborators: [],
          collaboratorCount: 0,
          isCollaborator: false,
          isMine: false,
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const detail = await fetchAdminIdeaApprovalDetail('70');
    assert.equal(requestedUrls.length, 1);
    assert.match(requestedUrls[0], /\/api\/auth\/admin\/ideas\/70$/);
    assert.equal(detail.fullDescription, 'Full description');
    assert.equal(detail.problemStatement, 'High energy usage');
    assert.equal(detail.proposedSolution, 'Install sensors');
    assert.equal(detail.expectedBenefits, 'Lower bills');
    assert.equal(detail.domain, undefined);
    assert.equal(detail.authorTeam, undefined);
    assert.equal(detail.proposerEmail, 'owner@example.com');
    assert.equal(detail.reviewReason, undefined);
    assert.equal(detail.reviewedBy, undefined);
    assert.equal(detail.reviewedAt, undefined);
    assert.equal(detail.comments, undefined);
    assert.equal(detail.attachments, undefined);
    assert.deepEqual(detail.statusHistory, [
      {
        id: 'submitted',
        status: 'Submitted',
        actorName: 'dinesh',
        timestamp: '2027-01-01',
        note: undefined,
      },
    ]);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ success: false, error: { message: 'Admin access required' } }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;
    await assert.rejects(() => fetchAdminIdeaApprovalDetail('70'), /Admin access required/i);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ message: 'Idea 999 not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;
    await assert.rejects(() => fetchAdminIdeaApprovalDetail('999'), /Idea 999 not found/i);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ success: false, message: 'Details unavailable' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;
    await assert.rejects(() => fetchAdminIdeaApprovalDetail('70'), /Details unavailable/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchAdminIdeaAttachments calls GET /api/auth/admin/ideas/:ideaId/attachments and propagates errors', async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedMethod = '';

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedMethod = init?.method ?? 'GET';
    return new Response(
      JSON.stringify({
        success: true,
        data: [
          {
            id: 9,
            name: 'audit.pdf',
            type: 'application/pdf',
            sizeBytes: 4096,
            uploadedAt: '2026-12-29T12:00:00Z',
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const files = await fetchAdminIdeaAttachments('70');
    assert.match(capturedUrl, /\/api\/auth\/admin\/ideas\/70\/attachments$/);
    assert.equal(capturedMethod, 'GET');
    assert.deepEqual(files, [
      {
        id: 9,
        name: 'audit.pdf',
        type: 'application/pdf',
        sizeBytes: 4096,
        uploadedAt: '2026-12-29T12:00:00Z',
      },
    ]);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ success: false, error: { message: 'Access denied' } }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;
    await assert.rejects(() => fetchAdminIdeaAttachments('70'), /Access denied/i);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ success: false, message: 'No attachments available' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;
    await assert.rejects(() => fetchAdminIdeaAttachments('70'), /No attachments available/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchAdminIdeaAttachmentBlob calls GET /api/auth/admin/ideas/:ideaId/attachments/:fileId/download and returns Blob', async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedMethod = '';
  let capturedCredentials: RequestCredentials | undefined;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedMethod = init?.method ?? 'GET';
    capturedCredentials = init?.credentials;
    return new Response(new Uint8Array([1, 2, 3]), {
      status: 200,
      headers: { 'Content-Type': 'application/pdf' },
    });
  }) as typeof fetch;

  try {
    const blob = await fetchAdminIdeaAttachmentBlob('70', 9);
    assert.match(capturedUrl, /\/api\/auth\/admin\/ideas\/70\/attachments\/9\/download$/);
    assert.equal(capturedMethod, 'GET');
    assert.equal(capturedCredentials, 'include');
    assert.equal(blob.size, 3);
    assert.equal(blob.type, 'application/pdf');

    globalThis.fetch = (async () =>
      new Response('Not found', { status: 404 })) as typeof fetch;
    await assert.rejects(() => fetchAdminIdeaAttachmentBlob('70', 99), /Unable to load the file/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('normalizeToggleIdeaLikeResponse handles nested, flat, and missing-count payloads', () => {
  assert.deepEqual(
    normalizeToggleIdeaLikeResponse(
      { data: { ideaId: 65, liked: true, likeCount: 4 } },
      '65',
    ),
    { ideaId: '65', liked: true, likeCount: 4 },
  );

  assert.deepEqual(
    normalizeToggleIdeaLikeResponse({ likedByMe: false, likes_count: 3 }, '64'),
    { ideaId: '64', liked: false, likeCount: 3 },
  );

  assert.deepEqual(
    normalizeToggleIdeaLikeResponse({ data: { liked: true } }, '63'),
    { ideaId: '63', liked: true, likeCount: null },
  );

  assert.throws(
    () => normalizeToggleIdeaLikeResponse({ data: {} }, '63'),
    /missing liked status/i,
  );
});

test('toggleAdminIdeaLike sends POST /api/auth/admin/ideas/:id/like with no body and propagates errors', async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedMethod = '';
  let capturedBody: BodyInit | null | undefined;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedMethod = init?.method ?? 'GET';
    capturedBody = init?.body;
    return new Response(
      JSON.stringify({ success: true, data: { ideaId: 69, liked: true, likeCount: 2 } }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const result = await toggleAdminIdeaLike('69');
    assert.match(capturedUrl, /\/api\/auth\/admin\/ideas\/69\/like$/);
    assert.equal(capturedMethod, 'POST');
    assert.equal(capturedBody, undefined);
    assert.deepEqual(result, { ideaId: '69', liked: true, likeCount: 2 });

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ message: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await assert.rejects(() => toggleAdminIdeaLike('69'), /Unauthorized/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchAdminIdeaComments reverses newest-first list to oldest-first and propagates errors', async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    capturedUrl = String(input);
    return new Response(
      JSON.stringify({
        data: [
          { id: 2, author: { name: 'dinesh' }, comment: 'Second comment', createdAt: '2026-12-30T10:00:00Z' },
          { id: 1, author: { name: 'sridhar' }, comment: 'First comment', createdAt: '2026-12-29T10:00:00Z' },
        ],
        commentCount: 2,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const res = await fetchAdminIdeaComments('58');
    assert.match(capturedUrl, /\/api\/auth\/idea\/58\/comments\?limit=100$/);
    assert.equal(res.commentCount, 2);
    assert.deepEqual(
      res.comments.map((c) => c.id),
      ['1', '2'],
    );

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ message: 'Forbidden' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await assert.rejects(() => fetchAdminIdeaComments('58'), /Forbidden/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('normalizePostIdeaCommentResponse and postAdminIdeaComment send { comment } and handle responses', async () => {
  const fallbackMapped = normalizePostIdeaCommentResponse(
    { data: { id: 99, createdAt: '2026-12-31T01:00:00Z' }, commentCount: 5 },
    { body: 'Looks solid', authorName: 'sridhark', authorEmail: 'sridhark@liminalityglobal.com' },
  );
  assert.equal(fallbackMapped.commentCount, 5);
  assert.equal(fallbackMapped.comment.id, '99');
  assert.equal(fallbackMapped.comment.body, 'Looks solid');
  assert.equal(fallbackMapped.comment.authorName, 'sridhark');
  assert.equal(fallbackMapped.comment.createdAt, '2026-12-31');

  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedMethod = '';
  let capturedBody = '';

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedMethod = init?.method ?? 'GET';
    capturedBody = String(init?.body ?? '');
    return new Response(
      JSON.stringify({
        data: {
          id: 100,
          comment: 'Approved soon',
          author: { name: 'sridhark', email: 'sridhark@liminalityglobal.com' },
          createdAt: '2026-12-31T02:00:00Z',
        },
        commentCount: 6,
      }),
      { status: 201, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const result = await postAdminIdeaComment('58', '  Approved soon  ', {
      authorName: 'sridhark',
      authorEmail: 'sridhark@liminalityglobal.com',
    });
    assert.match(capturedUrl, /\/api\/auth\/idea\/58\/comments$/);
    assert.equal(capturedMethod, 'POST');
    assert.deepEqual(JSON.parse(capturedBody), { comment: 'Approved soon' });
    assert.equal(result.comment.id, '100');
    assert.equal(result.comment.body, 'Approved soon');
    assert.equal(result.commentCount, 6);

    await assert.rejects(
      () => postAdminIdeaComment('58', '   ', { authorName: 'sridhark' }),
      /enter a comment/i,
    );

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ message: 'Unable to save comment' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await assert.rejects(
      () => postAdminIdeaComment('58', 'Retry test', { authorName: 'sridhark' }),
      /Unable to save comment/i,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('normalizeIdeaHistoryResponse sorts rounds and messages chronologically and preserves historyCount', () => {
  const history = normalizeIdeaHistoryResponse(
    {
      success: true,
      data: {
        ideaId: 42,
        historyCount: 3,
        requestCount: 2,
        requests: [
          {
            id: 22,
            requestNumber: 2,
            status: 'OPEN',
            createdAt: '2026-12-31T10:00:00.000Z',
            createdBy: { id: 2, name: 'Admin' },
            messages: [
              {
                id: 202,
                senderUserId: 5,
                senderName: 'Sridhar',
                senderRole: 'SUBMITTER',
                messageType: 'MESSAGE',
                message: 'Added the timeline.',
                createdAt: '2026-12-31T10:15:00.000Z',
                isMine: false,
              },
              {
                id: 201,
                senderUserId: 2,
                senderName: 'Admin',
                senderRole: 'ADMIN',
                messageType: 'REQUEST',
                message: 'Please add timeline.',
                createdAt: '2026-12-31T10:00:00.000Z',
                isMine: true,
              },
            ],
          },
          {
            id: 15,
            requestNumber: 1,
            status: 'RESOLVED',
            createdAt: '2026-12-31T09:30:00.000Z',
            createdBy: { id: 2, name: 'Admin' },
            messages: [
              {
                id: 101,
                senderUserId: 2,
                senderName: 'Admin',
                senderRole: 'ADMIN',
                messageType: 'REQUEST',
                message: 'Please add benefits.',
                createdAt: '2026-12-31T09:30:00.000Z',
                isMine: true,
              },
            ],
          },
        ],
      },
    },
    '42',
  );

  assert.equal(history.ideaId, '42');
  assert.equal(history.historyCount, 3);
  assert.equal(history.requestCount, 2);
  assert.deepEqual(
    history.requests.map((r) => r.requestNumber),
    [1, 2],
  );
  assert.deepEqual(
    history.requests[1].messages.map((m) => m.id),
    ['201', '202'],
  );
  assert.equal(history.requests[1].messages[0].messageType, 'REQUEST');
  assert.equal(history.requests[1].messages[0].isMine, true);
  assert.equal(history.requests[1].messages[1].isMine, false);
});

test('normalizeCreateChangeRequestResponse defaults isMine true and senderName when omitted', () => {
  const created = normalizeCreateChangeRequestResponse(
    {
      success: true,
      message: 'Change request created successfully.',
      data: {
        changeRequestId: 15,
        ideaId: 42,
        requestNumber: 1,
        status: 'OPEN',
        message: {
          id: 101,
          senderUserId: 2,
          senderRole: 'ADMIN',
          messageType: 'REQUEST',
          message: 'Please add expected benefits.',
          createdAt: '2026-12-31T09:30:00.000Z',
        },
      },
    },
    '42',
    'sridhark',
  );

  assert.equal(created.changeRequestId, '15');
  assert.equal(created.requestNumber, 1);
  assert.equal(created.status, 'OPEN');
  assert.equal(created.message?.isMine, true);
  assert.equal(created.message?.senderName, 'sridhark');
  assert.equal(created.message?.messageType, 'REQUEST');
});

test('change-request, resolve, history, and message endpoints follow exact API contracts', async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body: string | undefined }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = init?.body ? String(init.body) : undefined;
    calls.push({ url, method, body });

    if (url.endsWith('/history')) {
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            ideaId: 42,
            historyCount: 1,
            requestCount: 1,
            requests: [
              {
                id: 15,
                requestNumber: 1,
                status: 'OPEN',
                createdAt: '2026-12-31T09:30:00.000Z',
                createdBy: { id: 2, name: 'Admin' },
                messages: [
                  {
                    id: 101,
                    senderUserId: 2,
                    senderName: 'Admin',
                    senderRole: 'ADMIN',
                    messageType: 'REQUEST',
                    message: 'Add metrics',
                    createdAt: '2026-12-31T09:30:00.000Z',
                    isMine: true,
                  },
                ],
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.endsWith('/change-requests')) {
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            changeRequestId: 15,
            ideaId: 42,
            requestNumber: 1,
            status: 'OPEN',
            message: {
              id: 101,
              senderUserId: 2,
              senderRole: 'ADMIN',
              messageType: 'REQUEST',
              message: 'Add metrics',
              createdAt: '2026-12-31T09:30:00.000Z',
            },
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.endsWith('/resolve')) {
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.endsWith('/messages')) {
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            id: 102,
            senderUserId: 2,
            senderName: 'Admin',
            senderRole: 'ADMIN',
            messageType: 'MESSAGE',
            message: 'Include testing phase.',
            createdAt: '2026-12-31T10:30:00.000Z',
            isMine: true,
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response(JSON.stringify({ message: 'Server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    assert.equal(ADMIN_IDEAS_BASE_ENDPOINT, '/api/auth/admin/ideas');
    assert.equal(IDEAS_HISTORY_BASE_ENDPOINT, '/api/auth/ideas');

    const history = await fetchIdeaHistory('42');
    assert.equal(history.historyCount, 1);

    const created = await createIdeaChangeRequest('42', '  Add metrics  ', {
      fallbackSenderName: 'Admin',
    });
    assert.equal(created.changeRequestId, '15');
    assert.equal(created.status, 'OPEN');

    await resolveAdminIdea('42');

    const sent = await postChangeRequestMessage('42', '15', '  Include testing phase.  ');
    assert.equal(sent.id, '102');
    assert.equal(sent.isMine, true);

    assert.equal(calls.length, 4);
    assert.match(calls[0].url, /\/api\/auth\/ideas\/42\/history$/);
    assert.equal(calls[0].method, 'GET');

    assert.match(calls[1].url, /\/api\/auth\/admin\/ideas\/42\/change-requests$/);
    assert.equal(calls[1].method, 'POST');
    assert.deepEqual(JSON.parse(String(calls[1].body)), { message: 'Add metrics' });

    assert.match(calls[2].url, /\/api\/auth\/admin\/ideas\/42\/resolve$/);
    assert.equal(calls[2].method, 'POST');
    assert.equal(calls[2].body, undefined);
    assert.doesNotMatch(calls[2].url, /\/decision/);

    assert.match(calls[3].url, /\/api\/auth\/ideas\/42\/change-requests\/15\/messages$/);
    assert.equal(calls[3].method, 'POST');
    const parsedMsgBody = JSON.parse(String(calls[3].body));
    assert.deepEqual(parsedMsgBody, {
      message: 'Include testing phase.',
      messageType: 'MESSAGE',
    });
    assert.equal('senderUserId' in parsedMsgBody, false);
    assert.equal('senderRole' in parsedMsgBody, false);

    await assert.rejects(() => createIdeaChangeRequest('42', '   '), /enter a message/i);
    await assert.rejects(() => postChangeRequestMessage('42', '15', '   '), /enter a message/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
