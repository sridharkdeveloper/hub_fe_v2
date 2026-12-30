function resolveAuthBaseUrl(): string {
  const raw = (import.meta.env?.VITE_API_BASE_URL ?? 'http://localhost:3001')
    .trim()
    .replace(/\/+$/, '');
  return raw.endsWith('/api/auth') ? raw : `${raw}/api/auth`;
}

const API_BASE_URL = resolveAuthBaseUrl();
const SESSION_HINT_KEY = 'ai_hub_has_session';

export type AdminFlag = 'Y' | 'N';
export type UserAccessRole = 'admin' | 'employee';

export interface AuthUser {
  id: string | number;
  userName: string;
  user_name?: string;
  email: string;
  user_email?: string;
  isAdmin?: AdminFlag | boolean | string;
  is_admin?: AdminFlag | boolean | string;
  isCaptain?: AdminFlag | boolean | string;
  is_captain?: AdminFlag | boolean | string;
  isActive?: AdminFlag | boolean | string;
  is_active?: AdminFlag | boolean | string;
  isDeleted?: AdminFlag | boolean | string;
  is_deleted?: AdminFlag | boolean | string;
  teamId?: string | number | null;
  team_id?: string | number | null;
}

export interface AuthSession {
  accessToken: string;
  user: AuthUser;
}

function hasRawAdminFlag(user?: Partial<AuthUser> | null): boolean {
  if (!user) return false;
  return (
    (user.isAdmin !== undefined && user.isAdmin !== null && user.isAdmin !== '') ||
    (user.is_admin !== undefined && user.is_admin !== null && user.is_admin !== '')
  );
}

function parseFlagWithDefault(raw: unknown, defaultValue: boolean): boolean {
  if (raw === undefined || raw === null || raw === '') return defaultValue;
  if (raw === true || raw === 1) return true;
  if (raw === false || raw === 0) return false;
  if (typeof raw === 'string') {
    const normalized = raw.trim().toUpperCase();
    if (normalized === 'Y' || normalized === 'YES' || normalized === 'TRUE' || normalized === '1') {
      return true;
    }
    if (normalized === 'N' || normalized === 'NO' || normalized === 'FALSE' || normalized === '0') {
      return false;
    }
  }
  return defaultValue;
}

export function normalizeAdminFlag(
  user?: { isAdmin?: unknown; is_admin?: unknown } | null,
): AdminFlag {
  if (!user) return 'N';
  const raw =
    user.isAdmin !== undefined && user.isAdmin !== null && user.isAdmin !== ''
      ? user.isAdmin
      : user.is_admin;
  return parseFlagWithDefault(raw, false) ? 'Y' : 'N';
}

export function isUserAdmin(user?: Partial<AuthUser> | null): boolean {
  return normalizeAdminFlag(user) === 'Y';
}

export function isUserActiveAndValid(user?: Partial<AuthUser> | null): boolean {
  if (!user) return false;
  const hasId = user.id !== undefined && user.id !== null && String(user.id).trim() !== '';
  if (!hasId) return false;

  const rawActive =
    user.isActive !== undefined && user.isActive !== null && user.isActive !== ''
      ? user.isActive
      : user.is_active;
  const rawDeleted =
    user.isDeleted !== undefined && user.isDeleted !== null && user.isDeleted !== ''
      ? user.isDeleted
      : user.is_deleted;

  const active = parseFlagWithDefault(rawActive, true);
  const deleted = parseFlagWithDefault(rawDeleted, false);
  return active && !deleted;
}

export function getUserRole(user?: Partial<AuthUser> | null): UserAccessRole {
  return isUserAdmin(user) ? 'admin' : 'employee';
}

export function getLandingRouteForUser(user?: Partial<AuthUser> | null): '/admin' | '/app' {
  return isUserAdmin(user) ? '/admin' : '/app';
}

