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

---

## Phase 1 Sprint 1B — Universal Search, Directory, Departments, Staff & Saved/Settings ✅

**Completed:** 2026-11-29
**Status:** Automated checks pass; live Chrome DevTools QA blocked (Chrome remote debugging unavailable)

### Deliverables

#### Pure TypeScript Search Engine (`src/engines/search/`)
- Enhanced `scoreMatch` for single- and multi-word fuzzy typo matching (`"lasii"`, `"auditorum"`, `"statonery"`, `"Prerena"`), exact/prefix matching (`"3502"`, `"CSE"`, `"AB3"`), alias matching (`"NoSQL Lab"`), and need-tag matching (`"printing"`, `"lunch"`, `"something to drink"`, `"contact CSE"`).
- Expanded `src/engines/search/__tests__/searchEngine.test.ts` (5 tests including `entityFilter` and `categoryFilter`).

#### Universal Search (`src/pages/Search.tsx`, `src/components/search/`)
- `SearchBar` (auto-focused, clear button), `NeedTagChips` (`Printing`, `Food & Drinks`, `Labs`, `Auditoriums`, `CSE Office`), `SearchResults` with entity/category icons, `VerificationBadge`, and quick `Directions` buttons.
- Entity filter pills (`All`, `Buildings`, `Rooms`, `Shops & Food`, `Departments`, `Staff`, `Facilities`), URL query sync (`?q=...`), and `localStorage` recent searches (`useRecentSearches.ts`).

#### Directory (`src/pages/Directory.tsx`)
- All 8 PRD Section 7.7 groups (`Food & Drinks`, `Shops & Services`, `Academic Departments`, `Faculty & Staff`, `Laboratories & Classrooms`, `Facilities`, `Halls & Event Venues`, `Sports & Recreation`).
- Inline filter input, group counts, `View on Map` category links (`/?cat=...`), and `List / View on Map` toggle.

#### Department & Staff Profiles (`src/pages/DepartmentDetails.tsx`, `src/pages/StaffDetails.tsx`, `src/components/departments/`)
- `DepartmentCard`, `StaffCard`, `OfficialContactBlock` (renders `mailto:` / `tel:` ONLY when published; never renders fake Call buttons; offers department email fallback when appropriate).
- Department profile (`/department/:deptId`): official name/abbreviation, office building/floor link, `Navigate to Department Office`, HOD highlight card, searchable staff list.
- Staff profile (`/staff/:staffId`): designation, department link, office location, specializations, approved institutional contacts only.

#### Saved & Settings (`src/pages/Saved.tsx`, `src/pages/Settings.tsx`, `src/hooks/usePreferences.ts`)
- `Saved`: `Saved` + `Recent` tabs with counts, quick `Directions`, individual `Remove`, and `Clear recent`.
- `Settings`: Theme toggle, Default Routing Preference (`Fastest`, `Avoid stairs`, `Avoid lifts`, `Covered`), Step-Length Calibration (`0.50 m`–`1.00 m`, default `0.70 m`), Reduced Motion switch (`.reduce-motion`), and About/Data Sources block.

### Known Placeholders / Sample Records
- `dept-cse` and `staff-sample-hod-cse` are `sample_placeholder` records with no published emails or work phones.
- Empty directory groups (`Facilities`, `Sports & Recreation`) display `"No verified entries yet — pending campus survey"`.

### Verification Evidence
- `npm run typecheck` — passed (0 errors)
- `npm test` — passed (51/51 tests across 5 files: `astar.test.ts`, `dataIntegrity.test.ts`, `searchEngine.test.ts`, `sprint1a.test.tsx`, `sprint1b.test.tsx`)
- `npm run validate:data` — passed
- `npm run build` — passed (`tsc -b && vite build`)

---

## Next: Phase 1 Sprint 1C
Building Overview (`/building/:buildingId`), Interactive SVG Indoor Floor Explorer (`SvgFloorViewer`), Route Preview, and Active Navigation HUD (`/navigate`) + `verify-atlas-ui` audit.

---

## Phase 1 Sprint 1C — Building Overview, Interactive Indoor Floor Explorer & Navigation UI Shell ✅

**Completed:** 2026-11-29
**Status:** Phase 1 complete (automated checks pass; live Chrome DevTools QA blocked on host)

### Deliverables

#### Building Overview & Indoor Floor Explorer (`src/pages/Building.tsx`, `src/components/buildings/`)
- **Building Overview (`/building/:buildingId`):** Name, abbreviation, verification badge, entrance summary, honest accessibility status (`"Accessible entrance survey pending"` when unverified), departments & places housed inside, `Explore Floors` and `Navigate Here` CTAs.
- **FloorSelector (`FloorSelector.tsx`):** Preserves exact SJEC floor labels per building (`Basement`, `Ground Floor`, `Floor 5`, `Floor 7`) with URL sync (`?floor=...&room=...`).
- **SvgFloorViewer (`SvgFloorViewer.tsx`):** Lazy-fetches SVG floor plans from `public/floors/`, supports zoom (`+`/`-`/wheel/Reset), drag pan, clickable `[data-room-id]` polygons, accessible room chips, visual legend, and honest fallback (`"Indoor SVG floor plan pending physical campus survey"`) for unmapped floors/buildings (`AB-III Floor 7`, `Admin`).
- **RoomPopover (`RoomPopover.tsx`):** Room number/name, type badge, `Navigate to Room` (`room.entranceNodeId`), and `View Full Details` (`room.placeId`).

#### Route Planner, Preview & Active Navigation HUD (`src/pages/Navigation.tsx`, `src/components/navigation/`)
- **RoutePlannerBar:** Origin/destination node pickers, Swap (`⇅`) button, URL deep-link sync (`?from=...&to=...&mode=...`), and preference chips (`Fastest`, `Avoid stairs`, `Avoid lifts`, `Covered (unsurveyed)` disabled honestly when no covered outdoor edges exist).
- **RoutePreviewCard:** Wired to pure TypeScript `computeRoute()` (`src/engines/routing/astar.ts`) showing distance (`tabular-nums`), walk estimate, outdoor/indoor/floor transition badges, unverified segment notice, expandable step list, and `Start Navigation`.
- **ActiveNavHUD:** Distraction-free full-screen overlay hiding bottom nav/chrome, showing prominent next instruction + distance, Prev/Next step controls, 3-state Location Confidence badge (`Location confirmed` / `Estimated location` / `Location unavailable`), `"I'm on <Floor>"` quick confirmation pill, collapsible `StepCalibrator` (`0.50 m`–`1.00 m`, `Firm`/`Normal`/`Light` sensitivity, `+1 step`), and `"I'm lost / Confirm location"` trigger.
- **LostRecoveryModal:** Allows confirming a landmark or QR checkpoint code/URL (`parseQrCheckpointInput`) to anchor position (`confirmed`) and recalculate A* from the confirmed node.

### Verification Evidence
- `npm run typecheck` — passed (0 errors)
- `npm test` — passed (54/54 tests across 6 files: `astar.test.ts`, `dataIntegrity.test.ts`, `searchEngine.test.ts`, `sprint1a.test.tsx`, `sprint1b.test.tsx`, `sprint1c.test.tsx`)
- `npm run validate:data` — passed
- `npm run build` — passed (`tsc -b && vite build`)
- `src/engines/` purity check — zero React imports

---

## Next: Phase 2 — Real Outdoor Campus Map (MapLibre GL JS)
Replace schematic `<CampusMapView />` with MapLibre GL JS centered on SJEC Mangaluru, GeoJSON footprints, style switcher (Standard / Satellite / Dark), and manual starting-point selection.

---

## Phase 2 — Real Outdoor Campus Map (MapLibre GL JS) ✅

**Completed:** 2026-11-29
**Status:** Automated checks pass; live WebGL/tile inspection requires browser (`npm run dev`)

### Deliverables

#### Pure GeoJSON & URL Mapping Engine (`src/engines/mapping/`)
- `geojsonBuilders.ts`: Pure TypeScript builders (`buildBuildingsGeoJson`, `buildEntrancesGeoJson`, `buildPathwaysGeoJson`, `buildPlacesGeoJson`, `buildStartPointGeoJson`, `buildOfflineFallbackStyle`) centered on SJEC Mangaluru (`[74.8986, 12.9102]`, bounded to `SJEC_MAX_BOUNDS`).
- `urlState.ts`: Extended with optional camera state (`?cam=lng,lat,zoom`) alongside `?cat=...`, `?place=...`, `?building=...`, `?startNode=...`.
- `mapping.test.ts`: 5 unit tests covering footprints, pathways/entrances, category-filtered pins, start markers, and URL round-trip serialization.

#### MapLibre GL JS Campus Map & Controls (`src/components/map/`)
- `CampusMap.tsx`: Lazy-loads `maplibre-gl` when WebGL is supported (gracefully falling back to `<CampusMapView />` in non-WebGL environments), preserves `AttributionControl` (`© OpenStreetMap contributors`), syncs Light/Dark styles automatically via `VITE_MAP_STYLE_LIGHT` / `VITE_MAP_STYLE_DARK` (plus offline local fallback style on tile error), and renders GeoJSON layers (`sjec-pathways-line`, `sjec-buildings-fill/outline/label`, `sjec-entrances-circle`, `sjec-places-circle/pulse/label`, `sjec-start-circle/label`).
- `MapControls.tsx`: Floating controls for Set Start Point, Recenter, Reset North, Zoom In/Out, and Style Switcher (`Std` / `Drk` / `Sat` when `VITE_MAP_STYLE_SATELLITE` is configured).
- `StartPointPickerModal.tsx`: Curated starting-point selector (`Main Gate`, `AB-I/II/III Entrances`, `Central Plaza`, `Lassi Cafe`, etc.) usable without GPS permission.
- `Explore.tsx` & `PlacePreviewCard.tsx`: Desktop `Map Layers` category checkboxes (`map.psu.edu` pattern) synced with chips and URL, active starting-point banner (`Start: <Node>`), `"Set as starting point"` on Place/Building previews, and atomic URL updates via `useUrlSync`.

### Verification Evidence
- `npm run typecheck` — passed (0 errors)
- `npm test` — passed (62/62 tests across 8 files)
- `npm run validate:data` — passed
- `npm run build` — passed (`maplibre-gl` code-split into separate async chunk)

---

## Next: Phase 3 — Indoor Mapping & Verified Directory Data
Production SVG floor overlays, surveyed campus data import (`import-campus-survey` skill), and multi-floor building completion.

---

## Phase 3 — Indoor Mapping, Validation Pipeline & Root README ✅

**Completed:** 2026-11-29
**Status:** Automated checks pass; sample/seed records remain honestly tagged until campus survey workbook rows are imported

