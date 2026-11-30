# SJEC ATLAS — WO-00 Baseline Audit

**Captured:** 2026-11-30
**Repository:** `main` at `cf0813e` before WO-00 artifacts
**Scope:** Read-only inventory of the current application, data, build and deployed visuals. No runtime behavior or campus geometry was changed for this audit.

## Architecture and deployment map

```mermaid
flowchart LR
  UI[React pages and shared components] --> DS[DataRepository]
  DS --> Local[Canonical src/data records]
  DS -. optional .-> Remote[Supabase repository]
  UI --> Engines[Search, A*, URL, positioning and voice engines]
  Engines --> Graph[Unified outdoor / indoor graph]
  UI --> MapView[CampusMap / Campus3DCanvas]
  MapView --> GeoJSON[GeoJSON and route overlays]
  MapView --> Tiles[OpenFreeMap style and OSM attribution]
  SW[Service worker] --> UI
  SW --> Assets[Same-origin shell, hashed assets and survey files]
  QA[Vitest, Playwright, lint, golden, data and bundle gates] --> Local
  QA --> Engines
```

- React 18, TypeScript, Vite and React Router form the app shell. `src/App.tsx` mounts Explore, Search, Directory, Saved, Settings, Place Details, Building, Department and Staff routes. `/navigate` remains a compatibility redirect to the in-map directions state.
- `src/data/` is the bundled canonical campus dataset. UI reads it through `src/services/dataService.ts`; the local repository filters the legacy `bld-depot` record. An optional Supabase repository can fall back to local data.
- `src/engines/routing/` contains the pure TypeScript weighted-graph/A* engine and step builder. `src/engines/search/searchEngine.ts` provides local universal search. URL state helpers are in `src/engines/mapping/urlState.ts`.
- `src/components/map/CampusMap.tsx` lazy-loads MapLibre GL JS and uses OpenFreeMap Liberty/Dark styles by default, with `VITE_MAP_STYLE_LIGHT` and `VITE_MAP_STYLE_DARK` overrides. `src/components/map/Campus3DCanvas.tsx` lazy-loads Three.js, OrbitControls and GLTFLoader. OSM attribution is included in the generated map style/GeoJSON. Map tile requests are not cached by the service worker.
- Vite uses `VITE_BASE_PATH` (default `/`). The current GitHub Pages deployment runs at `/SJEC-ATLAS/`; route-local URLs are relative to that router base.
- `public/sw.js` uses versioned shell, immutable asset and survey caches; the current cache version is `v3`.

## Canonical data inventory

Current counts from the canonical data validator:

| Record | Count |
| --- | ---: |
| Active buildings | 22 |
| Floors | 76 |
| Rooms | 282 |
| Places | 19 |
| Menu categories | 4 |
| Menu items | 2 |
| Departments | 1 |
| Public staff records | 1 |
| Route nodes | 69 |
| Route edges | 95 |

The data validator reports zero verified buildings, floors, rooms, places, route nodes or route edges. Many entries are explicitly marked `sample_placeholder`, `needs_review` or architect-drawing-derived. The route graph can produce a path through connected placeholder geometry; this must not be presented as proof that a path, distance, entrance or accessibility feature has been physically surveyed.

The legacy depot building remains in the source array but is filtered out by `LocalDataRepository` from active building/floor/room/route results. Bethania and the Guest House share one building ID while retaining two route entrance nodes. The Library and AB-II are represented as separate buildings.

## Routing graph snapshot

- The 69 active nodes form one weakly connected component; 95 active edge records connect them. Every ordered pair of distinct active nodes is connected in the graph snapshot (4,692 pairs).
- This measures graph connectivity only. It does not validate road geometry, route safety, physical accessibility or on-campus distances.
- Thirty-two representative default-preference routes are saved in [`tests/golden/routes/baseline.json`](../tests/golden/routes/baseline.json), including routes to major outdoor anchors, the two hostels, substation parking, Room 3502, Prerana Hall, Spoorthi Hall, Kalam Auditorium, Sanjosh Hall and Fr Fred Memorial Hall.
- The snapshot records edge provenance/status, route warnings, turn steps and `hasUnverifiedSegments`. Expected wording and distances are the current engine output, not a verified campus survey.

## Search and URL behavior snapshots

- [`tests/golden/search/baseline.json`](../tests/golden/search/baseline.json) contains 143 queries drawn from building abbreviations, place names, room numbers, all configured aliases and need-tags, and simple typo variants derived from real names. It freezes IDs, result order, match kind, score and verification status from the current local index.
- [`tests/golden/deep-links/baseline.json`](../tests/golden/deep-links/baseline.json) records current route registrations and URL parser/serializer behavior for search, map state, building/floor/room, directory entities and the legacy navigation redirect.
- Tour URL helpers exist, but `/tour/:tourId` is not mounted in `src/App.tsx`; the baseline records it as unsupported.

## Persistence and browser caches

[`tests/golden/persistence-keys/baseline.json`](../tests/golden/persistence-keys/baseline.json) lists the app's localStorage and sessionStorage keys, their owning modules and purposes, the transient `atlas-storage-sync` event, and the three versioned Cache Storage namespaces. Step calibration stores step-length/sensitivity data, not location history. Theme mode and palette are stored separately. The service worker does not cache third-party map tiles.

