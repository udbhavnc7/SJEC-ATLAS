# SJEC ATLAS — Interactive SVG Floor Plan Authoring Guide

This guide explains how to trace SJEC building floor plans (in **Figma**, **Inkscape**, or **Illustrator**) so they plug directly into `SvgFloorViewer.tsx` and the Phase 4 indoor routing overlay.

---

## 1. File Naming Convention
Save every floor SVG under `public/floors/<building-slug>/<floor-slug>.svg`:
- `public/floors/ab1/basement.svg`
- `public/floors/ab2/floor-5.svg`
- `public/floors/ab3/ground.svg`
- `public/floors/ab3/floor-5.svg`
- `public/floors/ab3/floor-7.svg`

Use a consistent `viewBox="0 0 800 500"` (or preserve real floor aspect ratio, e.g., `10px = 1 meter` so pixel distances convert predictably to meters!).

---

## 2. Required SVG Layer Structure

Organize every SVG into these exact `<g>` groups (bottom to top):

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">
  <!-- 1. Building exterior shell & walls -->
  <g id="layer-shell">...</g>

  <!-- 2. Walkable corridors & lobbies -->
  <g id="layer-corridors">...</g>

  <!-- 3. Interactive Rooms (EVERY room MUST have id + data-room-id) -->
  <g id="layer-rooms">
    <rect id="rm-ab3-3502" data-room-id="rm-ab3-3502" data-room-type="lab" x="80" y="60" width="180" height="110" rx="6" />
  </g>

  <!-- 4. Vertical connectors (stairs, lifts, ramps) -->
  <g id="layer-vertical-access">
    <rect id="conn-ab3-5-stairs" data-connector-type="stairs" x="440" y="190" width="70" height="70" rx="6" />
    <rect id="conn-ab3-5-lift" data-connector-type="elevator" x="440" y="90" width="70" height="60" rx="6" />
  </g>

  <!-- 5. Facilities (restrooms, drinking water, exits) -->
  <g id="layer-facilities">...</g>

  <!-- 6. Static text labels (pointer-events: none so room clicks work cleanly) -->
  <g id="layer-labels" pointer-events="none">...</g>
</svg>
```

---

## 3. Mapping Route Nodes to SVG Coordinates
Every indoor `RouteNode` in `src/data/routeGraph.ts` uses `svgPoint: { x, y }` in the **exact same `viewBox` coordinate space** as the floor SVG. That way, Phase 4's route overlay draws `<polyline>` directly through corridor junctions, doorways, and stair landings with zero alignment drift!

---

## 4. Verification Command
Run `npm run validate:data` after adding any floor SVG. The script automatically verifies that every `room.svgElementId` exists inside the floor's `.svg` file.