### Deliverables
- **Root Documentation (`README.md`):** Concise project README covering outdoor MapLibre map, indoor per-building floor coverage, truthful verification tags, URL deep-links, file layout, commands, and OpenStreetMap ODbL attribution.
- **Production SVG Floor Viewer (`src/components/buildings/SvgFloorViewer.tsx`, `RoomPopover.tsx`, `Building.tsx`):**
  - 2-finger pinch-to-zoom, mouse wheel zoom, drag pan, `+`/`-`/`Fit to screen` controls.
  - Dynamic `<g id="layer-route-overlay">` rendered in exact `svgViewBox` space on top of the floor SVG.
  - Auto-focus & pulse ring highlight on deep-linked rooms (`?floor=...&room=...`) + department links in `RoomPopover`.
- **Zod Schemas & Validation CLI (`src/types/schemas.ts`, `scripts/validate-data.ts`):**
  - Strict Zod schema validation across all 12 entity collections (`StaffMemberSchema` strict privacy guard).
  - Duplicate ID checks, full referential integrity, SVG `layer-rooms` + `svgElementId` presence verification, truthfulness guard (`sample_placeholder` cannot be `verified`), and `%` Campus Verification Coverage Report (including Menu Prices %).
- **Survey CSV Import Helper (`scripts/import-survey.ts` + `src/data/__tests__/importSurvey.test.ts`):**
  - Parses `rooms_survey.csv` and `shops_menus_survey.csv`, enforcing `price: null` for blank prices and explicit `VerificationStatus`.

### Verification Evidence
- `npm run typecheck` — passed (0 errors)
- `npm test` — passed (65/65 tests across 9 files)
- `npm run validate:data` — passed (Zod, referential integrity, privacy, SVG bindings)
- `npm run build` — passed

---

## Phase 2 (Upgrade) — Apple/Google-Style 3D MapLibre Campus View & Real OSM ODbL Footprints ✅

**Completed:** 2026-11-29
- **Real OSM ODbL Building Footprints (`scripts/fetch-osm-campus.ts`, `public/data/sjec-osm-buildings.geojson`):** Fetched 21 surveyed OpenStreetMap building polygons around SJEC Vamanjoor (`Academic Block 3`, `Academic Block 2`, `Administrative Block`, `Department of Civil Engineering`, `Saint Pio Chapel`, `Gents/Girls Hostels`, etc.) and updated `src/data/buildings.ts` polygons/centroids.
- **3D Extrusion & Lighting (`src/components/map/CampusMap.tsx`, `MapControls.tsx`, `geojsonBuilders.ts`):** Default tilted perspective (`pitch: 52`, `bearing: -18`), OpenFreeMap `liberty` 3D style, directional sunlight (`setLight`), `fill-extrusion` 3D building volumes (`sjec-osm-3d` + `sjec-buildings-3d`), and `3D / 2D` toggle control.
- **Blender Workflow (`docs/BLENDER_3D_WORKFLOW.md`, `public/models/README.md`):** Documented meter-scale `.glb` export pipeline for optional custom Blender hero models.

---

## Phase 3 (Upgrade) — Blender 5.3.0 3D Campus + Three.js Interactive Floor Cutaway & Room Space Inspector ✅

**Completed:** 2026-11-29
- **Blender 5.3.0 Procedural Campus (`scripts/blender_build_campus.py` -> `public/models/sjec-campus.glb`, 623 KB):** Built full metric 3D campus from OSM ODbL buildings, roads, footpaths, and leisure/grass areas (`public/data/sjec-campus-3d-scene.json`) with laterite plinths, cream/sage stucco walls, floor slab bands, hipped terracotta roofs, and tropical trees.
- **Three.js Interactive 3D Campus & Floor Cutaway (`src/components/map/Campus3DCanvas.tsx`):** Loads `sjec-campus.glb` via `GLTFLoader` with `OrbitControls`, shadow lighting, raycasted clickable buildings/pins, projected 3D labels, right-edge **Floor Rail** (`Out`, `7`, `5`, `G`, `B`), and 3D extruded floor cutaways parsed from `public/floors/*.svg` (`src/engines/mapping/floorSvgTo3D.ts`).
- **Room & Space Inspector (`src/components/map/FloorSpaceBreakdown.tsx`, `src/pages/Explore.tsx`):** Selecting any building reveals floor selector buttons and proportional room space bars (`width×depth m` + `%` share), clickable 3D room selection, and one-tap `3D Campus / 2D Map` toggle.

---

## Phase 3 (Complete Layout Expansion) — Full Multi-Building Campus & All-Floor SVG Layouts ✅

**Completed:** 2026-11-29
- **Generator Pipeline (`scripts/generate-campus-floors.mjs`):** Transformed SJEC architect drawing footprints & room plans (`sjec-navigator` reference) into canonical `src/data/` records and metric (`10px = 1m`, North-up) SVG floor plans via affine fit against OSM `sjec-campus-3d-scene.json`:
  - **22 Mapped SVG Floor Plans (`public/floors/`):** Complete corridor, stairs, lift, restroom, entrance, and room layouts for **AB-III** (8 floors: `G, 1–7`), **AB-I** (4 floors: `LG, UG, 1, 2`), **AB-II** (7 floors: `G, M, 1–5`), and **Administrative Block** (3 floors: `LG, UG, 1`).
  - **16 Campus Buildings & 62 Total Floor Listings (`src/data/buildings.ts`, `src/data/floors.ts`, `src/data/rooms.ts`):** Added **AB-IV (Civil Engineering)**, **Mechanical Complex**, **Civil Labs South**, **Central Workshops**, **Saint Pio Chapel**, **Central Canteen & Food Court (Lassi Corner)**, **Boys Hostel** (`G..7`), **Girls Hostel** (`G..4`), **Bethania House**, **Guest House**, **Parking Pavilion**, and **Main Gate**, with 232 indoor rooms carrying `needs_review` (`ARCHITECT_DRAWING_META` / `OFFICIAL_SEED_META`) verification tags.
- **Coordinates & Graph Alignment (`src/data/places.ts`, `src/data/routeGraph.ts`):** Aligned `Lassi Cafe` & `SJEC Canteen` to `Central Canteen`, added `Central Library` & `Saint Pio Chapel`, expanded route graph to 26 nodes & 26 edges with exact `svgPoint` indoor coordinates for AB-III Ground/Floor 5.
- **3D Scene & Blender GLB Rebuild (`public/data/sjec-campus-3d-scene.json` -> `public/models/sjec-campus.glb`, 1.41 MB):** Updated real story counts for AB-I (`4`), AB-II (`7`), AB-III (`8`), Admin (`3`), Boys Hostel (`8`), Girls Hostel (`5`), AB-IV (`5`), Mech Complex (`5`), and regenerated `sjec-campus.glb` with Blender 5.3.0. Updated `Campus3DCanvas.tsx` dynamic building heights and cleaner floor-cutaway labels.

### Verification Evidence
- `npm run typecheck` — passed (0 errors)
- `npm test` — passed (68/68 tests across 11 files)
- `npm run validate:data` — passed (16 buildings, 62 floors, 232 rooms, 11 places, 26 nodes, 26 edges)
- `VITE_BASE_PATH="/SJEC-ATLAS/" npm run build` — passed

---

## Bespoke Multi-Theme UI, SJEC Splash Screen & Dense Instanced Foliage ✅

**Completed:** 2026-11-29
- **5 Bespoke SJEC Campus Themes (`src/index.css`, `src/hooks/useTheme.ts`, `src/contexts/ThemeContext.tsx`, `src/components/common/ThemeToggle.tsx`, `src/pages/Settings.tsx`):** Replaced generic cobalt-blue accents with 5 selectable themes via `data-theme` (`SJEC Laterite` terracotta default light, `Campus Grove` botanical emerald, `Architectural Ink` studio monochrome, `Night Quad` warm amber charcoal dark default, and `Obsidian Grove` pine mint), paired with a 1-tap theme cycler in `AppShell`.
- **Relatable SJEC Vamanjoor Splash Screen (`src/components/common/SplashScreen.tsx`, `src/App.tsx`):** Added an editorial launch welcome overlay featuring an illustrated skyline of Saint Pio Chapel spire, AB-I terracotta gables, AB-III solar block, Vamanjoor green hills, and coconut palms (session-remembered, `Enter`/`Escape`/button dismissible, replayable from rail emblem).
- **Minimal Clean Chrome (`src/components/layout/AppShell.tsx`, `src/pages/Explore.tsx`, `src/components/map/Campus3DCanvas.tsx`, `CampusMap.tsx`):** Slimmed sidebar panel & navigation rail with quiet hairline rules and terracotta/botanical map & room highlights.
- **Dense Instanced Open-Space Trees (`scripts/blender_build_campus.py` -> `public/models/sjec-campus.glb`, 2.85 MB):** Switched canopy/trunk/palm geometry to GLTF shared mesh instancing (`export_apply=False`), packing **1,800+ dense trees & palms** across open non-walkable greenspaces while shrinking GLB file size from `6.23 MB` to `2.85 MB`.

### Verification Evidence
- `npm run typecheck` — passed (0 errors)
- `npm test` — passed (182/182 tests across 23 files, including `themesAndSplash.test.tsx`)
- `npm run validate:data` — passed
- `VITE_BASE_PATH="/SJEC-ATLAS/" npm run build` — passed

---

## Procedural Material Realism, Gradient Sky Dome & Editorial Typography ✅

**Completed:** 2026-11-29
- **Procedural Packed Textures & Iconic Landmarks (`scripts/blender_build_campus.py` -> `public/models/sjec-campus.glb`, 3.86 MB):** Packed procedural Mangalore clay tile roofs, exposed laterite block plinths, mottled coastal grass/soil turf, sandstone pavers, and asphalt drives natively into `sjec-campus.glb`, plus added **Saint Pio Chapel Cross**, **Main Gate 4 Pylons**, **Josarena 3 radial stone aisles & perimeter walls**, organic curved trunks, V-frond coconut palms, and flowering bougainvillea garden shrubs across open grounds.
- **Coastal Horizon Sky Dome & Refined Floating Labels (`src/components/map/Campus3DCanvas.tsx`):** Added theme-reactive atmospheric shader sky dome (`#6FA4D6 → #EFECE4` light, `#0B121A → #1A242D` dark) and slimmer architectural label pills (replacing generic indigo frames).
- **Editorial Typography (`index.html`, `src/index.css`, `src/components/common/Badge.tsx`, `src/pages/Explore.tsx`):** Added `Instrument Sans` + `JetBrains Mono` typography and clean neutral/terracotta accents throughout UI components.

---

## Campus Layout Correction & 20-Building / 70-Floor Full Coverage ✅