function extractSessionUserWithTopLevelFlags(data: {
  user: AuthUser;
  isAdmin?: unknown;
  is_admin?: unknown;
  isCaptain?: unknown;
  is_captain?: unknown;
  isActive?: unknown;
  is_active?: unknown;
  isDeleted?: unknown;
  is_deleted?: unknown;
  teamId?: unknown;
  team_id?: unknown;
}): AuthUser {
  return {
    ...data.user,
    isAdmin:
      data.user.isAdmin !== undefined && data.user.isAdmin !== null && data.user.isAdmin !== ''
        ? data.user.isAdmin
        : (data.isAdmin as AuthUser['isAdmin']),
    is_admin:
      data.user.is_admin !== undefined && data.user.is_admin !== null && data.user.is_admin !== ''
        ? data.user.is_admin
        : (data.is_admin as AuthUser['is_admin']),
    isCaptain:
      data.user.isCaptain !== undefined && data.user.isCaptain !== null && data.user.isCaptain !== ''
        ? data.user.isCaptain
        : (data.isCaptain as AuthUser['isCaptain']),
    is_captain:
      data.user.is_captain !== undefined && data.user.is_captain !== null && data.user.is_captain !== ''
        ? data.user.is_captain
        : (data.is_captain as AuthUser['is_captain']),
    isActive:
      data.user.isActive !== undefined && data.user.isActive !== null && data.user.isActive !== ''
        ? data.user.isActive
        : (data.isActive as AuthUser['isActive']),
    is_active:
      data.user.is_active !== undefined && data.user.is_active !== null && data.user.is_active !== ''
        ? data.user.is_active
        : (data.is_active as AuthUser['is_active']),
    isDeleted:
      data.user.isDeleted !== undefined && data.user.isDeleted !== null && data.user.isDeleted !== ''
        ? data.user.isDeleted
        : (data.isDeleted as AuthUser['isDeleted']),
    is_deleted:
      data.user.is_deleted !== undefined && data.user.is_deleted !== null && data.user.is_deleted !== ''
        ? data.user.is_deleted
        : (data.is_deleted as AuthUser['is_deleted']),
    teamId:
      data.user.teamId !== undefined && data.user.teamId !== null && data.user.teamId !== ''
        ? data.user.teamId
        : (data.teamId as AuthUser['teamId']),
    team_id:
      data.user.team_id !== undefined && data.user.team_id !== null && data.user.team_id !== ''
        ? data.user.team_id
        : (data.team_id as AuthUser['team_id']),
  };
}

export function normalizeAuthUser(
  rawUser: AuthUser,
  fallbackUser?: AuthUser | null,
): AuthUser {
  const sameFallback =
    fallbackUser && String(fallbackUser.id) === String(rawUser.id) ? fallbackUser : null;

  const hasFlag = hasRawAdminFlag(rawUser);
  const resolvedFlag: AdminFlag = hasFlag
    ? normalizeAdminFlag(rawUser)
    : sameFallback
      ? normalizeAdminFlag(sameFallback)
      : 'N';

  const rawCaptain =
    rawUser.isCaptain !== undefined && rawUser.isCaptain !== null && rawUser.isCaptain !== ''
      ? rawUser.isCaptain
      : rawUser.is_captain !== undefined && rawUser.is_captain !== null && rawUser.is_captain !== ''
        ? rawUser.is_captain
        : sameFallback
          ? sameFallback.isCaptain ?? sameFallback.is_captain
          : undefined;
  const resolvedCaptain: AdminFlag = parseFlagWithDefault(rawCaptain, false) ? 'Y' : 'N';

  const resolvedActive = isUserActiveAndValid(rawUser)
    ? parseFlagWithDefault(rawUser.isActive ?? rawUser.is_active, true)
    : false;
  const resolvedDeleted = parseFlagWithDefault(rawUser.isDeleted ?? rawUser.is_deleted, false);

  const userName = (rawUser.userName || rawUser.user_name || sameFallback?.userName || '').trim();
  const email = (rawUser.email || rawUser.user_email || sameFallback?.email || '').trim();
  const teamId = rawUser.teamId ?? rawUser.team_id ?? sameFallback?.teamId ?? sameFallback?.team_id ?? null;

  return {
    ...rawUser,
    userName,
    email,
    isAdmin: resolvedFlag,
    isCaptain: resolvedCaptain,
    isActive: resolvedActive,
    isDeleted: resolvedDeleted,
    teamId,
  };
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

export function triggerSessionExpired(): void {
  sessionExpiredListener?.();
}

export function getInMemoryAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function getInMemoryUser(): AuthUser | null {
  return inMemoryUser;
}

export function hasInMemorySession(): boolean {
  return Boolean(inMemoryAccessToken && inMemoryUser);
}

export function hasStoredSessionHint(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function setSessionHint(): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(SESSION_HINT_KEY, '1');
    }
  } catch {
    // Ignore storage access errors (e.g., restricted iframe / private mode)
  }
}

