# 01 — SJEC ATLAS Master PRD V2

**Product:** SJEC ATLAS — *Every corner of SJEC. One clear direction.*
**Version:** 2.0 (extension of PRD v1.0 and the 28 Nov 2026 UI-first PRD)
**Campus:** St Joseph Engineering College, Vamanjoor, Mangaluru (campus centre ≈ 12.9103° N, 74.8983° E — approximate; replace with surveyed values)

---

## 1. Relationship to earlier PRDs

| Topic | Earlier PRDs | V2 decision |
|---|---|---|
| Trust, verification, canonical IDs, single source of truth, QR checkpoints, offline, reports | Defined | **Keep unchanged.** V2 depends on them. |
| Four pillars (Explore, Connect, Directory, Discover) | Defined | **Keep.** Add a fifth experience, **Walk** (voice companion). |
| 3D | "Full 3D digital twin" out of scope; "no decorative 3D at the expense of readability" | **Now in scope as an optional, lazy-loaded "Campus 3D" view** layered on the existing map. 2D map stays the reliable default and fallback. Readability rules still apply. |
| AI chatbot | Out of scope | **Still out of scope.** Voice uses a deterministic command/intent system (`docs/04`). An LLM fallback may be added only behind a flag, via a server proxy, after the core works. |
| Languages | English only implied | **Six languages**: English, Hindi, Kannada, Malayalam, Tulu, Konkani — UI, voice input, voice output. |
| "No fake indoor GPS" | Principle | **Keep.** Walk mode progresses by confirmations, QR checkpoints and step estimates, with visible confidence. |
| Static hosting / Supabase optional | Allowed | **Keep static-first.** Anything needing secrets goes through a small serverless proxy, never the client bundle. |

Where V2 and earlier PRDs conflict, V2 wins. Where V2 is silent, the earlier PRDs apply.

## 2. V2 goals

1. **Fidelity:** a believable replica of SJEC — recognisable to a student on first sight — in an optional 3D view, with accurate footprints, heights, facades, paths, trees and props.
2. **Clarity:** a calm, map-first UI with strict element budgets; one bottom-sheet system; no overlapping panels.
3. **Voice-first wayfinding:** the user can *say* where they are and where they want to go, and be *talked through* the route with exact metre distances, turns, stairs and landmarks, in six languages.
4. **Completeness:** finish the data pipeline (layout → graph → instructions), directory, shop/menu pages, tours, saved places, QR flows and offline use.
5. **Safety of the skeleton:** zero regression in existing search, routing, deep links, saved places and QR behaviour.

### Non-goals (V2)
Social features, messaging, online ordering/payments, a general chatbot, AR, live crowd/occupancy, precise indoor GPS, student accounts (unless a specific feature proves it needs them), proprietary map imagery reuse.

## 3. Experiences

- **Explore** — map (2D default, optional 3D), search bar with mic, category chips, place preview sheet.
- **Connect** — shops, food, services with menus, hours, official contacts.
- **Directory** — departments, offices, halls, labs, facilities, staff (approved info only).
- **Discover** — tours, "first-day" mode, campus highlights (optionally narrated).
- **Walk (new)** — voice companion: ask, confirm, then be guided step by step; hands-free friendly.

## 4. Information architecture (declutter)

Bottom navigation, **4 items maximum**:

1. **Explore** (map + persistent search bar + mic)
2. **Directory** (browse by category; includes shops, departments, halls)
3. **Walk** (voice companion entry; shows last route and "Start talking")
4. **Saved** (saved, recent, tours progress; Settings lives here — language, voice, accessibility, theme, data/offline)

Rules:
- Search is **always one tap away**: persistent bar on Explore; pull-down or top icon on other tabs.
- Place details, route preview, active navigation and building/floor view are **contextual sheets/screens**, never tabs.
- Remove duplicate entry points to the same thing. One canonical way per action, plus at most one shortcut.
- Language switcher is reachable from the first-run screen and Settings, and is **never hidden behind jargon** (label each language in its own script: English · हिन्दी · ಕನ್ನಡ · മലയാളം · ತುಳು · कोंकणी/ಕೊಂಕಣಿ).

## 5. Requirements

Priority: **P0** must ship for V2 release, **P1** important, **P2** later. IDs are stable; reference them in commits and tests.

### 5.1 UI and design system
| ID | Requirement | P |
|---|---|---|
| V2-UI-01 | Single bottom-sheet system with three snap points; at most one sheet visible | P0 |
| V2-UI-02 | App-mode state machine defining exactly which UI is visible per mode (`docs/03 §3`) | P0 |
| V2-UI-03 | Design tokens, light and dark themes, consistent components | P0 |
| V2-UI-04 | Multi-script typography (Latin, Devanagari, Kannada, Malayalam) with subsetted web fonts | P0 |
| V2-UI-05 | WCAG 2.2 AA contrast, 44 px touch targets, screen-reader labels, reduced-motion support | P0 |
| V2-UI-06 | Empty/loading/error/offline states for every screen | P0 |
| V2-UI-07 | Old UI removed after parity checklist signed off | P1 |

### 5.2 Visual replica (3D)
| ID | Requirement | P |
|---|---|---|
| V2-3D-01 | "Campus 3D" view, lazy-loaded, toggled from 2D; same selection, markers and routes | P0 |
| V2-3D-02 | Buildings from surveyed footprints and heights; hero models for landmark buildings | P0 |
| V2-3D-03 | Instanced vegetation from a tree inventory; seasonal/monsoon variation | P1 |
| V2-3D-04 | Ground, roads, paths, boundary walls, gates, sports areas, parking, street furniture | P0 |
| V2-3D-05 | Time-of-day lighting, overcast/monsoon look, night lighting | P1 |
| V2-3D-06 | Quality tiers (low/med/high), automatic selection, manual override, instant fallback to 2D | P0 |
| V2-3D-07 | Photo-match fidelity QA against reference viewpoints (`docs/03 §9`) | P0 |

