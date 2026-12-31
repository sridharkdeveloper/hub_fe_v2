import { ApiClientError, apiRequest, isAbortError } from '../../user/api/apiClient';

export const ADMIN_USERS_LIST_ENDPOINT = '/api/auth/getusersList';

export interface ApiDirectoryUser {
  /** User ID from the API when present, or a unique deterministic key when omitted. */
  id: string;
  /** True when `id` came from an actual API ID field. */
  hasApiId: boolean;
  user_name: string;
  is_captain: string;
  email: string | null;
}

export function formatIsCaptainLabel(isCaptain: string): string {
  const normalized = isCaptain.trim().toUpperCase();
  if (normalized === 'Y') return 'Captain';
  if (normalized === 'N') return 'Member';
  return '-';
}

/**
 * Normalizes GET /api/auth/getusersList responses.
 * Explicitly picks only non-sensitive fields so passwords/tokens are never stored or displayed.
 */
export function normalizeAdminUsersListResponse(payload: unknown): ApiDirectoryUser[] {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    if (!Array.isArray(payload)) {
      throw new Error('Invalid users list response format.');
    }
  }

  const root =
    payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : null;

  if (root?.success === false) {
    throw new Error(
      typeof root.message === 'string' && root.message.trim()
        ? root.message.trim()
        : 'Unable to load users.',
    );
  }

  const rawList = Array.isArray(payload)
    ? payload
    : Array.isArray(root?.users)
      ? root.users
      : Array.isArray(root?.data)
        ? root.data
        : null;

  if (!rawList) {
    throw new Error('Invalid users list response: missing "users" array.');
  }

  const seenIds = new Set<string>();

  return rawList
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === 'object' && !Array.isArray(entry)),
    )
    .map((entry, idx) => {
      const rawName = entry.user_name;
      const userName = typeof rawName === 'string' ? rawName.trim() : '';

      const rawCaptain = entry.is_captain;
      const isCaptain =
        rawCaptain === true
          ? 'Y'
          : rawCaptain === false
            ? 'N'
            : typeof rawCaptain === 'string'
              ? rawCaptain.trim().toUpperCase()
              : '';

      const rawEmail = entry.email ?? entry.user_email;
      const email =
        typeof rawEmail === 'string' && rawEmail.trim() ? rawEmail.trim() : null;

      const rawId = entry.id ?? entry.user_id ?? entry.userId;
      const trimmedApiId =
        (typeof rawId === 'number' && Number.isFinite(rawId)) ||
        (typeof rawId === 'string' && rawId.trim() !== '')
          ? String(rawId).trim()
          : '';

      let id = trimmedApiId || `${userName || 'user'}::${idx}`;
      const hasApiId = Boolean(trimmedApiId);
      if (seenIds.has(id)) {
        id = `${id}::${idx}`;
      }
      seenIds.add(id);

      return {
        id,
        hasApiId,
        user_name: userName,
        is_captain: isCaptain,
        email,
      };
    });
}

export async function fetchAdminUsersList(options?: {
  signal?: AbortSignal;
}): Promise<ApiDirectoryUser[]> {
  try {
    const payload = await apiRequest<unknown>(ADMIN_USERS_LIST_ENDPOINT, {
      method: 'GET',
      signal: options?.signal,
    });
    return normalizeAdminUsersListResponse(payload);
  } catch (err) {
    if (isAbortError(err)) throw err;
    if (err instanceof ApiClientError) {
      throw new Error(err.message || 'Unable to load users.');
    }
    throw err instanceof Error ? err : new Error('Unable to load users.');
  }
}

export { isAbortError };
