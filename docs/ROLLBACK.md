# Rollback and feature-flag recovery

## Roll back a Pages deployment

1. Identify the last known-good deployment commit or work-order tag from GitHub Actions.
2. On `main`, revert the faulty commit (or each faulty commit, newest first) and push the revert:

   ```powershell
   git switch main
   git pull --ff-only
   git revert <faulty-commit>
   git push origin main
   ```

3. The `Deploy SJEC ATLAS to GitHub Pages` workflow runs the checks and republishes the reverted build. A failed quality job does not deploy.

Avoid force-pushing or moving a published work-order tag. The revert commit preserves the audit trail and keeps `main` deployable.

## Recover from stale service-worker caches

`public/sw.js` currently names `atlas-shell-v3`, `atlas-immutable-v3` and `atlas-survey-v3`. To invalidate a broken cache in a later release, increment `CACHE_VERSION`, deploy the update, then let the new worker activate; its activation handler removes the older cache names. If a device is stuck before it receives that worker, clear the site's stored data in the browser and reload.

## Disable experimental features

Feature flags default off. For QA on one URL, add a `flags` query parameter with minus-prefixed flags, for example `?flags=-ui_v2,-scene3d,-voice,-walk_mode,-rain_routes`. Clear the local QA override by removing the `atlas.v2.flags` localStorage entry or calling `clearFeatureFlagOverrides()`.

There is no remote flag service. To change a build default for everyone, edit the `DEFAULT_FLAGS` object in `src/config/flags.ts`, build, and deploy through `main`.
