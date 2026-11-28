# SJEC ATLAS — Progress Log

---

## Phase 0 — Product, Tooling & Data Foundation ✅

**Completed:** 2026-11-29
**Status:** All acceptance criteria met

### Deliverables
- **Project scaffolding:** Vite + React 18 + TypeScript (strict), Tailwind CSS, React Router v6, Vitest + Testing Library
- **Design tokens:** Light (Warm White) and Dark (Deep Slate) CSS custom properties with semantic category colors (`--cat-food`, `--cat-shop`, etc.) and confidence status tokens
- **ThemeProvider:** `light` | `dark` | `system` persisted to `localStorage`, auto-detects OS preference
- **Canonical types:** `src/types/atlas.ts` (15 entities + VerificationMeta), `navigation.ts`, `search.ts`
- **Data Repository:** `DataRepository` interface + `LocalDataRepository` in `src/services/dataService.ts`
- **Seed data (honestly tagged):**
  - 4 buildings (AB-I, AB-II, AB-III, Admin), 5 floors, 5 rooms
  - 9 campus places (5 official `needs_review`, 4 sample `unverified`)
  - 2 menu items with `price: null` → "Price not verified"
  - 1 department (CSE), 1 staff placeholder, 6 search aliases
  - 14 route nodes + 14 edges (Main Gate → AB-III → Room 3502 + Lassi Cafe)
  - 1 guided tour
- **Pure TypeScript engines:** A* routing, universal search (fuzzy + alias + need-tags), positioning confidence machine, URL state serializer
- **Data validation CLI:** `scripts/validate-data.ts` checks referential integrity + SVG bindings
- **SVG floor plans:** 4 starter SVGs in `public/floors/` (ab1/basement, ab2/floor-5, ab3/ground, ab3/floor-5)

### Verification
- `npm run typecheck` — 0 errors
- `npm test` — 39/39 tests pass (3 test files: astar, searchEngine, dataIntegrity)
- `npm run validate:data` — all referential integrity checks PASSED
- `npm run build` — clean production build

---

## Phase 1 Sprint 1A — App Shell, Explore Home & Place/Shop Profiles ✅

**Completed:** 2026-11-29
**Status:** All acceptance criteria met

### Deliverables

#### Base UI Primitives (`src/components/common/`)
- `Button` (primary/secondary/ghost/outline, sm/md/lg)
- `Badge` (default + semantic category + confidence variants)
- `Card`, `Sheet` (bottom sheet on mobile, side panel on desktop)
- `VerificationBadge` (verified/needs_review/unverified/temporarily_unavailable with icons)
- `HonestFallback` ("Hours not confirmed", "Price not verified")
- `EmptyState` (icon + title + description)
- `ThemeToggle` (Light/Dark/System with segmented control)
- `ShareButton` (Web Share API + clipboard fallback)

#### Responsive App Shell (`src/components/layout/AppShell.tsx`)
- 5 nav items: Explore, Search, Directory, Saved, Settings
- Mobile (`< 768px`): sticky bottom nav (52px+ touch targets)
- Desktop (`≥ 1024px`): collapsible left rail (icon-only at lg, icon+label at xl)
- All routes wired with React Router v6 + lazy loading

#### Explore Home (`src/pages/Explore.tsx`)
- ATLAS wordmark + location confidence status pill ("Location unavailable")
- Floating search bar → navigates to /search
- Category filter chips (All, Food, Shops, Departments, Labs, Halls, Facilities)
- Interactive schematic campus map (`CampusMapView`) with:
  - Clickable building footprints (AB-I, AB-II, AB-III, Admin)
  - Category-colored place markers (Lassi Cafe, Canteen, Stationery)
  - Selected place highlight ring
- Desktop: side panel with filtered place list
- Mobile: place list below map
- Bidirectional URL sync (`?cat=food&place=plc-lassi-cafe`)
- Place preview Sheet opens on marker/card tap

#### Place Details (`src/pages/PlaceDetails.tsx`)
- Canonical `/place/:placeId` route via dataService
- Verification badge, last-updated date
- Hours: "Hours not confirmed" when `hoursConfirmed === false`
- Contacts: only renders approved-for-public contacts; omits buttons when none exist
- Save to localStorage, Share (copies deep link)
- Get Directions button (links to /navigate)
- Department link when applicable

#### Shop Menu Section (`src/components/places/ShopMenuSection.tsx`)
- Category filter tabs (All + per-category)
- Menu items with availability chip + INR price in `tabular-nums`
- `price: null` → "Price not verified" via HonestFallback
- Verification badge per item

#### Placeholder Routes for Sprint 1B/1C
- `/search` — Universal Search placeholder
- `/directory` — Campus Directory placeholder
- `/saved` — Saved + Recent with localStorage persistence
- `/settings` — Theme toggle + About section
- `/building/:buildingId` — Building Overview placeholder
- `/department/:deptId` — Department Profile placeholder
- `/staff/:staffId` — Staff Profile placeholder
- `/navigate` — Navigation placeholder

#### Hooks
- `useTheme` — theme mode + resolved + setter
- `useSavedPlaces` — saved/recent in localStorage
- `useUrlSync` — bidirectional URL ↔ category/place state

### Known Placeholders / Sample Records
- All shop prices are `null` ("Price not verified")
- All hours are `hoursConfirmed: false` ("Hours not confirmed")
- No real phone numbers or WhatsApp contacts in any record
- Campus map uses schematic SVG projection, not real MapLibre tiles (Phase 2)
- CSE department and HOD staff are sample placeholders

### Verification
- `npm run typecheck` — 0 errors
- `npm test` — 39/39 tests (data integrity: 32, A* routing: 4, search engine: 3)
- `npm run validate:data` — PASSED
- `npm run build` — clean production build (22 chunks, ~64KB gzipped)
- Browser QA: Mobile (390×844) + Desktop (1440×900), Light + Dark themes

---

## Next: Phase 1 Sprint 1B
Universal Search UI, Directory, Department Profiles, Staff Profiles, Saved enhancements, Settings (routing prefs).
