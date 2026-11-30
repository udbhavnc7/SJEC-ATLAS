import { Suspense, useEffect, useReducer, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Bookmark, Compass, Footprints, GraduationCap, MapPin, Settings } from 'lucide-react';
import { useThemeContext } from '@/contexts/ThemeContext';
import { BottomSheet, EmptyState, SearchField } from './components';
import { appModeFromUrl, appModeReducer } from './appMode';
import { UiV2ShellProvider } from './ShellContext';
import './tokens.css';

const navItems = [
  { to: '/', label: 'Explore', icon: Compass, mode: 'explore' },
  { to: '/directory', label: 'Directory', icon: GraduationCap, mode: 'directory' },
  { to: '/walk', label: 'Walk', icon: Footprints, mode: 'walkCompanion' },
  { to: '/saved', label: 'Saved', icon: Bookmark, mode: 'saved' },
] as const;

const chromeHiddenModes = new Set([
  'placeSelected', 'routePreview', 'navigating', 'walkCompanion', 'buildingView', 'locationConfirm', 'arrived',
]);

function isActive(to: string, pathname: string) {
  return to === '/' ? pathname === '/' : pathname.startsWith(to);
}

function navHref(to: string, currentParams: URLSearchParams) {
  const url = new URL(to, window.location.origin);
  for (const flag of currentParams.getAll('flags')) url.searchParams.append('flags', flag);
  return `${url.pathname}${url.search}`;
}

export function WalkEntry() {
  return (
    <div className="atlas-v2-shell__walk">
      <div className="atlas-v2-shell__walk-card">
        <BottomSheet title="Walk companion" snap="half">
          <EmptyState
            title="Voice guidance is not ready"
            description="Step-by-step guidance will appear here when a supported route is available."
            action={<NavLink className="atlas-v2-button" to="/">Return to Explore</NavLink>}
          />
        </BottomSheet>
      </div>
    </div>
  );
}

export default function AppShellV2() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { resolved } = useThemeContext();
  const [reducedMode, dispatch] = useReducer(
    appModeReducer,
    undefined,
    () => appModeFromUrl(window.location.pathname, window.location.search)
  );
  const routeMode = appModeFromUrl(location.pathname, location.search);
  const mode = JSON.stringify(reducedMode) === JSON.stringify(routeMode) ? reducedMode : routeMode;
  const [query, setQuery] = useState('');
  const showChrome = !chromeHiddenModes.has(mode.type);
  const showSearch = showChrome && mode.type !== 'searchResults';
  const isWalk = mode.type === 'walkCompanion';

  useEffect(() => {
    dispatch({ type: 'urlSync', mode: appModeFromUrl(location.pathname, location.search) });
  }, [location.pathname, location.search]);

  const preservedFlags = searchParams.getAll('flags');
  const onSearch = () => {
    const text = query.trim();
    if (!text) return;
    const next = new URLSearchParams({ q: text });
    preservedFlags.forEach((flag) => next.append('flags', flag));
    navigate({ pathname: '/search', search: `?${next.toString()}` });
  };

  return (
    <UiV2ShellProvider>
      <div className="atlas-v2 atlas-v2-shell" data-theme={resolved} data-app-mode={mode.type} data-testid="atlas-v2-app-shell">
        <div className="atlas-v2-shell__chrome" data-testid="atlas-v2-shell-chrome">
          <header className="atlas-v2-shell__header">
            <div className="atlas-v2-shell__brand" aria-label="SJEC ATLAS, Vamanjoor">
              <MapPin aria-hidden="true" size={20} />
              <span><strong>SJEC ATLAS</strong><small>Vamanjoor campus</small></span>
            </div>
            {showSearch && (
              <div className="atlas-v2-shell__search">
                <SearchField
                  label="Search campus places and rooms"
                  placeholder="Search blocks, rooms, or services"
                  value={query}
                  onChange={setQuery}
                  onSubmit={onSearch}
                />
              </div>
            )}
            {mode.type === 'saved' && (
              <NavLink className="atlas-v2-shell__settings" to={navHref('/settings', searchParams)} aria-label="Open settings">
                <Settings aria-hidden="true" size={18} />
                <span>Settings</span>
              </NavLink>
            )}
          </header>

          {showChrome && !isWalk && (
            <nav className="atlas-v2-shell__nav" aria-label="Primary navigation" data-testid="atlas-v2-primary-nav">
              {navItems.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={navHref(to, searchParams)}
                  aria-current={isActive(to, location.pathname) ? 'page' : undefined}
                  className={({ isActive: active }) => `atlas-v2-shell__nav-item${active ? ' is-active' : ''}`}
                >
                  <Icon aria-hidden="true" size={18} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          )}
        </div>

        <main className="atlas-v2-shell__main">
          <Suspense fallback={<div className="atlas-v2-shell__loading" role="status">Loading campus view…</div>}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </UiV2ShellProvider>
  );
}