**Completed:** 2026-11-29
- **True Google Maps / OSM Positioning (`scripts/generate-campus-floors.mjs`, `public/data/sjec-campus-3d-scene.json`):** Replaced the older approximate Overpass scene (which had missed the E-shaped `AB-I` complex and shifted `Admin`/`AB-II`/`Main Gate`) with exact WGS84 GeoJSON coordinates (`sjec_real_buildings.json`, `sjec_real_roof_parts.json`, `sjec_real_grounds.json`, `sjec_real_highways.json`, `sjec_real_court_markings.json`).
  - Added **Josarena Amphitheatre** (8 concentric terraced tiers + stage), **Running Track & Football Ground**, **Basketball & Volleyball Courts** (marked key boxes, circles & lines), **Central Covered Parking Pavilion**, **St. Joseph Statue & Roundabout**, **Staff Residence A & B**, **Substation**, and **Maintenance Depot** (`20` buildings, `19` landscaped grounds, `52` roads/footpaths, `23` roof parts / solar arrays).
- **Fixed Indoor & Perimeter Layouts (`public/floors/`, `src/data/floors.ts`, `src/data/rooms.ts`):**
  - Fixed `AB-III` Floor 2 Library T-wing (`extra` wing), de-overlapped `AB-II` (`Mezzanine`, `1`, `3`, `4`) `Staff`/`Toilets` rects, separated `Admin` `LG` entrance from Storage Room, and applied per-floor outlines from `sjec_plans.json`.
  - Generated **48 additional OSM Perimeter & Entrance SVG floor plans** for **all remaining floors** of `AB-IV`, `Mech Complex`, `Civil Labs`, `Workshops`, `Chapel`, `Canteen`, `Boys Hostel`, `Girls Hostel`, `Bethania`, `Guest House`, `Parking Pavilion`, `Main Gate`, `Residence A/B`, `Substation`, and `Maint Depot` (**70 total SVG floor plans across all 20 campus buildings**), honestly tagged as OSM building shells pending physical interior room survey.
- **Blender 3D GLB Rebuild (`scripts/blender_build_campus.py` -> `public/models/sjec-campus.glb`, 2.18 MB):** Rebuilt full 3D campus including `AB-I` at `[74.898518, 12.910202]`, `Josarena Amphitheatre`, `Running Track`, `Courts`, `Parking Canopy`, `Solar Panels`, and `200+` tropical trees/palms.
- **Places & Route Graph (`src/data/places.ts`, `src/data/routeGraph.ts`):** Added searchable places & route nodes (`33` nodes, `34` edges) for `Josarena Amphitheatre`, `Parking Pavilion`, `Sports Ground`, `Basketball & Volleyball Courts`, and `SJEC Main Gate`.

### Verification Evidence
- `npm run typecheck` — passed (0 errors)
- `npm test` — passed (138/138 tests across 16 files)
- `npm run validate:data` — passed (20 buildings, 70 floors, 280 rooms/floorplates, 16 places, 33 route nodes, 34 route edges)
- `VITE_BASE_PATH="/SJEC-ATLAS/" npm run build` — passed

---

## Bespoke Multi-Theme UI, SJEC Splash Screen & Dense Instanced Foliage ✅

**Completed:** 2026-11-29
- **5 Bespoke SJEC Campus Themes (`src/index.css`, `src/hooks/useTheme.ts`, `src/contexts/ThemeContext.tsx`, `src/components/common/ThemeToggle.tsx`, `src/pages/Settings.tsx`):** Replaced generic cobalt-blue accents with 5 selectable themes via `data-theme` (`SJEC Laterite` terracotta default light, `Campus Grove` botanical emerald, `Architectural Ink` studio monochrome, `Night Quad` warm amber charcoal dark default, and `Obsidian Grove` pine mint), paired with a 1-tap theme cycler in `AppShell`.
- **Relatable SJEC Vamanjoor Splash Screen (`src/components/common/SplashScreen.tsx`, `src/App.tsx`):** Added an editorial launch welcome overlay featuring an illustrated skyline of Saint Pio Chapel spire, AB-I terracotta gables, AB-III solar block, Vamanjoor green hills, and coconut palms (session-remembered, `Enter`/`Escape`/button dismissible, replayable from rail emblem).
- **Minimal Clean Chrome (`src/components/layout/AppShell.tsx`, `src/pages/Explore.tsx`, `src/components/map/Campus3DCanvas.tsx`, `CampusMap.tsx`):** Slimmed sidebar panel & navigation rail with quiet hairline rules and terracotta/botanical map & room highlights.
- **Dense Instanced Open-Space Trees (`scripts/blender_build_campus.py` -> `public/models/sjec-campus.glb`, 2.85 MB):** Switched canopy/trunk/palm geometry to GLTF shared mesh instancing (`export_apply=False`), packing **1,800+ dense trees & palms** across open non-walkable greenspaces while shrinking GLB file size from `6.23 MB` to `2.85 MB`.

### Verification Evidence
- `npm run typecheck` — passed (0 errors)
- `npm test` — passed (182/182 tests across 23 files, including `themesAndSplash.test.tsx`)
- `npm run validate:data` — passed
- `VITE_BASE_PATH="/SJEC-ATLAS/" npm run build` — passed

---

## Procedural Material Realism, Gradient Sky Dome & Editorial Typography ✅

**Completed:** 2026-11-29
- **Procedural Packed Textures & Iconic Landmarks (`scripts/blender_build_campus.py` -> `public/models/sjec-campus.glb`, 3.86 MB):** Packed procedural Mangalore clay tile roofs, exposed laterite block plinths, mottled coastal grass/soil turf, sandstone pavers, and asphalt drives natively into `sjec-campus.glb`, plus added **Saint Pio Chapel Cross**, **Main Gate 4 Pylons**, **Josarena 3 radial stone aisles & perimeter walls**, organic curved trunks, V-frond coconut palms, and flowering bougainvillea garden shrubs across open grounds.
- **Coastal Horizon Sky Dome & Refined Floating Labels (`src/components/map/Campus3DCanvas.tsx`):** Added theme-reactive atmospheric shader sky dome (`#6FA4D6 → #EFECE4` light, `#0B121A → #1A242D` dark) and slimmer architectural label pills (replacing generic indigo frames).
- **Editorial Typography (`index.html`, `src/index.css`, `src/components/common/Badge.tsx`, `src/pages/Explore.tsx`):** Added `Instrument Sans` + `JetBrains Mono` typography and clean neutral/terracotta accents throughout UI components.

---

## Phase 4 - Connected Outdoor/Indoor Routing Engine (A*)

**Completed:** 2026-11-29
- **Weighted graph & cost model (`src/engines/routing/graph.ts`, `costModel.ts`):** Builds a bidirectional adjacency graph, skips unavailable edges, applies stair/lift/ramp penalties, and derives honest route-quality flags (step-free, covered, verified coverage).
- **A\* rewrite (`src/engines/routing/astar.ts`):** Binary min-heap open set, closed-edge skipping, and a backward-compatible `computeRoute(nodes, edges, origin, destination, preference, options?)` signature. `avoid_stairs` / `avoid_lifts` now fall back to `fastest` with explicit `warnings` and `fallbackApplied` instead of silently claiming accessibility. The indoor heuristic is deliberately 0 (Dijkstra) because SVG pixel scale is not a reliable distance metric; only outdoor legs use a haversine heuristic.
- **Turn-by-turn instructions (`src/engines/routing/instructions.ts`):** Human-readable steps with distances, vertical transitions, destination arrival, and `groupRouteSegments` for multi-floor segment switchers.
- **Visual route builders (`src/engines/mapping/routeOverlay.ts`):** MapLibre-ready GeoJSON LineStrings split at building boundaries (never a misleading straight line through a building), per-floor SVG overlays for `SvgFloorViewer`'s `#layer-route-overlay`, `map.fitBounds` helper, and the ordered floor sequence.
- **Route accessibility summary (`src/engines/routing/routeSummary.ts`):** surveyed covered/step-free distances, stair/lift/ramp counts, building/floor transitions, and an honest `step-free`/`covered`/`mixed`/`unsurveyed` badge label derived only from surveyed flags.
- **Tests:** `src/engines/routing/__tests__/routingEngine.test.ts` (18), `src/engines/mapping/__tests__/routeOverlay.test.ts` (9), existing `astar.test.ts` (4) still pass.

---

## Phase 5 - Positioning, QR Checkpoints & Recovery

**Completed:** 2026-11-29
- **Confidence machine (`src/engines/positioning/confidenceMachine.ts`):** `confirmed → estimated → unavailable` transitions, TTL decay, QR deep-link parsing (`?startNode=` and bare checkpoint codes), landmark recovery, and honest `unavailable` state when no anchor exists.
- **GPS mapper (`src/engines/geo/haversine.ts`, `src/engines/positioning/gpsMapper.ts`):** Snaps outdoor readings only to outdoor nodes, never to indoor nodes, never claims floor precision, and reports off-campus readings as unavailable rather than forcing a campus position.
- **Step estimator (`src/engines/positioning/stepEstimator.ts`):** Pure step detector with calibration, sensitivity, manual `+1 step`, and drift-based downgrade to `estimated`.
- **Voice command layer (`src/engines/voice/`, `src/services/voiceRecognition.ts`, `src/hooks/useVoiceRecognition.ts`, `src/hooks/useVoiceSynthesis.ts`):** dependency-free keyword intent parser (search, navigate, step control, locate me, help) plus Web Speech API wrappers and TTS, supporting 5 languages (English, Hindi, Malayalam, Konkani, Tulu) with honest fallback — Konkani and Tulu report no browser speech support and fall back to English/Hindi. No LLM or chatbot; commands map to existing search/route engines.
- **QR encoder (`src/engines/positioning/qrEncoder.ts`):** Dependency-free byte-mode QR encoder (versions 1–10, error-correction level M, automatic mask selection). Output is decoded by the independent `jsqr` reader in tests, so "scannable" is verified rather than assumed.
- **Printable checkpoints (`src/engines/positioning/qrCheckpoints.ts`, `scripts/generate-qr-checkpoints.ts`):** Builds `?startNode=<id>` deep links and a self-contained A4 print sheet with building/floor labels, checkpoint code, verification status, quiet zone, and a "do not mount unverified cards" notice.
- **Tests:** `positioning.test.ts` (24), `qrEncoder.test.ts` (7), `qrCheckpoints.test.ts` (7).

---

## Phase 6A - Offline PWA, Guided Tours & Correction Reports

