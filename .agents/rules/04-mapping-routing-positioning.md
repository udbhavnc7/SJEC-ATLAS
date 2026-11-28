---
trigger: model_decision
description: Technical rules for MapLibre GL JS outdoor map, SVG indoor floor plans, unified A* route graph, QR checkpoints, and honest location confidence states. Load whenever building map, floor plan, routing, or positioning features.
---

# Mapping, Indoor Floors, Routing & Positioning Rules

## 1. Outdoor Map (MapLibre GL JS)
- Center default viewport on **St Joseph Engineering College, Vamanjoor, Mangaluru** (approximate coordinates `12.9102° N, 74.8986° E`; refine exact bounds during Phase 2 campus verification).
- Use MapLibre GL JS with a licensed OpenStreetMap-compatible style (e.g., OpenFreeMap / MapTiler / Protomaps with configurable `VITE_MAP_STYLE_LIGHT` env var and an offline/local fallback vector style so development never breaks without an API key).
- Always render clear OpenStreetMap attribution (`© OpenStreetMap contributors`).
- Never scrape or embed proprietary Apple Maps or Google Maps raster tiles.
- Building footprints are GeoJSON polygons with `id`, `name`, `abbreviation`, `hasIndoorMap`, and `entranceNodeIds`.

## 2. Indoor Floor Plans (SVG + Structured Geometry)
- Floor plans live in `public/floors/<building-slug>/<floor-slug>.svg` paired with typed metadata in `src/data/floors.ts` and `src/data/rooms.ts`.
- **Preserve real SJEC floor labels per building:** Never assume every block starts at Ground or has identical numbering (e.g., AB-I has a Basement for Fr Fred Memorial Hall; AB-III goes up to at least 7th Floor for Spoorthi Conference Hall). Use explicit `label` (e.g., `"Basement"`, `"Ground"`, `"Floor 5"`) + numeric `levelOrder` (`-1`, `0`, `5`).
- Interactive SVG requirements: smooth pan/zoom (mouse wheel, pinch, `+`/`-`/`Reset` buttons), clickable room polygons (`data-room-id`), distinct visual overlays for corridors, staircases, elevators, ramps, restrooms, exits, and active route polylines.

## 3. Unified Outdoor/Indoor Route Graph & A* Engine
- Single connected graph of `RouteNode` and `RouteEdge` objects spanning outdoor gates/paths, building entrances, indoor corridors, room doorways, staircase landings, elevator landings, and ramps.
- Edge weights support route preferences (inspired by `sjec-navigator` + PRD):
  - `fastest` (default shortest walking cost)
  - `avoid_stairs` / `step_free` (excludes `stairs` edges; ONLY labeled "Verified Step-Free" when all traversed edges have `stepFree === true`)
  - `avoid_lifts` (excludes `elevator` edges — useful during power outages or peak class rush, directly inspired by `sjec-navigator`)
  - `covered` (prefers edges with `covered === true` for Mangaluru monsoon protection; only offered when surveyed)
- Always fail gracefully if origin and destination are disconnected in the graph (`status: "no_verified_path"`).

## 4. Positioning, QR Checkpoints & Confidence States
- Implement an explicit 3-state confidence model (`PositionConfidence`):
  1. `confirmed`: User scanned a verified QR checkpoint or manually tapped a confirmed landmark/floor. Render crisp solid marker + `"Location confirmed"`.
  2. `estimated`: Derived from outdoor GPS (subject to accuracy radius) or DeviceMotion step estimation since last QR checkpoint. Render translucent uncertainty halo + `"Estimated location"` + prompt to confirm when drift grows.
  3. `unavailable`: Permission denied, unsupported device, or indoors without anchor. Render neutral state + one-tap `"Pick your starting point"` / `"Scan nearby QR"`.
- **QR Checkpoint Deep Links (adapted from `sjec-navigator`):**
  - URL format: `/?startNode=<node_id>`. Scanning any door/landing QR immediately sets the user's confirmed origin node.
  - Include a printable **"QR Codes for Checkpoints"** utility drawer/page for campus deployment.
- **Wrong-turn recovery:** Never auto-reroute indoors purely from noisy accelerometer data. Provide an always-accessible `"I'm lost / Confirm location"` action offering QR scan, floor confirmation pills (`"I'm on Floor X"`), or nearby verified landmark selection, then recalculate A* cleanly from the confirmed node.
