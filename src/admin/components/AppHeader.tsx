import { useEffect, useRef, useState } from 'react';
import { Dropdown, findDuplicateDropdownNames } from '../../shared/components/Dropdown';
import { isDevRoleSwitcherEnabled } from '../../shared/auth/permissions';
import { navigateAcrossPortal, ROUTES } from '../../shared/routing/routes';
import { AI_HUB_LOGO_URL } from '../data/seedData';
import { DirectoryEmployee, HubSettings, NavSection, RoleSession, UserRole } from '../types';
import { ThemeMode } from '../utils/theme';
import { MobileNavItem } from './BottomNav';
import { Avatar } from './DesignPrimitives';
import { Drawer } from './Drawer';

interface AppHeaderProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  settings: HubSettings;
  session: RoleSession;
  employees: DirectoryEmployee[];
  onSwitchRole: (role: UserRole) => void;
  onSelectPersona: (employee: DirectoryEmployee) => void;
  badges?: Partial<Record<NavSection, number>>;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onLogout: () => void;
  isLoggingOut?: boolean;
}

export const NAV_ITEMS: MobileNavItem[] = [
  { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: 'dashboard' },
  { id: 'ideas', label: 'Idea Approvals', shortLabel: 'Ideas', icon: 'lightbulb' },
  { id: 'projects', label: 'Projects', shortLabel: 'Projects', icon: 'rocket_launch' },
  { id: 'teams', label: 'Teams', shortLabel: 'Teams', icon: 'groups' },
  { id: 'documents', label: 'Documents', shortLabel: 'Docs', icon: 'description' },
  { id: 'directory', label: 'Directory', shortLabel: 'Directory', icon: 'badge' },
  { id: 'workflow', label: 'Workflow Settings', shortLabel: 'Workflow', icon: 'tune' },
  { id: 'settings', label: 'Hub Settings', shortLabel: 'Settings', icon: 'settings' },
];

const SETTINGS_DESCRIPTIONS: Record<'workflow' | 'settings', string> = {
  workflow: 'Stages, SLAs & gate rules',
  settings: 'Branding, domains & defaults',
};

const chip =
  'min-h-[2.25rem] inline-flex items-center gap-2 rounded-[0.5rem] border border-line bg-surface text-ink text-[0.8125rem] font-semibold hover:bg-surface-hover transition-colors whitespace-nowrap shrink-0';

