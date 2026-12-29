import {
  clearInMemorySession,
  getInMemoryAccessToken,
  refreshSession,
  triggerSessionExpired,
  type AuthSession,
} from './authApi';

const RAW_API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL ?? 'http://localhost:3001';

/**
 * Returns the server origin/base URL without a trailing slash or `/api/auth` suffix,
 * so callers passing `/api/auth/...` never produce `/api/auth/api/auth/...`.
 */
export function getApiBaseUrl(): string {
  const cleaned = RAW_API_BASE_URL.trim().replace(/\/+$/, '');
  return cleaned.endsWith('/api/auth')
    ? cleaned.slice(0, -'/api/auth'.length)
    : cleaned;
}

export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: unknown;
  data?: unknown;

  constructor(
    status: number,
    code: string,
    message: string,
    options?: { details?: unknown; data?: unknown },
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = options?.details;
    this.data = options?.data;
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  includeCredentials?: boolean;
  signal?: AbortSignal;
  _retried?: boolean;
}

export interface ApiResponseWithStatus<T> {
  status: number;
  data: T;
}

export function isAbortError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof ApiClientError && err.code === 'ABORTED') return true;
  if (
    typeof DOMException !== 'undefined' &&
    err instanceof DOMException &&
    err.name === 'AbortError'
  ) {
    return true;
  }
  return err instanceof Error && err.name === 'AbortError';
}

function buildErrorMessage(status: number, serverMessage?: string): string {
  if (serverMessage && serverMessage.trim()) {
    return serverMessage;
  }
  if (status === 401) {
    return 'Your session has expired. Please log in again.';
  }
  if (status === 403) {
    return 'You do not have permission to view or perform this action.';
  }
  if (status === 404) {
    return 'The requested resource could not be found.';
  }
  if (status === 409) {
    return 'An idea with this title already exists.';
  }
  if (status === 429) {
    return 'Too many requests. Please wait a moment and try again.';
  }
  if (status === 501) {
    return 'This backend endpoint is not connected yet.';
  }
  return 'Something went wrong while loading data. Please try again.';
}

interface ParsedErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
    existingIdea?: unknown;
  };
  code?: string;
  message?: string;
  details?: unknown;
  existingIdea?: unknown;
  data?: unknown;
}

async function parseJsonSafely(res: Response): Promise<ParsedErrorBody | null> {
  try {
    return (await res.json()) as ParsedErrorBody;
  } catch {
    return null;
  }
}

export async function apiRequestWithStatus<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResponseWithStatus<T>> {
  const {
    method = 'GET',
    body,
    headers: customHeaders = {},
    includeCredentials = true,
    signal,
    _retried = false,
  } = options;

  const headers: Record<string, string> = { ...customHeaders };
  if (!headers.Accept) {
    headers.Accept = 'application/json';
  }
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isFormData && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const accessToken = getInMemoryAccessToken();
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}${normalizedPath}`, {
      method,
      headers,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? (body as FormData)
            : JSON.stringify(body),
      credentials: includeCredentials ? 'include' : undefined,
      signal,
    });
  } catch (err) {
    if (signal?.aborted || isAbortError(err)) {
      throw new ApiClientError(0, 'ABORTED', 'Request was cancelled.');
    }
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the server. Please check your connection and try again.',
    );
  }

  if (res.status === 204) {
    return { status: 204, data: undefined as T };
  }

  const parsedBody = await parseJsonSafely(res);

  if (!res.ok) {
    if (res.status === 401 && !_retried) {
      let refreshed: AuthSession | null = null;
      try {
        refreshed = await refreshSession();
      } catch {
        clearInMemorySession();
        triggerSessionExpired();
        throw new ApiClientError(
          401,
          'UNAUTHORIZED',
          buildErrorMessage(401, parsedBody?.error?.message ?? parsedBody?.message),
        );
      }

      if (signal?.aborted) {
        throw new ApiClientError(0, 'ABORTED', 'Request was cancelled.');
      }

      if (refreshed?.accessToken) {
        return apiRequestWithStatus<T>(path, { ...options, _retried: true });
      }

      clearInMemorySession();
      triggerSessionExpired();
      throw new ApiClientError(
        401,
        'UNAUTHORIZED',
        buildErrorMessage(401, parsedBody?.error?.message ?? parsedBody?.message),
      );
    }

    const code =
      parsedBody?.error?.code ??
      parsedBody?.code ??
      (res.status === 403
        ? 'FORBIDDEN'
        : res.status === 401
          ? 'UNAUTHORIZED'
          : res.status === 409
            ? 'DUPLICATE_IDEA'
            : res.status === 429
              ? 'RATE_LIMITED'
              : 'API_ERROR');
    const message = buildErrorMessage(
      res.status,
      parsedBody?.error?.message ?? parsedBody?.message,
    );
    const details =
      parsedBody?.error?.details ??
      parsedBody?.details ??
      parsedBody?.error?.existingIdea ??
      parsedBody?.existingIdea;

    throw new ApiClientError(res.status, code, message, {
      details,
      data: parsedBody,
    });
  }

  return { status: res.status, data: parsedBody as T };
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const result = await apiRequestWithStatus<T>(path, options);
  return result.data;
}
