# Owner decisions and unresolved facts

## Resolved

| Topic | Decision | Basis |
| --- | --- | --- |
| Existing 3D scene | Keep the current 3D view and improve its visual quality. Do not replace it with another scene or change any building layout/position. Keep the 2D map available as fallback. | User: “whatever 3d view is there now, let it be there, but just improvise it. Yes proceed”; earlier request also says not to change building layout. |
| WO-00 audit-only boundary | Do not change runtime map geometry, route data or screen behavior while recording the baseline. | WO-00 is the recon/audit prerequisite, not a geometry implementation order. |

## Still open — requires survey/official source

| Unknown | Why it matters | Safe current behavior |
| --- | --- | --- |
| Physical verification for active buildings, floors, rooms, places and route edges | Current validator reports zero verified records in these spatial categories. Placeholder routes may be connected but still be geometrically wrong or inaccessible. | Preserve review labels and route warnings. Do not describe graph paths as physically verified. |
| Actual room and hall wayfinding details beyond currently keyed examples | Detailed directions need the right entrance, floor transition and corridor. Existing explicit guidance covers Sanjosh Hall, Kalam Auditorium and Fr Fred Memorial Hall. | Keep those named route steps. For other rooms, use only authored graph nodes/edges and mark unverified segments. |
| Sports & Recreation Directory category | Live directory displayed zero entries while map/search data includes sports facilities; category and directory mapping need to be reconciled. | Do not add fake facilities. Derive directory entries from canonical place data after a later implementation change. |
| Persisted/build artifact capture for mobile and desktop | The browser tool allowed visual inspection at 390×844 and 1440×900, but offered no supported local image-save path. | Keep the written viewport inventory. Do not claim PNG/JPG baselines exist. A later environment with a supported artifact-export mechanism can store them. |
| Lighthouse performance scores | Lighthouse was not available in this environment. | Leave numeric performance scores unknown; use bundle sizes as the recorded baseline. |
| Official SJEC brand palette values | The supplied entrance photograph contains the campus signage but no authoritative colour values or logo asset. | Use the sampled warm red as a provisional accent; revise only if the owner supplies official brand values. |
| Native review for complete language coverage | Hindi, Kannada, and Malayalam catalogs are partial drafts; Tulu and Konkani are still English-only. No native-reviewed per-place names, aliases, or case forms have been supplied. | Keep English fallback visible, mark route translations as draft, and show place translations only after native review. |

## WO-01 security finding

| ID | Finding | Protected area / reason | Safe default |
| --- | --- | --- | --- |
| Q-WO01-SEC-1 | `npm audit --omit=dev` reports production advisories for MapLibre GL JS (critical sanitizer bypass), React Router (moderate redirect/SSR issues) and Zod (high memory exhaustion). The registry currently offers fixes only through MapLibre 6, Router 7 and Zod 4, which cross the existing pinned major versions. | MapLibre integration, URL/deep-link behavior and canonical schema validation are protected modules. A major migration needs compatibility tests and a separate explicit work order. | Keep the current major versions for WO-01; do not run `npm audit fix --force`. Track a dedicated dependency-security migration and re-run all route, map, schema and Pages checks before upgrading. |

## Next dependency

WO-01 is complete after WO-00. WO-02 (design system foundation), WO-03 (app shell and state machine), WO-04 (screen migration and declutter), and WO-05 (i18n infrastructure) are complete. WO-06 (layout ingestion pipeline) is next. Keep campus geometry/positions and the current 3D scene protected; verify 2D and 3D separately for visual work.
