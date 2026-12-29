const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL ?? 'http://localhost:3001/api/auth';

export interface AuthUser {
  id: string | number;
  userName: string;
  email: string;
}

export interface AuthSession {
  accessToken: string;
  user: AuthUser;
}

export interface ApiValidationDetail {
  field: string;
  message: string;
}

export interface AuthErrorObject {
  status: number;
  code: string;
  message: string;
  details?: ApiValidationDetail[];
}

export class AuthApiError extends Error implements AuthErrorObject {
  status: number;
  code: string;
  details?: ApiValidationDetail[];

  constructor({ status, code, message, details }: AuthErrorObject) {
    super(message);
    this.name = 'AuthApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ResendResponse {
  message: string;
  resendAfterSeconds: number;
}

export interface MessageResponse {
  message: string;
}

export interface MeResponse {
  user: AuthUser;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  requiresAuth?: boolean;
  includeCredentials?: boolean;
  _retried?: boolean;
}

let inMemoryAccessToken: string | null = null;
let inMemoryUser: AuthUser | null = null;
let refreshInFlight: Promise<AuthSession | null> | null = null;
let initialRestorePromise: Promise<AuthSession | null> | null = null;
let sessionExpiredListener: (() => void) | null = null;

export function setOnSessionExpired(listener: (() => void) | null): void {
  sessionExpiredListener = listener;
}

export function getInMemoryUser(): AuthUser | null {
  return inMemoryUser;
}

export function hasInMemorySession(): boolean {
  return Boolean(inMemoryAccessToken && inMemoryUser);
}

function setInMemorySession(accessToken: string, user: AuthUser): void {
  inMemoryAccessToken = accessToken;
  inMemoryUser = user;
}

export function clearInMemorySession(): void {
  inMemoryAccessToken = null;
  inMemoryUser = null;
}

function normalizeApiError(
  status: number,
  body: { error?: { code?: string; message?: string; details?: ApiValidationDetail[] } } | null,
): AuthApiError {
  const apiError = body?.error;
  const code = apiError?.code ?? 'INTERNAL_ERROR';
  const rawMessage = apiError?.message;
  const details = Array.isArray(apiError?.details) ? apiError.details : undefined;

  if (status === 422 && code === 'VALIDATION_ERROR') {
    return new AuthApiError({
      status,
      code,
      message: rawMessage || 'Some fields are invalid.',
      details,
    });
  }

  if (status === 400 && code === 'OTP_INVALID') {
    return new AuthApiError({
      status,
      code,
      message: 'The code is wrong or expired.',
    });
  }

  if (status === 429 && code === 'OTP_LOCKED') {
    return new AuthApiError({
      status,
      code,
      message: 'Too many wrong attempts. Please request a new code.',
    });
  }

  if (status === 401 && code === 'INVALID_CREDENTIALS') {
    return new AuthApiError({
      status,
      code,
      message: 'Email or password is incorrect.',
    });
  }

  if (status === 403 && code === 'EMAIL_NOT_VERIFIED') {
    return new AuthApiError({
      status,
      code,
      message: rawMessage || 'Please verify your email first.',
    });
  }

  if (status === 401 && (code === 'UNAUTHORIZED' || code === 'INVALID_REFRESH_TOKEN')) {
    return new AuthApiError({
      status,
      code,
      message: rawMessage || 'Session expired. Please log in again.',
    });
  }

  if (status === 429 && code === 'RATE_LIMITED') {
    return new AuthApiError({
      status,
      code,
      message: 'Too many requests. Please try again later.',
    });
  }

  if (status === 502 && code === 'MAIL_FAILED') {
    return new AuthApiError({
      status,
      code,
      message: 'We could not send the email. Please try again.',
    });
  }
  if (
    status === 409 ||
    code === 'EMAIL_ALREADY_EXISTS' ||
    code === 'EMAIL_ALREADY_REGISTERED' ||
    code === 'USER_ALREADY_EXISTS'
  ) {
    return new AuthApiError({
      status,
      code: code === 'INTERNAL_ERROR' ? 'EMAIL_ALREADY_EXISTS' : code,
      message: rawMessage || 'An account with this email already exists.',
    });
  }
  return new AuthApiError({
    status,
    code,
    message: 'Something went wrong. Please try again.',
  });
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const {
    method = 'GET',
    body,
    requiresAuth = false,
    includeCredentials = false,
    _retried = false,
  } = options;

  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (requiresAuth && inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: includeCredentials ? 'include' : undefined,
    });
  } catch {
    throw new AuthApiError({
      status: 0,
      code: 'NETWORK',
      message: 'Cannot reach the server. Please try again.',
    });
  }

  if (res.status === 204) {
    return undefined as T;
  }

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const apiError = normalizeApiError(
      res.status,
      data as { error?: { code?: string; message?: string; details?: ApiValidationDetail[] } } | null,
    );

    if (requiresAuth && res.status === 401 && !_retried) {
      let refreshed: AuthSession | null = null;
      try {
        refreshed = await refreshSession();
      } catch {
        clearInMemorySession();
        sessionExpiredListener?.();
        throw apiError;
      }

      if (refreshed?.accessToken) {
        return request<T>(path, { ...options, _retried: true });
      }

      clearInMemorySession();
      sessionExpiredListener?.();
    }

    throw apiError;
  }

  return data as T;
}

