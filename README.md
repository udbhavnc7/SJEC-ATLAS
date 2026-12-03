# SJEC ATLAS

SJEC ATLAS 

Indoor + outdoor campus map, wayfinding, shop/menu discovery, and official department/staff directory for **St Joseph Engineering College (SJEC), Mangaluru**.

Start locally with `npm install && npm run dev`, or build the static bundle (`npm run build`) for Vercel, Netlify, or GitHub Pages. Live deployment: https://udbhavnc7.github.io/SJEC-ATLAS/. Pick a starting point and destination on the map, or tap any building footprint to explore its floors inside.

## Outdoor & Indoor Coverage

- **Outdoor map:** Built on **MapLibre GL JS** (`src/components/map/CampusMap.tsx`) with OpenStreetMap-compatible vector styles (`VITE_MAP_STYLE_LIGHT`, `VITE_MAP_STYLE_DARK`, optional `VITE_MAP_STYLE_SATELLITE`) and an automatic schematic SVG fallback (`CampusMapView.tsx`) when offline or without WebGL.
- **Inside:** Per-building SJEC floor stacks driven by `src/data/floors.ts`:
  - **Academic Block I (`AB-I`):** Basement (Fr Fred Memorial Hall)
  - **Academic Block II (`AB-II`):** Floor 5 (Kalam Auditorium)
  - **Academic Block III (`AB-III`):** Ground (Prerana Hall), Floor 5 (Room 3502 — CS01 / NoSQL / SSCD Lab), Floor 7 (Spoorthi Conference Hall — SVG pending survey)
  - **Administrative Block (`Admin`):** Entrance mapped; indoor floor plans pending campus survey
- **Truthfulness & verification:** Every record carries `VerificationMeta` (`verified` | `needs_review` | `unverified` | `temporarily_unavailable`). Unconfirmed shop prices render `"Price not verified"`, unconfirmed hours render `"Hours not confirmed"`, and unpublished staff/office contacts omit Call/WhatsApp buttons rather than inventing data.

## Navigation, Search & Deep Links

- **Unified routing (`src/engines/routing/astar.ts`):** Weighted A* graph (`src/data/routeGraph.ts`) connecting outdoor gates/walkways, building entrances, corridors, staircases, and elevators with `Fastest`, `Avoid stairs`, `Avoid lifts`, and `Covered` (when surveyed) modes.
- **Universal search (`src/engines/search/searchEngine.ts`):** Exact room numbers (`"3502"`), abbreviations (`"CSE"`, `"AB3"`), typo-tolerant fuzzy matching (`"lasii"`, `"auditorum"`), and search-by-need tags (`"printing"`, `"lunch"`, `"something to drink"`).
- **Shareable URLs & QR checkpoints:**
  - Category filters: `/?cat=food,shop`
  - Selected place or building: `/?place=plc-lassi-cafe` or `/?building=bld-ab3`
  - Building floor & room: `/building/bld-ab3?floor=flr-ab3-5&room=rm-ab3-3502`
  - Route directions: `/navigate?from=node-main-gate&to=node-ab3-rm-3502&mode=fastest`
  - QR checkpoint origin anchor: `/?startNode=node-ab3-main-ent`

## Offline & Installable PWA

Production builds register `public/sw.js` (development is excluded so HMR is never served stale). The worker precaches the app shell and hashed entry assets, serves hashed assets cache-first, refreshes surveyed floor plans / GeoJSON / GLB models stale-while-revalidate, and never caches third-party map tiles. Install from the browser menu; offline visits show cached campus data (the `useOnlineStatus` hook is ready to drive the offline banner). The printable QR sheet is generated at `public/qr-checkpoints.html` and is also reachable directly.

## Optional Supabase Backend (Phase 6B)

The app ships with bundled local data. To use PostgreSQL/Supabase:

1. Apply `supabase/migrations/0001_initial_schema.sql` to your project (schema, RLS, indexes, triggers).
2. `npm install @supabase/supabase-js`.
3. Register the client factory once before rendering in `src/main.tsx`:
   ```ts
   import { createClient } from '@supabase/supabase-js';
   import { registerSupabaseClientFactory } from './services/dataService';
   registerSupabaseClientFactory((url, key) => createClient(url, key));
   ```
4. Set `VITE_DATA_SOURCE=supabase`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY` (anon key only).

No UI component changes are required. Any network or RLS failure automatically falls back to the bundled local data after a short circuit-breaker window.

## Files & Project Layout

- `src/data/` — Canonical TypeScript datasets (`buildings.ts`, `floors.ts`, `rooms.ts`, `places.ts`, `menus.ts`, `departments.ts`, `staff.ts`, `routeGraph.ts`, `aliases.ts`, `tours.ts`)
- `src/engines/` - Pure TypeScript modules with zero React imports (`routing/astar.ts`, `search/searchEngine.ts`, `mapping/geojsonBuilders.ts`, `mapping/urlState.ts`, `positioning/confidenceMachine.ts`, `positioning/qrEncoder.ts`)
- `src/services/dataService.ts` - `DataRepository` boundary (`LocalDataRepository` by default, `SupabaseDataRepository` when `VITE_DATA_SOURCE=supabase`, with automatic local fallback)
- `supabase/migrations/` - PostgreSQL schema, RLS policies, and indexes for Phase 6B
- `src/components/` & `src/pages/` — Responsive React + Tailwind UI (mobile bottom nav + expandable sheet, desktop collapsible rail + side panel)
- `public/floors/` — Interactive SVG floor plans (`ab1/basement.svg`, `ab2/floor-5.svg`, `ab3/ground.svg`, `ab3/floor-5.svg`)
- `public/data/sjec-campus-skeleton.geojson` — Campus building footprints for MapLibre bootup
- `survey-templates/` & `SJEC_ATLAS_Field_Survey_Workbook.xlsx` — Field survey workbook and CSV templates for collecting verified SJEC room, menu, and directory data
- `scripts/validate-data.ts` — Schema, referential integrity, SVG binding, and verification coverage audit CLI

## Commands

```bash
npm install             # Install dependencies
npm run dev             # Start local Vite dev server
npm run typecheck       # Strict TypeScript check (tsc --noEmit)
npm test                # Run Vitest unit & UI integration suites
npm run validate:data   # Validate schemas, IDs, SVG room bindings & coverage report
npm run generate:qr -- https://udbhavnc7.github.io/SJEC-ATLAS/
                        # Regenerate printable QR checkpoint cards (public/qr-checkpoints.html)
npm run build           # Build production static bundle into dist/
```

Copy `.env.example` to `.env.local` to customize map style URLs (`VITE_MAP_STYLE_LIGHT`, `VITE_MAP_STYLE_DARK`, `VITE_MAP_STYLE_SATELLITE`) or `VITE_PUBLIC_BASE_URL`.

## Updating Campus Data

1. Collect verified room, shop/menu, and official contact data in `SJEC_ATLAS_Field_Survey_Workbook.xlsx` or `survey-templates/*.csv`.
2. Add or update traced SVG floor plans under `public/floors/<building>/<floor>.svg` with `id="rm-..."` and `data-room-id="rm-..."` matching `src/data/rooms.ts` (see `docs/04_SVG_FLOOR_PLAN_AUTHORING_GUIDE.md`).
3. Update `src/data/*.ts` and run `npm run validate:data && npm run typecheck && npm test` to verify integrity and coverage.

---

Campus map data and building shapes: © OpenStreetMap contributors, ODbL.