## Build footprint

The committed `dist` baseline at the start of this audit contained 134 files (6,884,867 bytes total). `dist/assets` contained 43 files (2,361,339 bytes): 41 JavaScript files (2,248,049 bytes) and 2 CSS files (113,290 bytes). Largest assets were:

| Asset | Bytes |
| --- | ---: |
| MapLibre bundle | 802,323 |
| Three.js bundle | 753,471 |
| Main app entry | 212,725 |
| EmptyState chunk | 161,319 |
| Explore chunk | 147,665 |
| Explore CSS | 65,483 |

These are the checked-in deployment artifacts before final WO-00 validation. A later production build may produce different hashes or sizes; this historical snapshot should not be silently replaced.

## Duplicate-source and dead-code review

- Campus entities have one active bundled source in `src/data/*.ts`. The optional Supabase repository is a separate storage adapter over the same public `DataRepository`/entity shapes, with local fallback; it is not a second UI-side campus dataset.
- `bld-depot` is a legacy source record excluded by `LocalDataRepository`, rather than an active place duplicated in the UI.
- `parseTourUrl` and `serializeTourUrl` in `src/engines/mapping/urlState.ts` and tour progress storage are ahead of the router: `src/App.tsx` has no mounted `/tour/:tourId` page. Treat this as an unfinished integration, not permission to delete the helpers.
- No additional duplicate active building/place IDs were identified by the canonical data validator. Bethania and Guest House intentionally share a building ID and therefore are one building record with two route anchors.

## Accessibility and performance baselines

- A Lighthouse mobile score was not available in the current environment. Bundle sizes above are measurable input for a later performance pass; no Lighthouse score is estimated.
- No axe or screen-reader audit was run. The browser accessibility tree was used to inspect visible route content during the visual review, but that is not a formal accessibility baseline.
- At WO-00 capture time, the manifest had no browser E2E screenshot tool; WO-01 adds Playwright screenshot artifacts for core screens.
- Final `npm run build` succeeded with `VITE_BASE_PATH=/SJEC-ATLAS/`. Vite emitted its existing >500 kB chunk warning for the separately emitted MapLibre and Three.js bundles.

## Deployed visual review

Visual review used the currently deployed Pages site in a browser at desktop 1440×900 and mobile 390×844. The 3D map was kept as the existing scene, as requested. See [`docs/fidelity/baseline/visual-review.md`](fidelity/baseline/visual-review.md) for observations and capture limitations.

Observed points:

- Desktop Explore shows the 3D campus as the main canvas with a discovery panel, navigation rail, mode switch and map controls. At that viewport some map labels compete with one another and the far-right map controls/scene are close to the viewport edge.
- The deployed 2D map initially showed a blank canvas during the first paint, then rendered on the next observation. It produced non-fatal missing-icon warnings for `office`, `gate` and `atm`; the console also reported a removed Three.js shadow mode. These were observations of the live build, not reproduced fixes.
- Search is a sparse, readable page. Searching `3502` returns both a room result and its canonical place result. The building detail opens the selected fifth floor, room summary and SVG floor plan. Place, department and staff detail pages display honest “needs review/sample” and unconfirmed-contact/hour states.
- Settings currently expose Light, Dark, Night and System plus three named palettes for each light, dark and night family. The settings page is vertically long at desktop size.
- Directory displayed `Sports & Recreation (0)` although the map/search data includes sports facilities; directory categorization needs reconciliation.
- Route detail and building screens can extend below the viewport and require scrolling; this is expected content overflow, not evidence of clipped page layout.

The available browser-control surface returned screenshots for visual inspection but did not expose a supported way to save those image bytes into the repository. Therefore no PNG/JPG files are claimed as captured artifacts. Lighthouse was not available in this audit environment and no score is estimated.

## Validation status

Final checks after the audit artifacts were written:

- `npm run validate:data` — passed schema, referential integrity, privacy and SVG binding checks; active entity counts match the table above.
- `npm run typecheck` — passed.
- `npm test` — 26 files and 202 tests passed. Vitest emitted existing Node localStorage and React Router future-flag warnings.
- All four golden JSON files parsed successfully; all 32 route snapshots had status `ok`.
- `VITE_BASE_PATH=/SJEC-ATLAS/ npm run build` — passed, and `dist/index.html` references `/SJEC-ATLAS/assets/`.

No application source file or deployment artifact is intentionally modified by WO-00. `dist/` is ignored; the checked-in deployment build remains untouched.

## WO-01 safety net verification

WO-01 adds a Pages quality gate before deploy: ESLint, TypeScript, Vitest, WO-00 golden snapshots, canonical data validation, fictional-marker scans, a production build, bundle budgets, and Playwright checks against the built app. Playwright covers the configured `/SJEC-ATLAS/` base path, the Room 3502 deep link, query-based feature flag overrides, and screenshot artifacts for Search, Directory and Settings on desktop (1440×900) and mobile (390×844). The current runtime routes, data, map geometry and 3D scene are preserved.