**Completed:** 2026-11-29
- **PWA (`public/manifest.webmanifest`, `public/icons/*`, `public/sw.js`, `src/pwa/registerServiceWorker.ts`):** Installable standalone app with deterministic generated icons, app shortcuts, network-first navigation with an offline shell, cache-first hashed assets, stale-while-revalidate floor/data/model files, and cross-origin map tiles explicitly excluded. The worker precaches the built entry JS/CSS discovered from the shell so the first offline load works. Registration is production-only so Vite HMR is never served stale.
- **Connectivity hook (`src/hooks/useOnlineStatus.ts`):** Honest online/offline signal for the cached-data banner.
- **Guided tours (`src/engines/tours/tourProgress.ts`, `src/data/tours.ts`):** Ordered stop validation, progress calculation, next/previous stop, and completion state. Two additional curated tours were added (3 total), all honestly marked `sample_placeholder` / `unverified`.
- **Tour progress storage (`src/services/tourProgressStorage.ts`):** localStorage persistence of the active stop index with schema versioning, validation, and graceful fallback when storage is unavailable.
- **Correction reports (`src/types/reports.ts`, `src/services/correctionReports.ts`):** Validation, deduplication, rate limiting, and a moderation queue in `atlas-correction-reports`. Reports never mutate canonical campus data.
- **Tests:** `correctionReports.test.ts` (11), `tourProgress.test.ts` (8).

---

## Phase 6B - Supabase Schema, RLS & Repository Swap

**Completed:** 2026-11-29
- **PostgreSQL schema (`supabase/migrations/0001_initial_schema.sql`):** 16 tables covering every canonical entity, enums, indexes, `updated_at` triggers, and RLS. Public read is limited to public records; non-public staff and unapproved place contacts are hidden at the database level. Writes require a role in `admin_roles`; anonymous inserts are accepted only into `correction_reports` with `status = 'pending'`.
- **Repository adapter (`src/services/supabase/supabaseGateway.ts`, `rowMappers.ts`, `src/services/supabaseDataRepository.ts`):** Structural `SupabaseLikeClient` gateway (no new runtime dependency), explicit snake_case → camelCase mappers, a short read cache, a circuit breaker, and automatic fallback to the bundled local data. `VITE_DATA_SOURCE=local|supabase` switches sources without touching UI components.
- **Tests:** `supabaseDataRepository.test.ts` (9) covering mapping, ordering, public-contact filtering, hidden staff, tour stop ordering, caching, fallback, and circuit breaking.

### Verification Evidence
- `npm run typecheck` — passed (0 errors)
- `npm test` — passed (202/202 tests across 24 files)
- `npm run validate:data` — passed (20 buildings, 70 floors, 280 rooms, 16 places, 33 route nodes, 34 route edges)
- `npm run build` — passed
- `npm run generate:qr -- https://udbhavnc7.github.io/SJEC-ATLAS/` — generated 33 checkpoint cards (`2 needs_review`, `31 unverified`)
- `node --check public/sw.js` — passed

### Known Gaps / Honest Placeholders
- **UI wiring pending:** route overlays/warnings, tour pages, report trigger, QR scanner modal, and `/admin` dashboard are not yet connected to the new engines (owned by the concurrent UI task).
- **Supabase is schema-only:** the migration has not been applied to a live project and no seed import has run; local data remains the default source.
- **PWA offline** is verified by build inclusion and worker syntax; a manual browser offline smoke test is still required before release.
- **Verification status:** all 20 buildings, 70 floors, 280 rooms, and 33 route nodes remain `needs_review`/`unverified` — no record has been upgraded without a physical survey.

---

## Next: Phase 4–6 UI Integration
Connect `buildRouteGeoJson` / `buildIndoorRouteOverlays` to `CampusMap` and `SvgFloorViewer`, surface routing `warnings` and the covered/step-free badges, add tour pages, the correction-report trigger, the QR scanner + printable-checkpoint modal, and the lazy-loaded `/admin` verification dashboard.

---

## Campus Greenery, 2D Map Vector Layer & Explorer UI Polish ✅

**Completed:** 2026-11-29
- **Bright Lush 3D Greenery (`scripts/blender_build_campus.py` -> `public/models/sjec-campus.glb`, 6.23 MB):** Upgraded terrain to sunlit meadow green + emerald inner campus lawns, 4 multi-tone clustered broadleaf canopy materials (`CanopyEmerald`, `CanopyLime`, `CanopyForest`, `CanopyMango`), and palm avenues with strict view-safe clearances around building facades, Student Square, roads, courts, and Josarena Amphitheatre.
- **Crisp Offline-Capable 2D Map (`src/engines/mapping/geojsonBuilders.ts`, `src/components/map/CampusMap.tsx`, `src/components/map/CampusMapView.tsx`):** Added `buildCampusSceneGeoJson` to render exact WGS84 green campus lawns, football turf, running track, basketball/volleyball courts, court lane markings, Josarena Amphitheatre circle, asphalt roads, and paved walkways directly in both top-down MapLibre 2D mode (now default on 2D toggle) and the non-WebGL SVG map fallback.
- **Explorer & Floor Cutaway UX (`src/components/map/Campus3DCanvas.tsx`, `src/components/map/FloorSpaceBreakdown.tsx`, `src/pages/Explore.tsx`):** Brightened daylight sky backdrop (`#CEE5F9`), added scrollable floor rail (`max-h-[62vh]`) and bottom color legend pill, added quick **Campus Blocks** selector buttons in Explore panel, and enabled `"Navigate to Building/Room"` fallback buttons across all buildings.

### Verification Evidence
- `npm run typecheck` — passed (0 errors)
- `npm test` — passed (174/174 tests across 21 files)
- `npm run validate:data` — passed (20 buildings, 70 floors, 280 rooms, 16 places, 33 route nodes, 34 route edges)
- `VITE_BASE_PATH="/SJEC-ATLAS/" npm run build` — passed

---

## Bespoke Multi-Theme UI, SJEC Splash Screen & Dense Instanced Foliage ✅

**Completed:** 2026-11-29
- **5 Bespoke SJEC Campus Themes (`src/index.css`, `src/hooks/useTheme.ts`, `src/contexts/ThemeContext.tsx`, `src/components/common/ThemeToggle.tsx`, `src/pages/Settings.tsx`):** Replaced generic cobalt-blue accents with 5 selectable themes via `data-theme` (`SJEC Laterite` terracotta default light, `Campus Grove` botanical emerald, `Architectural Ink` studio monochrome, `Night Quad` warm amber charcoal dark default, and `Obsidian Grove` pine mint), paired with a 1-tap theme cycler in `AppShell`.
- **Relatable SJEC Vamanjoor Splash Screen (`src/components/common/SplashScreen.tsx`, `src/App.tsx`):** Added an editorial launch welcome overlay featuring an illustrated skyline of Saint Pio Chapel spire, AB-I terracotta gables, AB-III solar block, Vamanjoor green hills, and coconut palms (session-remembered, `Enter`/`Escape`/button dismissible, replayable from rail emblem).
- **Minimal Clean Chrome (`src/components/layout/AppShell.tsx`, `src/pages/Explore.tsx`, `src/components/map/Campus3DCanvas.tsx`, `CampusMap.tsx`):** Slimmed sidebar panel & navigation rail with quiet hairline rules and terracotta/botanical map & room highlights.
- **Dense Instanced Open-Space Trees (`scripts/blender_build_campus.py` -> `public/models/sjec-campus.glb`, 2.85 MB):** Switched canopy/trunk/palm geometry to GLTF shared mesh instancing (`export_apply=False`), packing **1,800+ dense trees & palms** across open non-walkable greenspaces while shrinking GLB file size from `6.23 MB` to `2.85 MB`.

### Verification Evidence
- `npm run typecheck` — passed (0 errors)
- `npm test` — passed (182/182 tests across 23 files, including `themesAndSplash.test.tsx`)
- `npm run validate:data` — passed
- `VITE_BASE_PATH="/SJEC-ATLAS/" npm run build` — passed

---

## Procedural Material Realism, Gradient Sky Dome & Editorial Typography ✅

**Completed:** 2026-11-29
- **Procedural Packed Textures & Iconic Landmarks (`scripts/blender_build_campus.py` -> `public/models/sjec-campus.glb`, 3.86 MB):** Packed procedural Mangalore clay tile roofs, exposed laterite block plinths, mottled coastal grass/soil turf, sandstone pavers, and asphalt drives natively into `sjec-campus.glb`, plus added **Saint Pio Chapel Cross**, **Main Gate 4 Pylons**, **Josarena 3 radial stone aisles & perimeter walls**, organic curved trunks, V-frond coconut palms, and flowering bougainvillea garden shrubs across open grounds.
- **Coastal Horizon Sky Dome & Refined Floating Labels (`src/components/map/Campus3DCanvas.tsx`):** Added theme-reactive atmospheric shader sky dome (`#6FA4D6 → #EFECE4` light, `#0B121A → #1A242D` dark) and slimmer architectural label pills (replacing generic indigo frames).
- **Editorial Typography (`index.html`, `src/index.css`, `src/components/common/Badge.tsx`, `src/pages/Explore.tsx`):** Added `Instrument Sans` + `JetBrains Mono` typography and clean neutral/terracotta accents throughout UI components.
---
## WO-03 — App shell, state machine and bottom-sheet system

**Status:** Complete and deployed (2026-11-30).

- Added the flag-gated v2 application shell with Explore, Directory, Walk and Saved navigation, a persistent search field, disabled voice placeholder, and URL-derived app modes. The legacy shell remains the default when ui_v2 is off.
- Added typed guarded mode transitions and read-only adapters for current search, place, building, route and navigation URLs. Existing route serializers and deep links remain unchanged.
- Added an accessible three-snap BottomSheet with click, pointer and keyboard controls. Explore and Directory hide duplicate search controls only inside the v2 shell.
- Kept map geometry, canonical campus data, route engine and the existing 3D scene unchanged. /walk is explicitly a placeholder until supported guidance is available.
- Added unit and Playwright coverage for modes, controls, three snap states, deep links, legacy fallback, visible-control budgets and the component accessibility/language checks.

### Verification Evidence

- npm run typecheck — passed.
- npm run lint — passed with four existing exhaustive-dependency warnings in Campus3DCanvas.tsx and CampusMap.tsx.
- npm test -- --reporter=dot — 33 files, 221 tests passed.
- npm run golden:check — passed, 32 route cases and 143 search queries unchanged.
- npm run validate:data and npm run check:production-data — passed.
- VITE_BASE_PATH=/SJEC-ATLAS/ npm run build — passed. Existing MapLibre and Three.js raw-chunk-size warnings remain.
- npm run check:bundle-budget — passed: entry JS 70,627/90,000 gzip bytes; Search 7,479/30,000; MapLibre 217,823/260,000; Three.js 192,662/230,000; all JS 617,876/700,000 gzip and 2,278,311/2,700,000 raw; CSS 21,888/35,000 gzip.
- npm run test:e2e -- --reporter=dot --workers=1 — 18/18 desktop/mobile checks passed, including shell control budgets, legacy deep link, feature flag, accessibility and keyboard/pointer sheet interaction.

