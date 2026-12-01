# 08 — Work Orders (WO-00 … WO-14)

Run **one work order per session**. Each has: goal, owner inputs needed, tasks, acceptance, tag. Paste the kickoff prompt first, then the work-order prompt.

## Kickoff prompt (paste once per session)

```
You are working on the SJEC ATLAS repository. Read AGENTS.md and every file in docs/atlas-v2/ (or docs/) before acting.
Rules: do not rewrite; protect the skeleton in docs/02; no fabricated data; Tulu/Konkani text only from native speakers; static hosting under /SJEC-ATLAS/.
Execute ONLY the work order I name. When done, run the tests, tag the commit, and reply using the report format in AGENTS.md §7. If anything blocks you, write it to docs/QUESTIONS.md and stop.
```

## Dependency map
```
WO-00 → WO-01 → WO-02 → WO-03 → WO-04 → WO-05
                         │
WO-05 → WO-06 → WO-07 → WO-08 → WO-09 → WO-10      (voice + layouts track)
WO-01 → WO-11 → WO-12                              (replica track; can run in parallel after WO-04)
WO-04 → WO-13 → WO-14
```

---

## WO-00 — Recon, audit and baseline (no behaviour changes)
**Goal:** understand what exists and protect it.
**Owner inputs:** none.
**Tasks**
1. Map the repo: stack, versions, folders, build/deploy, base path, router type, PWA setup, map provider/tiles and licence/attribution, data files, test setup.
2. Produce `docs/AUDIT.md`: architecture diagram, data inventory (counts of buildings/floors/places/rooms/nodes/edges), graph connectivity report, dead code, duplicate data sources, bundle breakdown, Lighthouse mobile, a11y baseline, known bugs.
3. Capture **clutter inventory**: screenshots of every screen at 390×844 and 1440×900 with annotations of redundant/overlapping elements.
4. Derive and write `docs/PROTECTED.md` (map the categories in `docs/02 §1` to real files/modules, with public APIs/shapes).
5. Create golden snapshots: ≥ 30 routes, ≥ 80 searches, all deep-link patterns, existing localStorage keys.
6. List repo-vs-pack conflicts (e.g., existing i18n/voice/3D code) in `docs/QUESTIONS.md` with a proposed merge.
**Acceptance:** audit + protected list + goldens committed; app behaviour unchanged; CI green.
**Tag:** `wo-00-done`

## WO-01 — Safety net, CI and feature flags
**Tasks:** CI pipeline (lint, types, unit, golden, validators, build, base-path smoke); `flags.ts` with env/query/localStorage override; error boundaries; `fictional:true` production check; Playwright baseline screenshots; bundle-size budget check; `ROLLBACK.md`.
**Acceptance:** failing a golden or budget fails CI; flags toggle in the built app.
**Tag:** `wo-01-done`

## WO-02 — Design system foundation (flag `ui_v2`)
**Owner inputs:** SJEC logo/signage photos (for accent colour sampling), font licence confirmation.
**Tasks:** tokens (`docs/03 A §2`), light/dark themes, multi-script font loading (Latin, Devanagari, Kannada, Malayalam; subset WOFF2; preload active language), primitives and component library (`docs/03 A §5`), Storybook or a `/dev/components` page, a11y checks, long-string stress tests in all six scripts.
**Acceptance:** components render in both themes and all scripts without clipping; axe clean; no legacy screens touched.
**Tag:** `wo-02-done`

## WO-03 — App shell, state machine, bottom-sheet system
**Tasks:** mode state machine (`docs/03 A §3`), 3-snap BottomSheet, bottom nav (4 items), persistent search bar with mic placeholder, z-index scale, URL ↔ state sync that preserves existing deep links, element-budget Playwright test (counts visible interactive elements per mode).
**Acceptance:** illegal UI combinations impossible; budgets enforced by test; deep links unchanged; legacy UI still reachable via flag off.
**Tag:** `wo-03-done`

