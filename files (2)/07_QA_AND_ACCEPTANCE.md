# 07 — QA and Acceptance

Quality means: the right directions, a calm UI, a believable campus, and nothing that used to work stops working. Targets marked *(provisional)* are re-baselined after WO-00 and WO-14 measurements.

## 1. Test pyramid

| Layer | What | Tooling (adapt to repo) |
|---|---|---|
| Unit | pure logic: turn classification, rounding, merging, lexicon scoring, normaliser, localiser, validators | Vitest/Jest |
| Golden | routes, search results, instruction text per language | snapshot files in `tests/golden/**` |
| Property | reverse routes, merge invariants, "no number when `unknown`" | fast-check |
| Component | UI components in all states, themes, 6 languages (long-string stress) | Testing Library + Storybook (optional) |
| E2E | key flows on mobile viewport, base-path smoke test | Playwright |
| Visual | screenshots per screen/theme/viewport | Playwright snapshots |
| Perf | bundle budgets, Lighthouse mobile, 3D fps/memory on reference devices | Lighthouse CI, manual device runs |
| Field | real people on real routes, with voice | `docs/07 §6` |

## 2. Release-blocking suites

1. **Protected-skeleton regression:** golden routes (≥ 30), golden search (≥ 80), deep links, QR payload resolution, persistence-key migration, service-worker update flow, base-path smoke test (`/SJEC-ATLAS/` and a deep link from the *built* output).
2. **Data validators:** PRD v1 §8.3 rules + layout rules (`docs/05 §6`). `fictional: true` must not appear in production data.
3. **Instruction goldens:** for each verified route × each language with a catalogue: exact string snapshots; reverse-route snapshots; maneuver JSON snapshots.
4. **No-fabrication tests:** nulls stay null; `unknown` distance → no digits in output; missing translation → fallback chain applied and flagged; contact buttons absent without approval.
5. **Accessibility:** axe checks on all screens; keyboard path through search → place → route; screen-reader labels; 200% zoom; reduced motion.
6. **Bundle budgets:** shell, search, voice, 3D chunks within budgets (`docs/03`).

## 3. Acceptance criteria by area

### UI (R1)
- All legacy features reachable in v2 (parity checklist 100% or approved drops).
- Element budgets per mode satisfied (a Playwright test counts visible interactive elements per mode and fails if exceeded).
- Map visible ≥ 40% height in all phone modes; ≥ 55% in active navigation.
- No overlapping sheets; no duplicated controls; no clipped text in any of the six languages.
- Lighthouse mobile performance ≥ baseline; no CLS from sheets.

### Voice and walk (R2)
- "I'm at the Admin Block main entrance, take me to Sanjosh Hall" (and the hi/kn/ml equivalents) → correct origin/destination resolved, read back, route spoken in the same language.
- All commands (§3.5 of `docs/04`) work by voice and touch.
- Unknown/low-confidence names produce a disambiguation, never a wrong silent route.
- With voice unavailable (no permission, unsupported browser, offline), the user still completes the task via chips/search; banner explains why.
- Language switch mid-route works; fallback chain visible when a language is Beta/incomplete.
- Walk session resumes after app refresh.

### Layouts (R2)
- Validator catches every rule in `docs/05 §6` (each has a failing fixture test).
- Narrative → YAML conversion produces a round-trip match with the owner's text, with every unknown listed in `docs/QUESTIONS.md`.
- Draft routes show the "Draft route" notice; verified routes do not.

### Replica (R3)
- Photo-match scores met (`docs/03 Part B §10`).
- 3D toggle never blocks 2D; failure → graceful fallback.
- Selection/route/marker parity between 2D and 3D.
- ≥ 30 fps *(provisional)* on the reference mid-range Android at "medium"; automatic tier drop works; memory ≤ 400 MB *(provisional)*.

### Extras and hardening (R4)
- Offline: after one online visit, search, place details, cached routes, instruction generation and Beta/Stable audio packs work in airplane mode; unsupported features fail with clear messages.
- PWA update flow does not strand users on stale caches.
- Privacy review: no audio/location history persisted; permissions explained; no secrets in the bundle.

## 4. Voice test design

**NLU corpus** (`tests/voice/utterances/<lang>.json`): ≥ 40 per language, with tags: `navigate_compound`, `origin_only`, `destination_only`, `nearest`, `commands`, `confirm`, `code_mixed`, `disambiguation`, `noisy_asr` (realistic ASR errors).
Metrics: intent accuracy, slot F1, top-1 place accuracy, confirmation-rate. *Provisional targets:* en/hi/kn/ml intent ≥ 90%, place top-1 ≥ 85% on clean text; Tulu/Konkani command intent ≥ 85% in supervised tests before the Beta label is removed.

**Speech-in-the-loop tests** (manual, scripted): each language × (quiet room, corridor with background noise, outdoors near the road) × (phone mic, earphone mic). Record: recognised text, intent correctness, time to confirm.

**TTS review:** native speaker listens to every message in each language for: correct left/right/up/down, natural phrasing, number pronunciation, place names, pace. Findings recorded in `docs/fidelity/voice-review-<lang>.md`.

## 5. Device and browser matrix

| Device class | Browsers | Notes |
|---|---|---|
| Low-end Android (≈ 3 GB RAM) | Chrome | 3D low tier; voice via Chrome |
| Mid-range Android (reference) | Chrome, Samsung Internet | 3D medium; primary perf target |
| Recent iPhone | Safari | Voice support partial; no Vibration API; check PWA install and audio |
| Desktop | Chrome, Edge, Safari, Firefox | Firefox: no browser speech recognition → touch fallback verified |
| Tablet | Chrome/Safari | Layout check |

Network profiles: offline, slow 3G, 4G. Themes: light/dark. Text zoom: 100%/200%.

## 6. Field test script (on campus)

1. Choose 6 routes: 2 outdoor, 2 outdoor→indoor, 2 multi-floor (one with two stair segments like the Admin Block → Sanjosh Hall example).
2. Recruit 8 participants: 2 who know the campus, 4 who don't, 1 low-vision, 1 hard-of-hearing; cover all six languages across participants.
3. Each participant completes 3 routes: (a) touch only, (b) voice-first with earphones, (c) voice-first with a deliberate wrong start (to test recovery).
4. Observers record: hesitation points, wrong turns, confusion words, time to destination, perceived safety, UI clutter comments.
5. Fix data/phrases first, UI second. Re-run affected goldens. Repeat until no hesitation at any decision point on P0 routes.
6. Record results in `docs/fidelity/field-test-<date>.md`.

## 7. Defect severity
- **S0:** wrong or unsafe direction (left/right/up/down/stairs), crash on load, data loss → block release.
- **S1:** broken core flow without workaround, severe layout break, broken deep link/QR → block release.
- **S2:** degraded experience with workaround → fix before next release.
- **S3:** polish.

## 8. Definition of done (feature level)
Works on mobile + desktop; uses design tokens; reads canonical data; loading/empty/error/offline states; six-language strings present or flagged with fallback; accessibility checks pass; tests added (unit + golden where applicable); no fabricated data; docs/ADR updated; perf budget respected; owner-facing notes added to the work-order report.
