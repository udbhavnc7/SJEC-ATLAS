# Visual Capture Checklist (for the campus replica)

The agent cannot see SJEC. Everything that makes the 3D campus look *real* comes from what you provide here. Provide what you can; anything missing stays a clearly labelled `placeholder`. Put files in `data/visual/` using the naming scheme at the bottom.

## A. Site-wide
- [ ] Campus boundary: gates (all), boundary walls/fences (height, material, colour)
- [ ] Roads and paths: widths (approx.), surfaces (asphalt, concrete, interlock pavers, gravel), kerbs, markings, speed breakers
- [ ] Open areas: stadium/ground (markings, stands), courts, parking areas (layout, markings), lawns, plazas, steps/ramps
- [ ] Covered walkways: where they run, roof material, column spacing
- [ ] Water bodies, retaining walls, slopes/levels (any notable elevation changes)
- [ ] Bus stops/bays, fuel bunk, utility structures, generators, tanks
- [ ] Street furniture: lamp posts (type, spacing), benches, bins, signboards (text), flagpoles, statues/crosses/shrines, murals
- [ ] Any drone/aerial photos or orthophoto **you own or have permission to use** (do not use Google/Apple imagery as source material)

## B. Per building (repeat for each: Admin, Academic Block I/II/III, Atrium, Indoor Auditorium, hostels, library, canteen/mess, sports, others)
- [ ] Building name as written on signage + common names/abbreviations
- [ ] Footprint (plan or tape-measured outline) and orientation
- [ ] Number of floors, floor-to-floor height (approx.), total height (approx.)
- [ ] Roof type: flat slab with parapet / pitched (tile, sheet) / canopy / dome; rooftop objects (tanks, solar panels, antennas)
- [ ] **Facade photos**: straight-on for each side, plus 45° corner shots. Daylight, no strong shadows if possible. Shoot from a distance so the whole side fits; also close-ups of repeating elements
- [ ] Colours: main wall, trim, columns, window frames, grilles, roof, doors (photo with a white sheet/paper in frame to help colour correction, if possible)
- [ ] Windows: size, spacing, frame style, glass tint; corridor railings/jali/sunshades
- [ ] Entrances: canopies, steps, ramps, door types, signage, crest/statue/lettering (close-ups; text exactly)
- [ ] Notable details: balconies, atrium glazing, stair towers, bridges between blocks, murals, plaques, flagpoles
- [ ] Night photos of the facade and entrance, if possible

## C. Vegetation
- [ ] Tree inventory sheet (see below) for trees within ~20 m of buildings/paths and prominent trees elsewhere
- [ ] Palms (coconut, areca, other): count and clusters
- [ ] Large shade trees: species if known, trunk position, height, canopy radius
- [ ] Hedges, shrubs, flower beds, potted plants, lawn edges
- [ ] Seasonal differences (monsoon vs dry), if you can capture both

**Tree inventory columns:** `tree_id | species (if known, else "unknown") | position (near which building/path; or GPS) | height (m, approx.) | canopy radius (m, approx.) | trunk girth/size (small/med/large) | evergreen/deciduous | photo file`

## D. Anchor viewpoints (≥ 20) for photo-match QA
For each: a pin on the map, compass heading, phone photo at standing eye height (≈ 1.6 m), landscape orientation, no zoom. Include: main gate view, each building's main approach, courtyards, long path views, stadium view, parking, canteen area, library approach, hostel approach, a night view.
`viewpoint_id | where (description + pin) | heading (°) | photo file`

## E. Brand
- [ ] SJEC logo/crest (vector if possible) and permission to use it in the app
- [ ] Official colours, signage typefaces if known
- [ ] Permission statement for photos of people/vehicles (avoid people in shots where possible)

## Naming
```
data/visual/site/<topic>-<nn>.jpg                  (e.g., gate-main-01.jpg)
data/visual/buildings/<building_id>/<side>-<nn>.jpg  (side = north|east|south|west|ne|nw|se|sw|entrance|detail)
data/visual/trees/trees_inventory.csv  + photos/<tree_id>.jpg
data/visual/viewpoints/<viewpoint_id>.jpg  + viewpoints.csv
data/visual/brand/…
```
Add a `data/visual/CREDITS.md` listing who took each photo and the permission status.
