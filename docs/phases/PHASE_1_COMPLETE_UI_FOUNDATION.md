# Phase 1 — Complete UI Foundation (All 12 Screens, Responsive, Interactive)

**Goal:** Deliver a complete, polished, clickable, mobile-first + desktop-ready web application covering all four SJEC ATLAS pillars backed by our structured local data — **before** waiting on real map tiles or full campus surveys.
**PRD Mapping:** Phase 1, Sections 5–7, Section 9, Sprints 1–5 UI deliverables (`MAP-03`, `MAP-04`, `SRCH-01..03`, `PLC-01..06`, `DIR-01..04`, `BLD-01..03`, `SAVE-01`).

> **Antigravity Tip:** Split Phase 1 across 3 focused conversations (**Sprint 1A**, **Sprint 1B**, **Sprint 1C**) using `docs/03_ANTIGRAVITY_PROMPT_PLAYBOOK.md`.

---

## Sprint 1A — App Shell, Explore Home & Canonical Place/Shop Profiles

### 1. Responsive Application Shell (`src/components/layout/`)
- **Primary Navigation (5 items max):**
  1. `Explore` (`/`)
  2. `Search` (`/search`)
  3. `Directory` (`/directory`)
  4. `Saved` (`/saved`)
  5. `Settings` (`/settings`)
- **Mobile (`< 768px`):** Sticky bottom navigation bar (44px+ touch targets) + draggable/snap-point bottom sheet on Explore.
- **Desktop (`>= 1024px`):** Collapsible left icon/label rail + contextual side panel (`380px–420px`, inspired by `map.psu.edu`) alongside the full-bleed map canvas.
- **ATLAS Brand Header:** Clean wordmark ("SJEC ATLAS") + subtle location confidence status pill.

### 2. Explore Home Screen (`src/pages/Explore.tsx`)
- Prominent floating search bar: `"Where do you want to go?"` (tapping focuses inline search or navigates to `/search`).
- Category filter chips: `All`, `Food`, `Shops`, `Departments`, `Labs`, `Halls`, `Facilities`.
- **Interactive Schematic Campus Canvas (Phase 1 stand-in before Phase 2 MapLibre):**
  - Clean interactive SVG/HTML campus overview showing clickable footprints for AB-I, AB-II, AB-III, Admin, Library, Canteen, Lassi Cafe, Stationery, and Main Gate with distinct category markers and zoom/recenter controls.
  - Designed behind a clean `<CampusMapView />` prop interface so Phase 2 swaps in MapLibre GL JS without changing Explore's state logic!
- **Synchronized Discovery Sheet / Desktop Side Panel:** Shows filtered nearby/popular/recent/saved places; tapping a marker opens a compact **Place Preview Card** with `Get Directions`, `View Details`, `Save`, and `Share`.
- **URL Sync:** `?cat=food,shop` and `?place=<id>` synchronize bidirectionally with URL search params.

### 3. Canonical Place Details (`src/pages/PlaceDetails.tsx`)
- Single canonical route `/place/:placeId` used by Map, Search, Directory, and Saved.
- Header image (or clean category visual placeholder when no verified photo exists), name, category chip, building/floor/room location pill, and `VerificationBadge` + `"Last updated"` date.
- Action row: `Get Directions` (primary), `Save` (toggle persisted in `localStorage`), `Share` (copies canonical URL with toast).
- Hours block (`"Hours not confirmed"` when `hoursConfirmed === false`) + Temporary closure banner if set.
- Contact block: Renders `Call` (`tel:`), `WhatsApp` (`https://wa.me/...`), or `Email` (`mailto:`) **ONLY** for `approvedForPublic === true` contacts. Never renders dead/disabled Call buttons.

### 4. Shop & Food Outlet Extensions (`src/components/places/ShopMenuSection.tsx`)
- Automatically renders inside `PlaceDetails` when `place.hasMenu === true`.
- Category filter tabs (e.g., `All`, `Lassi`, `Shakes`, `Snacks` or `Notebooks`, `Printing`).
- Menu item rows with name, description, availability chip (`Available` / `Out of stock` / `Unconfirmed`), and price (`₹XX` in `tabular-nums` or explicit `"Price not verified"` when `price === null`).

---

## Sprint 1B — Universal Search, Directory, Departments, Staff & Saved/Settings

### 5. Pure TypeScript Search Engine (`src/engines/search/`)
- Indexes Places, Buildings, Rooms, Departments, Staff, and `SearchAlias` entries.
- Supports:
  - Exact room numbers (`"3502"`) and abbreviations (`"CSE"`, `"AB-III"`, `"AB3"`).
  - Typo-tolerant fuzzy matching (e.g., `"lasii"`, `"auditorum"`, `"statonery"`).
  - Search-by-need tags (`"printing"`, `"lunch"`, `"something to drink"`, `"contact CSE"`).
  - Entity type filter pills (`All`, `Buildings`, `Rooms`, `Shops & Food`, `Departments`, `Staff`, `Facilities`).
