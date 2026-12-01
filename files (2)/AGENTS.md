# AGENTS.md — SJEC ATLAS V2 (read this first)

> Place this file at the **repository root** as `AGENTS.md` and copy the `docs/`, `templates/` and `fixtures/` folders into the repo (suggested: `docs/atlas-v2/`).
> If your tool does not auto-load `AGENTS.md`, paste this file as the first message of the session.

## 1. What you are working on

**SJEC ATLAS** is an existing, partly built campus navigation, directory and discovery web app (PWA) for **St Joseph Engineering College (SJEC), Vamanjoor, Mangaluru**.
Live build: https://udbhavnc7.github.io/SJEC-ATLAS/ (GitHub Pages — static hosting, served under the `/SJEC-ATLAS/` sub-path).

Earlier product intent is in two PRDs (v1.0 trust-and-foundation PRD; 28 Nov 2026 UI-first four-pillar PRD). This pack **extends and, where stated, supersedes** them.

## 2. Your mission (four outcomes)

1. **Replica look.** The 3D/visual campus must be a faithful, good-looking replica of the real SJEC campus: building shapes, facades, colours, roads, paths, trees, landscaping, props, lighting. (`docs/03`)
2. **Clean UI.** The current UI is cluttered. Rebuild the presentation layer into a calm, map-first, uncluttered interface with strict visible-element budgets. (`docs/03`)
3. **Voice-first walk-and-talk companion.** Exact, spoken, step-by-step directions ("Walk 25 metres straight ahead… turn left and take the stairs to the next floor…") that the user can also request by speaking, in **six languages: English, Hindi, Kannada, Malayalam, Tulu, Konkani**. (`docs/04`)
4. **Completeness.** Fill the feature gaps and finish the data pipeline so building layout data supplied later by the owner turns into correct routes and instructions. (`docs/01`, `docs/05`, `docs/06`)

## 3. Non-negotiables

1. **Do not rewrite. Do not break the skeleton.** Audit first (WO-00). Protected modules, IDs, URLs and data shapes are defined in `docs/02_PRESERVATION_CONTRACT.md`. Anything on that list changes only additively, behind an adapter, with migrations and tests.
2. **No fabricated data. Ever.** Unknown value → `null`, and the UI says "not provided / not verified". This applies to distances, room numbers, hours, prices, contacts, tree species, facade materials and translations alike.
3. **Wrong directions are worse than no directions.** If a route lacks verified layout data, say so plainly; never invent steps. Golden-route tests gate every release.
4. **Never ship machine-guessed Tulu or Konkani navigation text.** Those languages come only from native-speaker-authored or native-reviewed content (`docs/04 §8`). Use the documented fallback chain until then.
5. **Static hosting rules.** No secrets in client code. Every URL/asset must work under the `/SJEC-ATLAS/` base path. Deep links and QR URLs must stay stable (`docs/02 §6`).
6. **Strangler pattern for UI.** Build new UI in parallel behind a feature flag, reach parity against a checklist, then delete the old UI. No big-bang swaps.
7. **Performance is a feature.** Targets are mid-range Android phones on mobile data. 3D and voice are lazy-loaded optional layers; the 2D map and search must keep working if they fail.
8. **Privacy.** Location, camera and microphone are opt-in, explained, and never stored as history. Audio is not recorded or uploaded by default.
9. **Accessibility.** Everything voice can do must be doable by touch, and everything spoken must also be shown as text.
10. **Source data for the replica comes from the owner** (photos, measurements, plans, layout YAML). Do not scrape or reuse proprietary map/3D imagery (Google, Apple, etc.) as textures or geometry.

## 4. Read order

| # | File | Purpose |
|---|---|---|
| 1 | `docs/01_MASTER_PRD_V2.md` | Goals, scope, requirements, release gates |
| 2 | `docs/02_PRESERVATION_CONTRACT.md` | What must not break; how to change safely |
| 3 | `docs/03_UI_AND_VISUAL_REPLICA_SPEC.md` | Declutter rules, design system, 3D replica pipeline |
| 4 | `docs/04_VOICE_WALK_COMPANION_SPEC.md` | Voice I/O, six languages, instruction engine |
| 5 | `docs/05_LAYOUT_DATA_SPEC.md` | How building layout data is supplied, validated and converted |
| 6 | `docs/06_FEATURE_CATALOG.md` | Extra features, prioritised |
| 7 | `docs/07_QA_AND_ACCEPTANCE.md` | Tests, field checks, release gates |
| 8 | `docs/08_WORK_ORDERS.md` | Ordered work orders (WO-00…WO-14) with paste-ready prompts |
| — | `templates/*`, `fixtures/*` | Intake templates for the owner; a clearly **fictional** test fixture |

## 5. How to work

- Execute **one work order at a time** (`docs/08`). Finish, test, tag, report, stop.
- Before changing behaviour, capture a **golden snapshot** of current behaviour (routes, search results, deep links). After the change, snapshots must match or differences must be explained in the report.
- Commit small. Tag each completed work order (`wo-03-done`). Keep `main` deployable.
- Prefer existing libraries and patterns found in the repo. Adding a dependency needs a one-paragraph justification in `docs/decisions/ADR-xxx.md` (size, licence, alternatives).
- Record unknowns and owner-dependent items in `docs/QUESTIONS.md` (batched, numbered, each with the default you will assume). Ask the owner only for blockers.
- Do not touch `data/` content that was verified by the owner except through migrations described in `docs/02`.

## 6. Data you do not have yet

The owner will supply later: building layout data (`templates/building_layout.template.yaml` or narrative walkthroughs), reference photos for the visual replica (`templates/visual_capture_checklist.md`), and native-speaker content for Tulu and Konkani.
Until then: build engines, validators and UI against `fixtures/FICTIONAL_admin_to_sanjosh.layout.yaml` (flagged `fictional: true`, excluded from production builds by a CI check).

## 7. Report format (end of every work order)

```
WO-xx — <title>
Status: done | partial | blocked
Changed: <files/modules, grouped>
Protected modules touched: none | <list + why + migration>
Tests: <added/updated; pass/fail counts; golden diffs>
Perf: <bundle size delta; Lighthouse/mobile numbers if relevant>
Screenshots: <paths>
Open questions (also in docs/QUESTIONS.md): <numbered>
Next recommended WO: <id>
```

## 8. Stop conditions

Stop and report (do not push through) if: a protected module would need a breaking change; golden routes change unexpectedly; tests cannot be made to pass without weakening them; a feature would require fabricating data; licence or privacy concerns appear.