### 5.3 Voice companion
| ID | Requirement | P |
|---|---|---|
| V2-VOX-01 | Push-to-talk "ask" with live captions; touch alternative for everything | P0 |
| V2-VOX-02 | Compound utterance: origin + destination in one sentence | P0 |
| V2-VOX-03 | Intent parsing in English, Hindi, Kannada, Malayalam (P0); Tulu, Konkani (P0 command set, P1 free speech) | P0 |
| V2-VOX-04 | Spoken instructions with metres, turns, stairs/lifts, landmarks, arrival side | P0 |
| V2-VOX-05 | Walk-with-me mode: one instruction at a time, progress by confirmation/QR/step estimate | P0 |
| V2-VOX-06 | Commands: repeat, slower, next, back, where am I, I'm lost, stop, change language | P0 |
| V2-VOX-07 | Confirm destination and origin before starting when confidence is not high | P0 |
| V2-VOX-08 | Language tiers shown honestly in UI (Stable / Beta) | P0 |
| V2-VOX-09 | Offline-capable audio packs for fixed phrases | P1 |
| V2-VOX-10 | Optional server-side ASR/LLM fallback behind flag and proxy | P2 |

### 5.4 Data and layouts
| ID | Requirement | P |
|---|---|---|
| V2-DATA-01 | Building layout schema + validator + converter to routing graph (`docs/05`) | P0 |
| V2-DATA-02 | Narrative-walkthrough ingestion (owner describes routes in words) | P0 |
| V2-DATA-03 | Dimension quality tiers (measured / stepped / plan-scaled / unknown) | P0 |
| V2-DATA-04 | Multilingual names, aliases, pronunciations and case forms per place | P0 |
| V2-DATA-05 | Landmark and decision-point records with side (left/right/ahead) | P0 |
| V2-DATA-06 | Golden instruction tests for every verified route | P0 |

### 5.5 Extra features
See `docs/06_FEATURE_CATALOG.md` for the prioritised list (rain-aware routes, visitor mode, emergency essentials, local timetable, campus quest, search-miss insights, photo landmarks, accessibility mode, etc.).

## 6. Data model additions (additive only)

- **i18n fields** on places/buildings/departments: `names{en,hi,kn,ml,tcy,kok}` each `{text, script, translit?, pronunciation?, inflections?{gen,dat,loc}}`, plus `aliases{lang: []}` and `review_status`.
- **Layout objects**: `floors`, `nodes`, `edges` (with `length_m`, `bearing_deg`, `dim_quality`), `connectors` (stairs/lifts), `entrances`, `checkpoints`, `landmarks`, `spaces` — see `docs/05`.
- **Visual metadata** per building: `height_m`, `floor_count`, `roof_type`, `facade` (colours/materials/pattern), `hero_model`, `signage`, `reference_photos[]`.
- **Site layers**: `trees.geojson`, `props.geojson`, `ground.geojson` (surface types), `lighting.json`.
- All additions keep existing canonical IDs. Nothing is renamed.

## 7. Phases and release gates

| Release | Contents | Gate |
|---|---|---|
| **R0 Baseline** | WO-00, WO-01 | Audit report, golden snapshots, CI, flags in place |
| **R1 Clean UI** | WO-02 → WO-05 | Parity checklist 100%; clutter budgets met; Lighthouse mobile ≥ baseline |
| **R2 Voice + layouts** | WO-06 → WO-10 | At least one real surveyed route passes golden tests in en/hi/kn/ml; Tulu/Konkani packs at least command-level |
| **R3 Replica** | WO-11, WO-12 | Photo-match score ≥ 4/5 on hero viewpoints; 30 fps on reference mid-range phone |
| **R4 Extras + hardening** | WO-13, WO-14 | Field test passed; accessibility audit; offline packs |

R2 and R3 are independent after R1 and may run in parallel (different agents/branches).

## 8. V2-specific risks

| Risk | Mitigation |
|---|---|
| Browser speech recognition has no Tulu/Konkani | Tiered strategy: command grammar + lexicon + touch chips; optional server ASR later (`docs/04 §5`) |
| No ready TTS voice for Tulu | Native-recorded phrase packs; clearly labelled Beta |
| Layout data incomplete or wrong | Null-safe instructions; dimension-quality labels; golden tests; second-person verification walk |
| 3D too heavy for student phones | Lazy chunk, quality tiers, instancing, baked shadows, hard asset budgets, 2D fallback |
| UI regression while redesigning | Strangler pattern + feature flag + parity checklist (`docs/02`) |
| QR codes printed against an unstable URL | Use a stable domain/short link before printing (`docs/02 §6`) |
| Voice in noisy corridors/outdoors | Captions, tap alternatives, earphone support, short utterances, repeat command |
| Static hosting limits (no secrets, no server) | Serverless proxy only when needed; all P0 features work fully static |

## 9. Success measures (privacy-respecting)

Task success in field tests (find + reach a room with and without voice); time-to-first-correct-instruction; search-miss rate (aggregated, no personal data); percentage of priority routes with verified layouts and golden tests; voice command success rate per language (measured in supervised tests, not by tracking users); Lighthouse mobile performance; crash/error rate; user-reported map errors per week.
Numerical targets are set after baseline measurement in WO-00 and WO-14 (provisional targets in `docs/07`).
