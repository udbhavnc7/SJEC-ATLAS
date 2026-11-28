import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { Compass, Search, BookOpen, Bookmark, Settings } from 'lucide-react';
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

  return (
    <div className="flex h-full flex-col lg:flex-row">
      {/* Desktop Rail */}
      <nav className="hidden lg:flex lg:flex-col lg:w-16 xl:w-56 lg:shrink-0 border-r border-subtle bg-surface">
        <div className="flex items-center gap-2 px-4 py-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-atlas-accent text-white text-xs font-bold">A</div>
          <span className="hidden xl:block text-sm font-semibold text-ink-primary">SJEC ATLAS</span>
        </div>
        <div className="mt-2 flex flex-1 flex-col gap-0.5 px-2">
          {navItems.map(({ to, icon: Icon, label }) => {
            const active = isExact(to, pathname);
            return (
              <NavLink
                key={to}
                to={to}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-atlas-accent/10 text-atlas-accent'
                    : 'text-ink-secondary hover:bg-elevated hover:text-ink-primary'
                )}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="hidden xl:block">{label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto pb-16 lg:pb-0">
        <Outlet />
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex border-t border-subtle bg-surface/95 backdrop-blur-md lg:hidden safe-area-bottom">
        {navItems.map(({ to, icon: Icon, label }) => {
          const active = isExact(to, pathname);
          return (
            <NavLink
              key={to}
              to={to}
              className={cn(
                'flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium transition-colors min-h-[52px]',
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
