# WO-10 — Walk-with-me mode (`walk_mode`): implementation plan

**Status:** implemented; WO-10 complete
**Depends on:** WO-05 (i18n), WO-07 (instruction localiser), WO-08 (voice I/O), WO-09 (NLU & dialogue)
**Acceptance:** `docs/07_QA_AND_ACCEPTANCE.md` §3; end-to-end walk on the route with voice & touch; never auto-advances past stairs/turns without confirmation; session resumes after refresh; E2E tests with mocked ASR/TTS.

## 1. Scope boundary

WO-10 completes the flag-gated Walk-with-me companion (`walk_mode`) on top of the existing `src/features/walk/` session state machine (`walkSession.ts`, `walkSessionStore.ts`, `walkCommands.ts`, `WalkSetup.tsx`, `WalkProgressStrip.tsx`, `WalkLanguageChip.tsx`).
When `walk_mode` is off (default), `/walk` keeps the existing placeholder sheet so legacy/v2 shell baselines remain intact.

## 2. Files to add

| File | Purpose |
| --- | --- |
| `src/features/walk/walkLandmarks.ts` | Pure helpers for nearest recovery nodes, landmark confirmation prompts, arrival summary, and confidence metadata |
| `src/features/walk/useWalkStepTracker.ts` | Optional DeviceMotion + manual step counter and 10-step stride calibration adapter |
| `src/features/walk/WalkRecoverySheet.tsx` | "I'm lost" recovery sheet with nearest 3 landmarks, QR code/link input, and off-route recompute |
| `src/features/walk/WalkActiveView.tsx` | Distraction-free Walk companion HUD (caption card, big mic button, progress strip, "I'm lost", language chip, options) |
| `src/features/walk/WalkArrivalView.tsx` | Arrival summary with entrance side hint, place details link, Save action, and Done |
| `src/features/walk/WalkCompanionPage.tsx` | Stateful Walk companion container managing persisted session, voice ASR/TTS barge-in, hands-free, wake lock, haptics, and timeouts |
| `src/features/walk/__tests__/walkLandmarks.test.ts` | Unit tests for recovery node selection, landmark prompts, and arrival summary |
| `src/features/walk/__tests__/WalkCompanion.test.tsx` | Component/integration tests for step guardrails, refresh persistence, recovery, language switch, and arrival |

## 3. Files to modify

| File | Change |
| --- | --- |
| `src/ui-v2/AppShellV2.tsx` | Mount lazy `WalkCompanionPage` in `WalkEntry` when `walk_mode` is enabled; keep placeholder when disabled |
| `src/components/navigation/MapDirectionsPanel.tsx` | Add `"Walk with me"` launch link when `walk_mode` is enabled |
| `src/components/navigation/RoutePreviewCard.tsx` | Add `"Walk with me"` launch button when `walk_mode` is enabled |
| `src/pages/Settings.tsx` | Add `"Enable Walk-with-me companion"` switch (`walk_mode` override) |
| `src/ui-v2/i18n/catalogues/en.json` | Sync extracted UI message keys |
| `e2e/built-app.spec.ts` | Add mocked ASR/TTS Walk-with-me end-to-end test including refresh resume |
| `docs/PROGRESS_LOG.md`, `docs/QUESTIONS.md` | Record verification evidence and any remaining external gates |

## 4. Verification

```powershell
npm run typecheck
npm run lint
npm test
npm run golden:check
npm run validate:data
npm run i18n:check
$env:VITE_BASE_PATH='/SJEC-ATLAS/'; npm run build
npm run check:bundle-budget
npm run check:production-data
npm run test:e2e -- --workers=1
```
