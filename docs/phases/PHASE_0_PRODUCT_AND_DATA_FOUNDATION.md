# Phase 0 — Product, Tooling & Data Foundation

**Goal:** Establish a rock-solid engineering foundation, design system, canonical TypeScript models, clean repository boundary, and clearly labeled seed data so Phases 1–6 build cleanly with zero rework.
**PRD Mapping:** Phase 0, Section 10 (Data Model), Section 12 (Tech Architecture), Section 19 (Known Seed Records), `ADMIN-02` (data-model level).

---

## 1. Deliverables

### 1.1 Project Scaffolding & Tooling
- Initialize **Vite + React + TypeScript** (`strict: true`, path alias `@/` -> `src/`).
- Install and configure:
  - `tailwindcss`, `postcss`, `autoprefixer`
  - `shadcn/ui` base setup (`clsx`, `tailwind-merge`, `class-variance-authority`, Radix primitives as needed)
  - `lucide-react`
  - `react-router-dom`
  - `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`
- Configure `package.json` scripts:
  - `dev`, `build`, `preview`
  - `typecheck`: `tsc --noEmit`
  - `test`: `vitest run`
  - `test:watch`: `vitest`

### 1.2 Design Tokens & Theme Engine (`src/index.css`, `tailwind.config.ts`)
- Define semantic CSS custom properties for **Light (Warm White/Neutral)** and **Dark (Deep Slate)** themes:
  - `--bg-canvas`, `--bg-surface`, `--bg-elevated`, `--border-subtle`, `--text-primary`, `--text-secondary`, `--accent-primary` (Deep Indigo/Electric Blue).
  - Semantic category tokens (`food`, `shop`, `department`, `lab`, `hall`, `facility`).
  - Confidence status tokens (`confirmed` emerald, `estimated` amber, `unavailable` slate).
- Load `Inter` font cleanly (or system fallback) and enable `tabular-nums` utility classes.
- Build `ThemeProvider` (`light` | `dark` | `system`) persisted to `localStorage`.

### 1.3 Canonical Types (`src/types/`)
Create strictly typed interfaces matching `docs/00_SYSTEM_ARCHITECTURE_AND_DATA_MODEL.md`:
- `src/types/atlas.ts` (all 15 PRD entities + `VerificationMeta`)
- `src/types/navigation.ts` (`RoutePreference`, `PositionConfidence`, `UserPositionState`, `RouteStep`, `ComputedRoute`)
- `src/types/search.ts` (`SearchQuery`, `SearchResult`, `SearchFilter`)

### 1.4 Data Repository Boundary (`src/services/dataService.ts`)
Define an async-ready `DataRepository` interface (`getBuildings`, `getBuildingById`, `getFloorsByBuilding`, `getRoomsByFloor`, `getPlaces`, `getPlaceById`, `getMenuByPlaceId`, `getDepartments`, `getDepartmentById`, `getStaffByDepartment`, `getStaffById`, `getRouteGraph`, `getSearchAliases`, `getTours`) backed by `LocalDataRepository` reading from `src/data/`.

### 1.5 Seed & Sample Datasets (`src/data/`)
Populate rich, realistic, **honestly tagged** local data so Phase 1 UI looks and feels real while respecting zero-fabrication rules:
- **Buildings (`buildings.ts`):** Academic Block I (`AB-I`), Academic Block II (`AB-II`), Academic Block III (`AB-III`), Administrative Block (`Admin`), Central Library (`Lib`), plus Campus Main Gate reference.
- **Floors (`floors.ts`):** Real SJEC floor conventions where known (e.g., `AB-I Basement`, `AB-II Floor 5`, `AB-III Ground`, `AB-III Floor 5`, `AB-III Floor 7`).
- **Official Seed Rooms/Venues (`rooms.ts` & `places.ts`, `status: "needs_review"`, `origin: "official_sjec"`):**
  - CS01 / NoSQL / SSCD Lab (AB-III, 5th Floor, Room 3502)
  - Kalam Auditorium (AB-II, 5th Floor)
  - Spoorthi Conference Hall (AB-III, 7th Floor)
  - Fr Fred Memorial Hall (AB-I, Basement)
  - Prerana Hall (AB-III, Ground Floor)
- **Sample Shop & Food Places (`places.ts` & `menus.ts`, `status: "unverified"`, `origin: "sample_placeholder"`):**
  - Lassi Cafe (sample categories: Lassi, Shakes, Snacks — all item prices set to `price: null` so the UI demonstrates `"Price not verified"` honestly, plus 1 clearly tagged sample item to test formatting if needed, or strictly `null` prices with explicit note!).
  - Campus Canteen, Cafeteria, Stationery Shop (demonstrating categories like Notebooks, Writing Supplies, Printing/Photocopying with `hoursConfirmed: false` and no fabricated phone numbers).
- **Sample Departments & Staff (`departments.ts` & `staff.ts`):**
  - Seed sample CSE, ECE, and Mechanical department records (clearly tagged `sample_placeholder` until verified from `sjec.ac.in`), with institutional placeholder format (`cse-office@example.invalid` clearly flagged as sample, and NO personal mobile numbers).
- **Search Aliases (`aliases.ts`):** Map `"3502"`, `"NoSQL"`, `"SSCD"`, `"printing"`, `"xerox"`, `"lunch"`, `"drinks"`, `"auditorium"`, `"HOD"`, `"AB3"` to canonical entity IDs.
- **Starter Connected Route Graph (`routeGraph.ts`):** A clean, testable mini-graph connecting `Main Gate -> Outdoor Plaza -> AB-III Entrance -> Ground Corridor -> Prerana Hall / Stairs / Lift -> Floor 5 Landing -> Room 3502` AND `Main Gate -> Lassi Cafe` so Phase 1 and Phase 4 have verifiable paths from day one.

### 1.6 Data Integrity Unit Test (`src/data/__tests__/dataIntegrity.test.ts`)
Write automated Vitest tests verifying:
- Zero duplicate entity IDs.
- Every `room.floorId`, `floor.buildingId`, `place.buildingId`, `department.placeId`, `staff.departmentId`, `menuItem.categoryId`, and `routeEdge.fromNodeId/toNodeId` references an existing ID.
- No staff record contains unapproved personal contact fields.
- Every entity has valid `VerificationMeta`.

---

## 2. Acceptance Criteria
- [ ] `npm run typecheck`, `npm test`, and `npm run build` all pass with zero warnings/errors.
- [ ] `dataIntegrity.test.ts` verifies 100% referential integrity across all seed datasets.
- [ ] Light and Dark theme CSS variables work cleanly.
- [ ] `docs/PROGRESS_LOG.md` initialized with Phase 0 summary.
