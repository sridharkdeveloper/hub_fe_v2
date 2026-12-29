import { useState, type ReactNode } from 'react';
import type { AuthUser } from '../../api/authApi';
import { useTheme } from '../../hooks/useTheme';
import { AiHubLogo } from '../AiHubLogo';
import { getInitials } from '../workspace/workspaceUtils';

export interface AppNavItem {
  key: string;
  label: string;
}

interface AppLayoutProps {
  navItems: readonly AppNavItem[];
  activeNavKey: string;
  onNavChange: (key: string) => void;
  user: AuthUser;
  onLogout: () => void;
  isLoggingOut?: boolean;
  children: ReactNode;
}

export function AppLayout({
  navItems,
  activeNavKey,
  onNavChange,
  user,
  onLogout,
  isLoggingOut = false,
  children,
}: AppLayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  const initials = getInitials(user.userName || user.email || '?');

  return (
    <div className="app-shell-viewport min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden w-full bg-[var(--page-bg)] text-[var(--text)] font-body antialiased flex flex-col">
      {/* Shared Top Navigation styled like the admin header:
          - Desktop (1024px+): compact single-row bar with logo, nav pills, user chip, theme toggle, Log out
          - Mobile & Tablet (0-1023px): logo + theme toggle + hamburger drawer */}
      <header className="sticky top-0 lg:static bg-[var(--surface)] border-b border-[var(--border)] shadow-[var(--shadow-header)] z-30 w-full shrink-0 pt-[env(safe-area-inset-top)]">
        <div className="app-header-inner w-full px-4 sm:px-6 lg:px-8 xl:px-10 lg:max-w-[min(100%,var(--container-app-max))] lg:mx-auto min-h-[3.75rem] py-2 flex items-center justify-between gap-3 lg:gap-4 min-w-0">
          <div className="flex items-center gap-4 xl:gap-6 min-w-0">
            <AiHubLogo compact />

            <nav
              aria-label="Primary navigation"
              className="hidden lg:flex items-center gap-1.5 min-w-0"
            >
              {navItems.map((item) => {
                const isActive = activeNavKey === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onNavChange(item.key)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`min-h-[2.25rem] inline-flex items-center px-3 py-1.5 rounded-[0.5rem] text-[0.875rem] font-semibold whitespace-nowrap shrink-0 border transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 ${
                      isActive
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-soft-border)] text-[var(--accent-text)]'
                        : 'border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="hidden lg:flex items-center gap-2.5 shrink-0 min-w-0">
            {/* User chip */}
            <div
              className="min-h-[2.25rem] inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border)] shrink-0 max-w-[14rem]"
              title={user.userName}
            >
              <span
                aria-hidden="true"
                className="w-6 h-6 rounded-full bg-[var(--accent)] text-[var(--accent-on)] text-[0.6875rem] font-bold inline-flex items-center justify-center shrink-0"
              >
                {initials}
              </span>
              <span className="text-[0.8125rem] font-semibold text-[var(--text)] truncate">
                {user.userName}
              </span>
            </div>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme`}
              className="min-h-[2.25rem] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[0.5rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] text-[0.8125rem] font-semibold hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 transition-colors whitespace-nowrap shrink-0"
            >
              <span
                aria-hidden="true"
                className="material-symbols-outlined text-[1rem] text-[var(--accent-text)]"
              >
                {isDark ? 'light_mode' : 'dark_mode'}
              </span>
              <span>{isDark ? 'Light' : 'Dark'}</span>
            </button>

            {/* Log out */}
            <button
              type="button"
              onClick={onLogout}
              disabled={isLoggingOut}
              className="min-h-[2.25rem] inline-flex items-center justify-center px-3.5 py-1.5 rounded-[0.5rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] text-[0.8125rem] font-semibold hover:bg-[var(--danger-bg)] hover:border-[var(--danger-border)] hover:text-[var(--danger-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 transition-colors disabled:opacity-60 disabled:pointer-events-none whitespace-nowrap shrink-0"
            >
              {isLoggingOut ? 'Logging out...' : 'Log out'}
            </button>
          </div>

          {/* Mobile & Tablet Actions (0-1023px) */}
          <div className="lg:hidden flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme`}
              className="min-h-[2.5rem] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[0.5rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] text-[0.8125rem] font-semibold hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40"
            >
              <span
                aria-hidden="true"
                className="material-symbols-outlined text-[1rem] text-[var(--accent-text)]"
              >
                {isDark ? 'light_mode' : 'dark_mode'}
              </span>
              <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-expanded={drawerOpen}
              aria-controls="app-drawer-nav"
              aria-label={drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="min-w-[2.5rem] min-h-[2.5rem] inline-flex items-center justify-center rounded-[0.5rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40"
            >
              <span className="material-symbols-outlined text-[1.375rem]">
                {drawerOpen ? 'close' : 'menu'}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile & Tablet Navigation Drawer (0-1023px) */}
        {drawerOpen && (
          <nav
            id="app-drawer-nav"
            aria-label="Mobile and tablet navigation"
            className="lg:hidden border-t border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6 md:px-8 py-4 flex flex-col gap-1.5"
          >
            {navItems.map((item) => {
              const isActive = activeNavKey === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    onNavChange(item.key);
                    setDrawerOpen(false);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full min-h-[2.5rem] px-3 rounded-[0.5rem] border text-left text-[0.9375rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 ${
                    isActive
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-soft-border)] text-[var(--accent-text)]'
                      : 'border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            <div className="pt-3 mt-1 border-t border-[var(--border)] flex flex-col gap-3">
              <div className="inline-flex items-center gap-2.5 px-1">
                <span
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full bg-[var(--accent)] text-[var(--accent-on)] text-[0.75rem] font-bold inline-flex items-center justify-center shrink-0"
                >
                  {initials}
                </span>
                <span className="text-[0.875rem] font-semibold text-[var(--text)] truncate">
                  {user.userName}
                </span>
              </div>
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={() => {
                  setDrawerOpen(false);
                  onLogout();
                }}
                className="w-full min-h-[2.5rem] px-4 py-2 rounded-[0.5rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] text-[0.9375rem] font-semibold hover:bg-[var(--danger-bg)] hover:border-[var(--danger-border)] hover:text-[var(--danger-text)] disabled:opacity-60 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40"
              >
                {isLoggingOut ? 'Logging out...' : 'Log out'}
              </button>
            </div>
          </nav>
        )}
      </header>

      {/* Shared Responsive Content Container:
          - Mobile & Tablet (0-1023px): full width, normal document flow with no nested scrollbars
          - Desktop (1024px+): only main scrolls inside 100dvh shell, centered content */}
      <main className="flex-1 w-full bg-[var(--page-bg)] lg:min-h-0 lg:overflow-y-auto lg:overflow-x-hidden min-w-0">
        <div className="app-content-inner w-full px-4 py-5 sm:px-6 sm:py-6 lg:px-8 xl:px-10 lg:py-7 lg:max-w-[min(100%,var(--container-app-max))] lg:mx-auto flex flex-col gap-5 sm:gap-6 min-w-0">
          {children}
        </div>
      </main>
    </div>
  );
}