## WO-04 — Screen migration and declutter
**Tasks:** Rebuild Explore, Search, Place, Shop/Menu, Department/Staff, Directory, Saved, Building/Floor, Route preview, Active navigation in `ui-v2` using existing engines via adapters. Maintain `docs/PARITY.md` checklist per screen. Empty/loading/error/offline states. Onboarding (language first). After parity + QA: flip default to v2, keep legacy one release.
**Acceptance:** parity 100% (or owner-approved drops); budgets met; visual baseline updated; Lighthouse ≥ baseline.
**Tag:** `wo-04-done`

## WO-05 — i18n infrastructure (six languages)
**Tasks:** message catalogue system (ICU-style), locale detection/persistence, language picker (own-script names), per-place `names`/`aliases`/`inflections` schema (additive), fallback chain + "language actually in use" indicator, tier badges (Stable/Beta), CI check for missing keys and case-slot data, translation workflow export/import (CSV/JSON) for native reviewers. UI strings in hi/kn/ml drafted and flagged `draft`; tcy/kok left empty (fallback applies).
**Acceptance:** switching language updates UI without reload; missing strings fall back visibly; no hard-coded user-facing strings remain in v2.
**Tag:** `wo-05-done`

## WO-06 — Layout ingestion pipeline
**Owner inputs:** none required to build (uses the fictional fixture); real layouts later.
**Tasks:** TypeScript types + JSON Schema for layouts; `npm run layout:validate` implementing `docs/05 §6`; converter to the **existing** routing graph shape via adapter (additive nodes/edges only); heading/bearing derivation; narrative-to-layout helper script with an ambiguity report; intake report generator; QR sheet generator (print-ready, `QR_BASE_URL` gated, warns on `github.io`); failing-fixture tests for each validation rule.
**Acceptance:** fixture validates and converts; routes through the fixture work in the router; reports generated; production build excludes fixtures.
**Tag:** `wo-06-done`

## WO-07 — Instruction generator and localiser
**Tasks:** maneuver generator (`docs/04 §7`): merging, turn classification, combined turn+stairs, arrival-view hints, landmark checks, rounding rules, null-safe phrasing, reverse routes; localiser with full-sentence templates, inflected slots, numeral normalisation; message catalogues en (source) + hi/kn/ml drafts from `templates/voice_phrase_pack.template.json`; golden tests for the fixture in en/hi/kn/ml; property tests; UI instruction card using the generator output (text only — no audio yet).
**Acceptance:** fixture produces the six lines in `docs/04 §7.7`; reverse route works or flags gaps; `unknown` distances never produce digits.
**Tag:** `wo-07-done`

## WO-08 — Voice I/O layer (flag `voice`)
**Tasks:** capability probing (SpeechRecognition per language tag, getVoices); ASR adapter with graceful errors; TTS manager (device voice → audio pack → fallback chain) with queue, interrupt, rate control; audio-pack loader/manifest; captions component; VoiceButton states; permission explanations; offline behaviour; Wake Lock; haptics wrapper; Settings for voice; honest unsupported-browser UX; recording page for native-speaker clips (local, simple).
**Acceptance:** spoken instructions in en/hi/kn/ml on target devices where voices exist; clear fallback messages elsewhere; no audio stored.
**Tag:** `wo-08-done`

## WO-09 — NLU, lexicon and dialogue manager
**Tasks:** build-time lexicon from canonical data (names, aliases, abbreviations, room numbers, scripts, transliterations, phonetic keys); normaliser; intent grammars for en/hi/kn/ml; compound utterance parsing; confidence bands + confirmation prompts; disambiguation; dialogue state machine; command set; Tulu/Konkani **command-level** support via lexicon + Kannada/Hindi recogniser path + touch chips; utterance corpus tests; tooling to log "wrong phrase" reports locally.
**Acceptance:** NLU corpus targets in `docs/07 §4`; "Admin block main entrance → Sanjosh Hall" works in en/hi/kn/ml (fixture names); no silent wrong route.
**Tag:** `wo-09-done`