function clearSessionHint(): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(SESSION_HINT_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

function setInMemorySession(accessToken: string, user: AuthUser): void {
  inMemoryAccessToken = accessToken;
  inMemoryUser = user;
  setSessionHint();
}

export function clearInMemorySession(options?: { clearHint?: boolean }): void {
  inMemoryAccessToken = null;
  inMemoryUser = null;
  if (options?.clearHint !== false) {
    clearSessionHint();
  }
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
      const data = await request<AuthSession & { isAdmin?: unknown; is_admin?: unknown }>(
        '/refresh',
        {
          method: 'POST',
          includeCredentials: true,
        },
      );
      if (!data?.accessToken || !data?.user) {
        clearInMemorySession();
        return null;
      }

      let candidateUser = extractSessionUserWithTopLevelFlags(data);
      if (!hasRawAdminFlag(candidateUser)) {
        inMemoryAccessToken = data.accessToken;
        try {
          const meData = await request<MeResponse>('/me', {
            method: 'GET',
            requiresAuth: true,
          });
          if (meData?.user && hasRawAdminFlag(meData.user)) {
            candidateUser = { ...candidateUser, ...meData.user };
          }
        } catch {
          // Ignore /me fallback failure and fail closed to 'N'
        }
      }

      const normalizedUser = normalizeAuthUser(candidateUser);
      if (!isUserActiveAndValid(normalizedUser)) {
        clearInMemorySession({ clearHint: true });
        return null;
      }
      setInMemorySession(data.accessToken, normalizedUser);
      return {
        accessToken: data.accessToken,
        user: normalizedUser,
      };
    } catch (err) {
      if (err instanceof AuthApiError && err.status === 401) {
        clearInMemorySession({ clearHint: true });
        return null;
      }
      // Keep the session hint on transient network/server errors so a reload can restore
      clearInMemorySession({ clearHint: false });
      throw err;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function restoreInitialSession(): Promise<AuthSession | null> {
  if (!initialRestorePromise) {
    initialRestorePromise = (async () => {
      try {
        return await refreshSession();
      } catch (err) {
        if (err instanceof AuthApiError && err.code === 'NETWORK') {
          await delay(500);
          try {
            return await refreshSession();
          } catch (retryErr) {
            // Allow future attempts if the server is still starting up
            initialRestorePromise = null;
            clearInMemorySession({
              clearHint: retryErr instanceof AuthApiError && retryErr.status === 401,
            });
            return null;
          }
        }
        clearInMemorySession({
          clearHint: err instanceof AuthApiError && err.status === 401,
        });
        return null;
      }
    })();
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
  const data = await request<AuthSession & { isAdmin?: unknown; is_admin?: unknown }>('/login', {
    method: 'POST',
    body: { email, password },
    includeCredentials: true,
  });
  const normalizedUser = normalizeAuthUser(extractSessionUserWithTopLevelFlags(data));
  if (!isUserActiveAndValid(normalizedUser)) {
    clearInMemorySession({ clearHint: true });
    throw new AuthApiError({
      status: 403,
      code: 'ACCOUNT_DISABLED',
      message: 'Your account is inactive or unavailable. Please contact an administrator.',
    });
  }
  setInMemorySession(data.accessToken, normalizedUser);
  return {
    accessToken: data.accessToken,
    user: normalizedUser,
  };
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
  const normalizedUser = normalizeAuthUser(data.user, inMemoryUser);
  if (!isUserActiveAndValid(normalizedUser)) {
    clearInMemorySession({ clearHint: true });
    sessionExpiredListener?.();
    throw new AuthApiError({
      status: 403,
      code: 'ACCOUNT_DISABLED',
      message: 'Your account is inactive or unavailable.',
    });
  }
  inMemoryUser = normalizedUser;
  return normalizedUser;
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
