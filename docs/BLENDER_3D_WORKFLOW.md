# SJEC ATLAS — 3D Campus & Blender `.glb` Workflow

SJEC ATLAS renders an **Apple Maps / Google Maps–style tilted 3D campus view** using **MapLibre GL JS `fill-extrusion`** over OpenStreetMap (© OpenStreetMap contributors, ODbL) building footprints, directional sun lighting, and interactive 2D/3D pitch & orbit controls.

Once you install **Blender**, you can also model custom architectural hero buildings (such as **Academic Block III**, **Academic Block II**, **Academic Block I**, and **Admin Block**) and drop `.glb` files into `public/models/`.

## 1. Current Built-in 3D Extrusion (Live Now)
- **Style:** OpenFreeMap `liberty` (with `building-3d` layer) + SJEC canonical extruded footprints (`sjec-buildings-3d`) colored and heightened by floor count.
- **Controls:** Tap the **3D / 2D** toggle in the map controls, drag with right-click (or two-finger tilt/rotate on touch devices) to orbit around SJEC Vamanjoor (`74.8986° E, 12.9102° N`).

## 2. Exporting Custom Blender Models (`.glb`)
1. **Model in meters (`1 Blender unit = 1 meter`):** Keep `+Y` facing North, `+X` facing East, `+Z` Up.
2. **Anchor origin (`0, 0, 0`):** Set your object origin to the building's ground-floor center matching `Building.center` in `src/data/buildings.ts`.
3. **Optimize for mobile:** Keep meshes under ~15k triangles per building and use baked/simple PBR materials so the campus stays 60 fps on phones.
4. **Export:** `File -> Export -> glTF 2.0 (.glb)` with `+Y Up` checked -> save to `public/models/<building-id>.glb` (e.g., `public/models/bld-ab3.glb`).

## 3. Data & Licensing Rule
- Trace footprints from OpenStreetMap (ODbL), architect drawings, or your own campus survey measurements.
- Never scrape or rip proprietary 3D meshes or raster tiles from Apple Maps or Google Maps.
