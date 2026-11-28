# Phase 3 — Indoor Mapping & Verified Campus Directory Data

**Goal:** Upgrade the Indoor Floor Explorer into a production-ready multi-building SVG floor map system and establish a validated data pipeline to replace Phase 0–1 sample records with surveyed, verified SJEC rooms, shops/menus, departments, and staff.
**PRD Mapping:** Phase 3, `BLD-01`, `BLD-02`, `BLD-03`, `PLC-02..06`, `DIR-01..04`, `ADMIN-02`.

---

## 1. Deliverables

### 1.1 Production SVG Floor Plan Viewer (`src/components/buildings/SvgFloorViewer.tsx`)
- Lazy-load SVG files from `public/floors/<building-slug>/<floor-slug>.svg` with loading skeleton and honest `"Floor plan not yet surveyed"` fallback state for unmapped floors.
- Smooth hardware-accelerated pan & zoom (pinch-to-zoom on mobile, scroll-wheel + drag on desktop, plus accessible `+`, `-`, `Fit to screen` buttons).
- **SVG Element Binding Specification:**
  - Every interactive room element inside an SVG uses `data-room-id="<room.id>"` (or matching `id`).
  - Support distinct non-room layers inside the SVG: `layer-corridors`, `layer-rooms`, `layer-vertical-access` (stairs/elevators/ramps), `layer-facilities` (restrooms/exits), and a dynamic React `<g id="layer-route-overlay">` rendered on top for Phase 4 route polylines and user markers!
- **Room Selection & Deep-Linking:**
  - Tapping a room highlights its polygon, updates URL (`/building/:buildingId?floor=:floorId&room=:roomId`), and opens a bottom sheet / drawer with room details, associated department/lab info, verification badge, and `Navigate here`.
  - Deep-linking directly to a room auto-selects the right building, switches to the right floor, highlights the room, and centers/zooms the SVG viewport onto it.

### 1.2 Multi-Building Floor Naming & Architecture
- Implement exact SJEC per-building floor stacks (driven solely by `floors.ts` `levelOrder` and `label`, never hardcoded `1..5`):
  - Example: `AB-I` includes `Basement (B)` for Fr Fred Memorial Hall; `AB-II` includes `Floor 5` for Kalam Auditorium; `AB-III` includes `Ground (G)` for Prerana Hall, `Floor 5` for Room 3502, `Floor 7` for Spoorthi Conference Hall.
- Provide indoor floor SVGs for all surveyed floors (starting with complete pilot floors for AB-III Ground + Floor 5 and AB-I Basement / AB-II Floor 5 templates ready for traced coordinates).

### 1.3 Data Validation CLI Script (`scripts/validate-data.ts` -> `npm run validate:data`)
Create a strict validation script runnable in CI and by Antigravity whenever campus survey data is updated:
1. Validates all JSON/TS data against Zod schemas matching `src/types/atlas.ts`.
2. Checks referential integrity (every `room.entranceNodeId`, `place.roomId`, `department.placeId`, `staff.departmentId`, `menuItem.categoryId` resolves cleanly).
3. Verifies every SVG file referenced by `floor.svgAssetPath` exists in `public/floors/` and contains matching IDs for every room on that floor.
4. Audits privacy & truthfulness rules:
   - Fails if any `approvedForPublic: false` contact is exposed in public views.
   - Outputs a **Campus Verification Coverage Report** (% of buildings, floors, rooms, shops, menu prices, departments, and staff that are `verified` vs `needs_review` vs `unverified`).

### 1.4 Replacing Sample Data with Surveyed SJEC Records
Using the checklists in `docs/02_DATA_COLLECTION_AND_SURVEY_KIT.md`:
- Import verified SJEC academic departments and official institutional contacts from `sjec.ac.in`.
- Import verified staff directories (official emails and approved office extensions only).
- Import surveyed shop profiles (Lassi Cafe, Canteen, Cafeteria, Stationery Shop) with confirmed hours, menus, and verified prices (`null` where unconfirmed).
- Surface `"Verified on <date>"` vs `"Needs review"` badges clearly across Place, Shop, Department, Staff, and Building pages.

---

## 2. Acceptance Criteria
- [ ] Floor SVGs lazy-load cleanly and show an honest fallback for unsurveyed floors.
- [ ] Deep-linking `/building/bld-ab3?floor=flr-ab3-5&room=rm-ab3-3502` opens Floor 5, highlights Room 3502, and centers it in view.
- [ ] `npm run validate:data` passes and prints the Campus Verification Coverage Report.
- [ ] Directory, Department, Staff, and Shop screens seamlessly render verified records alongside honest fallbacks for missing fields.