export function refreshSession(): Promise<AuthSession | null> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    try {
      const data = await request<AuthSession>('/refresh', {
        method: 'POST',
        includeCredentials: true,
      });
      setInMemorySession(data.accessToken, data.user);
      return data;
    } catch (err) {
      if (err instanceof AuthApiError && err.status === 401) {
        clearInMemorySession();
        return null;
      }
      clearInMemorySession();
      throw err;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export function restoreInitialSession(): Promise<AuthSession | null> {
  if (!initialRestorePromise) {
    initialRestorePromise = refreshSession().catch(() => {
      clearInMemorySession();
      return null;
    });
  }
  return initialRestorePromise;
}

export async function registerUser(
  userName: string,
  email: string,
  password: string,
): Promise<ResendResponse> {
  const data = await request<ResendResponse>('/register', {
    method: 'POST',
    body: { userName, email, password },
  });
  return {
    message: data.message,
    resendAfterSeconds:
      typeof data.resendAfterSeconds === 'number' && data.resendAfterSeconds > 0
        ? Math.ceil(data.resendAfterSeconds)
        : 60,
  };
}

export async function verifyOtp(email: string, code: string): Promise<MessageResponse> {
  return request<MessageResponse>('/verify-otp', {
    method: 'POST',
    body: { email, code },
  });
}

export async function resendOtp(email: string): Promise<ResendResponse> {
  const data = await request<ResendResponse>('/resend-otp', {
    method: 'POST',
    body: { email },
  });
  return {
    message: data.message,
    resendAfterSeconds:
      typeof data.resendAfterSeconds === 'number' && data.resendAfterSeconds > 0
        ? Math.ceil(data.resendAfterSeconds)
        : 60,
  };
}

export async function loginUser(email: string, password: string): Promise<AuthSession> {
  const data = await request<AuthSession>('/login', {
    method: 'POST',
    body: { email, password },
    includeCredentials: true,
  });
  setInMemorySession(data.accessToken, data.user);
  return data;
}

export async function logoutUser(): Promise<void> {
  try {
    await request<void>('/logout', {
      method: 'POST',
      includeCredentials: true,
    });
  } finally {
    clearInMemorySession();
  }
}

export async function logoutAllDevices(): Promise<void> {
  try {
    await request<void>('/logout-all', {
      method: 'POST',
      requiresAuth: true,
      includeCredentials: true,
    });
  } finally {
    clearInMemorySession();
  }
}

export async function getCurrentUser(): Promise<AuthUser> {
  const data = await request<MeResponse>('/me', {
    method: 'GET',
    requiresAuth: true,
  });
  inMemoryUser = data.user;
  return data.user;
}

export async function requestResetCode(email: string): Promise<ResendResponse> {
  const data = await request<ResendResponse>('/forgot-password', {
    method: 'POST',
    body: { email },
  });
  return {
    message: data.message,
    resendAfterSeconds:
      typeof data.resendAfterSeconds === 'number' && data.resendAfterSeconds > 0
        ? Math.ceil(data.resendAfterSeconds)
        : 60,
  };
}

export async function resetPassword(
  email: string,
  code: string,
  newPassword: string,
): Promise<MessageResponse> {
  return request<MessageResponse>('/reset-password', {
    method: 'POST',
    body: { email, code, newPassword },
  });
}
