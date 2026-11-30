# WO-08 — Voice I/O layer implementation plan

## Scope and assumptions

- Implement only the supplied work order WO-08. Keep voice behind the existing `voice` feature flag, default-off unless enabled in Settings or by the existing flag override.
- Reuse the existing speech-recognition hook, direction localiser, and route graph. Do not change campus geometry or invent place names, route wording, translations, or recordings.
- The browser's speech APIs are inconsistent. Probe actual APIs/installed voices at runtime, keep text/touch controls available, and label unsupported language/browser paths clearly.
- Store only voice preferences and the user's mic-disclosure acknowledgement. Do not persist transcripts, microphone audio, or location. The local recorder holds a blob in memory and only writes an audio file after an explicit download click.
- Device tests and native-speaker audio review require physical devices/speakers not present in this workspace; record this limitation honestly.

## Planned changes

1. Extend the language registry to include Kannada and truthful per-language capability metadata.
2. Add feature-probed ASR error normalization, first-use microphone disclosure, offline/unsupported messages, and a flag-gated search microphone.
3. Add a queued, interruptible TTS service with device-voice selection, optional exact-key audio-pack lookup, language-aware fallback text, and a bounded rate control.
4. Add an audio-pack manifest schema/loader with an empty shipped manifest; no synthetic or unreviewed clips will be added.
5. Add captions/voice controls to active route instructions, plus opt-in auto-speech, wake lock, and haptic cues with explicit settings and graceful support checks.
6. Add voice settings for the feature flag, output rate, auto-speech, haptics, and screen wake lock; add a local, in-memory native-clip recorder page with explicit download and clear controls.
7. Record exact limitations and verification evidence in `docs/PROGRESS_LOG.md`.

## Planned files

- Modify `src/engines/voice/languageRegistry.ts`, `src/services/voiceRecognition.ts`, `src/hooks/useVoiceRecognition.ts`, `src/hooks/useVoiceSynthesis.ts`, `src/components/search/SearchBar.tsx`, `src/components/navigation/ActiveNavHUD.tsx`, `src/pages/Settings.tsx`, `src/App.tsx`, and `src/ui-v2/i18n/catalogues/en.json`.
- Add voice services under `src/features/voice/{asr,tts,audio,hooks,components}/`, `src/hooks/useVoicePreferences.ts`, `src/pages/VoiceRecording.tsx`, and `public/audio/manifest.json`.
- Add/adjust source-key inventory only if required by the existing i18n checker. No floor plan, route geometry, canonical campus data, or user-supplied source-pack file is planned for modification.

## Verification

- Typecheck, lint, production build and built-data guard.
- Browser checks for unsupported, offline, device-voice and recorder states where browser APIs permit. No real-device or native-speaker claims without those inputs.
- Confirm `git status` leaves `files (2)/` untracked and unchanged; commit/tag only the work-order implementation as `wo-08-done` after acceptance checks.
