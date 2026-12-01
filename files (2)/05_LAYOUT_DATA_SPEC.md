# 05 — Building Layout Data Spec

How the owner supplies building layouts, how the agent ingests them without inventing anything, and how they become routes and spoken instructions.

## 1. Principles
1. **Layout = surveyed facts. Graph and instructions are derived.** Never hand-edit derived files.
2. **Unknown is `null`.** A missing distance produces a non-numeric instruction, not a guess (`docs/04 §7.4`).
3. **Every number has a quality tier**: `measured` (tape/wheel/laser) · `stepped` (counted steps × calibrated stride) · `plan_scaled` (scaled off a floor plan) · `unknown`.
4. **Every record has provenance**: `source`, `surveyed_by`, `surveyed_on`, `verified_by` (second person), `review_status` (`draft | surveyed | verified`).
5. **Two-person rule for P0 routes**: a different person must walk the route using only the generated instructions before `verified`.
6. The 2D floor plan (SVG) and the routing graph reference the same node/room IDs.

## 2. Three ways the owner can provide data (agent supports all three)

| Input | Format | Agent behaviour |
|---|---|---|
| **A. Layout file** | `templates/building_layout.template.yaml` (filled) | Validate → convert directly |
| **B. Floor plans + annotations** | PDF/PNG/SVG plans plus a short note of scale and north | Agent proposes a **draft** layout (nodes/edges/rooms) with `plan_scaled` dimensions and `review_status: draft`; owner confirms or corrects |
| **C. Narrative walkthroughs** | `templates/walkthrough_narrative.template.md` (or plain text/voice-note transcript like the owner's example) | Agent converts into layout YAML (§5), lists ambiguities, **does not fill gaps** |

All three end in the same artefact: `data/layouts/<building_id>.layout.yaml`, validated by `npm run layout:validate`.

## 3. Data model

```
Building
 ├─ georef { origin_lat, origin_lon, plan_north_offset_deg }          (optional until surveyed)
 ├─ names { en, hi, kn, ml, tcy, kok }  (with inflections)           (links to place i18n)
 ├─ Floors[]  { id, label, level_order, height_m, plan_asset }
 ├─ Nodes[]   { id, floor_id, kind, label, xy_m?, checkpoint?, arrival_view?, landmark_ids[] }
 ├─ Edges[]   { id, from, to, length_m, dim_quality, bearing_deg, width_m?, covered?, step_free?, surface?, tags[] }
 ├─ Connectors[]  stairs | lift | ramp  { id, kind, node_bottom, node_top, floors, flights?, exit_bearing_deg, step_free? ... }
 ├─ Entrances[]   { id, node_id, label, outdoor_node_ref, accessible? }
 ├─ Spaces[]      rooms/halls/labs/offices { id, floor_id, name, room_no?, entrance_node, side_of_corridor?, place_id }
 └─ Landmarks[]   { id, floor_id, near_node?, near_edge?, side, kind, description, photo? }
```

### Node `kind`
`entrance` · `junction` · `corridor_end` · `door` · `stair_landing` · `lift_lobby` · `room_door` · `checkpoint` · `outdoor_link`

### Node `arrival_view`
Optional description of what a person sees on **arriving** at the node: `{ opening: ahead|left|right, what: corridor|hall|door|open_area, text? }`. It drives instructions such as "A corridor opens straight ahead of you." If null, the generator omits the hint rather than inventing one.

### Edge
- Undirected; `bearing_deg` is for `from → to` (reverse = +180).
- `length_m` null allowed. `dim_quality` required whenever `length_m` is non-null.
- Tags: `corridor`, `open_area`, `veranda`, `outdoor_covered`, `slippery_when_wet`, `narrow`, `low_light`, `crosses_road`.
- Accessibility only where verified: `step_free: true|false|null`.

### Connector (stairs/lift)
- Stairs: `node_bottom`, `node_top`, `floors` (usually 1), `flights`, `landing_turn` (`none|left|right|u_turn`), `exit_bearing_deg` (direction the user faces at the top), `width_m?`, `handrail?`.
- Lift: `lobby_nodes` per floor, `door_side`, `floors_served`, `step_free: true`, `hours?`.

### Checkpoint (QR)
`{ id (permanent), node_id, facing_bearing_deg | facing_description, display_name, qr_payload_id }`. Facing is mandatory — instructions depend on it.

### Landmark
Something a visitor can recognise: notice board, trophy case, water cooler, door sign, fire-extinguisher cabinet, statue, mural, vending machine. `side` relative to travel direction on the referenced edge (`left|right|ahead|behind`). Landmarks must be **durable** (not posters or temporary stands) — flag `durability: permanent|semi|temporary` and only use `permanent` in P0 instructions.

## 4. Coordinate and heading conventions
- Plan frame: **plan-up = 0°**, bearings clockwise (E = 90°, S = 180°, W = 270°). If the plan's up is not true north, record `plan_north_offset_deg`.
- `xy_m` (optional) are plan-frame metres from a per-floor origin; used only for drawing overlays and sanity checks (edge length vs distance between nodes within 15%, warn above).
- When data comes from narrative walkthroughs, **dead-reckon in a local frame**: first edge bearing 0°, each turn changes bearing by ±90° (left/right), ±45° (slight), 180° (around); mark `bearing_source: derived_from_narrative`. If a plan later provides true bearings, the derived values are replaced and golden tests re-run.

## 5. Narrative → layout conversion protocol (for the agent)

Owner example (illustrative numbers):
> "From main entrance of admin block to Sanjosh Hall: walk 25 m straight; take a left to take the stairs to the next floor; you face a corridor opening right towards you; walk 10 m there; take the stairs in the corridor and you are now at the entrance of Sanjosh Hall."

Steps:
1. **Segment** into atomic statements: walk, turn, vertical, hint, arrive. Keep the original sentence in `notes` for audit.
2. **Create nodes** at each start, turn point, stair foot/top, hint point, arrival.
3. **Create edges/connectors** with `length_m` from the text; `dim_quality: stepped` or `measured` *as stated by the owner*; if not stated, `unknown`.
4. **Facing:** the start checkpoint's facing is "inward from the main entrance" unless stated; record `facing_description` and set bearing 0 in the local frame.
5. **Ambiguities → `docs/QUESTIONS.md`.** Examples: "Does the first stair go up or down?" "Is the second flight on the same side?" "How long is the corridor between the stair top and the opening?" "What is the floor label after each stair?" Do **not** answer them yourself.
6. **Round-trip test:** generate instructions from the produced YAML and diff against the owner's narrative. Differences must be explained (e.g., rounding) or fixed.
7. **Reverse route test:** generate the reverse instructions; list any step that cannot be reversed from the available data (e.g., unknown exit bearings) in the intake report.

## 6. Validation rules (`npm run layout:validate`)

Errors (block merge):
- Duplicate IDs; references to missing nodes/floors/places; node on a floor not in the building.
- Edge with `length_m` but no `dim_quality`; negative or zero lengths; absurd lengths (> 150 m indoors) without `override_reason`.
- Disconnected components containing a published destination; connectors whose top/bottom floors don't match `floors`.
- Checkpoint without facing; entrance without outdoor link; space without entrance node.
- Bearing missing on an edge in a P0 route (or derivable from `xy_m`).
- `fictional: true` in a production data directory.
- Place IDs not present in the canonical place data (use existing canonical IDs — never create parallel IDs).

Warnings (reported):
- Edge length differs > 15% from `xy_m` distance; turn angles not near multiples of 45° (possible bearing typo); landmark without side; `dim_quality: plan_scaled` on a verified route; missing photos at decision points; floor labels not matching the signage list.

Outputs of the converter:
- `generated/graph/<building>.graph.json` (nodes/edges/connectors in the **existing routing graph shape** via adapter — protected, see `docs/02`).
- `generated/instructions/<route-id>.<lang>.json` for golden tests.
- `generated/reports/<building>.intake.md` (coverage, quality tiers, ambiguities, unreachable places, reverse-route gaps).

## 7. Connecting to existing outdoor graph
- Each `Entrance.outdoor_node_ref` must exist in the outdoor graph, or be created as a **new additive node** with the owner's approval. Never move or delete existing outdoor nodes.
- Outdoor edges receive `bearing_deg` computed from coordinates; outdoor lengths come from geometry (`measured` by map, flagged `plan_scaled` unless surveyed).
- The route result stitches outdoor and indoor segments; maneuvers at the entrance become `enter_building` with the door side if known.

## 8. Survey protocol (how the owner collects data)

Equipment: laser distance meter or measuring wheel (preferred), phone with a compass/level app, notebook or the survey sheet (`templates/survey_walkthrough_sheet.md`), camera.

Per route/segment:
1. Stand at the start checkpoint; note **which way you face** (what's in front: reception desk, door sign…).
2. Measure each straight segment between decision points; record `measured`. If you can only count steps, record steps and **calibrate**: walk 20 m measured and count steps to get stride; record `stepped` with the stride used.
3. At every turn: record left/right (and "slight" if clearly less than a right angle).
4. At stairs: up/down, number of flights, landing turn, which way you face at the top, the floor label on the wall.
5. At every decision point: photograph **what you see when you arrive** (from standing height, phone upright) and one photo looking back.
6. Note durable landmarks and which side they are on.
7. Name every door/hall/lab with the **sign text as written** plus the common spoken name(s).
8. **Verification walk:** someone else follows only the generated instructions. Record where they hesitated.
9. Re-measure suspicious segments; resolve disagreements > 10%.

Floor labels must follow SJEC's actual convention for each building (Basement/Ground/First… or numeric). Do not assume all buildings share the same sequence.

## 9. Deliverables from the owner (per building)
- `data/layouts/<building_id>.layout.yaml` (or narratives / plans for the agent to convert)
- Photos in `data/layouts/photos/<building_id>/<node_id>-{arrive,back}.jpg`
- Names in six languages for each destination (leave blank rather than guess) and spoken variants
- Signage list (floor labels, room name boards)
- List of voice-addressable destinations

## 10. Deliverables from the agent (per building)
Validated layout, generated graph, intake report, golden instruction snapshots (en + available languages), updated floor-plan SVG hooks, QR checkpoint list with print-ready sheet (using `QR_BASE_URL`), and `docs/QUESTIONS.md` entries.

## 11. Quality gates per route
| Gate | Requirement |
|---|---|
| Surveyed | All edges have lengths + tiers; all turns recorded |
| Generated | Instructions produced, golden snapshot stored |
| Walked | A second person followed the instructions; hesitations resolved |
| Verified | `review_status: verified`; shown without "draft" labels |
Routes below **Verified** show a "Draft route — directions may be incomplete" notice and are never presented as accurate.

## 12. Fixture
`fixtures/FICTIONAL_admin_to_sanjosh.layout.yaml` mirrors the owner's illustrative example (25 m, left, stairs, corridor opening, 10 m, stairs, arrival). It is **fictional**, used only for engine/validator/UI/voice tests, and must be excluded from production builds.
