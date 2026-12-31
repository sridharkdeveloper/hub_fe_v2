import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_USERS_LIST_ENDPOINT,
  fetchAdminUsersList,
  formatIsCaptainLabel,
  normalizeAdminUsersListResponse,
} from '../adminUsersListService.ts';

test('normalizes exact GET /api/auth/getusersList sample response preserving duplicates safely', () => {
  const users = normalizeAdminUsersListResponse({
    users: [
      { user_name: 'dinesh', is_captain: 'Y' },
      { user_name: 'sridhar', is_captain: 'N' },
      { user_name: 'sridhar', is_captain: 'N' },
      { user_name: 'sridhar', is_captain: 'N' },
      { user_name: 'SridharK', is_captain: 'N' },
      { user_name: 'sridhark', is_captain: 'N' },
      { user_name: 'test', is_captain: 'N' },
    ],
  });

  assert.equal(users.length, 7);
  assert.equal(users[0].user_name, 'dinesh');
  assert.equal(users[0].is_captain, 'Y');
  assert.equal(users[0].email, null);
  assert.equal(users[0].hasApiId, false);
  assert.equal(new Set(users.map((u) => u.id)).size, 7);
});

test('uses API user ID and email when present and strips password/token fields', () => {
  const users = normalizeAdminUsersListResponse({
    users: [
      {
        user_id: 42,
        user_name: 'alice',
        is_captain: 'Y',
        email: 'alice@liminalityglobal.com',
        password: 'secret',
        passwordHash: 'hash',
        token: 'tok-123',
        accessToken: 'acc-456',
      },
      {
        id: '',
        user_name: '   ',
        is_captain: '',
      },
    ],
  });

  assert.deepEqual(users[0], {
    id: '42',
    hasApiId: true,
    user_name: 'alice',
    is_captain: 'Y',
    email: 'alice@liminalityglobal.com',
  });
  assert.equal('password' in users[0], false);
  assert.equal('token' in users[0], false);
  assert.equal('accessToken' in users[0], false);

  assert.equal(users[1].user_name, '');
  assert.equal(users[1].is_captain, '');
  assert.equal(users[1].email, null);
  assert.equal(formatIsCaptainLabel(users[0].is_captain), 'Captain');
  assert.equal(formatIsCaptainLabel('N'), 'Member');
  assert.equal(formatIsCaptainLabel(users[1].is_captain), '-');
});

test('fetchAdminUsersList calls GET /api/auth/getusersList and propagates errors', async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedMethod = '';

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedMethod = init?.method ?? 'GET';
    return new Response(
      JSON.stringify({ users: [{ user_name: 'dinesh', is_captain: 'Y' }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    assert.equal(ADMIN_USERS_LIST_ENDPOINT, '/api/auth/getusersList');
    const users = await fetchAdminUsersList();
    assert.match(capturedUrl, /\/api\/auth\/getusersList$/);
    assert.equal(capturedMethod, 'GET');
    assert.equal(users.length, 1);
    assert.equal(users[0].user_name, 'dinesh');

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ message: 'Server error' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await assert.rejects(() => fetchAdminUsersList(), /Server error/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
