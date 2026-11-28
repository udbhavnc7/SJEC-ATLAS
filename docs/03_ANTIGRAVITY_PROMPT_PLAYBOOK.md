# SJEC ATLAS — Antigravity Prompt Playbook

Copy and paste these prompts into **Google Antigravity**, running **one fresh conversation per phase (or sprint)** so context stays razor-sharp and never compacts mid-build.

Always run in **Planning Mode** first, review the generated Implementation Plan artifact, approve it, and let Antigravity execute + verify.

---

## Phase 0 — Product & Data Foundation
> **New Conversation #1:**
```text
/plan Use the execute-phase skill to implement @docs/phases/PHASE_0_PRODUCT_AND_DATA_FOUNDATION.md.
Read @AGENTS.md and @docs/00_SYSTEM_ARCHITECTURE_AND_DATA_MODEL.md first.
Scaffold the Vite + React + TypeScript + Tailwind + shadcn/ui project, set up the full design system tokens (light + dark), create all canonical TypeScript interfaces in src/types/, build the DataRepository service boundary, and populate clearly labeled seed/sample datasets in src/data/ using the official SJEC seed locations from PRD Section 19.
Verify with tsc, vitest, and production build before finishing.
```

---

## Phase 1 — Complete UI Foundation (Recommended: 3 Focused Sprints)

### Sprint 1A — Responsive Shell, Explore Home & Place/Shop Profiles
> **New Conversation #2:**
```text
/plan Use the execute-phase skill to implement Sprint 1A of @docs/phases/PHASE_1_COMPLETE_UI_FOUNDATION.md (App Shell, Explore Home Screen, Map Placeholder Canvas with interactive pins/footprints, Category Filter Chips, Place Preview Sheet, Canonical Place Details, and Shop Details & Menu).
Follow @docs/01_REFERENCE_BENCHMARKS.md for the desktop collapsible side panel (inspired by map.psu.edu) and mobile bottom sheet ergonomics.
Ensure strict anti-fabrication rules: unverified prices show "Price not verified", unavailable contacts omit Call buttons, and sample records display a subtle "Sample data" badge.
Verify on both mobile (390x844) and desktop (1440x900) in light and dark mode.
```

### Sprint 1B — Universal Search, Directory, Departments, Staff & Saved/Settings
> **New Conversation #3:**
```text
/plan Use the execute-phase skill to implement Sprint 1B of @docs/phases/PHASE_1_COMPLETE_UI_FOUNDATION.md (Pure TypeScript search engine with fuzzy matching, aliases, and search-by-need tags; Universal Search screen; Directory with all category groups; Department Profile; Privacy-safe Staff Profile; Saved & Recent locations backed by localStorage; and Settings/Theme screen).
Add Vitest unit tests for src/engines/search/ covering "3502", "NoSQL Lab", "CSE", "printing", "lunch", and typo tolerance.
Verify in the browser across mobile and desktop.
```

### Sprint 1C — Building Overview, Interactive Indoor Floor Explorer & Navigation UI Shell
> **New Conversation #4:**
```text
/plan Use the execute-phase skill to implement Sprint 1C of @docs/phases/PHASE_1_COMPLETE_UI_FOUNDATION.md (Building Overview, Interactive SVG Indoor Floor Explorer with sample AB-III Floor 5 & Ground floor SVGs, Route Preview screen, and Active Navigation UI shell with mock route playback + step calibration UI inspired by sjec-navigator).
Run the verify-atlas-ui skill across all 12 screens when finished and fix any layout or console issues.
```

---

## Phase 2 — Real Outdoor Campus Map (MapLibre GL JS)
> **New Conversation #5:**
```text
/plan Use the execute-phase skill to implement @docs/phases/PHASE_2_OUTDOOR_CAMPUS_MAP.md.
Replace the Phase 1 Explore map canvas with a real MapLibre GL JS interactive map centered on SJEC Mangaluru (with clean OSM attribution and graceful fallback style when offline/no key).
Add GeoJSON building footprints, building entrances, category-synced place markers, Standard/Satellite/Dark map style switching, tap-building-to-open-overview, shareable URL query state (?cat=, ?place=), and manual starting-point selection.
Verify map pan/zoom, marker selection, category sync, and URL reload restoration in the browser.
```

---

## Phase 3 — Indoor Mapping & Verified Directory Data
> **New Conversation #6:**
```text
/plan Use the execute-phase skill to implement @docs/phases/PHASE_3_INDOOR_MAPPING_AND_DIRECTORY.md.
Upgrade the SVG Indoor Floor Explorer with smooth pan/zoom, lazy-loaded SVG floor assets, room highlighting, staircases/lifts/ramps/restrooms legend, building-specific floor labels (e.g. AB-I Basement, AB-III Ground to Floor 7), and a structured data import pipeline with validation scripts (npm run validate:data) to enforce schema, ID integrity, and verification metadata as we replace sample records with surveyed SJEC data.
```

---

## Phase 4 — Connected Outdoor/Indoor Routing Engine (A*)
> **New Conversation #7:**
```text
/plan Use the execute-phase skill to implement @docs/phases/PHASE_4_CONNECTED_ROUTING_ENGINE.md.
Build the pure TypeScript unified graph and A* solver in src/engines/routing/ supporting outdoor paths, building entrances, corridors, room doors, and multi-floor transitions.
Implement route preferences (Fastest, Avoid stairs / Step-free, Avoid lifts, Covered — only labeling verified step-free/covered when every traversed edge is verified), turn-by-turn instruction generation, outdoor->indoor route preview, and live step progression in Active Navigation.
Write comprehensive Vitest unit tests covering multi-floor routing, avoid_stairs, avoid_lifts, closed edges, and disconnected graphs.
```

---

## Phase 5 — Positioning, QR Checkpoints & Wrong-Turn Recovery
> **New Conversation #8:**
```text
/plan Use the execute-phase skill to implement @docs/phases/PHASE_5_POSITIONING_QR_AND_RECOVERY.md.
Build src/engines/positioning/ with the 3-state confidence machine (confirmed, estimated, unavailable).
Add permission-gated Browser Geolocation for outdoor assistance, a QR checkpoint camera scanner + printable "QR Codes for Checkpoints" generator modal (inspired by sjec-navigator) using /?startNode=<id> deep links, optional DeviceMotion step estimation with step-length & sensitivity calibration, manual "+1 step" and "I'm on Floor X" controls, and the "I'm lost / Confirm location" wrong-turn recovery flow that recalculates A* from a confirmed node.
```

---

## Phase 6 — Offline PWA, Guided Tours, Accessibility & Admin Backend
> **New Conversation #9 (can split into 6A: PWA + Tours, 6B: Supabase + Admin):**
```text
/plan Use the execute-phase skill to implement @docs/phases/PHASE_6_OFFLINE_TOURS_AND_ADMIN.md.
Start with Part 6A: PWA service worker & offline caching for maps/floors/directory, Guided Campus Tours (ATLAS Discover) with stop-by-stop navigation, landmark turn photos, and user correction reporting form.
Then plan Part 6B: Supabase PostgreSQL schema + RLS policies, SupabaseDataRepository implementation behind our DataRepository interface, and an authenticated Admin Verification Dashboard for shops, departments, staff, floor plans, and correction review.
```
