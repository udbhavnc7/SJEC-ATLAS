# WO-02 Implementation Plan — Design System Foundation

**Status:** Complete; GitHub Pages quality and deployment jobs passed
**Guardrail:** Keep the UI V2 work parallel and gated by `ui_v2`; do not migrate legacy screens or change campus/map geometry.

## Scope

- Add scoped CSS variables and Tailwind aliases for spacing, radii, type, elevation, z-index, semantic colors and light/dark surfaces.
- Add a standalone `/dev/components` page, available in development or when `?flags=ui_v2` is enabled. It is a review surface, not a replacement for existing routes.
- Build accessible primitives and reusable cards, search, verification, navigation preview, feedback, loading and language picker components.
- Self-host variable Latin, Devanagari, Kannada and Malayalam WOFF2 subsets. Tulu and Konkani preview Kannada-script shaping only; the page does not invent native-reviewed language copy.
- Keep one font preload link and point it at the active language's subset.
- Add axe scans in both themes, six-language long-string viewport checks, component tests, and the third-party font license notice.

## Files

Expected additions are under `src/ui-v2/`, plus `public/licenses/Noto-Sans-OFL.txt`, `docs/decisions/ADR-wo02-typography.md` and automated tests. `src/App.tsx` gains only the gated component-lab route; `tailwind.config.ts` gains additive token aliases. Existing page components, map code, data, route behavior and theme persistence are outside this work order.

## Verification

- Render every showcased component in light and dark themes and scan both with axe.
- Iterate English, Hindi, Kannada, Tulu, Konkani and Malayalam specimens at mobile and desktop viewports; assert no horizontal text/page overflow and exactly one active-language preload.
- Run lint, typecheck, all unit tests, goldens, data validator, production-data scan, production build, bundle budget and Playwright built-app checks.
- Record image/UI and bundle results after implementation, then commit, push and tag `wo-02-done` only after GitHub Pages CI succeeds.

## Local verification

- `npm run lint` — passed with the same four pre-existing exhaustive-dependency warnings in the protected MapLibre and Three.js components; no map files were modified.
- `npm run typecheck` and `npm run build` — passed with `VITE_BASE_PATH=/SJEC-ATLAS/`.
- `npm test -- --reporter=dot` — 32 files and 216 tests passed.
- `npm run golden:check` — passed unchanged (32 routes, 143 search queries); `npm run validate:data` passed.
- `npm run check:production-data` — passed for source and production build.
- `npm run check:bundle-budget` — passed: entry JS 70,433/90,000 gzip bytes; Search 7,482/30,000; MapLibre 217,826/260,000; Three.js 192,662/230,000; all JS 613,849/700,000 gzip and 2,268,614/2,700,000 raw; CSS 21,094/35,000 gzip.
- Playwright passed 16 built-app checks at 390×844 and 1440×900, including 6-language horizontal/vertical clipping checks, one active font preload, and axe WCAG scans in both themes. Light/dark component-lab screenshots are generated locally under `test-results/` and configured for CI artifact upload.
- The 4 self-hosted WOFF2 subsets total 337,276 bytes. The component lab is lazy-loaded (5.08 KB gzip); the existing screens and map are unchanged.

The `ui_v2` flag remains off by default. GitHub Actions run [46399537540](https://github.com/udbhavnc7/SJEC-ATLAS/actions/runs/46399537540) passed quality checks and deployed the Pages artifact. The `wo-02-done` tag records this completed milestone.