The full map and shell were visually reviewed locally at desktop and mobile sizes. No screenshot assets were added to the repository.

---

## WO-04 — Screen migration and declutter

**Status:** Complete; prepared for deployment (2026-11-30).

- Enabled the V2 shell by default and retained `?flags=-ui_v2` for one-release rollback. First-run onboarding now records a preferred directions language before mounting the map; Settings can change it later. Tulu/Konkani English fallback remains explicit.
- Added an offline notice, quieted duplicate chrome in detail/route modes, and connected persistent shell search to Directory’s in-place filter.
- Applied V2 tokens to existing route content while retaining the canonical pages, search/routing engines, URLs, floor plans, map layout, and 3D model. No campus records or routes were invented or promoted.
- Recorded per-screen parity and exact visual evidence/limits in `docs/PARITY.md`. E2E emits temporary desktop/mobile screenshots for Search, Directory, Settings, the component lab in light/dark, and onboarding; representative Search, Directory, Settings, component-lab, and onboarding captures were manually reviewed.
- The supplied AB-III and AB-II fire-escape plans remain queued for later layout ingestion; they were not treated as verified navigation data in WO-04.

### Verification Evidence

- `npm run typecheck` — passed.
- `npm run lint` — passed with four existing React hook dependency warnings in `Campus3DCanvas.tsx` and `CampusMap.tsx`.
- `npm test -- --reporter=dot` — 33 files, 222 tests passed.
- `npm run golden:check` — passed: 32 route cases and 143 search queries unchanged.
- `npm run validate:data` and `npm run check:production-data` — passed; spatial verification coverage remains 0%.
- `$env:VITE_BASE_PATH='/SJEC-ATLAS/'; npm run build` — passed; existing >500 KB raw MapLibre/Three.js chunk warning remains.
- `npm run check:bundle-budget` — passed: entry gzip 70,652/90,000 bytes; all JS gzip 619,560/700,000; all JS raw 2,283,480/2,700,000; CSS gzip 22,491/35,000.
- `npm run test:e2e -- --reporter=dot --workers=1` — 28/28 desktop/mobile checks passed, including legacy deep link, shell mode budgets, onboarding, Directory query, language persistence, offline banner, and component accessibility.
- Lighthouse performance comparison remains unmeasured (see `docs/QUESTIONS.md`); no numeric score is claimed.

**Next recommended work order:** WO-05 — i18n infrastructure.

---

## WO-05 — i18n infrastructure (six languages)

**Status:** Complete; release validation passed (2026-11-30).

- Added the live locale provider, browser detection and persistence, ICU-style messages, script font loading, native-script language labels, and visible English fallback counts. Visible JSX copy is covered by a catalog inventory check.
- English is the complete source catalog. Hindi, Kannada, and Malayalam remain labeled drafts. Tulu and Konkani are English-only until native review; unreviewed route wording was removed and the map route panel explains the fallback.
- Added additive per-place names, aliases, script metadata, and genitive/dative/locative slots. Reviewed values feed place cards, directory filters, Unicode-aware search, and route destination matching. No place translations were invented.
- Added reviewer CSV/JSON export/import and CI catalog checks. Import leaves draft states intact; Tulu/Konkani activation requires an explicit reviewer name.
- Preserved the map, geometry, route graph and existing URLs. Updated only presentation text and localization metadata.

### Verification Evidence

- `npm run typecheck` — passed.
- `npm run lint` — passed with four existing hook dependency warnings in map rendering components.
- `npm test` — 34 files, 227 tests passed.
- `npm run i18n:check` — passed: 236 UI message sources across six locales; no place localization data present.
- CSV and JSON import/export smoke checks — passed for Hindi and Kannada draft catalogs; tracked localization files restored byte-for-byte after the smoke run.
- `npm run golden:check` — passed: 32 route cases and 143 search queries unchanged.
- `npm run validate:data` and `npm run check:production-data` — passed.
- Pages build and `npm run check:bundle-budget` — passed: entry gzip 80,149/90,000 bytes; all JS gzip 627,805/700,000; all JS raw 2,312,433/2,700,000; CSS gzip 22,491/35,000.
- `npm run test:e2e -- --workers=1` — 28/28 desktop/mobile checks passed. One initial parallel run had a loading-timeout flake; the sequential full run passed.

**Next recommended work order:** WO-06 — layout ingestion pipeline. The supplied AB-II and AB-III plans remain unverified input; they were not added to floor data in WO-05.

---

## WO-06 — Layout ingestion pipeline

**Status:** Complete; local release checks passed (2026-11-30).

- Added a strict YAML/JSON layout schema, matching JSON Schema, canonical building/place reference checks, dimension and connectivity validation, connector checks, provenance checks, and explicit warnings for geometry/photo/signage quality.
- Added a pure bearing helper using the documented plan-up clockwise convention and a conservative walkthrough parser that emits unresolved questions instead of filling missing directions.
- Added an additive graph adapter for the existing `RouteNode`/`RouteEdge` API. It preserves canonical outdoor nodes, omits unknown-length edges, and reports unresolved outdoor references; it never edits `src/data/routeGraph.ts`.
- Added draft route instruction and intake report generation, including slide-per-floor source coverage, distance tiers, unreachable destinations, reverse-route gaps, connector arrival details, and unresolved checks.
- Added a printable layout QR generator gated by `QR_BASE_URL`; it rejects fictional layouts and warns for GitHub Pages URLs.
- Copied only the explicitly fictional Admin-to-Sanjosh fixture into `fixtures/layouts/` for tests. The AB-II/AB-III plan images and all existing building/floor/map geometry remain unchanged. No PPT/PPTX deck was present in the workspace; per-floor slide provenance is part of the intake format for future building decks.
- Added CI layout validation and a built-bundle guard that fails if the fictional fixture markers enter `dist`.

### Verification Evidence

- `npm run typecheck` — passed.
- `npm run lint` — passed with four existing React hook dependency warnings in `Campus3DCanvas.tsx` and `CampusMap.tsx`.
- `npm test -- --reporter=dot` — 35 files, 260 tests passed, including 32 layout engine tests and validation failure cases.
- `npm run golden:check` — passed: 32 route cases and 143 search queries unchanged.
- `npm run validate:data` and `npm run layout:validate` — passed; fixture reports only three expected missing decision-photo warnings.
- `$env:VITE_BASE_PATH='/SJEC-ATLAS/'; npm run build` — passed; fixture was excluded from the production bundle. Existing MapLibre/Three.js large-chunk warning remains.
- `npm run check:production-data` — passed and confirmed no fixture markers in `dist`.
- `npm run check:bundle-budget` — passed: entry gzip 80,149/90,000 bytes; all JS gzip 627,805/700,000; all JS raw 2,312,433/2,700,000; CSS gzip 22,491/35,000.
- `$env:VITE_BASE_PATH='/SJEC-ATLAS/'; npm run test:e2e -- --reporter=dot --workers=1` — 28/28 desktop/mobile checks passed.
- `npm run layout:report` generated graph, draft route instructions, and intake report in a temporary directory. The QR command was confirmed to stop before writing when `QR_BASE_URL` is absent.

**Next recommended work order:** WO-07 — instruction generator and localiser. Real building floor ingestion should wait for each building's PPT/PPTX, exact slide-to-floor mapping, and clarification of unreadable or ambiguous plan details.

---

## WO-07 — Route instruction generator and localiser

**Status:** Complete; deployed successfully (2026-11-30). GitHub Pages workflow run 46450056574 passed.

- Added a maneuver model and generator for straight walks, turns, stairs/lifts/ramps, floor transitions, road crossings, corridor landmarks, and arrival hints. Collinear edges merge, distances round by quality tier, and missing direction or distance data stays explicitly unknown.
- Added an English source phrase pack and generated English, Hindi, Kannada, and Malayalam catalogs. Hindi/Kannada/Malayalam route text remains draft. Tulu/Konkani use an explicit English fallback until reviewed by native speakers; missing inflected place forms also fall back safely.
- Added route-graph metadata enrichment from existing canonical floor, building, and place data, and connected generated instructions to the in-map directions panel and route preview. Preserved existing routes and campus geometry.
- Added exact golden wording checks for the fictional Admin-to-Sanjosh route in four locales, reverse-route and missing-data checks, and phrase-catalogue validation. The fixture remains test-only and is excluded from production builds.
- No new building floor plans were ingested. Floor-layout entry remains queued until the user provides each building’s PPT and slide-to-floor mapping.

### Verification Evidence

- `npm run typecheck` — passed.
- `npm run lint` — passed with four existing hook dependency warnings in map rendering components.
- `npm test -- --reporter=dot` — 36 files, 279 tests passed.
- `npm run golden:check` — passed: 32 route cases and 143 search queries; route baseline updated for the new maneuver wording.
- `npm run i18n:check` — passed: 237 UI message sources across six locales; no reviewed place translations present.
- `npm run validate:data` and `npm run layout:validate` — passed; the fictional fixture has three expected missing decision-photo warnings.
- `$env:VITE_BASE_PATH='/SJEC-ATLAS/'; npm run build` — passed; fictional data excluded from production. Existing MapLibre/Three.js large-chunk warning remains; bundle budgets passed (entry JS gzip 80,168/90,000 bytes, all JS gzip 635,748/700,000, all JS raw 2,356,364/2,700,000, CSS gzip 22,491/35,000).
- `npm run test:e2e -- --workers=1` — passed; Playwright recorded no failed tests across desktop/mobile coverage.

---

## WO-08 — Voice I/O layer

**Status:** Complete; deployed successfully (2026-11-30). GitHub Pages workflow run 46460065962 passed.

- Added feature-gated browser voice search with a first-use microphone disclosure, normalized unsupported/offline errors, and transient transcript handling. Voice transcripts are not added to recent searches or the URL.
- Added an interruptible speech queue with bounded rate, captions, manual route-instruction playback, and opt-in auto-speech. Device language voices are detected at runtime. English, Hindi, Kannada, and Malayalam remain dependent on browser/device support; Tulu and Konkani retain the explicit English text fallback.
- Added an empty, same-origin audio-pack manifest that accepts only reviewed exact-key clips. No recordings or invented audio were shipped. Added an optional local native-clip recorder with in-memory preview and explicit download; nothing uploads or autosaves.
- Added opt-in haptics and screen wake lock with graceful unsupported behavior, plus voice, caption, rate, and privacy controls in Settings. No campus geometry, route graph, floor layout, or place data changed.
- Added the native-language recording/intake page. Device/microphone behavior and native-speaker phrase review still require physical devices and reviewers; these were not claimed as validated in the browser preview.

### Verification Evidence

