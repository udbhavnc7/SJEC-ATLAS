# WO-07 — Instruction generator and localiser

## Scope and assumptions

- Implement the supplied `files (2)/08_WORK_ORDERS.md` WO-07 against `files (2)/04_VOICE_WALK_COMPANION_SPEC.md` §7.
- Use only the explicitly fictional Admin-to-Sanjosh layout fixture for the six-line golden route. Keep it out of production data and the deployed bundle.
- Preserve current route graph geometry and all real building/floor content. Wait for the building PPT/PPTX decks before adding real indoor geometry or room routes.
- Treat Hindi, Kannada, and Malayalam text as drafts pending native-speaker review. Keep Tulu and Konkani route directions on the existing English fallback.

## Changes

1. Copy the supplied phrase-pack starter into the repository-owned `templates/` directory and extend only the templates needed by the maneuver generator.
2. Add optional bearing, distance-quality, connector, arrival-view, landmark, floor, and destination metadata to the route adapter types so generated maneuvers use only explicit source data.
3. Add pure maneuver generation and full-sentence localization, including merged walking segments, turn thresholds, combined turn/stairs, arrival-view hints, permanent-landmark checks, null-safe rounded distances, and reverse traversal.
4. Keep `RouteStep` as the application boundary while attaching generated maneuver metadata; use localized generated output in the map route panel and route preview.
5. Add golden and property-style tests for the six fixture lines, reverse traversal, turn thresholds, distance merging/rounding, unknown-distance digit suppression, slot handling, and all four draft languages.
6. Record scope and evidence in `docs/PROGRESS_LOG.md`, then tag the completed work `wo-07-done`.

## Verification

- Targeted maneuver/localizer tests, including exact six-line fixture output in en/hi/kn/ml.
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run layout:validate`, `npm run i18n:check`, golden/data checks, production build, bundle budget, and desktop/mobile route UI smoke checks where available.
- Confirm `git status` contains no changes to the user-supplied `files (2)/` folder and the fictional fixture remains absent from `dist/`.
