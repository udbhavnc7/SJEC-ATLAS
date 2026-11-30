# WO-05 — Six-language interface infrastructure

## Scope

Implement review-aware localization for English, Hindi, Kannada, Tulu, Konkani, and Malayalam without changing campus geometry, room records, route graph IDs, or existing map URLs. English remains the complete source catalog. Hindi, Kannada, and Malayalam are draft catalogs. Tulu and Konkani remain English-only until a native reviewer explicitly approves the copy.

## Implemented

- Added locale detection, persistent preference, native-script language names, active font preload, an ICU-style message formatter for parameters/plurals/selects, and a live summary showing how many messages use English fallback.
- Wrapped visible JSX copy in catalog messages and made `i18n:check` fail for missing source keys, invalid/blank catalog entries, placeholder mismatches, and visible inline JSX text that bypasses localization.
- Added draft catalogs for Hindi, Kannada, and Malayalam. Tulu/Konkani catalogs contain no messages; route instructions and route panel copy resolve to English with an explicit review notice.
- Added place-localization schema and an additive JSON overlay for names, aliases, script metadata, and `gen`/`dat`/`loc` inflections. Place display, directory filtering, search indexing, and route destination lookup use those fields only after native review. Search normalization supports Unicode letters/numbers.
- Added CSV/JSON export/import for message and place rows. Blank values retain English fallback. Imports remain drafts. Tulu/Konkani catalog imports require a reviewer name and set their catalog review state to `native_reviewed`; place fields remain hidden unless their own locale review state is native-reviewed.
- Added catalog validation to the Pages quality workflow and documented the translator workflow in `docs/I18N_TRANSLATION_WORKFLOW.md`.

## Verification

- `npm run typecheck` — passed.
- `npm run lint` — passed with four existing React hook dependency warnings in `Campus3DCanvas.tsx` and `CampusMap.tsx`.
- `npm test` — passed, 227 tests across 34 files, including ICU fallback, review-gated route text, place inflection helpers, and Unicode search.
- `npm run i18n:check` — passed; 236 UI messages checked across six locales, with no localized place records invented.
- CSV and JSON export/import round trips — passed for draft Hindi and Kannada catalogs; data files were restored to their pre-test bytes.
- `npm run golden:check` — passed, 32 route cases and 143 search queries unchanged.
- `npm run validate:data` and `npm run check:production-data` — passed.
- Pages build and bundle budget — passed. Entry JS gzip 80,149/90,000 bytes; all JS gzip 627,805/700,000; all JS raw 2,312,433/2,700,000; CSS gzip 22,491/35,000.
- `npm run test:e2e -- --workers=1` — 28/28 desktop and mobile checks passed, including no-reload locale changes and visible fallback status.

## Limits carried forward

Hindi/Kannada/Malayalam message catalogs are intentionally partial drafts. No place name, alias, or inflection has native-review data yet. Tulu/Konkani remain English for interface and route wording until reviewed copy is supplied. Route directions already present in Hindi/Kannada/Malayalam are visibly marked as draft. WO-06 is next; this work order does not ingest the supplied floor plans.