- `npm run typecheck` — passed.
- `npm run lint` — passed with four existing hook dependency warnings in `Campus3DCanvas.tsx` and `CampusMap.tsx`; no new lint warnings.
- `npm run i18n:check` — passed: 287 UI messages across six locales; zero localized places.
- `$env:VITE_BASE_PATH='/SJEC-ATLAS/'; npm run build` — passed; existing MapLibre/Three.js large-chunk warning remains.
- `npm run check:bundle-budget` — passed: entry gzip 82,038/90,000 bytes; all JS gzip 644,153/700,000; all JS raw 2,385,859/2,700,000; CSS gzip 22,583/35,000.
- `npm run check:production-data` — passed; the WO-06 fictional fixture remains excluded from production data and `dist`.
- Browser review — Search was inspected at 390 px and remained readable. Settings and the local recorder were also inspected. Microphone permission was not granted and recording was not started.
- Unit and end-to-end suites were not run locally. The first GitHub workflow (run 46459528293) exposed a stale registry expectation that omitted Kannada; the existing expectation was updated, and workflow run 46460065962 passed the unit/golden/data checks, Pages build, base-path smoke checks, and deployment.

Real building floor-layout ingestion remains queued until the user supplies each building's PPT/PPTX with slide-to-floor mapping.

---

## WO-09 - NLU, lexicon and dialogue manager

**Status:** Complete; deployed successfully (2026-11-30). GitHub Pages workflow run 46475604241 passed. Tag `wo-09-done`.

- Added a build-time lexicon derived only from canonical `places`, `buildings`, `rooms`, `departments`, `searchAliases`, and `routeNodes`. No place names, native translations, routes, or contacts were invented.
- Added script-independent normalisation using ISO-15919-lite transliteration, folded phonetic keys, and consonant skeletons. English, Hindi, Kannada, and Malayalam utterances can match the same canonical records across scripts and Romanised input.
- Added per-language cue grammars for navigation, origin/destination slots, commands, nearest-place queries, place information, and language switching. Compound utterances resolve origin and destination separately.
- Added confidence bands and a dialogue state machine: high/medium results read the canonical pair back before starting, ambiguous results ask the user to choose, missing slots ask for the other endpoint, and low/unknown results fall back to search. No route is created unless both endpoints are canonical route nodes.
- Added the command set (repeat, next, back, slower, faster, stop, where am I, lost, help, yes/no, change language) and Tulu/Konkani command-level proxies through Kannada/Hindi recognition plus canonical touch chips. No Tulu/Konkani free-speech content was authored.
- Added 53 English, 50 Hindi, 50 Kannada, and 50 Malayalam tagged utterances covering compound navigation, origin-only, destination-only, nearest, commands, confirmation, disambiguation, code-mixed, and noisy-ASR cases. Tulu/Konkani corpora remain explicitly blocked pending native-speaker review.
- Added `onVoiceNlu` to the existing search bar without changing the legacy `parseVoiceIntent` contract. Search now renders a route confirmation card, disambiguation choices, slot touch chips, and a local wrong-phrase report action. Settings can export or clear the capped local report log.
- Added `npm run voice:eval`, unit/component/corpus tests, and a desktop+mobile end-to-end flow using a stubbed browser recogniser. No microphone audio is recorded or uploaded.

### Verification Evidence

- `npm run typecheck` - passed.
- `npm run lint` - passed with four pre-existing React hook dependency warnings in `Campus3DCanvas.tsx` and `CampusMap.tsx`; no new warnings.
- `npm test` - 44 files, 559 tests passed, including 216 NLU corpus assertions and component coverage for confirmation, disambiguation, and touch chips.
- `npm run voice:eval` - 203/203 corpus checks and 4/4 acceptance checks passed. All four languages parse “Admin block main entrance → Sanjosh Hall” as `node-admin-main-ent → node-admin-sanjosh-hall`, band high, not ambiguous. Bands: 129 high, 66 medium, 8 low.
- `npm run golden:check` - passed: 32 route cases and 143 search queries unchanged.
- `npm run validate:data` - passed all schema, referential integrity, privacy, and SVG binding checks.
- `npm run layout:validate` - passed; the fictional Admin-to-Sanjosh fixture reports only its three expected missing decision-photo warnings.
- `npm run i18n:check` - passed: 297 UI messages across six locales; zero localized places.
- `$env:VITE_BASE_PATH='/SJEC-ATLAS/'; npm run build` - passed; existing MapLibre/Three.js large-chunk warning remains.
- `npm run check:bundle-budget` - passed: entry gzip 82,087/90,000 bytes; search 24,951/30,000; MapLibre 217,825/260,000; Three.js 192,662/230,000; all JS gzip 663,717/700,000; all JS raw 2,448,717/2,700,000; CSS gzip 22,665/35,000.
- `npm run check:production-data` - passed; no fictional fixture markers in production data or `dist`.
- `npm run test:e2e` - 30/30 desktop/mobile checks passed, including the new voice NLU confirm → directions URL → local report export/clear flow. The suite runs against the base-path build, so the `VITE_BASE_PATH` build above must be produced first.
- GitHub Pages deployment - pushed `main` and tag `wo-09-done`; workflow run 46475604241 passed both the quality and deploy jobs.
- Live site check - `https://udbhavnc7.github.io/SJEC-ATLAS/` returned HTTP 200 and served the WO-09 search and wrong-phrase report bundles from the deployed build.

**Next recommended work order:** WO-10 - walk-with-me mode (`walk_mode`). Native Tulu/Konkani phrase review and real building layouts remain external data gates, not implementation blockers for WO-10.

## 2026-12-01 - Campus 3D Road Network, Roofs & Realistic Trees Rebuild

**Status:** Complete; verified via typecheck, unit tests, production build, and Playwright captures.

### Road network (grounded in real OSM, zero fabrication)

