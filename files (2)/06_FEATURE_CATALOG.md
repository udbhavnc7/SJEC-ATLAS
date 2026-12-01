# 06 — Feature Catalog (beyond the existing PRDs)

Priority: **P0** V2 release · **P1** soon after · **P2** later · **Gate** = needs owner data/decision first.
"Source": **PRD** = already specified earlier but not (fully) built; **New** = added in V2.
Every feature obeys the non-negotiables in `AGENTS.md` (no fabricated data, honest verification states, privacy, offline-friendly).

## A. Navigation and voice

| # | Feature | Source | P | Notes / data needed |
|---|---|---|---|---|
| A1 | **Voice walk-with-me** (six languages) | New | P0 | `docs/04`; needs verified layouts |
| A2 | **Photo landmarks at decision points** — show the "what you'll see on arrival" photo in the instruction card | New | P0 | Survey photos (`docs/05 §8`); lazy-loaded, optional |
| A3 | **Visible confidence + "I'm lost" recovery** | PRD | P0 | QR checkpoints, manual origin |
| A4 | **Rain-aware routing** — prefer covered paths in monsoon; "Covered route" option | PRD (covered route) / New (rain mode) | P1 | Needs surveyed `covered` edge attribute; show only where data exists. Mangaluru's heavy monsoon makes this genuinely useful |
| A5 | **Step-free / accessible routing** with honest labels | PRD | P1 | Verified `step_free` data only |
| A6 | **Haptic cues** for left/right/arrival | New | P1 | Android Vibration API; no-op elsewhere |
| A7 | **Nearest-X by voice/tap** ("nearest washroom / water / food / printing") | PRD | P0 | Graph distance, current confirmed origin |
| A8 | **Reverse route + "take me back"** | New | P0 | Generator handles reverse; flags unreversible steps |
| A9 | **Route sharing as a link/QR** ("meet me at …") | PRD | P1 | Stable URL scheme (`docs/02 §6`) |
| A10 | **Stride calibration** (10-step test) | New | P1 | Local-only |
| A11 | **Evacuation/assembly info** — nearest exits and assembly points, shown only if officially provided | New | P2 Gate | Safety data from the college; never inferred |

## B. Discovery and information

| # | Feature | Source | P | Notes |
|---|---|---|---|---|
| B1 | **Universal search upgrade**: multilingual aliases, transliteration, typo tolerance, "search misses" log | PRD | P0 | Search-miss log is aggregated, anonymous, local-first; used to add aliases |
| B2 | **Shop & food pages** (menus, hours, official contact, "price not verified" state) | PRD | P0 | Owner/shop supplies data |
| B3 | **Department & staff directory** (approved info only) | PRD | P1 | Official sources only |
| B4 | **Tours** — first-day, academic blocks, food & shops; optional **voice-narrated** tours in six languages | PRD / New | P1 | Narration scripts native-reviewed |
| B5 | **Campus Quest (freshers' orientation)** — scan QR checkpoints on a guided hunt, local progress, no accounts | New | P2 | Reuses QR checkpoints; fun onboarding |
| B6 | **Events & venue discovery** | PRD | P2 Gate | Needs a trustworthy event source |
| B7 | **Visitor / parent mode** — "I'm visiting" onboarding: gate → reception/administration → parking, in the visitor's language, minimal UI | New | P1 | Uses same routes |
| B8 | **Transport info** — bus bays/pick-up points, timings *as officially published* | New | P2 Gate | Official data only; no live tracking unless an official feed exists |
| B9 | **Essentials shortcut** — ATM, dispensary/first aid, library, printing, canteen, stationery, washrooms, prayer/quiet spaces if present | New | P1 | One-tap grid; verified entries only |
| B10 | **Accessibility facts per place** (ramps, lifts, entrances) | PRD | P1 | Verified data only |

## C. Personalisation (local-only, no accounts)

| # | Feature | Source | P | Notes |
|---|---|---|---|---|
| C1 | Saved places + recents + "My Campus" shortcuts | PRD | P0 | Keep existing storage keys; migrate to `atlas.v2.*` |
| C2 | **My timetable (local)** — user enters their own class slots with rooms; "Next class" button starts navigation | New | P2 | Data stays on device; no institutional feed needed |
| C3 | **Favourite language & voice settings** (rate, language fallback, captions) | New | P0 | Settings in Saved tab |
| C4 | **Onboarding** — 3 screens max: language, location/mic explanation (skippable), "try a voice command" | New | P0 | Language first, shown in each script |

## D. Quality, maintenance, trust

| # | Feature | Source | P | Notes |
|---|---|---|---|---|
| D1 | **Report an issue** (place/route/phrase) including "wrong voice instruction" with step ID | PRD / New | P1 | Local queue + export if no backend; moderation if backend exists |
| D2 | **Verification badges everywhere** | PRD | P0 | Verified / Needs review / Unverified / Unavailable |
| D3 | **Admin intake tools**: layout validator CLI, QR sheet generator (print-ready PDF), intake report viewer | New | P0 | CLI first; web admin later |
| D4 | **Data freshness banner** ("Hours last verified 12 Oct") | PRD | P1 | Uses verification metadata |
| D5 | **Offline packs** (map/data, floor plans, 3D, audio per language) | PRD | P1 | Size shown; evictable |
| D6 | **Privacy-preserving analytics**: aggregated counters only (search misses, route failures, language mix); no IDs, no location trails | PRD | P2 | Off by default or consent-based |

## E. Visual and experience

| # | Feature | Source | P | Notes |
|---|---|---|---|---|
| E1 | **Campus 3D view** with time-of-day and monsoon mode | New | P0/P1 | `docs/03 Part B` |
| E2 | **Animated arrival** at destination (subtle), reduced-motion safe | New | P2 | |
| E3 | **Guided fly-through** intro for new users (skippable, ≤ 15 s) | New | P2 | Uses the 3D scene |
| E4 | **Dark map style and high-contrast mode** | PRD | P0 | |
| E5 | **Install prompt and home-screen shortcuts** (Search, Walk, Saved) | New | P1 | PWA manifest `shortcuts` |

## F. Explicitly not doing (and why)

| Idea | Reason |
|---|---|
| Live indoor GPS dot | Not reliable; violates "no false precision" |
| Open-ended AI chatbot | Out of scope; voice uses a deterministic command system |
| Crowd/occupancy levels | No reliable data source |
| Student accounts, social/messaging | Out of scope; privacy |
| Food ordering/payments | Out of scope |
| AR wayfinding | Needs reliable positioning first |
| Always-on wake word / background voice | Not dependable in a browser PWA |
| Machine-translated Tulu/Konkani directions | Safety: wrong words for left/right/stairs |

## G. Suggested sequencing of extras
WO-13 bundles: A7, A8, B1 (search-miss), B7, B9, C3, C4, D3, E4, E5 (P0/P1 items without owner-data gates). Later passes: A4, A5, B3, B4, C2, D1, D5, B5; gated items wait for data.
