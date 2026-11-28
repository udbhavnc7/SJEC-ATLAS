# SJEC ATLAS — Antigravity Workspace Master Guide

**Product:** SJEC ATLAS — *Every corner of SJEC. One clear direction.*
**Institution:** St Joseph Engineering College (SJEC), Mangaluru
**Purpose:** Campus map, indoor-outdoor wayfinding, shop/food discovery, and official department/staff directory.

---

## 1. Non-Negotiable Product Invariants

1. **Map-first, not map-only:** The interactive map is the primary spatial canvas, but Search, Directory, Place Details, and Building views must work independently and seamlessly.
2. **Single canonical entity record:** A building, room, shop, department, or staff member opened from the Map, Search, Directory, Saved, or a Tour MUST resolve to the same canonical record by stable ID. Never duplicate place data across screens.
3. **Zero data fabrication:** NEVER invent menu prices, phone numbers, WhatsApp links, opening hours, room numbers, floor layouts, or staff personal contacts. Every important record carries `verificationStatus` (`verified` | `needs_review` | `unverified` | `temporarily_unavailable`). Clearly display honest fallback states ("Price not verified", "Contact not published", "Sample data — pending campus survey") and omit unavailable action buttons (never render disabled/fake Call buttons).
4. **Staff privacy:** Only publish official institutional emails and institutionally published/approved office phones or extensions. Never include private personal mobile numbers.
5. **Honest positioning:** Always distinguish `confirmed` (QR checkpoint / verified anchor), `estimated` (GPS or step dead-reckoning), and `unavailable` (manual selection needed). Never render a crisp "exact GPS dot" indoors when the position is only estimated.
6. **Strict MVP scope guardrails (DO NOT BUILD unless explicitly instructed in Phase 6+):**
   - No AI chatbot or LLM chat interface.
   - No social networking, student chat, or user-to-user messaging.
   - No online food ordering, carts, or payment gateways.
   - No full 3D digital twin of every building (use clean 2D vector/footprints; optional subtle 3D extrusion only when real data supports it).
   - No BLE beacon hardware integration.
   - No student login/accounts or timetable sync in Phases 0–5.
   - No complex analytics dashboards.

---

## 2. Core Tech Stack & Architecture

- **Frontend:** React 18+ + TypeScript (strict mode) + Vite
- **Styling & UI:** Tailwind CSS + shadcn/ui (Radix primitives) + Lucide icons
- **Routing (URL state):** React Router v6+ with shareable URL query/hash state (selected place, active categories, floor, route origin/destination)
- **Outdoor Map:** MapLibre GL JS with licensed OpenStreetMap-compatible vector/raster tiles (proper OSM attribution required; never scrape Apple/Google tiles)
- **Indoor Map:** Interactive SVG floor plans with structured room/corridor/connector metadata
- **Routing Engine:** Custom unified outdoor/indoor weighted graph + A* search (`src/engines/routing/`)
- **Positioning Engine:** Browser Geolocation API (outdoor) + QR code checkpoint scanner/generator + optional DeviceMotion step estimator (`src/engines/positioning/`)
- **Search Engine:** Client-side fuzzy + alias + search-by-need tag index (`src/engines/search/`)
- **Data Layer:** Structured local TypeScript/JSON modules (`src/data/`) accessed through a clean repository interface (`src/services/dataService.ts`) so Supabase/PostgreSQL can swap in during Phase 6 without rewriting UI components.
- **Persistence (Phases 1–5):** `localStorage` for Saved places, Recent searches/views, map theme, and step-length calibration.

---

## 3. Repository & Documentation Map

When working on a task, always inspect the relevant reference docs before planning:
- `docs/00_SYSTEM_ARCHITECTURE_AND_DATA_MODEL.md` — Canonical TypeScript schemas, directory structure, URL deep-link format, and data service contract.
- `docs/01_REFERENCE_BENCHMARKS.md` — UX & feature patterns adapted from `sjec-navigator` and Penn State's Concept3D map (`map.psu.edu`).
- `docs/02_DATA_COLLECTION_AND_SURVEY_KIT.md` — Survey templates and real SJEC seed records.
- `docs/phases/PHASE_0_PRODUCT_AND_DATA_FOUNDATION.md` through `PHASE_6_OFFLINE_TOURS_AND_ADMIN.md` — Step-by-step phase specifications and acceptance criteria.

---

## 4. Antigravity Execution Protocol

For every phase or feature task:
1. **Plan first:** Read the target phase doc in `docs/phases/`, inspect existing code, and generate a structured Implementation Plan artifact listing exact files to create/modify and verification steps. Wait for user approval before large multi-file edits.
2. **Keep modules cleanly separated:** Never build monolithic page components. Keep `engines/` pure TypeScript (unit-testable with zero React imports), `services/` as the data boundary, and `components/` modular and reusable.
3. **Verify before finishing:** Run `npm run typecheck` (or `npx tsc --noEmit`), `npm run build`, unit tests (`npm test`), and visually inspect both **mobile (390×844)** and **desktop (1440×900)** viewports in the Antigravity browser (light + dark themes) before reporting a phase complete.
4. **Log progress:** Update `docs/PROGRESS_LOG.md` at the end of each phase with completed deliverables, known placeholders/sample records, and verification evidence.
