# WO-03 Implementation Plan — App Shell and State Machine

**Status:** Local acceptance complete; awaiting Pages CI and deployment.
**Guardrail:** Build the v2 shell alongside the legacy app. `ui_v2` stays off by default; legacy paths and their URLs remain intact.

## Scope

- Add an explicit typed app-mode reducer and a read-only adapter from the current route/query URL state.
- Mount a feature-flagged v2 shell with four navigation items (Explore, Directory, Walk, Saved), a persistent search field with voice affordance disabled until voice is implemented, and a truthful Walk placeholder.
- Reuse the existing Explore screen/map without changing map geometry or canonical records. Hide its redundant search launch controls only inside the v2 shell.
- Upgrade the shared v2 bottom sheet to three keyboard-accessible snap states; reuse the existing scoped z-index tokens.
- Add Playwright element-budget checks for the v2 shell and regression checks for deep links/legacy mode.

## Planned files

- Add `src/ui-v2/appMode.ts`, reducer tests, `AppShellV2.tsx`, and `ShellContext.tsx`.
- Update `src/App.tsx` to select the v2 shell only when the existing `ui_v2` flag is on, and add a guarded `/walk` entry. The existing shell remains the default.
- Update `src/ui-v2/components.tsx`, `tokens.css`, and `ComponentLab.tsx` for the accessible 3-snap sheet.
- Update `src/pages/Explore.tsx` to suppress its duplicate search launch buttons while under the v2 shell.
- Extend `e2e/built-app.spec.ts`; record this plan, progress, audit evidence, and any unresolved owner decisions in `docs/`.

## Verification

- Capture/check the existing golden routes, search, deep links, and persistence baselines before implementation.
- Run typecheck, lint, unit tests, golden/data checks, production build and bundle budgets.
- Run built-app Playwright at 390×844 and 1440×900. Check nav count, disabled voice control, sheet snap interaction, mode element budgets, feature-flag fallback, and unchanged deep links.
- Push and create `wo-03-done` only after the Pages workflow passes.

## Implementation Notes

- The v2 shell is selected only when `ui_v2` is enabled; the default and flag-off paths continue using the existing `AppShell`.
- Existing route parsing is read-only. Route IDs, query parameters, canonical records, map geometry, and the current 3D scene remain unchanged.
- The Walk view is an honest placeholder while voice guidance is not implemented; its three-snap sheet is keyboard and pointer operable.
- Local acceptance passed: typecheck, lint (four pre-existing map hook warnings), 221 unit tests, golden checks (32 route cases and 143 search queries), data checks, production build, bundle budgets, and all 18 Playwright cases across desktop/mobile.
- The full map and shell were visually reviewed at desktop and mobile sizes. Automated screenshot capture stays on existing non-WebGL screens because headless Chromium stalls when reading back the active WebGL canvas.
