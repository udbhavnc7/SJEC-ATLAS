import { lazy, Suspense, useEffect, useReducer, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Bookmark, Compass, Footprints, GraduationCap, MapPin, Settings } from 'lucide-react';
import { useThemeContext } from '@/contexts/ThemeContext';
import { isFeatureEnabled } from '@/config/flags';
import { BottomSheet, EmptyState, OfflineBanner, SearchField } from './components';
import { appModeFromUrl, appModeReducer } from './appMode';
import { UiV2ShellProvider } from './ShellContext';
import { LanguageFirstOnboarding } from './LanguageFirstOnboarding';
import { getOnboardingPreferences } from './languages';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { LocaleProvider, LocaleUseIndicator, MessageText, useLocale } from './i18n';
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

const WalkCompanionPage = lazy(() => import('@/features/walk/WalkCompanionPage'));

export function WalkEntry() {
  const location = useLocation();
  if (isFeatureEnabled('walk_mode', location.search)) {
    return (
      <Suspense fallback={<div className="atlas-v2-shell__loading" role="status"><MessageText source="Loading walk companion…" /></div>}>
        <WalkCompanionPage />
      </Suspense>
    );
  }
  return (
    <div className="atlas-v2-shell__walk">
      <div className="atlas-v2-shell__walk-card">
        <BottomSheet title="Walk companion" snap="half">
          <EmptyState
            title="Voice guidance is not ready"
            description="Step-by-step guidance will appear here when a supported route is available."
            action={<NavLink className="atlas-v2-button" to="/"><MessageText source="Return to Explore" /></NavLink>}
          />
        </BottomSheet>
      </div>
    </div>
  );
}

export default function AppShellV2() {
  return <LocaleProvider><AppShellV2Content /></LocaleProvider>;
}

function AppShellV2Content() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { resolved } = useThemeContext();
  const { locale, translate } = useLocale();
  const isOnline = useOnlineStatus();
  const [reducedMode, dispatch] = useReducer(
    appModeReducer,
    undefined,
    () => appModeFromUrl(window.location.pathname, window.location.search)
  );
  const routeMode = appModeFromUrl(location.pathname, location.search);
  const mode = JSON.stringify(reducedMode) === JSON.stringify(routeMode) ? reducedMode : routeMode;
  const [onboardingComplete, setOnboardingComplete] = useState(() => getOnboardingPreferences().complete);
  const [query, setQuery] = useState(() => searchParams.get('q') ?? '');
  const showChrome = !chromeHiddenModes.has(mode.type);
  const showSearch = showChrome && mode.type !== 'searchResults' && mode.type !== 'settings';
  const isWalk = mode.type === 'walkCompanion';

  useEffect(() => {
    dispatch({ type: 'urlSync', mode: appModeFromUrl(location.pathname, location.search) });
  }, [location.pathname, location.search]);

  useEffect(() => {
    setQuery(new URLSearchParams(location.search).get('q') ?? '');
  }, [location.search]);

  const preservedFlags = searchParams.getAll('flags');
  const onSearch = () => {
    const text = query.trim();
    if (location.pathname === '/directory') {
      const next = new URLSearchParams(location.search);
      if (text) next.set('q', text);
      else next.delete('q');
      navigate({ pathname: '/directory', search: next.size ? `?${next.toString()}` : '' }, { replace: true });
      return;
    }
    if (!text) return;
    const next = new URLSearchParams({ q: text });
    preservedFlags.forEach((flag) => next.append('flags', flag));
    navigate({ pathname: '/search', search: `?${next.toString()}` });
  };

  return (
    <UiV2ShellProvider>
      <div className="atlas-v2 atlas-v2-shell" data-theme={resolved} data-locale={locale} lang={locale} data-app-mode={mode.type} data-testid="atlas-v2-app-shell">
        <div className="atlas-v2-shell__chrome" data-immersive={!showChrome} data-testid="atlas-v2-shell-chrome">
          <header className="atlas-v2-shell__header">
            <div className="atlas-v2-shell__brand" aria-label={translate('SJEC ATLAS, Vamanjoor')}>
              <MapPin aria-hidden="true" size={20} />
              <span><strong><MessageText source="SJEC ATLAS" /></strong><small><MessageText source="Vamanjoor campus" /></small></span>
            </div>
            <LocaleUseIndicator />
            {showSearch && (
              <div className="atlas-v2-shell__search">
                <SearchField
                  label={translate('Search campus places and rooms')}
                  placeholder={translate('Search blocks, rooms, or services')}
                  value={query}
                  onChange={setQuery}
                  onSubmit={onSearch}
                />
              </div>
            )}
            {mode.type === 'saved' && (
              <NavLink className="atlas-v2-shell__settings" to={navHref('/settings', searchParams)} aria-label={translate('Open settings')}>
                <Settings aria-hidden="true" size={18} />
                <span><MessageText source="Settings" /></span>
              </NavLink>
            )}
          </header>

          {showChrome && !isWalk && (
            <nav className="atlas-v2-shell__nav" aria-label={translate('Primary navigation')} data-testid="atlas-v2-primary-nav">
              {navItems.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={navHref(to, searchParams)}
                  aria-current={isActive(to, location.pathname) ? 'page' : undefined}
                  className={({ isActive: active }) => `atlas-v2-shell__nav-item${active ? ' is-active' : ''}`}
                >
                  <Icon aria-hidden="true" size={18} />
                <span>{translate(label)}</span>
                </NavLink>
              ))}
            </nav>
          )}
        </div>

        {!isOnline && (
          <div className="atlas-v2-shell__offline">
          <OfflineBanner message={translate('Offline — cached campus information remains available; live services may be limited.')} />
          </div>
        )}

        <main className="atlas-v2-shell__main">
          <div className={`atlas-v2-screen atlas-v2-screen--${mode.type}`} data-ui-screen={mode.type}>
            <Suspense fallback={<div className="atlas-v2-shell__loading" role="status"><MessageText source={"Loading campus view…"} /></div>}>
              {onboardingComplete
                ? <Outlet />
                : <div className="atlas-v2-shell__loading" role="status"><MessageText source="Choose a preferred guidance language to open the map." /></div>}
            </Suspense>
          </div>
        </main>
        <LanguageFirstOnboarding onComplete={() => setOnboardingComplete(true)} />
      </div>
    </UiV2ShellProvider>
  );
}
