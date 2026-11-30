# WO-01 Implementation Plan — Safety Net, CI and Feature Flags

**Status:** Complete; Pages quality and deployment passed (run `46362579774`)
**Guardrail:** Preserve existing IDs, URLs, data, route behavior, map layout and the current 3D scene.

## Files to add or change

- `src/config/flags.ts` and `src/vite-env.d.ts`: typed flags, default-off behavior, Vite environment defaults, query overrides, and the namespaced `atlas.v2.flags` QA override.
- `src/components/common/AppErrorBoundary.tsx`, `src/App.tsx`, and component tests: safe app-level error fallback without altering route ownership.
- `scripts/capture-wo00-baseline.ts`, golden runner tests, and `tests/golden/**`: turn the WO-00 route/search/deep-link/persistence snapshots into a fail-on-drift CI gate.
- `scripts/check-production-data.ts` plus unit tests: reject `fictional: true` in production data and built output, while excluding tests and owner-provided reference material.
- `scripts/check-bundle-budget.ts`, `scripts/bundle-budget.json`, and tests: enforce measured limits for app entry, Search, MapLibre, Three.js, total JS and CSS.
- `playwright.config.ts`, `e2e/**`, package scripts/dependencies: built app smoke tests at the Pages base path and deterministic desktop/mobile screenshot artifacts.
- `.github/workflows/deploy-pages.yml`: run lint, typecheck, unit, goldens, validators, production marker scan, build, budget check and Playwright before deployment; run CI on pull requests without deploying them.
- `.gitignore`, `docs/ROLLBACK.md`, and `docs/decisions/ADR-wo01-tooling.md`: ignore generated test output, document rollback and justify development-only tooling.

## Verification

1. Verify flag precedence/defaults and storage key prefix in unit tests.
2. Verify the error boundary renders a safe recovery screen after a child throws.
3. Verify golden check passes, then prove a temporary changed snapshot fails; restore the tracked snapshot afterward.
4. Verify the fictional marker detector rejects a positive marker but accepts false/absent markers; scan both source data and production build.
5. Build with `VITE_BASE_PATH=/SJEC-ATLAS/`; run bundle budgets and Playwright against `vite preview`.
6. Run lint, typecheck, all unit tests, data validation, golden checks, build, budgets and E2E locally; confirm GitHub Actions succeeds before tagging `wo-01-done`.

No canonical campus records, public data shapes, graph edges, route instructions, URL contracts, persistence keys outside the new `atlas.v2.flags` key, 2D map geometry or 3D building layout are planned for modification.

## Local verification

- Lint passed with four exhaustive-dependency warnings in the existing `Campus3DCanvas.tsx` and `CampusMap.tsx` files; these protected map files were not edited.
- TypeScript passed; Vitest passed (30 files, 210 tests); WO-00 goldens passed (32 routes, 143 searches); data validation passed.
- Production build passed at `/SJEC-ATLAS/`. The production-data scan and all bundle budgets passed.
- Playwright passed all 8 desktop/mobile checks, including query flag resolution and the Room 3502 deep link. Search, Directory and Settings screenshots were written to ignored `test-results/` and are configured as a CI artifact.
- `npm audit --omit=dev` reports advisories requiring major upgrades to protected MapLibre, Router and Zod dependencies. Tracked as Q-WO01-SEC-1; no force upgrade was made.

GitHub Actions run `46362579774` passed its quality job, uploaded the Playwright artifacts and deployed the Pages artifact.
