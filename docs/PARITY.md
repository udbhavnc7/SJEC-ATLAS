# UI V2 Screen Parity — WO-04

V2 keeps the canonical route, search, data, and screen implementations. The shell supplies map-first navigation, URL-derived modes, token styling, and declutter rules; legacy page content remains reachable behind `flags=-ui_v2` for one release.

## Behavior coverage

| Area | V2 behavior and evidence |
| --- | --- |
| Explore and route modes | URL-mode coverage exercises Explore, search results, saved, place details, building/floor, route preview, and Walk. The mode-specific shell control budget is enforced in desktop and mobile Playwright runs. Existing map, route, and search engines are unchanged. |
| Search | Existing fuzzy search and result navigation remain in use. The shell query remains available on the Search page; golden coverage protects 143 search queries. |
| Place, menu, department, and staff | Existing canonical detail pages remain mounted, preserving their verification labels, approved contacts, directions, and empty states. These pages were not individually captured in this WO’s screenshot set. |
| Directory | Shell search filters the Directory in place through `?q=` and can be cleared without leaving the page; covered by Playwright. Existing categories and canonical records remain the source. |
| Saved and Settings | Existing saved/recent behavior remains available. A preferred guidance language can be changed in Settings and is persisted; covered by Playwright. |
| Building and floor | Existing floor tabs, SVG selection, room detail, and direction links remain available. Playwright checks a deep link opens AB-III on the requested fifth floor. The supplied fire-escape photos are not ingested as verified geometry in this order. |
| Onboarding and offline | First-run language choice is saved before the map mounts; Tulu/Konkani English fallback is disclosed. Offline notice follows browser connectivity. Both behaviors are covered by Playwright. |

## Visual review evidence

The built-app E2E suite generates desktop (1440×900) and mobile (390×844) screenshots for Search, Directory, Settings, the component lab in light/dark, and language onboarding. Artifacts are transient under `test-results/` and are not checked into the repository. This WO visually reviewed Search on mobile, Directory on desktop, Settings on mobile, the dark component lab on mobile, and onboarding on mobile. Explore, Place, Building, Route, and Active Navigation were checked for route/control behavior but do not have manually reviewed screenshots in this evidence set.

| View | Tested behavior | Screenshot generated | Manually reviewed |
| --- | --- | --- | --- |
| Explore / route modes | Shell mode + visible-control budget on desktop and mobile | No | No |
| Search | Existing search page and query flow | Desktop + mobile | Mobile |
| Directory | In-place shell filter and clear | Desktop + mobile | Desktop |
| Saved / Settings | Saved navigation and language preference | Settings desktop + mobile | Settings mobile |
| Place / Department / Staff | Existing pages remain mounted | Deep-link assertions for place | No |
| Building / Floor | AB-III deep link retains selected floor | No | No |
| Route / Active Navigation | URL mode mapping and shell declutter | No | No |
| Language onboarding | Fit and language persistence | Desktop + mobile | Mobile |
| Component system | Axe scan in light and dark; six-script wrapping checks | Desktop + mobile, light/dark | Dark mobile |

## Release checks

- [x] Route, search, deep-link, and persistence goldens match; onboarding preference is additive.
- [x] Shell control budgets, existing legacy override, Directory filtering, language preference, and offline state pass browser checks.
- [x] Component lab axe checks pass in light and dark; six-script specimens fit without horizontal overflow.
- [x] Production build and bundle-size budgets pass under `/SJEC-ATLAS/`.
- [ ] Lighthouse comparison remains unmeasured because no Lighthouse run was available; see the open item in `docs/QUESTIONS.md`.

## Boundaries and follow-up

- No canonical campus records, route engines, floor geometry, building positions, or 3D model were changed.
- Language choice is not a claim of full interface translation. Tulu and Konkani directions continue to fall back to English until native-reviewed text exists.
- Continue with WO-05 (i18n infrastructure). Treat the two supplied floor plans as owner source material for the later layout-ingestion order, not as verified routes until reviewed and ingested there.
