# Protected behavior and module boundaries

This file is the preservation map for later work orders. Changes should build on these contracts and add tests/baselines for any intentional behavior change.

## Product invariants

- A place, building, room, department or staff record has one stable canonical ID and is reused from map, search, directory, saved and detail views.
- Never invent hours, menu prices, room locations, official contacts or verified accessibility. Keep the existing `verificationStatus` and fallback states visible.
- Keep personal staff contact data private; expose only approved official institutional contact fields.
- Keep positioning confidence explicit (`confirmed`, `estimated`, `unavailable`). Do not turn an estimated position into an exact indoor location.
- Preserve existing campus footprint/layout and the current 3D scene while improving visual treatment. User approved keeping the 3D view and asked that building layout remain unchanged.

## Stable interfaces to preserve

| Contract | Source of truth | Current shape / expectation |
| --- | --- | --- |
| Canonical entities | `src/types/atlas.ts`, `src/data/*.ts` | Stable string IDs; `Building`, `Floor`, `Room`, `CampusPlace`, `Department`, `StaffMember`, `RouteNode`, `RouteEdge`. Verification metadata accompanies records. |
| Data boundary | `src/services/dataService.ts` | `DataRepository` provides entity lookup, lists, graph, aliases and tours. UI pages use the same repository; local data remains the fallback when optional Supabase is unavailable. |
| Unified graph | `src/data/routeGraph.ts`, `src/engines/routing/graph.ts` | Node/edge IDs and bidirectionality define campus connectivity. The in-memory graph skips unavailable edges by default and ignores edges with missing endpoint nodes. |
| A* routing | `src/engines/routing/astar.ts`, `costModel.ts`, `instructions.ts`, `routeSummary.ts` | `computeRoute(nodes, edges, originId, destinationId, preference, options)` returns `ComputedRoute`, including path IDs, edge IDs, distances, steps, warnings and verification/accessibility flags. Preferences: `fastest`, `avoid_stairs`, `avoid_lifts`, `covered`. |
| Special indoor instructions | `src/types/atlas.ts`, `src/data/routeGraph.ts`, `src/engines/routing/instructions.ts` | Instruction keys encode the Sanjosh Hall staircase/opening/corridor route, Kalam Auditorium lift-lobby arrival, and Fr Fred Hall basement route. Keep the named landmarks and floor transitions intact when editing these paths. |
| Search | `src/engines/search/searchEngine.ts`, `src/types/search.ts` | `runUniversalSearch(index, query)` returns canonical entity IDs, `canonicalPath`, score, match kind and verification status. Search source fields come from canonical records and explicit aliases/need-tags. |
| Shareable URL state | `src/engines/mapping/urlState.ts`, `src/hooks/useUrlSync.ts`, `src/App.tsx` | Explore query state includes categories, selected place/building, start node, direction endpoints/preference and camera. Building paths encode floor/room. `/navigate` redirects to in-map directions. Keep existing route-local URLs stable. |
| QR position anchors | `src/engines/positioning/qrCheckpoints.ts`, `qrEncoder.ts`, `gpsMapper.ts`, `confidenceMachine.ts` | QR checkpoint codes resolve to graph anchors; confidence/status must stay explicit and must not imply GPS precision indoors. |
| Persistent settings and user lists | `src/hooks/useTheme.ts`, `usePreferences.ts`, `useSavedPlaces.ts`, `useRecentSearches.ts`, `src/services/*Storage.ts`, `src/components/common/SplashScreen.tsx` | Key names and payload semantics are frozen in `tests/golden/persistence-keys/baseline.json`. Preserve backward compatibility when migrating. |
| V2 feature-flag QA overrides | `src/config/flags.ts` | New overrides use the `atlas.v2.*` prefix (`atlas.v2.flags`); precedence is build env < localStorage < URL query. All flags default off. |
| Map data transformations | `src/engines/mapping/geojsonBuilders.ts`, `routeOverlay.ts` | Campus features and outdoor route legs are transformed into MapLibre GeoJSON/style data. Preserve actual geometry and explicit OSM attribution. |
| 2D and 3D map views | `src/components/map/CampusMap.tsx`, `Campus3DCanvas.tsx`, `CampusMapView.tsx` | Keep the current layouts/building positions; preserve the 2D fallback and existing Three.js scene. Treat styling, lighting and UI density as presentation-layer work unless the owner requests geometry changes. |
| Offline shell and cache policy | `public/sw.js`, `src/pwa/registerServiceWorker.ts` | Cache version is explicit. Shell navigation uses network-first; hashed assets cache-first; same-origin survey files stale-while-revalidate; external map tiles are excluded. Bump version only for a necessary cache contract change. |
| External map attribution | `src/components/map/CampusMap.tsx`, `src/engines/mapping/geojsonBuilders.ts`, `docs/05_DEPLOYMENT_AND_MAP_LICENSING_CHECKLIST.md` | Keep visible attribution for the configured OpenFreeMap/OpenStreetMap-compatible map source and comply with provider usage terms. |
| Tests and validators | `src/**/__tests__/`, `scripts/validate-data.ts`, `tests/golden/` | Pure engines stay framework-independent; test canonical data integrity, route/search/URL behavior and viewport behavior without inserting fabricated campus facts. |

## Intentional gaps (do not quietly “fix” with guessed data)

- The graph is connected, but its active route geometry and most indoor paths are not physically verified.
- Tour URL helpers and tour-progress storage exist, but `App.tsx` does not currently mount a tour route.
- `bld-depot` is still present in raw source data but is filtered from the active local repository. Do not expose it through search/map without a specific product decision.
- The current rendered 3D campus scene is an existing asset/visualization, not a verified as-built survey. Improve its presentation without changing footprints or positions under the current user instruction.
