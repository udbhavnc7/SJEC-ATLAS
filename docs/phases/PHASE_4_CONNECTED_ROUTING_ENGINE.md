# Phase 4 — Connected Outdoor/Indoor Routing Engine (A*)

**Goal:** Build the pure TypeScript unified outdoor + indoor graph and A* routing engine, connect it to MapLibre (outdoor polyline) and the SVG Floor Viewer (indoor polyline), and deliver real multi-floor route previews and turn-by-turn navigation instructions.
**PRD Mapping:** Phase 4, Section 8.1, `ROUTE-01`, `ROUTE-02`, `ROUTE-03`, `ROUTE-04`, `ROUTE-05`.

---

## 1. Deliverables

### 1.1 Pure TypeScript Unified Route Engine (`src/engines/routing/`)
Zero React dependencies. Modular files:
- `graph.ts`: Builds adjacency list from `RouteNode[]` and `RouteEdge[]`, handling `bidirectional` edges and skipping edges where `isAvailable === false`.
- `costModel.ts`: Computes edge traversal weights & A* heuristics (Euclidean/Haversine outdoor distance + indoor pixel-to-meter scaling + vertical floor-change penalty):
  - `fastest`: Shortest estimated walking time (stairs & lifts allowed).
  - `avoid_stairs`: Excludes `connectionType === 'stairs'` (falls back with explicit warning or `no_verified_path` if impossible). Only sets `isVerifiedStepFree = true` if **every** edge on the computed path has `stepFree === true`.
  - `avoid_lifts`: Excludes `connectionType === 'elevator'` (inspired by `sjec-navigator` for lift outages/rush).
  - `covered`: Heavily favors edges where `covered === true` (only selectable when covered edges exist in surveyed data; sets `isVerifiedCovered = true` only when every outdoor edge is `covered === true`).
- `astar.ts`: Deterministic A* shortest-path solver returning `ComputedRoute` (`status: 'ok' | 'no_verified_path' | 'same_node'`).
- `instructions.ts`: Converts consecutive `RouteNode` + `RouteEdge` sequences into clear, human-friendly turn-by-turn `RouteStep[]`:
  - Calculates turn angles (`Turn left`, `Turn right`, `Continue straight`) using real coordinates/SVG vectors.
  - Emits explicit transition instructions referencing verified node labels (e.g., `"Enter Academic Block III via Main Entrance"`, `"Take the East Staircase up to Floor 5"`, `"Arrive at Room 3502 — CS01 / NoSQL Lab on your right"`).
  - Computes distance and walking duration (~`1.2 m/s` average campus walk speed + floor transition buffer) ONLY when edge distances are populated; never displays fake ETA if unverified.

### 1.2 Comprehensive Unit Test Suite (`src/engines/routing/__tests__/`)
Test at minimum:
1. Outdoor-only path (`Main Gate -> Lassi Cafe`).
2. Combined outdoor -> entrance -> multi-floor indoor -> room (`Main Gate -> AB-III Room 3502`).
3. Indoor-to-indoor across floors (`AB-III Prerana Hall Ground -> Room 3502 Floor 5`).
4. `avoid_stairs` chooses elevator/ramp route and correctly sets `isVerifiedStepFree`.
5. `avoid_lifts` chooses staircase route.
6. Temporarily closed edge (`isAvailable: false`) dynamically reroutes via alternate path.
7. Disconnected nodes cleanly return `status: 'no_verified_path'` (never crash or infinite loop).
8. Turn-by-turn instruction generator produces accurate transition types (`enter_building`, `floor_change`, `exit_building`, `arrive`).

### 1.3 Visual Route Rendering (Outdoor + Indoor)
- **Outdoor MapLibre Route Overlay:** Renders crisp high-contrast route line (deep indigo/blue casing + animated or dashed walking line) from origin to the selected building entrance.
- **Indoor SVG Route Overlay:** Renders matching route polyline on each traversed floor SVG, with clear start/transition/destination badges (e.g., `"Take stairs to Floor 5 ->"` clickable chip that immediately switches the SVG viewer to Floor 5!).
- **Segment Switcher in Route Preview:** Segmented pill bar (`Outdoor` -> `AB-III Ground` -> `AB-III Floor 5`) so users can preview every leg of their journey before starting to walk.

### 1.4 Route Preview & Active Navigation Integration (`src/pages/Navigation.tsx`)
- Wire the Route Planner Bar (origin/destination search pickers + swap `⇅` + preference pills) directly to `computeRoute()`.
- Support URL deep-links: `/navigate?from=<nodeId>&to=<nodeId>&mode=fastest`.
- Wire Active Navigation HUD to step through real `ComputedRoute.steps` with Next/Previous step buttons, automatic map/floor switching as steps cross building entrances or floors, and clear arrival confirmation screen.

---

## 2. Acceptance Criteria
- [ ] All routing unit tests pass (`npm test`).
- [ ] End-to-end outdoor -> indoor multi-floor route calculates and renders cleanly on both MapLibre and SVG floor plans.
- [ ] Switching between `Fastest`, `Avoid stairs`, and `Avoid lifts` recalculates the route immediately and honestly labels accessibility status.
- [ ] Disconnected or closed paths show a helpful, non-crashing unavailable message.
