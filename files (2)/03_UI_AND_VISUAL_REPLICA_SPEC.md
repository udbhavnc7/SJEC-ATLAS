# 03 — UI Declutter, Design System and Visual Replica Spec

Two jobs: (A) make the interface calm, clear and fast; (B) make the campus scene a faithful replica. They are separate layers: the UI chrome must stay quiet so the scene can shine.

---

# PART A — UI

## 1. Declutter rules (the "UI diet")

These are hard rules; violations fail review.

1. **One surface at a time.** At most one bottom sheet or panel visible. Never stack a sheet on a sheet; replace or push.
2. **Map stays visible.** In every mode the map occupies ≥ 40% of the viewport on phones (≥ 55% in active navigation).
3. **One primary action per state**, visually dominant (filled button). At most one secondary row of ≤ 3 actions.
4. **Progressive disclosure.** Advanced options (route preferences, layers, quality) live behind a single "Options" affordance.
5. **Element budgets** (visible at once, excluding the map itself):

| Mode | Budget |
|---|---|
| Explore | search bar (with mic), one chip row, locate button, layer/3D toggle (single control), bottom nav |
| Place selected | the place sheet only + map selection highlight; nav and search bar collapse |
| Route preview | route header (origin → destination), segment summary, Start button, Options |
| Active navigation | one instruction card, route on map, mic/repeat, stop. Nothing else |
| Walk companion | caption card, big mic button, progress strip, "I'm lost", language chip |
| Building/floor | floor switcher, plan, selected-room sheet |

6. **Map labels and markers:** collision-aware labelling; cluster markers at low zoom; ≤ 12 markers visible at default zoom; one marker style per category with icon + shape (not colour alone).
7. **No duplicated controls** (two locate buttons, two search entries, two layer menus). One canonical control per function.
8. **Text discipline:** sentence-case labels, ≤ 3 lines of body copy in sheets before "More", no jargon ("graph node", "checkpoint id") in user-facing text.
9. **Motion:** purposeful 150–250 ms transitions; respect `prefers-reduced-motion`; no looping decorative animation over the map.
10. **Z-index layers** are a defined scale in tokens (map < markers < route < chrome < sheet < modal < toast). No ad-hoc z-index values.

## 2. Design tokens

Define in a single tokens file (CSS variables + Tailwind theme). The agent must pick final brand colours **by sampling the SJEC logo/signage supplied in the capture pack**; the values below are structural defaults.

```
Spacing: 4 / 8 / 12 / 16 / 24 / 32 / 48
Radius: sm 8, md 12, lg 20, sheet 24, pill 999
Type scale (rem): 0.75 / 0.875 / 1 / 1.125 / 1.375 / 1.75 / 2.25  (line-height 1.4 body, 1.2 headings)
Elevation: e0 none, e1 subtle, e2 sheet, e3 modal (soft, low-opacity shadows)
Touch target: ≥ 44×44 px
Contrast: text ≥ 4.5:1, large text/icons ≥ 3:1, route line ≥ 3:1 against both themes
```
Themes: **light** (warm white surfaces) and **dark** (the current PWA theme colour is `#0B1120`; keep dark navy as the base of the dark theme). One restrained accent (deep indigo/electric blue family from PRD-B) plus semantic colours: success, warning, danger, info. Verification states use **icon + label + colour**: Verified ✓, Needs review !, Unverified ?, Temporarily unavailable ⏸.

Map chrome colours must be defined for both themes, including a dark map style.

## 3. App modes (state machine)

Implement as an explicit state machine (e.g., XState or a typed reducer) so illegal UI combinations are impossible.

```
explore ─select→ placeSelected ─navigate→ routePreview ─start→ navigating
   │                  │                       │                 │
   │                  └─voice ask→ voiceAsk ──┘                 ├─walk→ walkCompanion
   ├─open building→ buildingView ─select room→ placeSelected    └─arrive→ arrived → explore
   └─search→ searchResults ─select→ placeSelected
Global: lost → locationConfirm → (navigating | routePreview)
```
Each state declares: visible components, map camera behaviour, back-button behaviour, and what the voice layer is allowed to do. The URL reflects the state where meaningful (place, route) to keep deep links working.

## 4. Key screens (mobile wireframes, 390×844)