export function AppHeader({
  activeNav,
  onSelectNav,
  settings,
  session,
  employees,
  onSwitchRole,
  onSelectPersona,
  badges = {},
  theme,
  onToggleTheme,
  onLogout,
  isLoggingOut = false,
}: AppHeaderProps) {
  const [logoFailed, setLogoFailed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);
  const settingsBtnRef = useRef<HTMLButtonElement>(null);
  const isDark = theme === 'dark';
  const logo = settings.logoUrl || AI_HUB_LOGO_URL;

  const primaryNavItems = NAV_ITEMS.filter((item) => item.id !== 'workflow' && item.id !== 'settings');
  const settingsNavItems = NAV_ITEMS.filter(
    (item): item is MobileNavItem & { id: 'workflow' | 'settings' } =>
      item.id === 'workflow' || item.id === 'settings',
  );
  const isSettingsActive = activeNav === 'workflow' || activeNav === 'settings';
  const settingsBadgeTotal = settingsNavItems.reduce((sum, item) => sum + (badges[item.id] ?? 0), 0);

  useEffect(() => setLogoFailed(false), [settings.logoUrl]);

  useEffect(() => {
    if (!accountOpen) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key === 'Escape') setAccountOpen(false);
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-dropdown-portal="true"]')) return;
      if (!accountRef.current?.contains(target)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [accountOpen]);

  useEffect(() => {
    if (!settingsOpen) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key === 'Escape') {
          setSettingsOpen(false);
          settingsBtnRef.current?.focus();
        }
      } else if (!settingsRef.current?.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [settingsOpen]);

  const select = (id: NavSection) => {
    onSelectNav(id);
    setDrawerOpen(false);
    setSettingsOpen(false);
  };

  const showDevSwitcher = import.meta.env.DEV && isDevRoleSwitcherEnabled();

  return (
    <>
      <header className="sticky top-0 lg:static z-30 w-full shrink-0 bg-surface border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="mx-auto w-full max-w-[112.5rem] px-3 sm:px-6 lg:px-8 xl:px-10">
          <div className="h-[3.75rem] flex items-center justify-between gap-2 md:gap-3 min-w-0">
            <div className="flex items-center gap-1.5 md:gap-2 min-w-0">
              {logo && !logoFailed ? (
                <img
                  src={logo}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="h-7 w-7 md:h-8 md:w-8 rounded-lg border border-line bg-surface dark:bg-surface-elevated object-contain p-0.5 shrink-0"
                />
              ) : (
                <span className="material-symbols-outlined text-brand-ink text-[1.375rem] md:text-[1.5rem] shrink-0">hub</span>
              )}
              <span className="font-headline font-extrabold text-[0.9375rem] md:text-[1rem] text-ink truncate">{settings.hubName}</span>
              <span className="px-1.5 md:px-2 py-0.5 rounded-full bg-brand-tint text-brand-tint-ink text-[0.6875rem] font-semibold border border-brand/30 shrink-0">
                {session.role}
              </span>
            </div>

            <div className="flex items-center gap-2 lg:gap-2.5 shrink-0">
              <div ref={accountRef} className="relative hidden lg:block">
                <button
                  type="button"
                  aria-expanded={accountOpen}
                  aria-label={showDevSwitcher ? 'Account and test role' : 'Account menu'}
                  onClick={() => {
                    setSettingsOpen(false);
                    setAccountOpen((v) => !v);
                  }}
                  className={`${chip} !rounded-full pl-1.5 pr-2`}
                >
                  <Avatar name={session.userName} size="xs" accent={session.role === 'Admin' ? 'admin' : 'captain'} />
                  <span className="max-w-[12rem] truncate">{session.userName}</span>
                  <span className="material-symbols-outlined text-[1.125rem] text-ink-muted">expand_more</span>
                </button>
                {accountOpen && (
                  <div className="absolute right-0 top-full mt-2 w-72 pm-modal-surface rounded-2xl p-3 space-y-3 z-40">
                    <div className="min-w-0">
                      <p className="text-[0.875rem] font-semibold text-ink truncate">{session.userName}</p>
                      <p className="text-[0.75rem] text-ink-muted truncate">
                        {session.role === 'Admin' ? settings.adminTitle : `${session.role} · ${session.functionalTeam}`}
                      </p>
                      <p className="text-[0.75rem] text-ink-subtle truncate">{session.userEmail}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        navigateAcrossPortal(ROUTES.app.ideas);
                      }}
                      className="w-full min-h-[2.25rem] px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink text-[0.8125rem] font-semibold inline-flex items-center justify-between gap-2 transition-colors"
                    >
                      <span>Employee Portal (Read-Only)</span>
                      <span className="material-symbols-outlined text-[1rem] text-ink-muted" aria-hidden="true">
                        open_in_new
                      </span>
                    </button>

                    {showDevSwitcher && (
                      <div className="space-y-1.5 pt-2 border-t border-line">
                        <p className="text-[0.75rem] font-medium text-ink-muted">Role switcher (test modes)</p>
                        <div role="group" aria-label="Switch testing role" className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-surface-subtle border border-line">
                          {(['Admin', 'Captain', 'Member'] as UserRole[]).map((r) => (
                            <button
                              key={r}
                              type="button"
                              aria-pressed={session.role === r}
                              onClick={() => onSwitchRole(r)}
                              className={`py-1.5 rounded-lg text-[0.8125rem] ${
                                session.role === r ? 'bg-brand text-brand-on font-semibold' : 'text-ink-muted hover:text-ink'
                              }`}
                            >
                              {r}
                            </button>
                          ))}
                        </div>
                        {session.role !== 'Admin' && (
                          <Dropdown
                            size="sm"
                            searchable
                            searchPlaceholder="Search employees..."
                            ariaLabel="Select active employee persona"
                            value={session.userEmail}
                            onChange={(nextEmail) => {
                              const emp = employees.find((x) => x.email === nextEmail);
                              if (emp) onSelectPersona(emp);
                            }}
                            options={(() => {
                              const activeEmps = employees.filter((e) => !e.isArchived);
                              const dupNames = findDuplicateDropdownNames(
                                activeEmps.map((e) => e.name),
                              );
                              return activeEmps.map((emp) => ({
                                value: emp.email,
                                label: emp.name,
                                secondaryText: emp.functionalTeam,
                                tertiaryText: dupNames.has(emp.name.trim().toLowerCase())
                                  ? emp.email
                                  : undefined,
                                avatarName: emp.name,
                                keywords: `${emp.email} ${emp.functionalTeam}`,
                              }));
                            })()}
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme`}
                className={`${chip} min-w-[2.5rem] min-h-[2.5rem] lg:min-h-[2.25rem] justify-center px-2.5 lg:px-3`}
              >
                <span className="material-symbols-outlined text-[1rem] text-brand-ink">
                  {isDark ? 'light_mode' : 'dark_mode'}
                </span>
                <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
              </button>

              <button
                type="button"
                onClick={onLogout}
                disabled={isLoggingOut}
                className="hidden lg:inline-flex min-h-[2.25rem] items-center justify-center px-3.5 py-1.5 rounded-[0.5rem] border border-line bg-surface text-ink text-[0.8125rem] font-semibold hover:bg-breached-bg hover:border-breached-border hover:text-breached-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 transition-colors disabled:opacity-60 disabled:pointer-events-none whitespace-nowrap shrink-0"
              >
                {isLoggingOut ? 'Logging out...' : 'Log out'}
              </button>

              <button
                type="button"
                onClick={() => setDrawerOpen((v) => !v)}
                aria-expanded={drawerOpen}
                aria-label={drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
                className={`${chip} lg:!hidden min-w-[2.5rem] min-h-[2.5rem] justify-center`}
              >
                <span className="material-symbols-outlined text-[1.375rem]">{drawerOpen ? 'close' : 'menu'}</span>
              </button>
            </div>
          </div>

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-1 min-w-0 overflow-x-auto no-scrollbar">
              {primaryNavItems.map((item) => {
                const active = activeNav === item.id;
                const count = badges[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => select(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`min-h-[2.25rem] inline-flex items-center gap-1.5 px-2.5 xl:px-3 rounded-[0.5rem] border text-[0.875rem] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-nav-active-bg border-brand/40 text-nav-active-ink'
                        : 'border-transparent text-ink-muted hover:bg-surface-subtle hover:text-ink'
                    }`}
                  >
                    <span className="xl:hidden">{item.shortLabel}</span>
                    <span className="hidden xl:inline">{item.label}</span>
                    {typeof count === 'number' && count > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-surface-subtle border border-line text-[0.6875rem] leading-none tabular-nums">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div ref={settingsRef} className="relative shrink-0">
              <button
                ref={settingsBtnRef}
                type="button"
                aria-haspopup="menu"
                aria-expanded={settingsOpen}
                onClick={() => {
                  setAccountOpen(false);
                  setSettingsOpen((v) => !v);
                }}
                className={`min-h-[2.25rem] inline-flex items-center gap-1.5 px-2.5 xl:px-3 rounded-[0.5rem] border text-[0.875rem] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  isSettingsActive
                    ? 'bg-nav-active-bg border-brand/40 text-nav-active-ink'
                    : 'border-transparent text-ink-muted hover:bg-surface-subtle hover:text-ink'
                }`}
              >
                <span className="material-symbols-outlined text-[1.125rem]" aria-hidden="true">
                  settings
                </span>
                <span>Settings</span>
                {settingsBadgeTotal > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-surface-subtle border border-line text-[0.6875rem] leading-none tabular-nums">
                    {settingsBadgeTotal}
                  </span>
                )}
                <span
                  className={`material-symbols-outlined text-[1.125rem] transition-transform duration-150 ${
                    settingsOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                >
                  expand_more
                </span>
              </button>

              {settingsOpen && (
                <div
                  role="menu"
                  aria-label="Settings sections"
                  className="absolute right-0 top-full mt-2 w-72 pm-modal-surface rounded-xl p-1.5 z-40 space-y-1"
                >
                  {settingsNavItems.map((item) => {
                    const active = activeNav === item.id;
                    const count = badges[item.id];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        aria-current={active ? 'page' : undefined}
                        onClick={() => select(item.id)}
                        className={`w-full flex items-start gap-2.5 px-3 py-2.5 rounded-lg text-left transition-colors ${
                          active
                            ? 'bg-nav-active-bg text-nav-active-ink'
                            : 'text-ink hover:bg-surface-subtle'
                        }`}
                      >
                        <span
                          className={`material-symbols-outlined text-[1.25rem] mt-0.5 shrink-0 ${
                            active ? 'text-brand-ink' : 'text-ink-muted'
                          }`}
                          aria-hidden="true"
                        >
                          {item.icon}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-label text-label-md font-semibold truncate">{item.label}</span>
                            {typeof count === 'number' && count > 0 && (
                              <span className="px-1.5 py-0.5 rounded-md bg-surface-subtle border border-line text-[0.6875rem] leading-none tabular-nums">
                                {count}
                              </span>
                            )}
                          </div>
                          <p className="font-body text-label-sm text-ink-muted mt-0.5">
                            {SETTINGS_DESCRIPTIONS[item.id]}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>
        </div>
      </header>

      <Drawer
        isOpen={drawerOpen}
        items={NAV_ITEMS}
        activeNav={activeNav}
        settings={settings}
        session={session}
        employees={employees}
        onSwitchRole={onSwitchRole}
        onSelectPersona={onSelectPersona}
        onSelectNav={select}
        onClose={() => setDrawerOpen(false)}
        onLogout={onLogout}
        isLoggingOut={isLoggingOut}
        badges={badges}
      />
    </>
  );
}
