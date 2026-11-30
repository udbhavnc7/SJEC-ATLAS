# WO-06 — Layout ingestion pipeline implementation plan

## Scope

Build a reusable intake path for one building layout at a time. The pipeline will accept YAML or JSON, validate its structure and relationships, calculate bearings only from supplied geometry or explicit walkthrough turns, and adapt known distances/connectors into the existing route graph types. It will generate a human-readable intake report and draft route output. No existing SJEC building layout, map placement, canonical record, or protected graph node will be changed in this work order.

The supplied Admin-to-Sanjosh file is a fictional engine fixture only. It will be copied into test fixtures with its fictional marker intact. No PowerPoint was present in the repository when this plan was prepared; the schema will carry optional source-file, slide, and source-hash provenance so each future building deck can be traced to the exact slide used for a floor.

## Files to create or update

- `src/engines/layouts/types.ts` — typed intake model and report types.
- `src/engines/layouts/schema.ts` — runtime schema plus JSON Schema export target.
- `src/engines/layouts/validate.ts` — reference, connectivity, dimensions, provenance, and warning checks.
- `src/engines/layouts/bearings.ts` — plan-coordinate and narrative-turn bearing derivation.
- `src/engines/layouts/graphAdapter.ts` — additive adapter to current `RouteNode`/`RouteEdge` types; unknown-length links are reported and not routed.
- `src/engines/layouts/narrative.ts` — conservative walkthrough segmentation and explicit ambiguity output.
- `src/engines/layouts/intakeReport.ts` — Markdown intake and draft route report generation.
- `schemas/building-layout.schema.json`, `templates/building_layout.template.yaml`, and a fictional-only test fixture.
- `scripts/layout-validate.ts`, `scripts/layout-intake-report.ts`, `scripts/layout-narrative.ts`, and `scripts/generate-layout-qr-sheet.ts` — command-line tools. QR generation requires `QR_BASE_URL`; GitHub Pages origins produce a warning.
- Layout engine unit tests covering each blocking validation rule, bearing conversion, fixture route conversion, ambiguity reporting, and QR URL gating.
- `package.json`, `.github/workflows/deploy-pages.yml`, and `docs/PROGRESS_LOG.md` — register validation in local and CI checks and record evidence.

## Verification

Run layout validation/report generation on the fictional fixture; verify the adapted fixture route with the existing A* engine; run validation-rule failure cases, typecheck, lint, full tests, production-data scan, production build, existing golden checks, and E2E checks. Confirm the fixture never enters `src/data`, `public/data`, or the built bundle. Existing campus geometry and golden routes must remain unchanged.

## Input boundary for future PPT decks

When a deck arrives, first inventory slide titles and floor labels, then associate each slide with an explicit canonical building ID and exact floor label. Keep each slide reference in provenance. Similar-looking floors remain separate records until the deck itself confirms shared layouts; differences in rooms/labs/halls are recorded per floor. Scanned or low-resolution plans require human resolution of unreadable labels and ambiguous connections before publishing or marking surveyed/verified. No missing rooms, measurements, directions, or floor mapping are inferred.
