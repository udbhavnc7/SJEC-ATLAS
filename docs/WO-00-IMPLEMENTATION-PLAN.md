# WO-00 Implementation Plan — Recon, Audit and Baseline

**Status:** Complete with documented visual-capture limitations. No application behavior changes made.

## Assumptions

- The V2 handoff pack in `files (2)` is the intended next project direction. Its work-order sequence names WO-00 as the prerequisite to further feature work.
- This repository is the source of truth for existing behavior. The untracked `files (2)` directory is user-provided reference material and will remain untouched and unstaged.
- The audit records current facts and gaps. Unknown campus facts remain unknown; fictional fixture values are excluded from production data and are labeled as fictional in audit material.

## Current repo evidence

- React 18, TypeScript, Vite, React Router, MapLibre GL JS and Three.js; Vite supports a configurable base path and the repository currently targets `/SJEC-ATLAS/` for Pages deployments.
- Existing product modules include canonical campus records in `src/data/`, route/search/positioning/voice engines in `src/engines/`, MapLibre and 3D components in `src/components/map/`, a service worker in `public/sw.js`, and an optional Supabase data repository.
- At the start of WO-00, Vitest tests lived under `src/**/__tests__/`; 26 test files were present. The golden and audit artifacts added by this order did not yet exist.
- The existing progress log marks the outdoor map and 3D map work complete, and lists Phase 4–6 UI integration as remaining. WO-00 will inventory current state before selecting a later order.

## Resolved scope decision

The repository-root `AGENTS.md` lists a full 3D digital twin as out of scope, while the V2 handoff pack includes an optional 3D campus view. The app already has a 3D scene. The user resolved the choice: preserve the existing 3D scene and improve its presentation; do not change building layouts/positions; retain 2D as fallback. The decision is recorded in `docs/QUESTIONS.md` and `docs/PROTECTED.md`.

## Files planned

- Create `docs/AUDIT.md`: architecture and deploy map; canonical data inventory; graph connectivity; duplicate-source and dead-code observations; current build asset sizes; known gaps; visual-baseline inventory.
- Create `docs/PROTECTED.md`: map the preservation-contract categories to the actual types, data modules, routing/search/QR/URL/persistence/PWA/map APIs and their current public shapes.
- Create `docs/QUESTIONS.md`: record the 3D scope conflict and any owner-dependent data or decisions discovered during the audit, with a safe default for each.
- Create `tests/golden/routes/baseline.json`, `tests/golden/search/baseline.json`, `tests/golden/deep-links/baseline.json`, and `tests/golden/persistence-keys/baseline.json`: snapshots of existing behavior only; do not alter source data or route behavior to make them pass.
- Add `scripts/capture-wo00-baseline.ts` so route/search/deep-link/storage snapshots can be regenerated from current canonical modules and pure engines.
- Record the Explore visual review at 390×844 and 1440×900 under `docs/fidelity/baseline/`, annotating visible overlaps/redundant controls without changing the UI. The available CUA browser surface returned screenshots for visual inspection but did not expose a supported way to save image bytes; binary screenshot artifacts are therefore an explicit limitation, not claimed deliverables.

No production code or user-provided handoff files are planned for modification in WO-00.

## Verification plan

1. Derive record totals and referential integrity from the canonical data validator; report reachable/unreachable route-graph components without changing graph data.
2. Capture route, search, URL/deep-link and persistence-key baselines using current code and stable canonical IDs.
3. Record current `dist/assets` sizes as a historical bundle baseline; do not rebuild solely to replace the committed deployment output.
4. Run the existing typecheck, data validation, test suite and production build as the WO-00 release gate; confirm the audit-only work leaves runtime behavior unchanged.
5. Report limitations where mobile/desktop visual captures or Lighthouse measurements cannot be obtained in the available environment rather than estimating them.

## Acceptance

The audit, protected-module map, resolved decision/questions list and four baseline snapshots exist; visual observations are recorded and runtime behavior is unchanged. Data validation, typecheck, tests, golden JSON parsing and the `/SJEC-ATLAS/` production build passed. The requested binary viewport screenshot files, formal Lighthouse score and axe/screen-reader audit could not be produced with the available environment; these limitations are recorded explicitly. The next dependency-map order is WO-01; work orders are kept to one per session per the handoff instructions.