- Unit tests in `src/engines/search/__tests__/searchEngine.test.ts`.

### 6. Universal Search Screen (`src/pages/Search.tsx`)
- Auto-focused input, recent searches (stored in `localStorage`, clearable), quick-tap need chips (`"Printing"`, `"Food & Drinks"`, `"Labs"`, `"Auditoriums"`), and structured results showing name, category icon, building/floor, verification badge, and quick `Directions` button.

### 7. Directory (`src/pages/Directory.tsx`)
- Organized groups matching PRD Section 7.7:
  - Food & Drinks, Shops & Services, Academic Departments, Faculty & Staff, Laboratories & Classrooms, Facilities, Halls & Event Venues, Sports & Recreation.
- Inline filter input + `List / View on Map` toggle (opening Explore pre-filtered to that category).

### 8. Department & Staff Profiles (`src/pages/DepartmentDetails.tsx`, `src/pages/StaffDetails.tsx`)
- **Department Profile (`/department/:deptId`):** Official name + abbreviation, office location + mini map link, official email & office phone (only when published), HOD highlight card, searchable Staff list, and `Navigate to Department Office`.
- **Staff Profile (`/staff/:staffId`):** Name, designation, department link, office location/room, office hours (when maintained), specializations, and approved institutional contact actions only (`Email`, optional approved `Work Phone`, `Locate Office`). If no phone exists, omit Call and emphasize `Email` or `Email Department`.

### 9. Saved & Settings (`src/pages/Saved.tsx`, `src/pages/Settings.tsx`)
- **Saved:** Tabs for `Saved Places` and `Recently Viewed` (persisted via `localStorage`), with quick `Directions` and `Remove` actions.
- **Settings:** Light/Dark/System theme toggle, default routing preference (`Fastest` / `Avoid stairs` / `Avoid lifts`), step-length preference preview, accessibility toggles (reduced motion), and transparent `"About SJEC ATLAS & Data Sources"` info.

---

## Sprint 1C — Building Overview, Indoor Floor Explorer & Navigation UI Shell

### 10. Building Overview (`src/pages/Building.tsx`)
- Route `/building/:buildingId`.
- Building name, abbreviation, description, floor directory list (using exact SJEC floor labels), entrances & accessible entrance badges, departments/facilities housed inside, popular destinations, and primary CTAs: `Explore Floors` and `Navigate Here`.

### 11. Interactive Indoor Floor Explorer (`src/components/buildings/SvgFloorViewer.tsx`)
- Embedded inside Building view (`/building/:buildingId?floor=...&room=...`).
- Create 2 clean sample SVG floor plans in `public/floors/ab3/` (`ground.svg` with Prerana Hall, entrance, stairs, lift, corridors; `floor-5.svg` with Room 3502 CS01/NoSQL Lab, corridors, stairs, lift, restrooms).
- Interactive features:
  - Floor selector pill stack preserving building context.
  - Pan & zoom (`+`, `-`, `Reset`, drag/pinch).
  - Clickable room polygons (`data-room-id`) highlighting the selected room and opening a compact Room Info card (`View Full Details`, `Navigate to Room`).
  - Clear visual legend (Rooms, Corridors, Stairs, Elevators, Restrooms, Exits).

### 12. Route Preview & Active Navigation UI Shell (`src/pages/Navigation.tsx`)
- **Route Planner Bar (inspired by `sjec-navigator`):** Origin picker + Destination picker + Swap (`⇅`) button + Preference chips (`Fastest`, `Avoid stairs`, `Avoid lifts`, `Covered` disabled/labeled when unsurveyed).
- **Route Preview Card:** Outdoor segment summary, Building entrance transition, Floor transition badges, step-by-step expandable list, and `Start Navigation` button.
- **Active Navigation HUD:** Distraction-free mode showing prominent next instruction, distance/floor transition banner, current position confidence badge (`Confirmed` / `Estimated` / `Unavailable`), `"I'm on Floor X"` confirmation pill, collapsible step-calibration controls (`− 0.70 m +`), `"I'm lost"` recovery trigger, and `Stop` button. (Wired to sample preview steps in Phase 1; powered by real A* engine in Phase 4 and real GPS/QR/sensors in Phase 5.)

---

## Acceptance Criteria
- [ ] All 12 screens exist, are navigable without dead links, and share one canonical data layer.
- [ ] Mobile (`390×844`) and Desktop (`1440×900`) layouts pass visual QA in both Light and Dark themes.
- [ ] Zero fabricated prices, phone numbers, or fake Call buttons anywhere in the app.
- [ ] Search unit tests pass for exact, abbreviation, fuzzy, and need-tag queries.
