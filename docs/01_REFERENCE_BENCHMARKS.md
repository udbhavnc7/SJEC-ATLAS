# SJEC ATLAS — Reference Benchmarks & UX Synthesis

This document translates our two primary reference products into concrete UI and engineering decisions for Antigravity. **Never copy proprietary assets or tiles; adopt the proven UX mechanics and elevate them for SJEC ATLAS.**

---

## 1. Reference A: SJEC Campus Navigator (`https://athithijain21.github.io/sjec-navigator/`)

### What It Does Well (Adopt & Refine)
1. **Direct Origin -> Destination Bar with Swap (`⇅`):** Compact two-field picker that lets students pick origin & destination or tap a building directly on the map.
2. **Practical Accessibility & Campus-Reality Toggles:**
   - `Avoid stairs` (accessibility / heavy bags)
   - `Avoid lifts` (critical in Indian engineering colleges during lift rush or power cuts!)
3. **Building Tap-to-Enter Indoor View:** Prompting `"Tap a building to get directions · AB-I, AB-II, AB-III and Admin open inside"` makes the outdoor-to-indoor transition immediately understandable.
4. **Honest Step-Assisted Walking HUD:**
   - Prominent next distance (`In 8 m`) + direction arrow (`▲ Forward`) + `Stop`.
   - One-tap floor confirmation button (`I'm on floor 5`).
   - Built-in **Step Calibration** (`Step length: − 0.70 m +` and `Sensitivity: Firm / Normal / Light steps`) plus manual `+1 step` fallback when motion sensors are unavailable.
   - Transparent status text: `"Waiting for motion sensor… · Dot off? Tap the direction you're at."`
5. **QR Code Ecosystem Built Into the App:**
   - Scanning a door QR code auto-fills the starting location (`origin`).
   - Built-in **"QR codes for every place"** generator modal tied to the live site URL so admins/students can print and deploy checkpoints without external tooling.

### Where SJEC ATLAS Elevates Beyond It
- **Unified 4-Pillar Platform:** Adds **ATLAS Connect** (shops, menus, verified prices, hours, click-to-call/WhatsApp), **ATLAS Directory** (official academic departments & staff profiles), and **ATLAS Discover** (campus guide & tours).
- **Canonical Place Profiles:** Tapping a building or shop doesn't just route blindly — it shows what's inside, opening hours, menus, contacts, and verification provenance first.
- **Explicit 3-State Location Confidence UI:** Clearly distinguishes `Confirmed` vs `Estimated` vs `Unavailable` visually and textually.
- **Modern Responsive Design System:** Clean desktop workspace + mobile bottom-sheet ergonomics + full dark mode.

---

## 2. Reference B: Penn State Interactive Campus Map (`https://map.psu.edu` / Concept3D)

### What It Does Well (Adopt & Adapt for SJEC)
1. **Desktop Split-Pane Spatial Workspace:**
   - Full-viewport interactive campus map on the right/center.
   - Collapsible structured sidebar on the left housing **Categories**, **Search**, **Directions**, and **Tours** — keeping the map visible at all times.
2. **Multi-Category Toggle Tree & Layer Filtering:**
   - Users can turn on/off multiple category layers simultaneously (e.g., `Food & Dining`, `Shops & Services`, `Academic Blocks`, `Labs`, `Halls & Venues`, `Accessibility / Facilities`), with category counts and synchronized markers.
3. **Shareable Map Deep-Links (`#!ct/...` pattern):**
   - Active category filters, selected building/POI, and active route are encoded in the URL so a student or faculty member can send a link via WhatsApp that opens directly to Room 3502 or Kalam Auditorium.
4. **Rich Building & POI Detail Drawers:**
   - Clicking a campus building opens a polished detail card with photo, description, interior destinations, hours, official contact links, `Directions`, and `Share`.
5. **Guided Campus Tours & Visitor Mode:**
   - Curated stop-by-stop tours for freshmen, parents, and event visitors (implemented cleanly in Phase 6).

### What NOT to Over-Engineer Early
- Do **not** attempt custom photorealistic 3D architectural models for every SJEC building in Phases 0–4 (explicitly out of scope in PRD Section 16). Crisp GeoJSON building footprints + clean labels + interactive 2D SVG indoor floor plans deliver far higher usability and faster load times.

---

## 3. Combined UX Synthesis Matrix for Antigravity

| Screen / Feature | Borrowed from Penn State (`map.psu.edu`) | Borrowed from `sjec-navigator` | Unique to SJEC ATLAS |
|---|---|---|---|
| **Explore Map** | Collapsible desktop sidebar, multi-category layer toggles, shareable URL state, rich POI drawer | Tap AB-I/AB-II/AB-III/Admin to enter indoor floors | Canonical single-record architecture + Verification badges |
| **Search** | Autocomplete over buildings & categories | Instant room/block origin & destination selection | Search-by-need tags (`"printing"`, `"lunch"`, `"contact CSE"`) + aliases |
| **Place / Shop** | Rich media & location summary | Quick route trigger | Structured menus/catalogues, verified prices, click-to-call/WhatsApp |
| **Directory** | Categorized campus listings | — | Official SJEC departments + privacy-safe staff profiles |
| **Active Navigation** | Clean outdoor path overlay | `Avoid stairs` / `Avoid lifts`, `I'm on floor X`, step calibration, QR generator/scanner | 3-state Location Confidence HUD (`Confirmed`/`Estimated`/`Unavailable`) + wrong-turn recovery |
