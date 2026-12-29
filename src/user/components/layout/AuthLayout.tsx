import type { ReactNode } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { AiHubLogo } from '../AiHubLogo';
import { IdeaPipelinePanel } from '../IdeaPipelinePanel';

interface AuthLayoutProps {
  activeStage: 1 | 2 | 3;
  ariaLabel: string;
  children: ReactNode;
}

export function AuthLayout({ activeStage, ariaLabel, children }: AuthLayoutProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <div className="desktop-auth-viewport min-h-[100dvh] h-auto w-full bg-light-surface text-light-on-surface font-body antialiased flex flex-col items-stretch justify-start p-0 lg:h-[100dvh] lg:overflow-hidden">
      {/* Main Auth Shell:
          - Mobile (0-639px): edge-to-edge full width/height, top-aligned, matching bg, safe-area padding, no border/shadow/radius/nested scroll
          - Tablet (640-1023px): full-screen white form panel, edge-to-edge, no floating card or gaps
          - Desktop (1024px+): full-bleed 45fr/55fr split fitting 100dvh with no nested card or outer gaps */}
      <main className="desktop-auth-split w-full min-h-[100dvh] h-auto lg:h-full lg:min-h-0 lg:max-w-full rounded-none bg-light-surface shadow-none border-0 overflow-visible lg:overflow-hidden grid grid-cols-1 lg:grid-cols-[minmax(0,45fr)_minmax(0,55fr)]">
        <IdeaPipelinePanel activeStage={activeStage} />

        <section
          aria-label={ariaLabel}
          className="desktop-auth-right relative bg-light-surface p-0 min-h-[100dvh] h-auto lg:h-full lg:min-h-0 flex flex-col justify-start sm:items-center sm:justify-center min-w-0"
        >
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme`}
            className="auth-theme-toggle absolute top-4 right-4 sm:top-5 sm:right-6 z-20 min-h-[2.25rem] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[0.5rem] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] text-[0.8125rem] font-semibold hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 transition-colors whitespace-nowrap shrink-0"
          >
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[1rem] text-[var(--accent-text)]"
            >
              {isDark ? 'light_mode' : 'dark_mode'}
            </span>
            <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
          </button>

          <div className="mobile-auth-card desktop-auth-card w-full h-auto sm:max-w-[var(--auth-max-width)] mx-auto bg-light-surface sm:p-0 flex flex-col gap-4 sm:gap-0 min-w-0">
            <AiHubLogo />
            {children}
          </div>
        </section>
      </main>
    </div>
  );
}
