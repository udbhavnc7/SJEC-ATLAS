# Phase 2 — Real Outdoor Campus Map (MapLibre GL JS)

**Goal:** Replace the Phase 1 schematic map canvas with a production-grade **MapLibre GL JS** interactive campus map of SJEC Mangaluru featuring verified building footprints, entrances, category-filtered markers, map style switching, shareable deep links, and manual starting-point selection.
**PRD Mapping:** Phase 2, `MAP-01`, `MAP-02`, `MAP-03`, `MAP-04`, `MAP-05`, `POS-02`.

---

## 1. Deliverables

### 1.1 MapLibre GL JS Integration (`src/components/map/CampusMap.tsx`)
- Install `maplibre-gl` (and `@types/maplibre-gl` if needed).
- Center initial camera on **St Joseph Engineering College, Vamanjoor, Mangaluru** (`[74.8986, 12.9102]`, zoom ~`17`, bounded gently around SJEC campus so users don't accidentally pan across the ocean).
- Configure style sources via environment variables (`VITE_MAP_STYLE_LIGHT`, `VITE_MAP_STYLE_DARK`, `VITE_MAP_STYLE_SATELLITE`) with:
  - A working OpenStreetMap-compatible default vector/raster style out of the box (e.g., OpenFreeMap liberty/positron or clean OSM raster style with proper `© OpenStreetMap contributors` attribution).
  - Automatic dark map style sync when the user switches SJEC ATLAS to Dark Mode.
  - Satellite toggle (`MAP-05`) shown ONLY when a licensed satellite tile URL is configured — otherwise cleanly hidden/labeled `"Satellite unavailable"`.

### 1.2 Campus GeoJSON Layers (`src/engines/mapping/geojsonBuilders.ts`)
Build pure TypeScript converters transforming canonical `src/data/` records into MapLibre GeoJSON sources:
- **Building Footprints Layer (`fill` + `line` + `symbol`):**
  - Renders clickable building polygons with subtle hover highlight, selected accent border, abbreviation label (`AB-I`, `AB-II`, `AB-III`, `Admin`), and indoor badge indicator for buildings with `hasIndoorMap === true`.
  - Clicking a building smoothly `flyTo`s its centroid and opens the Building Preview sheet with `"Explore Floors"` and `"Get Directions"`.
- **Building Entrances Layer:** Visible at higher zoom (`>= 17.5`), showing main entrances and verified accessible entrances distinctly.
- **Outdoor Pathways Layer:** Subtle walkable paths sourced from surveyed outdoor `route_edges` (`connectionType === 'outdoor_path'`).
- **Campus Place Markers Layer:**
  - Category-colored + icon-differentiated pins for Food, Shops, Departments, Labs, Halls, Facilities.
  - Synchronized instantaneously with Explore category chips AND desktop sidebar category checkboxes (inspired by `map.psu.edu`).
  - Clean visual highlight + pulse ring on the currently selected marker.

### 1.3 Map Controls & Ergonomics (`src/components/map/MapControls.tsx`)
- Floating control stack (positioned cleanly above the mobile bottom sheet and clear of desktop side panel):
  - Recenter on SJEC Campus
  - Locate Me (triggers honest GPS prompt in Phase 5; in Phase 2 offers `"Set my starting point manually"` fallback)
  - Zoom In / Zoom Out / Compass Reset North
  - Map Style switcher (Standard / Dark / Satellite if licensed)

### 1.4 Manual Starting-Point Selection (`POS-02`)
- Allow users to tap `"Set as starting point"` from any Place/Building preview, or pick a starting point from a curated quick-list (`Main Gate`, `AB-I Entrance`, `AB-II Entrance`, `AB-III Entrance`, `Canteen`, `Lassi Cafe`) when GPS is off or indoors.
- Display a distinct `"Starting point"` pin on the map.

### 1.5 Shareable URL State Serialization (`src/engines/mapping/urlState.ts`)
- Encode and restore:
  - Active category filters (`?cat=food,shop`)
  - Selected place (`?place=plc-lassi-cafe`) or building (`?building=bld-ab3`)
  - Optional camera coordinates or fit-to-selection on initial load.
- Unit tests verifying round-trip serialization/deserialization.

---

## 2. Acceptance Criteria
- [ ] Real interactive MapLibre GL JS map loads cleanly on Explore with OSM attribution and zero tile/CORS console errors.
- [ ] Switching Light/Dark app theme updates the map style cleanly.
- [ ] Category filters immediately synchronize map markers and side-panel/sheet lists.
- [ ] Tapping any building footprint or place pin opens the canonical preview and links to the canonical detail page.
- [ ] Sharing/reloading a URL with `?cat=food&place=plc-lassi-cafe` restores exact filter and selection state.
- [ ] Users can manually pick a starting location without granting GPS permission.