**Explore**
```
┌──────────────────────────┐
│ [🔍 Where to?        🎤] │  ← search + mic (one component)
│ (All)(Food)(Shops)(Depts)│  ← single scrollable chip row
│                          │
│        MAP / 3D          │
│                    [⌖]   │  ← locate
│                    [3D]  │  ← view toggle (2D/3D/satellite in one menu)
│ ─ ─ ─ ─ peek sheet ─ ─ ─ │  ← nearby/recent, collapsed by default
│ Explore Directory Walk Saved │
└──────────────────────────┘
```
**Place sheet** (peek → half → full): name, category, one-line location ("Admin Block · First floor"), verification badge, **Navigate** (primary), Save / Share / Call (only if approved) as secondary. Full: description, hours, menu/services, contacts, accessibility, nearby, "Report an issue".

**Route preview:** origin → destination header; segment bar (Outdoor 120 m · Indoor 45 m · Stairs ×2); first three steps; **Start** and **Walk with voice** buttons; "Options" (avoid stairs, prefer lift, covered route where surveyed).

**Active navigation:** large instruction text ("Walk 25 m straight ahead"), next-step preview line, distance remaining, mic and repeat, stop.

**Walk companion:** large caption (what ATLAS just said), small caption (what it heard), big mic button, progress strip (steps done/total), "I'm lost", language chip with tier badge.

## 5. Components to standardise
Button (primary/secondary/ghost/destructive), IconButton, Chip, SearchField (+mic), BottomSheet (3 snaps, drag handle, keyboard-aware), PlaceCard, ResultRow, VerificationBadge, ContactActions (renders only approved channels), MenuItemRow, DepartmentCard, FloorSwitcher, RouteSummary, InstructionCard, VoiceButton (states: idle/listening/thinking/speaking/error), Toast, Skeleton, EmptyState, ErrorState, OfflineBanner, LanguagePicker.

## 6. Multilingual typography and layout

