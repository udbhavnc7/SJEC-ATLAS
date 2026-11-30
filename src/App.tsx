import { BrowserRouter, Routes, Route, Navigate, useSearchParams } from 'react-router-dom';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AppShell } from '@/components/layout/AppShell';
import { AppErrorBoundary } from '@/components/common/AppErrorBoundary';
import { SplashScreen } from '@/components/common/SplashScreen';
import { lazy, Suspense } from 'react';
import { useEffect, useMemo } from 'react';
import { serializeMapDirectionsUrl } from '@/engines/mapping/urlState';
import { FEATURE_FLAG_NAMES, getFeatureFlags } from '@/config/flags';
import { MessageText } from '@/ui-v2/i18n';

const Explore = lazy(() => import('@/pages/Explore'));
const SearchPage = lazy(() => import('@/pages/Search'));
const Directory = lazy(() => import('@/pages/Directory'));
const Saved = lazy(() => import('@/pages/Saved'));
const Settings = lazy(() => import('@/pages/Settings'));
const VoiceRecording = lazy(() => import('@/pages/VoiceRecording'));
const PlaceDetails = lazy(() => import('@/pages/PlaceDetails'));
const Building = lazy(() => import('@/pages/Building'));
const DepartmentDetails = lazy(() => import('@/pages/DepartmentDetails'));
const StaffDetails = lazy(() => import('@/pages/StaffDetails'));
const ComponentLab = lazy(() => import('@/ui-v2/ComponentLab'));
const AppShellV2 = lazy(() => import('@/ui-v2/AppShellV2'));
const WalkEntry = lazy(() => import('@/ui-v2/AppShellV2').then((module) => ({ default: module.WalkEntry })));

function LegacyNavigationRedirect() {
  const [params] = useSearchParams();
  const toNodeId = params.get('to');
  if (!toNodeId) return <Navigate to="/" replace />;
  return <Navigate to={serializeMapDirectionsUrl({
    fromNodeId: params.get('from') ?? undefined,
    toNodeId,
    mode: (params.get('mode') as 'fastest' | 'avoid_stairs' | 'avoid_lifts' | 'covered' | null) ?? undefined,
  })} replace />;
}

function Loading() {
  return (
    <div className="flex flex-col items-center justify-center h-32 gap-3">
      <div className="h-6 w-6 rounded-full border-2 border-atlas-accent/30 border-t-atlas-accent animate-spin" />
      <span className="text-xs text-ink-muted"><MessageText source={"Loading…"} /></span>
    </div>
  );
}

function FeatureFlagDiagnostics() {
  const flags = useMemo(() => getFeatureFlags(), []);

  useEffect(() => {
    document.documentElement.dataset.atlasFeatureFlags = FEATURE_FLAG_NAMES
      .filter((name) => flags[name])
      .join(',');
  }, [flags]);

  return null;
}

export default function App() {
  const uiV2Enabled = getFeatureFlags().ui_v2;
  const componentLabEnabled = import.meta.env.DEV || uiV2Enabled;
  const Shell = uiV2Enabled ? AppShellV2 : AppShell;

  return (
    <ThemeProvider>
      <FeatureFlagDiagnostics />
      {!uiV2Enabled && <SplashScreen />}
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <AppErrorBoundary>
          <Suspense fallback={<Loading />}>
            <Routes>
              {componentLabEnabled && <Route path="dev/components" element={<ComponentLab />} />}
              <Route element={<Shell />}>
                <Route index element={<Explore />} />
                <Route path="search" element={<SearchPage />} />
                <Route path="directory" element={<Directory />} />
                <Route path="saved" element={<Saved />} />
                <Route path="settings" element={<Settings />} />
                <Route path="voice-recording" element={<VoiceRecording />} />
                <Route path="place/:placeId" element={<PlaceDetails />} />
                <Route path="building/:buildingId" element={<Building />} />
                <Route path="department/:deptId" element={<DepartmentDetails />} />
                <Route path="staff/:staffId" element={<StaffDetails />} />
                <Route path="walk" element={uiV2Enabled ? <WalkEntry /> : <Navigate to="/" replace />} />
                <Route path="navigate" element={<LegacyNavigationRedirect />} />
              </Route>
            </Routes>
          </Suspense>
        </AppErrorBoundary>
      </BrowserRouter>
    </ThemeProvider>
  );
}
