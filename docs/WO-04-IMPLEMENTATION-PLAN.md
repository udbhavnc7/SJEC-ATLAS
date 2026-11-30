# WO-04 Implementation Plan — Screen Migration and Declutter

**Status:** Complete (2026-11-30; Lighthouse comparison remains unmeasured).
**Guardrail:** Preserve canonical data, route/search engines, URLs, campus geometry, and the current 3D scene. Keep the legacy shell reachable for one release through `flags=-ui_v2`.

## Baseline

- WO-03 added the `ui_v2` shell and mode adapter, but route pages still render the original screen implementations.
- The existing pages already contain the canonical search, place/menu, department/staff, saved/recent, building/floor, and route interactions. The migration will keep those data flows and improve their presentation under the shell context.
- Existing committed goldens cover routes, search, deep links, and persistence keys. They are the before/after regression baseline.
- The two owner-supplied fire-escape plans are not normal navigation routes. No floor geometry is changed as part of WO-04.

## Deliverables

1. Add `docs/PARITY.md` with per-screen behavior and viewport review checklist.
2. Apply the v2 visual system consistently to route content; reduce duplicate controls and retain feature parity.
3. Keep the map as the primary Explore surface, retain 2D/3D switching, selection, category filtering, route preview, and active guidance.
4. Add language-first first-run onboarding with an honest preferred-guidance-language choice and clear availability/fallback status.
5. Add a visible offline state and explicit loading/error fallback where route data is loaded.
6. Enable v2 by default after QA; preserve `flags=-ui_v2` to access the legacy shell.
7. Record verification and remaining data-dependent limits in `docs/PROGRESS_LOG.md`.

## Screen parity checklist

| Screen | Existing behavior to preserve | V2 migration |
| --- | --- | --- |
| Explore | 2D/3D map, categories, search, selection, saved, routes | Map-first shell layout; compact controls |
| Search | Fuzzy/alias/need search, filters, recent queries, canonical result links | V2 styling and query-state preservation |
| Place and Shop/Menu | canonical place, verification, menu, approved contact actions, directions, save | V2 details surface; retain honest null/verification states |
| Department/Staff | office/building link, staff search, HOD, approved official contacts | V2 details surface; preserve privacy behavior |
| Directory | all groups, counts, text filter, map links, save actions | V2 filter remains functional with shell search |
| Saved | saved/recent, directions, removal/clear, empty state | V2 collection surface |
| Building/Floor | floor switching, SVG room selection, room details, directions | V2 details surface; no layout/data edits |
| Route preview | origin/destination, preferences, instructions, map overlay | Map remains in context; route card uses v2 presentation |
| Active navigation | next/previous, confidence, floor confirmation, recovery/stop | Full attention mode remains uncluttered and accessible |
| Walk/Settings | truthful unavailable guidance state, theme/routing/accessibility preferences | reachable without dead controls |

## Files expected to change

- `src/App.tsx`, `src/ui-v2/AppShellV2.tsx`, `src/ui-v2/tokens.css`
- Existing route pages/components only where needed for shell-context parity and theme styling
- `src/ui-v2/` onboarding/screen adapter components and focused tests
- `e2e/built-app.spec.ts`
- `docs/PARITY.md`, this plan, and `docs/PROGRESS_LOG.md`

## Verification

- `npm run typecheck` — passed.
- `npm run lint` — passed with four existing exhaustive-dependency warnings in `Campus3DCanvas.tsx` and `CampusMap.tsx`.
- `npm test -- --reporter=dot` — 33 files, 222 tests passed.
- `npm run golden:check` — passed, 32 route cases and 143 search queries unchanged; the onboarding key is additive.
- `npm run validate:data` and `npm run check:production-data` — passed. Production verification coverage is still 0% for buildings, floors, rooms, places, departments, staff, route nodes, and route edges; no records were promoted.
- `VITE_BASE_PATH=/SJEC-ATLAS/ npm run build` — passed. Existing raw chunk warning remains for MapLibre and Three.js.
- `npm run check:bundle-budget` — passed: entry JS 70,652/90,000 gzip bytes; Search 7,479/30,000; MapLibre 217,824/260,000; Three.js 192,662/230,000; all JS 619,560/700,000 gzip and 2,283,480/2,700,000 raw; CSS 22,491/35,000 gzip.
- `npm run test:e2e -- --reporter=dot --workers=1` — 28/28 desktop/mobile checks passed after correcting the floor-tab assertion to match its actual `tab` role.
- E2E generates desktop 1440×900 and mobile 390×844 screenshots for Search, Directory, Settings, component lab (light/dark), and onboarding. Manual visual review covered representative Search/mobile, Directory/desktop, Settings/mobile, dark component lab/mobile, and onboarding/mobile; see `docs/PARITY.md` for exact limits.
- Lighthouse was not available, so the work-order Lighthouse-versus-baseline comparison is not claimed. See `docs/QUESTIONS.md`.
- The original legacy page content remains mounted under the V2 shell; styling, onboarding, offline state, and shell adapters are additive. The `flags=-ui_v2` override remains available. Map geometry, canonical data, routing engines, and the existing 3D scene are unchanged.
