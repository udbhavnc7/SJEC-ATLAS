import { useState } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { Compass, Search, BookOpen, Bookmark, Settings, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { cn } from '@/lib/utils';

const navItems = [
  { to: '/', icon: Compass, label: 'Explore' },
  { to: '/search', icon: Search, label: 'Search' },
  { to: '/directory', icon: BookOpen, label: 'Directory' },
  { to: '/saved', icon: Bookmark, label: 'Saved' },
  { to: '/settings', icon: Settings, label: 'Settings' },
] as const;

function isExact(to: string, pathname: string) {
  if (to === '/') return pathname === '/';
  return pathname.startsWith(to);
}

export function AppShell() {
  const { pathname } = useLocation();
  const [railCollapsed, setRailCollapsed] = useState(false);

  return (
    <div className="flex h-full flex-col lg:flex-row overflow-hidden">
      {/* Desktop Collapsible Navigation Rail */}
      <nav
        aria-label="Primary navigation"
        className={cn(
          'hidden lg:flex lg:flex-col lg:shrink-0 border-r border-subtle bg-surface transition-[width] duration-200',
          railCollapsed ? 'w-[72px]' : 'w-52'
        )}
      >
        <div className={cn('flex items-center px-3 py-3.5', railCollapsed ? 'justify-center' : 'justify-between')}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-atlas-accent text-white text-sm font-bold">
              A
            </div>
            {!railCollapsed && (
              <span className="text-sm font-bold tracking-tight text-ink-primary truncate">
                SJEC ATLAS
              </span>
            )}
          </div>
          {!railCollapsed && (
            <button
              type="button"
              onClick={() => setRailCollapsed(true)}
              aria-label="Collapse navigation rail"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-elevated hover:text-ink-primary"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {railCollapsed && (
          <div className="flex justify-center pb-2">
            <button
              type="button"
              onClick={() => setRailCollapsed(false)}
              aria-label="Expand navigation rail"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-muted hover:bg-elevated hover:text-ink-primary"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="mt-1 flex flex-1 flex-col gap-1 px-2">
          {navItems.map(({ to, icon: Icon, label }) => {
            const active = isExact(to, pathname);
            return (
              <NavLink
                key={to}
                to={to}
                title={railCollapsed ? label : undefined}
                aria-label={label}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 min-h-[44px] text-sm font-medium transition-colors',
                  railCollapsed && 'justify-center px-0',
                  active
                    ? 'bg-atlas-accent/10 text-atlas-accent'
                    : 'text-ink-secondary hover:bg-elevated hover:text-ink-primary'
                )}
              >
                <Icon className="h-5 w-5 shrink-0" />
                {!railCollapsed && <span>{label}</span>}
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 min-w-0 overflow-y-auto pb-16 lg:pb-0">
        <Outlet />
      </main>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 flex border-t border-subtle bg-surface/95 backdrop-blur-md lg:hidden"
      >
        {navItems.map(({ to, icon: Icon, label }) => {
          const active = isExact(to, pathname);
          return (
            <NavLink
              key={to}
              to={to}
              className={cn(
                'flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-colors min-h-[56px]',
                active ? 'text-atlas-accent' : 'text-ink-muted'
              )}
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
