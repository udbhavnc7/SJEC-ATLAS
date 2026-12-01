# 02 — Preservation Contract (how to improve without breaking the skeleton)

The owner cannot give you a list of protected files because the codebase has grown organically. **You will derive it** in WO-00 and write it to `docs/PROTECTED.md`. This contract defines the categories, the rules, and the safety net.

## 1. Protected categories (the "skeleton")

Treat the following as protected until proven otherwise. WO-00 maps each to concrete files/modules.

| # | Category | Why it is protected |
|---|---|---|
| P1 | **Canonical ID scheme** for buildings, floors, places, departments, checkpoints, nodes, edges | Used by search, routes, QR, share links, saved places |
| P2 | **Data files and their public shape** (JSON/TS data, Supabase tables if any) | Everything reads them |
| P3 | **Routing engine** (graph build, A*, cost function, route result shape) | Wrong routes are harmful |
| P4 | **Search engine** (index build, aliases, fuzzy matching, ranking, result shape) | Core discovery |
| P5 | **Deep-link / URL scheme** (`/location/<id>`, route share links, QR payloads) | Printed QR codes and shared links must keep working |
| P6 | **QR checkpoint system** (IDs, scanner flow, origin-setting) | Physical world depends on it |
| P7 | **Local persistence keys** (saved places, recents, settings) | Users' data must survive upgrades |
| P8 | **PWA/service worker caching strategy and cache versioning** | A bad cache strands users on old/broken builds |
| P9 | **Build/deploy pipeline** (Vite base path `/SJEC-ATLAS/`, GitHub Pages, SPA fallback) | Site must keep deploying and routing |
| P10 | **Existing tests and validators** | They are the safety net; never weaken them |
| P11 | **Verification metadata** and "not provided / unverified" semantics | Trust model from the PRDs |
| P12 | **Map integration** (MapLibre setup, tile/data provider, attribution, licence compliance) | Provider terms and rendering stability |

Everything else — presentation components, styling, layout, animations, copy — is **replaceable**, using the strangler pattern below.

## 2. Change rules for protected items

1. **Additive only.** Add fields; do not rename, remove or repurpose. If a breaking change is unavoidable, stop (see §7).
2. **Adapters, not edits.** New capabilities (instruction engine, 3D layer, voice) consume protected modules through thin adapters in new folders. Prefer wrapping to modifying.
3. **Migrations.** If stored data shape must change, ship a versioned migration (`migrations/NNN_*.ts`) that is idempotent, tested, and keeps a backup of the old shape until the next release.
4. **ID stability.** IDs never change once published. Display names may. If a place is retired, mark `status: retired` and keep a redirect/alias.
5. **Persistence keys.** Keep existing localStorage/IndexedDB keys readable. New keys use the prefix `atlas.v2.`. Read old → write new → leave old intact for one release.
6. **Cache versioning.** Bump the service-worker cache version on every release that changes assets; verify the update flow (old tab gets new version without a stuck state).

## 3. Strangler pattern for UI

```
src/
  ui-legacy/        (existing presentation code, moved or left in place)
  ui-v2/            (new components, screens, tokens)
  engines/          (routing, search, positioning — protected; touched via adapters)
  features/         (voice/, walk/, scene3d/, layout/)   <- new
```
- Introduce a **feature-flag system** (`flags.ts`; flags via build env + `?flags=` query + localStorage override for QA). Flags: `ui_v2`, `scene3d`, `voice`, `walk_mode`, `rain_routes`, etc.
- Build each v2 screen next to its legacy counterpart. Use a **parity checklist** per screen (`docs/PARITY.md`): every action/state the legacy screen supports must exist in v2 or be explicitly dropped with the owner's approval recorded.
- Flip the flag for staging first; when the checklist is 100% and QA passes, flip default, keep the legacy path for one release, then delete it.
- If a v2 screen throws, an **error boundary** must fall back to legacy (during the transition) or to a safe minimal screen (after), never a white screen.

## 4. The safety net (build it before changing behaviour — WO-00/WO-01)

1. **Golden route snapshots.** For the top N origin→destination pairs (include every pair the owner or tests mention; at least 30, covering outdoor, outdoor→indoor, multi-floor), snapshot: node path, total distance, step list. Store under `tests/golden/routes/`.
2. **Golden search snapshots.** At least 80 queries (exact, alias, abbreviation, typo, category, intent, room numbers) → top-5 IDs. Store under `tests/golden/search/`.
3. **Deep-link tests.** Every URL pattern resolves; unknown IDs show the safe fallback.
4. **Data validators** (PRD v1 §8.3) run in CI and on `npm run data:validate`.
5. **Visual baseline.** Playwright screenshots of key screens at 360×640, 390×844, 768×1024, 1440×900, light and dark.
6. **Performance baseline.** Bundle size by chunk, Lighthouse mobile (throttled), time to interactive, memory on the 2D map.
7. **CI** runs lint, type-check, unit, golden, validators, build, and a base-path smoke test (open `/SJEC-ATLAS/` and a deep link from the built output).

A change that alters a golden snapshot is **never** merged silently. Either it is a bug (fix it) or it is an intended improvement (update the snapshot in a separate commit with an explanation and, for routes, owner approval).

## 5. Data integrity rules

- No fixture marked `fictional: true` may appear in a production build. Add a CI check that fails the build if any production data file contains `fictional: true`.
- `null` means unknown. Do not coerce nulls to zero, empty strings or "N/A".
- Contacts, prices and hours follow the PRD publication rules; the UI must not render a call button without an approved number.
- Layout-derived instructions must carry `dim_quality` and `review_status` through to the UI and tests.

## 6. URL and QR stability

- Keep every existing URL pattern working.
- **Printed QR codes must not point at a URL you may later have to change.** Before QR codes are printed on campus, the owner should choose a stable domain or short-link (for example `atlas.<owner-domain>/q/<checkpoint-id>`) that can redirect wherever the app is hosted. Until then, QR generation must be gated behind a configurable `QR_BASE_URL` and the generator must warn if it points at `github.io`.
- QR payloads contain only the permanent checkpoint ID, never names or temporary numbers.
- Unknown/invalid checkpoint → safe error screen with search and manual origin selection.

## 7. When to stop and ask

Stop, write the issue to `docs/QUESTIONS.md`, and report if:
- a protected item needs a breaking change;
- golden snapshots differ and you cannot tell whether it is a bug or an improvement;
- the repo contradicts this pack (for example it already has a different i18n or voice approach) — summarise both and propose a merge plan;
- a licence/terms issue appears (map tiles, fonts, models, audio);
- completing a task would need data you do not have.

## 8. Rollback

Every work order ends with a git tag (`wo-NN-done`). A release candidate is tagged `v2.0.0-rcN`. Keep a `ROLLBACK.md` explaining: how to redeploy the previous tag to GitHub Pages, how to invalidate service-worker caches, and how to disable v2 features via flags without redeploying code (if remote config exists) or via a one-line default change.

## 9. Things you may freely change

Colours, typography, spacing, component structure, page layout, copy, iconography, animation, empty states, onboarding, map styling, marker visuals, bottom-sheet behaviour, file organisation of presentation code, test tooling (adding, not removing), and the 3D scene (new code).
