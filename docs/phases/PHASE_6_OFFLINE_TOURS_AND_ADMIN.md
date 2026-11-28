# Phase 6 — Offline PWA, Guided Tours, Landmark Visuals & Admin Backend

**Goal:** Elevate SJEC ATLAS into a resilient, institution-maintainable campus platform with offline PWA support, curated campus tours (**ATLAS Discover**), visual landmark guidance, user correction reporting, and a Supabase-backed Admin Verification Portal.
**PRD Mapping:** Phase 6, Sections 5.4, 7.13, 10.3, 11, `OFF-01`, `TOUR-01`, `ADMIN-01`, `ADMIN-02`, `ROUTE-05`.

> **Antigravity Tip:** Split Phase 6 into **Part 6A (Offline PWA + Discover Tours + Correction Reporting)** and **Part 6B (Supabase Migration + Admin Portal)**.

---

## Part 6A — Offline Resilience, Guided Discovery & Visual Wayfinding

### 1. PWA & Offline Campus Support (`OFF-01`)
- Add `vite-plugin-pwa` with proper web app manifest (`SJEC ATLAS`, installable icons, theme colors).
- Pre-cache core app shell, canonical JSON directory data, route graph, and surveyed SVG floor plans via Workbox strategies so students inside low-signal basement/concrete blocks (like AB-I Basement / labs) can still search, browse menus/directories, inspect floors, and navigate via QR checkpoints offline!
- Display a clean subtle `"Offline mode — showing cached campus data"` banner when `navigator.onLine === false`.

### 2. ATLAS Discover — Guided Campus Tours (`TOUR-01`)
- Add `/discover` and `/tour/:tourId` routes accessible from Explore and Directory.
- Implement curated verified tours (e.g., *"First-Day Campus Tour"*, *"Academic Blocks & Auditoriums"*, *"Food & Student Services"*).
- Each tour stop shows: stop number (`2 of 6`), canonical place details, curated highlight note, verified photo (if available), progress bar, and `"Navigate to Next Stop"` action handing off directly to Active Navigation.

### 3. Landmark Turn Photos & Accessibility / Covered Routing Polish
- When a `RouteNode` has a verified `landmarkPhotoUrl`, display a crisp thumbnail preview card in Active Navigation at confusing turns/entrances.
- Enable `Verified Step-Free` and `Monsoon Covered Path` badges in Route Preview wherever outdoor/indoor edge survey attributes are complete.

### 4. Report an Issue / Suggest a Correction Flow
- Add a lightweight `"Report outdated info"` trigger on Place, Shop, Department, Staff, and Floor screens.
- Captures entity ID, issue type (`Wrong price`, `Wrong hours`, `Room moved`, `Closed path`, `Contact outdated`), user note, and timestamp.
- **Safety Rule:** User submissions NEVER overwrite live data directly — they enter a moderation queue (`correction_reports`) for admin review.

---

## Part 6B — Supabase Backend & Admin Verification Portal (`ADMIN-01`)

### 5. PostgreSQL Schema & Row-Level Security (`supabase/migrations/`)
- Map every entity from `src/types/atlas.ts` into normalized PostgreSQL tables with foreign keys, `verification_status`, `source`, `verified_by`, `verified_at`, and `updated_at`.
- Add `correction_reports` table and role-based editor table (`admin_roles`: `campus_admin`, `shop_editor`, `department_editor`).
- Enable strict **Row-Level Security (RLS)**:
  - Public `SELECT` allowed only on approved public records (e.g., `staff.visibility_status = 'public'`, `place_contacts.approved_for_public = true`).
  - `INSERT` allowed on `correction_reports` with validation/rate limiting.
  - `INSERT/UPDATE/DELETE` on campus tables restricted strictly to authenticated authorized editors.
- Never expose Supabase `service_role` keys in frontend code (only public `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`).

### 6. Swap Repository Implementation (`src/services/supabaseDataRepository.ts`)
- Implement the exact same `DataRepository` interface created in Phase 0, with local-cache fallback so offline mode continues seamlessly.
- Toggle via `VITE_DATA_SOURCE=local|supabase`.

### 7. Admin Verification Dashboard (`/admin`, lazy-loaded)
- Protected behind Supabase Auth.
- Workflows:
  - Review & approve/reject user `correction_reports`.
  - Update shop menus, prices, availability, and opening hours (auto-stamping `updated_at` and `verified_at`).
  - Manage departments, approved staff contacts, buildings, floor SVGs, QR checkpoints, and temporary edge closures (e.g., marking a lift or corridor temporarily closed).
  - Campus Verification Health overview showing stale records older than 90 days.

---

## Acceptance Criteria
- [ ] App installs as a PWA and loads Directory, Search, Floor Plans, and Routing cleanly when browser network is set to Offline.
- [ ] Guided tour steps link seamlessly into Active Navigation.
- [ ] User correction reports save to moderation queue without mutating live public records.
- [ ] Supabase RLS prevents unauthorized writes and hides non-public contacts at the database level.
- [ ] Switching `VITE_DATA_SOURCE` between `local` and `supabase` works without touching any UI component.
