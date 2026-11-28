# SJEC ATLAS — Progress Log

---

## Phase 0 — Product, Tooling & Data Foundation ✅

**Completed:** 2026-11-29
**Status:** All acceptance criteria met

### Deliverables
- **Project scaffolding:** Vite + React 18 + TypeScript (`strict: true`), Tailwind CSS, React Router v6, Vitest + Testing Library
- **Design tokens:** Light (Warm White `#FAF9F6`) and Dark (Deep Slate `#0B1120`) CSS custom properties with semantic category colors and confidence status tokens
- **ThemeProvider:** `light` | `dark` | `system` persisted to `localStorage`, auto-detects OS preference (`src/contexts/ThemeContext.tsx`, `src/hooks/useTheme.ts`)
- **Canonical types:** `src/types/atlas.ts`, `src/types/navigation.ts`, `src/types/search.ts`
- **Data Repository:** `DataRepository` interface + `LocalDataRepository` (`src/services/dataService.ts`)
- **Seed data (honestly tagged):**
  - 4 buildings (AB-I, AB-II, AB-III, Admin), 5 floors, 5 rooms
  - 9 campus places (5 official `needs_review`, 4 sample `unverified`)
  - 2 menu items with `price: null` → `"Price not verified"`
  - 1 department (CSE), 1 staff placeholder, 6 search aliases
  - 14 route nodes + 14 edges (Main Gate → AB-III → Room 3502 + Lassi Cafe)
  - 1 guided tour
- **Pure TypeScript engines (zero React imports):** A* routing (`src/engines/routing/astar.ts`), universal search (`src/engines/search/searchEngine.ts`), positioning confidence machine (`src/engines/positioning/confidenceMachine.ts`), URL state serializer (`src/engines/mapping/urlState.ts`)
- **Data integrity tests:** `src/data/__tests__/dataIntegrity.test.ts` (32 tests) + `scripts/validate-data.ts`
- **SVG floor plans:** 4 starter SVGs in `public/floors/` (`ab1/basement.svg`, `ab2/floor-5.svg`, `ab3/ground.svg`, `ab3/floor-5.svg`)

---

## Phase 1 Sprint 1A — App Shell, Explore Home & Canonical Place/Shop Profiles ✅

**Completed:** 2026-11-29
**Status:** Automated checks pass; live Chrome DevTools QA blocked (Chrome remote debugging unavailable)

### Deliverables

#### Base UI Primitives (`src/components/common/`)
- `Button`, `Badge`, `Card`, `Sheet`, `VerificationBadge`, `HonestFallback`, `EmptyState`, `ThemeToggle`, `ShareButton`

#### Responsive App Shell (`src/components/layout/AppShell.tsx`)
- 5 persistent nav items: Explore (`/`), Search (`/search`), Directory (`/directory`), Saved (`/saved`), Settings (`/settings`)
- Mobile (`< 1024px`): sticky bottom navigation bar (56px touch target height)
- Desktop (`>= 1024px`): collapsible left navigation rail (`72px` collapsed / `208px` expanded)
- All Sprint 1B/1C placeholder routes wired (`/search`, `/directory`, `/building/:buildingId`, `/department/:deptId`, `/staff/:staffId`, `/navigate`)

#### Explore Home (`src/pages/Explore.tsx`, `src/components/map/`)
- ATLAS wordmark + `"Location unavailable"` confidence status pill
- Floating search bar (`"Where do you want to go?"`) routing to `/search`
- Synchronized category chips (`All`, `Food`, `Shops`, `Departments`, `Labs`, `Halls`, `Facilities`) with bidirectional URL query sync (`?cat=...&place=...&building=...`)
- `<CampusMapView />` schematic campus canvas with clickable building footprints (AB-I, AB-II, AB-III, Admin), place markers, SJEC Main Gate + Central Plaza landmarks, and zoom/recenter controls (`+`, `-`, `Recenter`)
- Desktop contextual side panel (`390px–410px`, collapsible) + Mobile expandable snap-point bottom sheet (`collapsed` / `half` / `full`)
- Compact Place Preview Sheet (`Get Directions`, `View Details`, `Save`, `Share`) & Building Preview Sheet (`Explore Building`, `Get Directions`, inside places)

#### Canonical Place & Shop Profiles (`src/pages/PlaceDetails.tsx`, `src/components/places/`)
- Single canonical `/place/:placeId` screen reading via `dataService`
- Loading skeleton, 404 empty state, verification badge, last-updated date, building/floor/room link
- Hours block (`"Hours not confirmed"` when `hoursConfirmed === false`)
- `ContactActions`: semantic `<a href="tel:...">`, `<a href="https://wa.me/...">`, `<a href="mailto:...">` rendered ONLY for `approvedForPublic === true` contacts (omitted when none exist)
- `ShopMenuSection`: category filter tabs, availability chips, INR prices in `tabular-nums` or `"Price not verified"` when `price === null`

### Known Placeholders / Sample Records
- All shop menu prices are `null` (`"Price not verified"`)
- All hours have `hoursConfirmed: false` (`"Hours not confirmed"`)
- No phone/WhatsApp contacts published in any record
- Campus map uses schematic SVG projection (MapLibre GL JS arrives in Phase 2)
- CSE department and HOD staff are sample placeholders

### Verification Evidence
- `npm run typecheck` — passed (0 errors)
- `npm test` — passed (43/43 tests across 4 files: `astar.test.ts`, `dataIntegrity.test.ts`, `searchEngine.test.ts`, `sprint1a.test.tsx`)
- `npm run validate:data` — passed (all referential integrity & SVG binding checks)
- `npm run build` — passed (`tsc -b && vite build`)
- Browser QA (`390x844` / `1440x900` Light + Dark) — blocked because Chrome DevTools remote debugging port (`DevToolsActivePort`) was unavailable on host

---

## Next: Phase 1 Sprint 1B
Universal Search UI, Directory, Department Profiles, Staff Profiles, Saved enhancements, and Settings routing preferences.