## WO-10 — Walk-with-me mode (flag `walk_mode`)
**Tasks:** session manager (persisted), progress sources (QR, confirmation, landmark checks, step estimate with calibration), confidence display, lost/recovery, arrival, language switch mid-route, hands-free option, UI per `docs/03 A §4`, resume after refresh, haptics, screen-reader alternative.
**Acceptance:** end-to-end on the fixture with voice; never auto-advances past stairs/turns without confirmation; E2E tests with mocked ASR/TTS.
**Tag:** `wo-10-done`

## WO-11 — 3D foundation (flag `scene3d`) — spike then build
**Owner inputs:** footprints/heights for at least 3 buildings (or authorise tracing from licensed imagery); `site.json` origin.
**Tasks:** time-boxed renderer spike (Option A vs B in `docs/03 B §8`) → `docs/decisions/ADR-3d-renderer.md`; lazy 3D chunk; quality tiers + benchmark + auto drop; ground/paths from graph geometry; building extrusion with picking; lighting + time-of-day; route overlay; camera controls; fallback to 2D; asset pipeline scripts (glTF, Meshopt/Draco, KTX2); provenance file.
**Acceptance:** 3D toggle works; selection/route parity with 2D; budgets met on reference device; failure falls back cleanly.
**Tag:** `wo-11-done`

## WO-12 — Replica pass (loop per building/area)
**Owner inputs:** capture pack (`templates/visual_capture_checklist.md`).
**Tasks:** for each building in priority order: facade materials from photos, roof/entrance details, hero model where applicable, signage; tree inventory → instanced vegetation; props and street furniture; monsoon/night looks; photo-match comparisons stored in `docs/fidelity/`; iterate until scores pass. Mark anything unknown as `placeholder` and list gaps.
**Acceptance:** photo-match thresholds met for hero viewpoints; budgets respected; provenance complete.
**Tag:** `wo-12-done` (or `wo-12-<building>-done` per building)

## WO-13 — Extras bundle (P0/P1 without data gates)
**Tasks:** A7, A8, B1 (search-miss, multilingual aliases), B7, B9, C3, C4, D3, E4, E5 from `docs/06`. Each behind flags until QA.
**Acceptance:** per-feature acceptance in `docs/07 §8`; goldens unchanged unless approved.
**Tag:** `wo-13-done`

## WO-14 — Hardening, offline packs, accessibility audit, release
**Tasks:** offline packs (data/floor plans/3D/audio) with size UI; SW update flow verification; privacy review; a11y audit (axe + manual with screen reader); performance pass; field test (`docs/07 §6`) support scripts; final golden review; release notes; `v2.0.0-rc1` tag; rollback rehearsal.
**Acceptance:** release gates in `docs/01 §7` and `docs/07 §2–3` met.
**Tag:** `v2.0.0-rc1`

---

## Intake work orders (run when the owner delivers data)

### IN-LAYOUT — Convert a building's layout
```
Input: data/layouts/<building>.layout.yaml (or narratives/plans in data/layouts/inbox/).
Do: validate → convert → generate instructions (en + available languages) → golden snapshots → intake report → list ambiguities in docs/QUESTIONS.md. Do not fill gaps. Do not mark verified.
```
### IN-ROUTE — Add a route walkthrough
```
Input: filled templates/walkthrough_narrative.template.md.
Do: convert into layout additions; run round-trip and reverse-route tests; report ambiguities; produce draft instructions with 'Draft route' status.
```
### IN-VISUAL — Add visual capture for a building/area
```
Input: data/visual/** per templates/visual_capture_checklist.md.
Do: build/upgrade the building or area per docs/03 B; run photo-match for related viewpoints; store comparisons; list gaps as placeholders.
```
### IN-LANG — Add or update Tulu/Konkani content
```
Input: reviewed catalogue file and audio clips from native speakers.
Do: import into message catalogue and audio pack manifest; run catalogue completeness tests; keep Beta label until review_status = native_reviewed for all P0 keys; never auto-translate.
```
