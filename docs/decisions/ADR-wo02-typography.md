# ADR — WO-02 design foundation and typography

**Status:** Accepted for WO-02

## Decision

- Add the component foundation under `src/ui-v2/`, with scoped CSS variables and Tailwind aliases. Existing light/dark/night palettes and legacy screens remain unchanged.
- Use self-hosted variable Noto Sans WOFF2 subsets for Latin, Devanagari, Kannada and Malayalam. Tulu and Konkani previews use the Kannada script by default, as specified; the demo explicitly labels their copy as a script specimen rather than native-reviewed translation.
- Keep one active-language font preload in the component lab. The language selector changes the preload target; the browser fetches unicode subsets on demand.
- Use `@axe-core/playwright` as development-only tooling for WCAG checks and a gated `/dev/components` route for review. The route is available in development or when `ui_v2` is enabled.

## Licensing and size

The four Fontsource font packages report SIL Open Font License 1.1. Their package license texts are retained in [`public/licenses/Noto-Sans-OFL.txt`](../../public/licenses/Noto-Sans-OFL.txt). The active WOFF2 subsets weigh 35,820 bytes (Latin), 121,192 bytes (Devanagari), 90,796 bytes (Kannada) and 89,468 bytes (Malayalam), 337,276 bytes total before transfer compression. `@axe-core/playwright` is a development-only MPL-2.0 dependency.

The supplied entrance photograph guided a provisional warm-red accent. The exact official SJEC brand colour values were not supplied, so the token remains an approximate design choice and is listed in `docs/QUESTIONS.md`.

## Alternatives

- External Google Fonts CSS was not chosen because a self-hosted subset improves offline behavior and gives the app explicit control over the active-language preload.
- A full Storybook install was not chosen for this foundation order; the flag-gated component lab provides an in-app review surface with less runtime and configuration overhead.
