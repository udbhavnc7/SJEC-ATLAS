import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AppShell } from '@/components/layout/AppShell';
import { SplashScreen } from '@/components/common/SplashScreen';
import { lazy, Suspense } from 'react';

const Explore = lazy(() => import('@/pages/Explore'));
const SearchPage = lazy(() => import('@/pages/Search'));
const Directory = lazy(() => import('@/pages/Directory'));
const Saved = lazy(() => import('@/pages/Saved'));
const Settings = lazy(() => import('@/pages/Settings'));
const PlaceDetails = lazy(() => import('@/pages/PlaceDetails'));
const Building = lazy(() => import('@/pages/Building'));
const DepartmentDetails = lazy(() => import('@/pages/DepartmentDetails'));
const StaffDetails = lazy(() => import('@/pages/StaffDetails'));
const NavigationPage = lazy(() => import('@/pages/Navigation'));

function Loading() {
  return (
    <div className="flex flex-col items-center justify-center h-32 gap-3">
      <div className="h-6 w-6 rounded-full border-2 border-atlas-accent/30 border-t-atlas-accent animate-spin" />
      <span className="text-xs text-ink-muted">Loading…</span>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <SplashScreen />
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<Explore />} />
              <Route path="search" element={<SearchPage />} />
              <Route path="directory" element={<Directory />} />
              <Route path="saved" element={<Saved />} />
              <Route path="settings" element={<Settings />} />
              <Route path="place/:placeId" element={<PlaceDetails />} />
              <Route path="building/:buildingId" element={<Building />} />
              <Route path="department/:deptId" element={<DepartmentDetails />} />
              <Route path="staff/:staffId" element={<StaffDetails />} />
              <Route path="navigate" element={<NavigationPage />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ThemeProvider>
  );
}