Local verification on 2026-11-30:

- `npm run lint` — passed with 4 existing exhaustive-dependency warnings in `Campus3DCanvas.tsx` and `CampusMap.tsx`; no map code was changed to silence them.
- `npm run typecheck` — passed.
- `npm test -- --reporter=dot` — 30 files and 210 tests passed.
- `npm run golden:check` — passed (32 route cases, 143 search queries).
- `npm run validate:data` — passed schema, referential integrity, privacy and SVG binding checks.
- `VITE_BASE_PATH=/SJEC-ATLAS/ npm run build` — passed; Playwright confirmed the base path and deep link.
- `npm run check:production-data` — passed against source data and `dist/`.
- `npm run check:bundle-budget` — passed: entry JS 70,298/90,000 gzip bytes; Search 7,498/30,000; MapLibre 217,825/260,000; Three.js 192,662/230,000; all JS 607,607/700,000 gzip and 2,250,519/2,700,000 raw; CSS 18,330/35,000 gzip.
- `npm run test:e2e -- --reporter=dot --workers=1` — 8 desktop/mobile checks passed. PNGs are saved under ignored `test-results/` locally and the Pages workflow uploads them as a CI artifact.

`npm audit --omit=dev` still reports advisories in the pinned MapLibre GL JS, React Router and Zod major versions. The compatible fixes cross protected major-version boundaries; details and the safe follow-up are tracked as Q-WO01-SEC-1 in `docs/QUESTIONS.md`.

GitHub Actions run [`46362579774`](https://github.com/udbhavnc7/SJEC-ATLAS/actions/runs/46362579774) passed the quality job, uploaded the Playwright artifacts, and deployed the Pages build.

## WO-02 design-system foundation verification

WO-02 adds the gated `/dev/components` review page (`?flags=ui_v2`) and an isolated `src/ui-v2/` component/token layer. It defines scoped light/dark colors, semantic states, spacing, radii, typography, elevation and z-index tokens. Shared legacy screens, their persisted theme choices, map geometry, routes and canonical records were not changed. The warm red is a provisional accent guided by the supplied entrance-sign photograph; authoritative SJEC brand values remain open in `docs/QUESTIONS.md`.

- Noto Sans Latin, Devanagari, Kannada and Malayalam variable WOFF2 subsets are self-hosted with SIL OFL notices in `public/licenses/`. The component lab preloads only the selected script subset; Tulu and Konkani use Kannada-script specimens explicitly labelled as non-translations.
- Playwright exercised the built `/SJEC-ATLAS/` app at 390×844 and 1440×900, with both light and dark screenshots. All 16 checks passed, including six language specimens with no horizontal or vertical clipping, one selected font preload, and axe WCAG checks in both themes.
- `npm run typecheck`, lint, 216 unit tests, 32 route and 143 search goldens, data validation, production-data scan, production build and bundle budgets passed. The lab is 5.08 KB gzip and lazy-loaded; four WOFF2 subsets total 337,276 bytes. The app entry remains 70,433 bytes gzip.
- GitHub Actions run [46399537540](https://github.com/udbhavnc7/SJEC-ATLAS/actions/runs/46399537540) passed its quality and Pages deploy jobs. The deployed app is available at https://udbhavnc7.github.io/SJEC-ATLAS/.

## WO-03 app shell and state machine verification

WO-03 adds a parallel v2 shell behind the existing ui_v2 feature flag. With the flag off, the legacy AppShell remains in place. The shell maps existing URLs to explicit app modes without rewriting route parameters; the only new route is a guarded /walk placeholder. The shared v2 sheet now supports peek, half and full states through pointer, keyboard and click input. Explore and Directory suppress duplicate search launchers only inside the v2 shell. No canonical data, route engine, map geometry or existing 3D scene was changed.

Local verification on 2026-11-30:

- TypeScript passed; ESLint passed with four pre-existing hook dependency warnings limited to Campus3DCanvas.tsx and CampusMap.tsx.
- 33 unit-test files and 221 tests passed.
- WO-00 golden behavior passed unchanged (32 route cases, 143 search queries); data integrity and production-data scans passed.
- The Pages-base-path production build passed. The v2 shell chunk is 6.54 KB raw / 2.46 KB gzip. Overall bundle budgets passed (entry 70,627 bytes gzip; all JS 617,876 bytes gzip; CSS 21,888 bytes gzip).
- Playwright passed all 18 desktop/mobile cases, including visible-control budgets across six URL modes, the legacy Room 3502 deep link, three-snap input, theme accessibility checks and six language/font previews.
- The full map and shell were visually reviewed locally at desktop and mobile sizes. CI screenshot captures remain on non-WebGL screens because headless Chromium times out reading the active WebGL canvas. The existing >500 KB raw MapLibre and Three.js chunk warning remains.

GitHub Actions run [46411715373](https://github.com/udbhavnc7/SJEC-ATLAS/actions/runs/46411715373) passed the quality and Pages deploy jobs for the WO-03 implementation. The deployed app is available at https://udbhavnc7.github.io/SJEC-ATLAS/.