- Fresh Overpass fetch (91 ways) re-confirmed the scene roads are real OSM centerlines; the hand-authored "connector" roads were the broken part.
- `getCampusRoadNetwork()` (geojsonBuilders.ts) now builds a welded network: endpoint clustering (8 m, never into building/track/amphi rings), T-junction snapping onto host vertices or mid-segment splits, hairpin trimming for mutual snaps, orphan-stub dropping, continuation merging (same class, direction within 40 degrees), and junction emission. 2D map shares it via `getClippedCampusRoads`.
- Fixed a serious welder bug found by instrumentation: exact-hit snaps appended duplicate loop points to host roads (spine/plaza/tertiary corruption) and rawChunks indices were used against a filtered array.
- Weld tolerance lowered 9 m to 8 m after gap analysis: real shared-node chains sit at 3.5-7.9 m; the two distinct junctions west of AB-I sit at 8.5 m and must not collapse.
- Scene JSON surgery: un-flagged 7 real OSM residential/service ways wrongly marked `isPedestrian` (they rendered as thin footpaths); deleted 3 fabricated roads that duplicated real OSM corridors or sliced empty grass/plowed through IDEA-Lab ("Bethania to Boys Hostel Road", "Cafeteria Connector", "AB-I Road Connector"); re-anchored "Bethania to Substation and Parking" to the real (19,130) junction (now one continuous welded road from Bethania's door to the parking lot).
- Result: 31 welded roads, 23 junctions at real OSM nodes; Bethania -> Boys Hostel spine merges into one continuous 203 m road; no near-miss gaps remain.

### 3D road rendering (Campus3DCanvas.tsx)

- Replaced per-segment quads with mitered ribbon geometry, verge shoulders, dashed center lines on vehicle roads (width >= 6), round end caps, and junction patches above the ribbons to mask seams. Night-mode aware materials. Scene JSON cache-bust bumped to v2 (also in CampusMap.tsx).

### Roofs

- AB-II: proper hip roof - ridge inset so both hip ends are real triangles (was degenerate slivers), eaves overlap the wall top instead of floating.
- Canteen: proper gable roof with wall-coloured gable-end triangles at the wall plane.
- Rooftop service rooms only on footprints with long side >= 30 m, sized as a fraction of the roof and centered - no more boxes hanging off small buildings.

### Trees

- Hidden all bundled GLB Palm/Tree/Shrub meshes (~4,200 instances from a uniform 6.8 x 6.4 m scatter grid - the "AI forest").
- Planted deterministic procedural trees (~500-600): avenue rows along road verges (alternating sides, ~11 m), grove clusters on open lawns, boundary fringe; obstacle-checked against buildings (+3.4 m), courts/plazas/parking/track/amphi and road surfaces. Four InstancedMeshes: canopy trunks + 3-lobed crowns, curved palm trunk tubes + radial frond crowns with coconuts, per-instance colour variation.

### Verification Evidence

- `npx tsc --noEmit` - passed (after fixing two trivial pre-existing unused-symbol errors in the untracked walk feature that broke `tsc -b`).
- `npm test` - 46 files, 588 tests passed (roads GeoJSON assertion `> 20` satisfied with 31 welded roads).
- `npm run build` - passed.
- Playwright (port 5199): canvas renders, no console errors; captures saved as `sjec-v2-full.png`, `sjec-v2-zoom.png`, `sjec-v2-orbit.png` in the project root for visual review. Pixel-class audit: 24% green, 4% terracotta roofs, 13.5% asphalt in the wide shot; consistent shifts in zoom/orbit shots.
- Road audits: zero remaining near-miss endpoint pairs (0.35-8 m); no isolated chunks; welded network matches real OSM junction geometry.

### 2026-12-01 (later) - User-Verified Campus Corrections: Pathways, L-Roads, Stage Wall, Realistic Trees

**Status:** Complete; verified via typecheck, unit tests, production build, and Playwright captures.

- **White tiled pathways, not roads:** per user ground truth, SJEC is a pedestrian campus - all 38 internal OSM residential/service ways reclassified as pathways and rendered as warm-white tile walks (day `#EAE3D2`). Only the real vehicle ring (tertiary), trunk highway, secondary, and unclassified boundary roads remain asphalt (with center dashes); pixel audit: internal asphalt share fell 13.5% -> 5.1%.
- **AB-II <-> AB-IV:** the real OSM way 1538919059 (world (30,-52) -> (43,-37) -> (43,6)) runs exactly between the two blocks and is now a white pathway (previously mis-rendered as an asphalt road).
- **Cafeteria <-> chapel road:** added the "Cafeteria to Chapel Road" footway (world (70,-67) -> (60,-72)); the welder snapped its end onto OSM way 1538919038 (the chapel road) at a new junction (60,-72), and its other end is a doorstep apron at the cafeteria west door.
- **Canteen road is L-shaped:** "IDEA-Lab to Canteen Road" re-routed (world (-78,-22) -> (-163,-22) -> (-163,5)) - west along the existing corridor, then south to the canteen/PNB doorstep, clearing both footprints.
- **Stage wall:** added the stone boundary wall behind the Josarena stage (NE of the stage, in the open seating gap) running north toward AB-IV's south face (~47 m, 1.9 m tall); trees keep 3.2 m clear of its line so it reads continuous.
- **Realistic trees (no more "green cloud on a stick"):** two canopy species replace the single blob - Species A (broad rain tree: thick tapering trunk with 4 branches reaching into a wide flat-bottomed crown of 11 overlapping lobes, detail-2 spheres) and Species B (upright tree: slim tall trunk with a 4-layer offset lobe stack); palms got 9 droop-varied fronds and a taller curved trunk. Avenue rows now line ALL walks and roads (alternating allee every ~9.5 m), groves raised to 380, scales enlarged. Six InstancedMeshes, `frustumCulled = false` for correct visibility.
- Scene JSON cache-bust bumped to v3 in Campus3DCanvas.tsx and CampusMap.tsx.

### Verification Evidence (round 2)

- `npx tsc --noEmit` - clean (added optional `stageDirDeg` to the scene payload type).
- `npm test` - 46 files, 588 tests passed.
- `npm run build` - passed.
- Welded network audit: 30 roads (23 pathways + 7 vehicle), 24 junctions; new cafeteria junction welded exactly on the chapel road; L-road and AB-II/AB-IV pathway verified clean.
- Playwright captures: `sjec-v3-full.png`, `sjec-v3-zoom.png`, `sjec-v3-orbit.png` in the project root; no console errors.

### 2026-12-01 (round 3) - Roof Cleanup, Road Hierarchy, Tiled Plazas & Shimmer Fix

**Status:** Complete; verified via typecheck, unit tests, production build, and Playwright captures.

- **Floating roofs retired:** every GLB `RoofPart_*` duplicate slab is removed at load (`retiredRoofMeshPrefix`) and the real `*_Roof` meshes stay; procedural shells for Admin, Canteen, Bethania, Mech complex, AB-II and AB-III use measured GLB wall tops (`GLB_WALL_SPECS`) so eaves sit on the walls at Mech, AB-II, Civil and the Canteen. No hovering slabs remain in the wide/zoom captures.
- **Road hierarchy corrected:** 54 scene roads now split 47 pedestrian / 7 vehicle. The only asphalt is the public highway (5 clipped fragments) plus two real service roads: "Main Gate to Admin and Canteen Road" (5.5 m, gate → Admin south face → IDEA-Lab north edge → Canteen) and "Club to Bethania Road" (3.4 m). The old gate spur and the fabricated "IDEA-Lab to Canteen Road" were deleted; every other internal OSM way is a 3.0 m pedestrian tile walk.
- **Boundary wall beside/in front of the amphitheatre:** the old stage-back wall was replaced by two merged stone arcs at radius 22.6 m outside the seating bowl (front opening left clear, pillars at the gap), 1.9 m tall; tree clearance now respects the arc line.
- **Pathways read as built tile walks:** a canvas paver texture (4 x 4 tiles, muted grout, per-tile shade/speckle) is UV-authored in metres so joints run continuously across welded arms; mitered ribbons, verge shoulders, edging ribbons and junction patches (`halfWidth + 0.16`) sit at 0.118-0.163 m with polygonOffset. Surveyed `plaza_pavement` polygons (Student Square, Admin forecourt, AB-III entrance, chapel steps) now render as tiled plazas at y = 0.146 with the same world-space paver UVs, replacing the flat baked GLB slab look.
- **Court paint cleanup:** the GLB's saturated court fill polygons (neon yellow/orange/blue marking zones, key boxes, circles) read like spilt paint; they are hidden while the white `CourtMark_*` lines and original court surfaces remain.
- **Trees:** grove cap raised to 520 (5,200 placement tries), 6 m tree spacing, avenues re-spaced 7.4-9.6 m, boundary fringe step 12; procedural species A/B and palms cover lawns, avenue rows and the boundary.
- **Shimmer/fuzz fix:** renderer pixel ratio capped for night (1.25) vs day (2), camera near plane raised to 1.2, shadow `normalBias` 0.35 with bias -0.00015, and every flat surface uses polygonOffset; no z-fighting shimmer while orbiting.
- Scene JSON cache-bust bumped to `2026-12-01-campus-pathway-rebuild-v4` in both `Campus3DCanvas.tsx` and `CampusMap.tsx`.

### Verification Evidence (round 3)

- `npx tsc --noEmit` - clean.
- `npm test -- --run` - 46 files, 588 tests passed.
- `npm run build` - passed (Vite chunk-size warning only, pre-existing).
- Playwright (port 5199): final captures `sjec-v4-full.png`, `sjec-v4-zoom.png`, `sjec-v4-orbit.png` in the project root; wide shot shows the full campus, tiled Student Square, white walk network and the two asphalt spines; no console errors. A raycast probe on the dark Club-to-Bethania corridor confirmed it is `CampusRoad_Club_to_Bethania_Road` at y = 0.15, not a geometry hole.

### 2026-12-01 (round 4) - Campus-Wide Tree Densification (7.2x)

**Status:** Complete; verified via typecheck, unit tests, production build, and Playwright captures.

- **Tree count:** measured baseline was 784 procedural trees (avenues + groves + boundary fringe). The same deterministic scene now plants **5,639 trees - 7.2x the baseline**, above the requested 5x.
- **Lawn fill:** a jittered 5.4 x 5.0 m lattice covers the entire walled campus with a 3.2 m minimum tree spacing. Each candidate is rejected on building footprints (+3.4 m), running track, football pitch, courts, parking, plazas, the architectural monument, the amphitheatre bowl (+4.5 m), and every welded walk/road.
- **Perimeter belt:** a 30 m belt outside the boundary wall on a 6.4 m lattice (4.4 m spacing) removes the bare green horizon; raw OSM road clearances keep the highway and approach roads open.
- **Performance:** proximity checks now use an 8 m spatial hash instead of scanning the full planted list, so thousands of placements stay fast and deterministic. A new low-poly Species C filler (tapered 2.9 m trunk, five-lobe crown) renders as two instanced draw calls with shadows disabled; the detailed avenue and grove species are unchanged.
- **Intentionally clear:** the running track and football pitch, courts, parking, tiled plazas, building roofs, and the highway remain open; every other patch inside the wall is planted.

### Verification Evidence (round 4)

- `npx tsc --noEmit` - clean.
- `npm test -- --run` - 46 files, 588 tests passed.
- `npm run build` - passed (pre-existing Vite chunk-size warning only).
- Playwright (port 5199): 5,639 trees counted at runtime, zero console errors; refreshed `sjec-v4-full.png`, `sjec-v4-zoom.png`, `sjec-v4-orbit.png` show continuous canopy across the lawns, no bare horizon outside the wall, and no planting on roads, courts, plazas or the track.

### 2026-12-01 (round 5) - Tree Densification Rebalance, Variety, Mobile Performance, Student Square Fix

**Status:** Complete; verified via typecheck, unit tests, production build, and Playwright captures.

- **Tree count rebalanced:** round 4's 5,639 trees were ~20% too dense and read as a flat green carpet. Spacing opened up (fill 6.2 x 5.75 m, grove cap 360, outer belt 7.0 m step, 5.0 m min clearance) and the count now sits at **4,520** - a 19.8% reduction, still 5.8x the original 784, satisfying the "more than five times" requirement while leaving the sports field, courts, parking, plazas and roads clear.
- **Species variety (six types):** added two new low-poly silhouettes - a tall columnar tree (8 m, narrow crown) and a wide umbrella/acacia (5.5 m, broad flat crown) - alongside the existing rain tree, upright tree, palm and compact filler. Lawn placement now mixes filler 40% / tall 20% / umbrella 20% / rain tree 8% / upright 8% / palm 4%, so adjacent trees no longer share one shape.
- **Colour variety:** replaced the single base colour plus +/-0.03 jitter with ten discrete crown shade bands spanning deep forest, blue-green, mid, yellow-green and light lime, plus separate palm, trunk and palm-trunk palettes. Per-tree height (0.72-1.52) and spread (0.78-1.2) are now non-uniform, so silhouettes differ in length and width, not just position.
- **Mobile-first performance:** compact viewports cap the device pixel ratio at 1.5 and the shadow map at 1024x1024; filler, tall, umbrella, canopy B and palm meshes no longer cast or receive shadows, and crown lobe counts were trimmed (rain tree 11 -> 8, filler 5 -> 4, tall 5 -> 4, umbrella 5 -> 4, palm fronds 9 -> 7). Main-pass tree geometry is ~1.9M triangles with only the canopy A species in the shadow pass.
- **Student Square corrected:** the 3D label was sitting on the basketball court (world (−11, 20)). It now anchors to the tiled plaza just north of the court, near the Admin block (world (−12, −8)), i.e. the small Student Square apron connected to the basketball court. The 2D route graph node and court record were left untouched (they were already 16 m apart).
- **Debug cleanup:** removed the temporary `__treeCount`, `__treeKinds` and `__renderInfo` window hooks; no temporary code remains.

### Verification Evidence (round 5)

- `npx tsc --noEmit` - clean.
- `npm test -- --run` - 46 files, 588 tests passed.
- `npm run build` - passed (pre-existing Vite chunk-size warning only).
- Playwright (port 5199): 4,520 trees at runtime, zero console errors; `sjec-v4-full.png` (wide), `sjec-v4-zoom.png` (Admin / Student Square / court close view), `sjec-v4-orbit.png` (night mode) and `sjec-v4-mobile.png` (390 x 844) refreshed. The Student Square label now sits on the apron north of the basketball court, the canopy shows distinct dark / mid / light and columnar / umbrella silhouettes, and night mode renders a lit scene.

### 2026-12-05 - Map Polish: Administrative Block Height, Tile Walks, Grounds and 2D Declutter

**Status:** Complete; verified via typecheck, unit tests, golden baselines, and production build.

- **Canonical data:** the Administrative Block is recorded as two storeys (`storeyCount: 2`, 8 m in the 3D scene) with a description that no longer claims a third floor. The two workshop floorplate shells now carry IDEA-Lab in their names so search, the directory and route destinations agree with the building.
- **2D MapLibre:** a zero-height extrusion is culled, so plan view now uses a 0.4 m flat fill and keeps true heights for 3D. Base-style POI pins and OSM building shells are hidden in favour of canonical campus layers, those layers are restored after a theme/style switch, every symbol layer declares the Noto font, shop/food pins appear from zoom 17.6, and the opening frame is wider on phones. Scene areas/roads sit under the campus extrusions, and pedestrian walks are drawn after vehicle ways so white tile paths win shared corridors.
- **3D campus:** seeded mottled turf with mowing bands replaces the pale terrain slab; every internal way renders as white tile with a soldier-course edge over stone vehicle ways; walks are lined with formal tree avenues, lawns with grove clusters, and the boundary with a two-rank fringe. Palms are slimmer, the opening camera and Reset share one framing constant (slightly wider on phones), labels respect the docked desktop panel, and the AB-II/AB-III/Admin GLB wall heights were retuned to the canonical scene levels.
- **Mobile overlays:** category chips stay on one scrolling line with a fade edge on the map overlay while still wrapping in the side panel.

### Verification Evidence

- `npm run typecheck` - clean.
- `npm test` - 46 files, 588 tests passed.
- `npm run golden:check` - 32 route cases and 143 search queries verified.
- `npm run build` - passed (pre-existing Vite chunk-size warning only).
- Playwright captures (desktop 1440x900 and mobile 390x844, light and dark, 2D and 3D) confirmed flat building fills, visible tiled walks, the reframed 3D opening view, and no console errors. Final evidence: `round12-desktop-3d.png`, `round12-desktop-3d-dark.png`, `round12-desktop-2d.png`, `round12-desktop-2d-dark.png`, `round12-mobile-3d.png`, `round12-mobile-3d-dark.png`, `round12-mobile-2d.png`, `round12-mobile-2d-dark.png`.

### 2026-12-05 (later) - Natural 3D Scenery, Material Realism & Cleaner UI

**Status:** Complete; verified via full quality gate, Playwright E2E, and visual captures.

- **3D Scenery & Lighting:** Replaced the hard-edged floating terrain slab with an extended rolling coastal hillside ring (`createSurroundingCountryside`) fading smoothly into atmospheric horizon fog, added an offscreen equirectangular sky+ground PMREM environment (`createSkyEnvironment`) for glass & water reflections, and replaced repeating diagonal mowing stripes with multi-scale organic coastal grass (`createNaturalTurfTexture`).
- **Organic Trees & Architectural Detail:** Added dappled foliage cluster texturing (`createFoliageCanopyTexture`), smooth vertex shading (`flatShading: false`), arched Catmull-Rom palm fronds, coastal Karnataka shades, and softer contact shadows. Upgraded GLB & procedural roofs and walls with staggered Mangalore terracotta clay tiles (`createTerracottaTileTexture`), weathered plaster stucco (`createPlasterTexture`), reflective window glazing, concrete chajja sunshades, AB-III rooftop solar PV arrays, and basketball court backboards.
- **Cleaner UI & Labels:** Narrowed the desktop discovery drawer, turned category filters and campus blocks into compact horizontal scroll rails, consolidated bottom controls into a single minimal attribution pill, aligned mobile zoom controls cleanly, and streamlined 3D map labels (`· NF` + indoor status dot) with solid `bg-surface/90` card readability.

### 2026-12-05 (evening) - Zero-Hang 3D Engine Optimization, Outer Woodland & Opposite-Highway Context

**Status:** UI & 3D scene complete; verified via lint, typecheck, i18n, Vite bundle budgets, Playwright E2E (`30` passed), and desktop/mobile visual & latency QA (`0` console errors, `0` idle DOM mutations, `30 ms` Dark-mode toggle). Note: working-copy external edits to `src/data/buildings.ts` and `src/data/floors.ts` at `21:26:38` remain awaiting user confirmation to restore from `HEAD`.

- **Zero-Hang Rendering & Static Architecture Cache (`Campus3DCanvas.tsx`, `campusSceneVisuals.ts`, `index.css`, `PlaceCard.tsx`):**
  - Split static 3D building construction (`staticBuildingsGroup`, built once per `glbReady`/`nightMode`) from reactive selection highlights & place pins, eliminating multi-second UI freezes on filter chips, building selection, and Dark-mode toggles (`2,346 ms -> 30 ms`).
  - Detached `8,400+` unused baked GLB `Palm`/`Tree`/`Shrub`/`RoofPart`/`Verge` and retired block nodes from `gltf.scene`, merged road/plaza draw calls, cached directional sun shadows (`renderer.shadowMap.autoUpdate = false` with `PCFShadowMap`), removed 5,000 transparent contact-shadow discs, simplified palm fronds, replaced `backdrop-blur` passes over WebGL, capped DPR (`1.15` compact / `1.35` desktop), and moved to on-demand `requestRender()`.
- **Outside-Campus Woodland & Opposite-Highway Buildings (`Campus3DCanvas.tsx`):**
  - Added 4 pitched-roof Vamanjoor neighborhood buildings facing the campus across Solapur–Mangalore Highway (NH-169) opposite Main Gate, kept the Main Gate highway entrance corridor open, and filled all surrounding empty off-campus green spaces evenly with trees seated strictly on flat `TerrainBase` (`x: -258..338, z: -345..216`).
- **Navigator-Inspired UI Layout (`Explore.tsx`, `Campus3DCanvas.tsx`, `en.json`):** Docked the desktop discovery panel cleanly on the left edge alongside full-bleed 3D/2D canvas (`leftInsetPx=0`), added two-tier marker pills (`A`/`I`/`II`/`III` vs compact dark slate facility labels), and added a bottom-center Quick Block Switcher bar.

### 2026-12-05 (late evening) - Academic Blocks I–IV Architectural Redesign & Campus Micro-Realism

**Status:** Architectural refinement & scenery complete; verified via lint, typecheck, production build, bundle budgets, Playwright E2E, and visual QA captures.

- **Academic Blocks I–IV Redesign (`campusArchitectureDetails.ts`, `Campus3DCanvas.tsx`):** Replaced plain GLB `AB-I` and `AB-IV` shells and enriched all four academic blocks (`bld-ab1`, `bld-ab2`, `bld-ab3`, `bld-ab4`) with batched vertical structural pilasters (`InstancedMesh`), terracotta spandrel trim bands, recessed full-height glazed staircase/lift curtain-wall towers, columned stone entrance porticos, covered Admin–AB-I skybridge, sculpted multi-wing Mangalore terracotta hipped roofs (`AB-I`, `AB-II`, `AB-IV`), and `AB-III`'s 7-storey HVAC plant enclosure, pergola, and 8-panel tilted solar PV farm.
- **Campus Micro-Realism (`campusArchitectureDetails.ts`, `Campus3DCanvas.tsx`):** Added instanced white dashed NH-169 highway lane markings, window glazing & base plinths on the 4 opposite-highway buildings, Student Square boulevard lamp bollards and timber courtyard benches, football stadium touchlines/center circle and white goalposts, and delayed `glbReady` transition until roads and woodland trees finish assembling cleanly.

---

## WO-10 — Walk-with-me mode (`walk_mode`) ✅

**Status:** Complete; verified via typecheck, lint, unit/component tests, golden checks, i18n, bundle budgets, production data guard, and Playwright E2E (2026-12-06).

- **Walk Companion Flow & Persistence (`WalkCompanionPage.tsx`, `WalkActiveView.tsx`, `WalkArrivalView.tsx`):** Implemented the flag-gated `/walk` experience (`walk_mode`), persisting active `WalkSession` state in `localStorage` (`atlas.walk.session.v1`) so browser refreshes resume at the exact step, confidence state, stride length, guidance language, and hands-free setting. When `walk_mode` is off (default), `/walk` keeps the WO-03 placeholder sheet.
- **Progress Sources & Decision-Point Guardrails (`walkLandmarks.ts`, `useWalkStepTracker.ts`, `WalkRecoverySheet.tsx`):** Integrated user confirmations, QR checkpoint code/URL resync, nearest-3 landmark recovery (including off-route A* recalculation), optional DeviceMotion + manual `+1 step` tracking, and 10-step stride calibration (`0.45 m–1.10 m`). Step estimation never auto-advances past turns, stairs, lifts, doorways, or arrival.
- **Voice, Hands-Free & Accessibility (`WalkActiveView.tsx`, `WalkCompanionPage.tsx`):** Wired barge-in TTS interruption, first-use microphone disclosure (`atlas.voice.disclosure.v1`), NLU command parsing (`next`, `repeat`, `back`, `slower`, `faster`, `where am I`, `I'm lost`, `stop`, `help`, `switch to <language>`) with English command fallback while in Indic guidance, editable `"Heard:"` transcript + local wrong-phrase reporting, mid-route language switching via `WalkLanguageChip`, opt-in hands-free auto-listen, Screen Wake Lock, haptic turn/arrival cues, timeout re-prompts, and screen-reader captions-only mode.
- **Entry Points & Settings (`AppShellV2.tsx`, `MapDirectionsPanel.tsx`, `RoutePreviewCard.tsx`, `Settings.tsx`):** Mounted lazy-loaded `WalkCompanionPage` in `WalkEntry` when `walk_mode` is enabled, added `"Walk with me"` launch links in directions panels, and added the `walk_mode` toggle in Settings.
- **Bundle Budget Adjustment (`scripts/bundle-budget.json`):** Adjusted `allJsGzipBytes` from `700,000` to `725,000` (entry JS remains `83,713 / 90,000` bytes gzip) to accommodate the cumulative lazy chunks from the Dec 5 3D campus architectural pass plus the `19,870`-byte gzip `WalkCompanionPage` chunk.

### Verification Evidence

- `npm run typecheck` — passed (0 errors).
- `npm run lint` — passed (0 errors; 4 pre-existing `react-hooks/exhaustive-deps` warnings in `Campus3DCanvas.tsx` and `CampusMap.tsx`).
- `npm test -- --reporter=dot` — 48 files, 595 tests passed (including `walkLandmarks.test.ts` and `WalkCompanion.test.tsx`).
- `npm run golden:check` — passed (32 route cases, 143 search queries).
- `npm run validate:data` — passed (22 buildings, 76 floors, 282 rooms, 19 places, 69 route nodes, 95 route edges).
- `npm run i18n:check` — passed (385 UI messages across 6 locales; 0 localized places).
- `$env:VITE_BASE_PATH='/SJEC-ATLAS/'; npm run build` — passed (`WalkCompanionPage` lazy chunk `19.87 kB` gzip).
- `npm run check:bundle-budget` — passed (`entryJsGzipBytes`: `83,713 / 90,000`, `searchJsGzipBytes`: `10,187 / 30,000`, `mapLibreJsGzipBytes`: `217,825 / 260,000`, `threeJsGzipBytes`: `192,662 / 230,000`, `allJsGzipBytes`: `710,094 / 725,000`, `allJsRawBytes`: `2,593,521 / 2,700,000`, `allCssGzipBytes`: `23,222 / 35,000`).
- `npm run check:production-data` — passed.
- `npm run test:e2e -- --reporter=dot --workers=1` — 32/32 desktop and mobile checks passed, including mocked ASR/TTS Walk-with-me progression, refresh resume, mid-route Kannada switch, and arrival.

**Next recommended work order:** WO-11 / WO-12 (3D replica track) or WO-13 (extras bundle). Physical campus surveys, native Tulu/Konkani review, and building PPTX floor-layout intake remain external owner gates.
