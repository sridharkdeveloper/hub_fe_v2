import { useEffect } from 'react';
import { Dropdown, findDuplicateDropdownNames } from '../../shared/components/Dropdown';
import { isDevRoleSwitcherEnabled } from '../../shared/auth/permissions';
import { navigateAcrossPortal, ROUTES } from '../../shared/routing/routes';
import { DirectoryEmployee, HubSettings, NavSection, RoleSession, UserRole } from '../types';
import { MobileNavItem } from './BottomNav';
import { Avatar } from './DesignPrimitives';

interface DrawerProps {
  isOpen: boolean;
  items: MobileNavItem[];
  activeNav: NavSection;
  settings: HubSettings;
  session: RoleSession;
  employees: DirectoryEmployee[];
  onSwitchRole: (role: UserRole) => void;
  onSelectPersona: (employee: DirectoryEmployee) => void;
  onSelectNav: (nav: NavSection) => void;
  onClose: () => void;
  onLogout: () => void;
  isLoggingOut?: boolean;
  badges?: Partial<Record<NavSection, number>>;
}

const ROLES: UserRole[] = ['Admin', 'Captain', 'Member'];

export function Drawer({
  isOpen,
  items,
  activeNav,
  session,
  employees,
  onSwitchRole,
  onSelectPersona,
  onSelectNav,
  onClose,
  onLogout,
  isLoggingOut = false,
  badges = {},
}: DrawerProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="lg:hidden fixed inset-0 z-40 bg-backdrop backdrop-blur-sm flex justify-end"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Navigation drawer"
        className="bg-sidebar text-ink w-72 max-w-[85vw] h-[100dvh] flex flex-col justify-between p-5 border-l border-line overflow-y-auto pt-[calc(1.25rem+env(safe-area-inset-top))] pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-brand-tint text-brand-tint-ink font-label text-label-sm font-semibold border border-brand/30 whitespace-nowrap">
              <span className="material-symbols-outlined text-body-md">shield_person</span>
              <span>{session.role} Mode</span>
            </span>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation drawer"
              className="w-10 h-10 rounded-lg flex items-center justify-center text-ink-muted hover:bg-surface-subtle hover:text-ink transition-colors duration-150"
            >
              <span className="material-symbols-outlined text-headline-md">close</span>
            </button>
          </div>

          <nav aria-label="Mobile drawer navigation" className="space-y-1">
            {items
              .filter((item) => item.id !== 'workflow' && item.id !== 'settings')
              .map((item) => {
                const isActive = activeNav === item.id;
                const badgeCount = badges[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectNav(item.id);
                      onClose();
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative w-full min-h-[42px] flex items-center justify-between gap-3 px-3 py-2 rounded-lg font-label text-label-lg transition-colors duration-150 text-left ${
                      isActive
                        ? 'bg-nav-active-bg text-nav-active-ink font-semibold'
                        : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-brand"
                      />
                    )}
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`material-symbols-outlined text-headline-md shrink-0 ${
                          isActive ? 'text-brand-ink' : 'text-ink-subtle'
                        }`}
                      >
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof badgeCount === 'number' && badgeCount > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-label-sm leading-none font-semibold tabular-nums shrink-0 ${
                          isActive
                            ? 'bg-brand text-brand-on'
                            : 'bg-surface-subtle text-ink-muted border border-line'
                        }`}
                      >
                        {badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}

            {items.some((item) => item.id === 'workflow' || item.id === 'settings') && (
              <div className="pt-2 mt-2 border-t border-line space-y-1">
                <p className="px-3 pb-0.5 font-label text-label-sm text-ink-subtle">Administration</p>
                {items
                  .filter((item) => item.id === 'workflow' || item.id === 'settings')
                  .map((item) => {
                    const isActive = activeNav === item.id;
                    const badgeCount = badges[item.id];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectNav(item.id);
                          onClose();
                        }}
                        aria-current={isActive ? 'page' : undefined}
                        className={`relative w-full min-h-[42px] flex items-center justify-between gap-3 px-3 py-2 rounded-lg font-label text-label-lg transition-colors duration-150 text-left ${
                          isActive
                            ? 'bg-nav-active-bg text-nav-active-ink font-semibold'
                            : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
                        }`}
                      >
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-brand"
                          />
                        )}
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`material-symbols-outlined text-headline-md shrink-0 ${
                              isActive ? 'text-brand-ink' : 'text-ink-subtle'
                            }`}
                          >
                            {item.icon}
                          </span>
                          <span className="truncate">{item.label}</span>
                        </span>
                        {typeof badgeCount === 'number' && badgeCount > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-label-sm leading-none font-semibold tabular-nums shrink-0 ${
                              isActive
                                ? 'bg-brand text-brand-on'
                                : 'bg-surface-subtle text-ink-muted border border-line'
                            }`}
                          >
                            {badgeCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>
            )}
          </nav>
        </div>

        {/* Role Switcher & Active User Card */}
        <div className="pt-4 border-t border-line space-y-3">
          {import.meta.env.DEV && isDevRoleSwitcherEnabled() && (
            <div className="space-y-1.5">
              <p className="font-label text-[11px] text-ink-subtle font-medium">Test Role Switcher</p>
              <div className="grid grid-cols-3 gap-1 bg-surface-subtle p-1 rounded-lg border border-line">
                {ROLES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onSwitchRole(r)}
                    className={`py-1.5 rounded-md font-label text-[12px] transition-colors ${
                      session.role === r
                        ? 'bg-brand text-brand-on font-semibold'
                        : 'text-ink-muted hover:text-ink'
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
                  ariaLabel="Act as employee"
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

          <div className="bg-surface-subtle rounded-lg p-3 flex items-center gap-3 border border-line">
            <Avatar
              name={session.userName}
              size="md"
              accent={session.role === 'Admin' ? 'admin' : 'captain'}
            />
            <div className="min-w-0">
              <p className="font-label text-label-md font-semibold text-ink truncate">
                {session.userName}
              </p>
              <p className="font-label text-[11px] text-ink-muted truncate">
                {session.role} · {session.functionalTeam}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              navigateAcrossPortal(ROUTES.app.ideas);
            }}
            className="w-full min-h-[2.5rem] px-4 py-2 rounded-[0.5rem] border border-line bg-surface text-ink text-[0.875rem] font-semibold hover:bg-surface-subtle inline-flex items-center justify-between gap-2 transition-colors"
          >
            <span>Employee Portal</span>
            <span className="material-symbols-outlined text-[1rem] text-ink-muted" aria-hidden="true">
              open_in_new
            </span>
          </button>

          <button
            type="button"
            disabled={isLoggingOut}
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="w-full min-h-[2.5rem] px-4 py-2 rounded-[0.5rem] border border-line bg-surface text-ink text-[0.9375rem] font-semibold hover:bg-breached-bg hover:border-breached-border hover:text-breached-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 transition-colors disabled:opacity-60 disabled:pointer-events-none"
          >
            {isLoggingOut ? 'Logging out...' : 'Log out'}
          </button>
        </div>
      </aside>
    </div>
  );
}
