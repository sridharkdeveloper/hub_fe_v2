import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  clearInMemorySession,
  hasInMemorySession,
  hasStoredSessionHint,
  logoutUser,
  restoreInitialSession,
  setOnSessionExpired,
  type AuthUser,
} from '../../user/api/authApi';
import {
  getUserPermissions,
  isValidActiveUser,
  normalizeAuthUserProfile,
  type UserPermissions,
} from './permissions';

export interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isRestoringSession: boolean;
  isLoggingOut: boolean;
  permissions: UserPermissions;
  loginSuccess: (user: AuthUser) => void;
  updateUser: (user: AuthUser) => void;
  logout: () => Promise<void>;
  setSessionExpiredCallback: (cb: (() => void) | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function shouldAttemptInitialRestoreNow(): boolean {
  if (typeof window === 'undefined') return false;
  const pathname = window.location.pathname;
  return (
    pathname === '/app' ||
    pathname.startsWith('/app/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    hasStoredSessionHint()
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const initialRestoreNeeded = shouldAttemptInitialRestoreNow() && !hasInMemorySession();
  const didStartRestoreRef = useRef(false);
  const expiredCallbackRef = useRef<(() => void) | null>(null);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(initialRestoreNeeded);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const setSessionExpiredCallback = useCallback((cb: (() => void) | null) => {
    expiredCallbackRef.current = cb;
  }, []);

  useEffect(() => {
    setOnSessionExpired(() => {
      setUser(null);
      expiredCallbackRef.current?.();
    });
    return () => {
      setOnSessionExpired(null);
    };
  }, []);

  useEffect(() => {
    if (didStartRestoreRef.current) return;
    didStartRestoreRef.current = true;

    if (!initialRestoreNeeded) {
      setIsRestoringSession(false);
      return;
    }

    let active = true;
    restoreInitialSession()
      .then((session) => {
        if (!active) return;
        if (session?.user && isValidActiveUser(session.user)) {
          setUser(normalizeAuthUserProfile(session.user));
        } else {
          clearInMemorySession({ clearHint: true });
          setUser(null);
        }
        setIsRestoringSession(false);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setIsRestoringSession(false);
      });

    return () => {
      active = false;
    };
  }, [initialRestoreNeeded]);

  const loginSuccess = useCallback((rawUser: AuthUser) => {
    const normalized = normalizeAuthUserProfile(rawUser);
    if (!isValidActiveUser(normalized)) {
      clearInMemorySession({ clearHint: true });
      setUser(null);
      return;
    }
    setUser(normalized);
  }, []);

  const updateUser = useCallback((rawUser: AuthUser) => {
    setUser((prev) => {
      const normalized = normalizeAuthUserProfile(rawUser, prev);
      if (!isValidActiveUser(normalized)) {
        clearInMemorySession({ clearHint: true });
        return null;
      }
      return normalized;
    });
  }, []);

  const logout = useCallback(async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logoutUser();
    } catch {
      // In-memory session is cleared in logoutUser() finally block
    } finally {
      setIsLoggingOut(false);
      setUser(null);
    }
  }, [isLoggingOut]);

  const isAuthenticated = Boolean(user && isValidActiveUser(user) && hasInMemorySession());
  const permissions = useMemo(() => getUserPermissions(user), [user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: isAuthenticated ? user : null,
      isAuthenticated,
      isRestoringSession,
      isLoggingOut,
      permissions,
      loginSuccess,
      updateUser,
      logout,
      setSessionExpiredCallback,
    }),
    [
      user,
      isAuthenticated,
      isRestoringSession,
      isLoggingOut,
      permissions,
      loginSuccess,
      updateUser,
      logout,
      setSessionExpiredCallback,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
