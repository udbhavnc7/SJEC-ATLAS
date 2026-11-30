# ADR — WO-01 development tooling

**Status:** Accepted for WO-01

Add `@playwright/test` for the built-app base-path smoke check and repeatable desktop/mobile screenshot artifacts, and ESLint with `typescript-eslint` for a CI lint gate. These packages are development-only and do not enter the production bundle; they complement, rather than replace, Vitest and TypeScript. Playwright is Apache-2.0; ESLint and typescript-eslint are MIT. Versions are locked in `package-lock.json`. The alternative was a manual browser-only smoke test, which cannot gate pull requests or preserve screenshot outputs.
