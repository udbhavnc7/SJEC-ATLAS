---
trigger: always_on
description: Core tech stack, folder structure, pure engine boundaries, and coding standards for SJEC ATLAS.
---

# Architecture & Coding Standards

## Tech Stack
- React 18+, TypeScript (`strict: true`, no `any`), Vite.
- Tailwind CSS + shadcn/ui (Radix UI primitives) + `lucide-react` icons.
- React Router v6+ for URL-driven navigation and shareable deep-links.
- Vitest + React Testing Library for unit/integration tests on pure engines (`routing`, `search`, `positioning`).

## Strict Layer Boundaries
Follow this source layout strictly so features never turn into monolithic files:

```text
src/
├── components/
│   ├── layout/        # AppShell, DesktopRail, MobileBottomNav, ContextualPanel, BottomSheet
│   ├── map/           # CampusMap, MapControls, CategoryChips, BuildingFootprints, PlaceMarkers
│   ├── search/        # SearchBar, SearchResults, NeedTagChips
│   ├── places/        # PlaceCard, PlacePreviewSheet, ShopMenuSection, ContactActions, HoursBadge
│   ├── departments/   # DepartmentCard, StaffCard, OfficialContactBlock
│   ├── buildings/     # BuildingCard, FloorSelector, SvgFloorViewer, RoomPopover
│   ├── navigation/    # RoutePlannerBar, RoutePreviewCard, ActiveNavHUD, StepCalibrator, LostRecoveryModal, QrModal
│   └── common/        # VerificationBadge, EmptyState, HonestFallback, ThemeToggle, ShareButton
├── pages/             # Route-level containers (Explore, Search, Directory, Saved, Settings, PlaceDetails, DepartmentDetails, StaffDetails, Building, Navigation)
├── data/              # Structured local datasets (buildings, floors, rooms, places, menus, departments, staff, routeGraph, aliases, tours)
├── engines/           # PURE TypeScript modules — ZERO React imports allowed!
│   ├── routing/       # Graph builder, A* solver, cost profiles, turn instruction generator
│   ├── positioning/   # Confidence state machine, GPS adapter, QR parser, DeviceMotion step estimator
│   ├── search/        # Normalized index, fuzzy scorer, alias/need-tag matcher
│   └── mapping/       # GeoJSON builders, coordinate helpers, URL hash/query state serializer
├── services/          # Data access abstraction (DataRepository interface -> LocalDataRepository now, Supabase later)
├── hooks/             # Custom React hooks (usePlace, useSearch, useRoute, useSavedPlaces, useTheme, useUrlSync)
├── types/             # Canonical TypeScript interfaces matching docs/00_SYSTEM_ARCHITECTURE_AND_DATA_MODEL.md
└── utils/             # Formatting, distance/time estimation, tel:/mailto:/wa.me link builders
```

## Coding Rules
- **Pure engines:** Nothing inside `src/engines/` may import from `react`, `react-dom`, or `src/components/`. Every engine function must be deterministic and unit-testable.
- **No direct data imports in UI components:** Components and pages read data via `src/services/dataService.ts` or hooks in `src/hooks/`, never by importing raw JSON arrays directly.
- **Stable IDs:** Every entity uses a deterministic slug ID (e.g., `bld-ab3`, `flr-ab3-5`, `rm-ab3-3502`, `plc-lassi-cafe`, `dept-cse`, `node-ab3-main-ent`).
- **Lazy loading:** Floor plan SVGs and heavy map chunks must be loaded lazily so initial bundle stays fast on student mobile devices.
- **No silent errors:** Route calculation failures, missing floor assets, or denied GPS/camera permissions must produce explicit, user-friendly fallback states.