- Fonts: Inter (or Geist) for Latin; **Noto Sans Devanagari, Noto Sans Kannada, Noto Sans Malayalam** for those scripts (verify licences, subset, WOFF2, `font-display: swap`, preload only the active language's font).
- Tulu and Konkani content in this app is rendered in **Kannada script by default** (Konkani also available in Devanagari and Roman as user preference; Latin transliteration always available). Do not assume Tulu-Tigalari support.
- Layouts must tolerate 30–40% longer strings; no fixed-width buttons; line-height ≥ 1.5 for Indic scripts; no truncation of instructions.
- Numerals: Western digits by default; allow native digits as a setting (voice always uses spoken-word normalisation, see `docs/04 §7.6`).
- Language names shown in their own script; language is stored locally and applied before first paint.

## 7. Accessibility
Screen-reader labels for all icon-only controls; focus order matches visual order; visible focus rings; 200% text zoom without loss of function; reduced-motion mode; high-contrast option; voice and haptics as **additions**, not replacements; live-region announcements for instruction changes; no colour-only distinctions.

## 8. UI performance budgets (starting values; WO-00 baseline decides final)
Shell JS ≤ 250 KB gzip (excluding map library and lazy chunks); search index lazy-parsed in a worker; floor plans and 3D assets lazy; LCP ≤ 2.5 s on throttled mobile; interaction latency < 100 ms for sheet snaps and chip filters; no layout shift when sheets open.

---

# PART B — VISUAL REPLICA ("make it look like SJEC")

## 1. What "replica" means here (be honest in scope)
A **stylised-realistic, accurate digital twin** of the outdoor campus that runs on student phones: correct building footprints/heights/shapes, recognisable facades and colours, correct paths and open spaces, believable vegetation and props, and convincing light. It is not photogrammetry-perfect everywhere. Hero buildings and key viewpoints get extra detail; everything else is parametric. The agent **cannot see the campus**; fidelity depends entirely on owner-supplied reference material (§2). Without it, the agent must not "guess" building looks — it should build the pipeline, use neutral placeholder materials labelled `placeholder`, and list what is missing.

## 2. Capture pack the owner supplies (see `templates/visual_capture_checklist.md`)
Per building: footprint (or plan), floor count, floor height, roof type, **photos of every facade** (straight-on, plus corners at 45°), entrances, signage, balconies/corridor railings, window/grille patterns, colours (photos in daylight + the paint/trim colours), roof-top equipment, notable details (crest, statue, flagpole, canopy).
Site-wide: boundary and gates, road/path widths and surfaces, kerbs, speed breakers, parking layouts, sports ground markings, steps/ramps, lamp posts, benches, bins, signboards, bus stops, covered walkways, water bodies, retaining walls, utility structures.
Vegetation: **tree inventory** (species where known, approximate trunk position, height, canopy radius, photos), lawns, hedges, flower beds, potted plants, coconut/areca/mango/other palms and shade trees as actually present.
Viewpoints: 20+ **anchor viewpoints** (location pin, compass heading, eye height 1.6 m, phone photo) used for photo-match QA.
If the owner can supply drone footage/orthophoto of their own, use it for footprints, roof shapes and tree canopy tracing.

## 3. Coordinate frame and data
- Use a local **metric ENU frame** (metres east/north/up) anchored at a surveyed origin; convert to lon/lat only at the map boundary. Keep one `site.json` with origin, rotation and datum notes.
- Layers (GeoJSON in local or WGS84 with metre tolerances): `buildings`, `ground` (surface polygons), `paths`, `trees`, `props`, `water`, `walls`, `sports`.
- Every feature carries `id` (matching canonical building/place IDs where applicable), `source` (`owner_survey | owner_photo | owner_drone | traced_from_licensed_imagery | placeholder`), `confidence`, `last_reviewed`.

## 4. Buildings
Pipeline (per building):
1. Footprint polygon + `height_m` or `floors × floor_height_m` → **extruded base mesh** with correct roof (flat/slab with parapet, pitched with tile/sheet, canopy). Keep every building in its own mesh/group with the canonical ID for picking.
2. **Facade system:** repeating bays (window width/height/spacing), floor bands, corridor railings, jali/grille patterns, sunshades, columns. Build from **tileable facade materials derived from the owner's photos** (rectified, colour-corrected), not from stock textures.
3. **Hero models** (Administrative Block, the three Academic Blocks, Atrium, Indoor Auditorium, Chapel/prominent landmarks if any — *confirm the list with the owner*): modelled in Blender from photos + measurements; include entrance canopies, signage lettering, crests, statues, flagpoles, stair towers.
4. **Interiors are not required in 3D.** Floor plans stay 2D SVG; the 3D scene is exterior + selected entrance lobbies if provided.
5. Naming/labels: building name sprites with distance-based fade; no overlapping labels.
6. Window glass: simple reflective material with env-map; night: emissive windows driven by a per-building pattern.

## 5. Vegetation and landscaping
- **Species archetype library** (start with ~10 archetypes the owner confirms from the inventory: e.g., coconut palm, areca palm, mango, rain tree, almond/other broadleaf shade trees, frangipani, ornamental shrubs, hedges, lawn grass). **Do not assume species**; map inventory entries to archetypes, and mark unmapped ones `generic_broadleaf`.
- Meshes: trunk + 2–3 LODs of crown cards/clusters; **GPU instancing**; billboards beyond ~60 m; per-instance scale/rotation/tint jitter; subtle wind sway in the vertex shader (disabled in reduced-motion/low tier).
- Placement from `trees.geojson` only (traced/surveyed). Procedural filler allowed only in clearly forested areas the owner marks, never near buildings or paths.
- Ground cover: lawn texture with variation, red-laterite soil patches, leaf litter decals, flower beds.
- Seasonal/monsoon variants: greener, wetter look in monsoon mode; dry-season variant optional.

## 6. Ground, roads, paths, props
- Surface types as textured polygons with correct materials (asphalt, concrete/interlock paving patterns, kerbstones, painted markings, tactile paving where it exists, grass, gravel, laterite).
- Roads/paths use the same geometry as the **routing graph's outdoor edges** where possible, so the route line sits exactly on the visible path (no drift).
- Props from `props.geojson` by type: lamp posts, benches, bins, bike racks, signboards (real text where known), bollards, gates and boundary walls, bus stops, covered walkway roofs, steps/ramps/handrails, speed breakers, sports equipment (goalposts, hoops, court lines), parking markings, water tanks.
- Instanced prop library with 3 LODs; props are optional by quality tier.

## 7. Lighting, sky, weather
- Sun position from lat/lon/time (e.g., SunCalc); soft directional light + hemisphere/sky light; **baked ambient occlusion and static shadow maps** for buildings (don't use many real-time shadow casters on phones).
- Time-of-day control (auto from device time, manual override): dawn, day, golden hour, dusk, night.
- **Monsoon/overcast mode** (Mangaluru's heavy rains): flat diffuse light, wetter materials (lower roughness, darker albedo), optional light rain particles on medium/high tier only.
- Night: lamp-post glow, lit windows, lit signboards; keep contrast usable for the route line.
- Tone mapping and mild colour grading for a cohesive look; no heavy post-processing on low tier.

## 8. Rendering architecture
- **Option A (default):** keep **MapLibre GL JS** as the spatial engine; add a `CustomLayerInterface` layer that renders a **Three.js** scene aligned to the map projection. MapLibre `fill-extrusion` remains as LOD fallback and as the "low" tier. Preserves markers, picking, routes, camera and offline behaviour.
- **Option B (only if A cannot reach the visual target):** a separate lazy-loaded **Campus 3D** screen (React Three Fiber or plain Three.js) in local metres, sharing canonical IDs, selection state and route polylines through the same adapters. The 2D MapLibre map remains default; B never replaces it.
- Decide in WO-11 with a **time-boxed spike** (≤ 1 day equivalent): render two buildings, 200 trees and a route line in both options on a mid-range Android; record fps, memory, picking accuracy, effort. Write `docs/decisions/ADR-3d-renderer.md`.
- 3D code lives in `src/features/scene3d/`, loaded via dynamic `import()`; no 3D code in the shell chunk.
- Selection parity: tapping a building in 3D opens the same place sheet as in 2D. Route line visible and legible in 3D (thick, haloed, depth-aware but never hidden by buildings; use a ground-hugging ribbon with an occlusion-tolerant overlay).
- Camera: orbit with tilt limits, sensible min/max zoom, "recentre", "north-up", smooth transitions; auto-frame the destination; follow-mode during navigation with heading smoothing.

## 9. Asset pipeline and budgets (starting values)
- Source models: Blender → **glTF 2.0** with **Draco or Meshopt** compression, **KTX2/Basis** textures, shared texture atlases.
- Budgets (mid-range Android, "medium" tier): initial 3D payload ≤ 8 MB, total streamed ≤ 25 MB; hero building ≤ 1.5 MB each; textures ≤ 2048 px (≤ 1024 px on low); visible triangles ≤ 600 k; draw calls ≤ 150 via instancing/merging; steady ≥ 30 fps; memory ≤ 400 MB; thermal-safe (drop to lower tier automatically when frame time degrades for > 5 s).
- Tiers: **low** (extrusions + flat colours + few trees, no shadows), **medium** (facade textures, instanced trees, baked shadows), **high** (hero models, props, weather, post). Auto-detect via GPU/renderer hints + a short benchmark; user override in Settings.
- Offline: cache the 3D pack as an optional download ("Campus 3D pack, ~NN MB") with progress and storage warning.
- Asset provenance file `assets/PROVENANCE.md`: for every model/texture/font/audio — author, source, licence, date. No unlicensed assets.

## 10. Fidelity QA (photo-match protocol)
For each of the ≥ 20 anchor viewpoints: render the scene from the same position, heading, 1.6 m eye height and matching FOV; place side-by-side with the real photo; score 1–5 on: silhouette/massing, facade rhythm, colours/materials, roof/edges, signage, vegetation, ground/paths, props, overall recognisability. **Pass:** mean ≥ 4/5 on hero viewpoints and ≥ 3.5 overall, with no category below 3. Keep the comparison images under `docs/fidelity/`. The owner (or a student from the campus) signs off.

## 11. Rules
- Never import proprietary map/3D tiles or imagery (Google, Apple, etc.) as geometry or textures.
- Do not invent building details (signage text, crests, colours). Use `placeholder` materials and list gaps in `docs/QUESTIONS.md`.
- 3D must never block search, routes or voice. If it fails to load, show a toast and stay in 2D.
- Provide a "Reduce effects" toggle (disables sway, rain, shadows) and respect `prefers-reduced-motion`.
