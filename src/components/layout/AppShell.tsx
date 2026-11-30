import { useState } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { Compass, Search, BookOpen, Bookmark, Settings, PanelLeftClose, PanelLeftOpen, Palette } from 'lucide-react';
import { useThemeContext } from '@/contexts/ThemeContext';
import { ATLAS_THEMES } from '@/hooks/useTheme';
import { SplashScreen } from '@/components/common/SplashScreen';
import { cn } from '@/lib/utils';
import { MessageText } from '@/ui-v2/i18n';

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
  const [railCollapsed, setRailCollapsed] = useState(true);
  const [replaySplash, setReplaySplash] = useState(false);
  const { palette, setPalette } = useThemeContext();

  const currentTheme = ATLAS_THEMES.find((t) => t.id === palette) ?? ATLAS_THEMES[0];
  const cycleTheme = () => {
    const idx = ATLAS_THEMES.findIndex((t) => t.id === palette);
    const next = ATLAS_THEMES[(idx + 1) % ATLAS_THEMES.length];
    setPalette(next.id);
  };

  return (
    <div className="flex h-full flex-col lg:flex-row overflow-hidden bg-canvas">
      {replaySplash && <SplashScreen forceOpen onClose={() => setReplaySplash(false)} />}

      {/* Minimal Architectural Navigation Rail */}
      <nav
        aria-label="Primary navigation"
        className={cn(
          'hidden lg:flex lg:flex-col lg:shrink-0 border-r border-subtle bg-surface transition-[width] duration-200',
          railCollapsed ? 'w-[70px]' : 'w-52'
        )}
      >
        <div className={cn('flex items-center px-3 py-3.5 border-b border-subtle/60', railCollapsed ? 'justify-center' : 'justify-between')}>
          <button
            type="button"
            onClick={() => setReplaySplash(true)}
            title="Show SJEC ATLAS Welcome"
            className="flex items-center gap-2.5 min-w-0 text-left group"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-subtle bg-elevated text-atlas-accent shadow-xs group-hover:bg-atlas-accent group-hover:text-white transition-colors">
              <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 3L4 9v12h16V9l-8-6z" />
                <path d="M9 21v-6a3 3 0 0 1 6 0v6" />
              </svg>
            </span>
            {!railCollapsed && (
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-tight text-ink-primary truncate">
                  <MessageText source={"SJEC ATLAS"} /></div>
                <div className="text-[10px] text-ink-muted tracking-wide uppercase truncate">
                  <MessageText source={"Vamanjoor"} /></div>
              </div>
            )}
          </button>
          {!railCollapsed && (
            <button
              type="button"
              onClick={() => setRailCollapsed(true)}
              aria-label="Collapse navigation rail"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-elevated hover:text-ink-primary"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {railCollapsed && (
          <div className="flex justify-center pt-2 pb-1">
            <button
              type="button"
              onClick={() => setRailCollapsed(false)}
              aria-label="Expand navigation rail"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-elevated hover:text-ink-primary"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="mt-2 flex flex-1 flex-col gap-1 px-2">
          {navItems.map(({ to, icon: Icon, label }) => {
            const active = isExact(to, pathname);
            return (
              <NavLink
                key={to}
                to={to}
                title={railCollapsed ? label : undefined}
                aria-label={label}
                className={cn(
                  'relative flex items-center gap-3 rounded-lg px-3 min-h-[44px] text-sm font-medium transition-colors',
                  railCollapsed && 'justify-center px-0',
                  active
                    ? 'bg-elevated text-ink-primary font-semibold'
                    : 'text-ink-secondary hover:bg-elevated/60 hover:text-ink-primary'
                )}
              >
                {active && !railCollapsed && (
                  <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-atlas-accent" />
                )}
                <Icon className={cn('h-[18px] w-[18px] shrink-0', active && 'text-atlas-accent')} />
                {!railCollapsed && <span>{label}</span>}
              </NavLink>
            );
          })}
        </div>

        {/* Bottom Theme Palette Switcher */}
        <div className="border-t border-subtle/60 p-2">
          <button
            type="button"
            onClick={cycleTheme}
            aria-label={`Switch theme (${currentTheme.label})`}
            title={`Theme: ${currentTheme.label} — click to cycle`}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-lg px-2.5 min-h-[40px] text-xs font-medium text-ink-secondary hover:bg-elevated hover:text-ink-primary transition-colors',
              railCollapsed && 'justify-center px-0'
            )}
          >
            <Palette className="h-4 w-4 text-atlas-accent shrink-0" />
            {!railCollapsed && (
              <>
                <span className="truncate flex-1 text-left">{currentTheme.label}</span>
                <span
                  className="h-3 w-3 rounded-full border border-subtle shrink-0"
                  style={{ backgroundColor: currentTheme.swatches[1] }}
                />
              </>
            )}
          </button>
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 min-w-0 overflow-y-auto pb-16 lg:pb-0">
        <Outlet />
      </main>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 flex border-t border-subtle glass lg:hidden"
      >
        {navItems.map(({ to, icon: Icon, label }) => {
          const active = isExact(to, pathname);
          return (
            <NavLink
              key={to}
              to={to}
              className={cn(
                'relative flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-colors min-h-[56px]',
                active ? 'text-atlas-accent font-semibold' : 'text-ink-muted'
              )}
            >
              <Icon className={cn('h-5 w-5 transition-transform', active && 'scale-110')} />
              <span>{label}</span>
              {active && <span className="absolute top-1 left-1/2 -translate-x-1/2 h-0.5 w-4 rounded-full bg-atlas-accent" />}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
