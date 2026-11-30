# WO-09 — NLU, lexicon and dialogue manager: implementation plan

**Status:** implemented; WO-09 complete  
**Depends on:** WO-05 (i18n), WO-07 (instruction localiser), WO-08 (voice I/O)  
**Acceptance:** `docs/07_QA_AND_ACCEPTANCE.md` §4; “Admin block main entrance → Sanjosh Hall” works in en/hi/kn/ml on the WO-06 fixture route; no silent wrong route.

## 1. Scope boundary

WO-09 adds a deterministic, dependency-free NLU layer. It does not add an LLM, does not
translate place names, and does not invent Tulu/Konkani command vocabulary. The existing
`parseVoiceIntent` keyword stub stays in place for compatibility while the new pipeline is
wired in beside it.

## 2. Files to add

| File | Purpose |
| --- | --- |
| `src/engines/voice/nlu/types.ts` | Intent, slot, lexicon and confidence types |
| `src/engines/voice/nlu/normalizer.ts` | NFC, punctuation/space cleanup, digits, fillers, ASR substitutions |
| `src/engines/voice/nlu/transliteration.ts` | Devanagari/Kannada/Malayalam → Latin phonetic keys and consonant skeletons |
| `src/engines/voice/nlu/lexicon.ts` | Lexicon entry builder, alias/need-tag indexing, scoring, disambiguation |
| `src/engines/voice/nlu/campusLexicon.ts` | Builds the singleton lexicon from canonical campus data at module/build time |
| `src/engines/voice/nlu/grammars.ts` | Per-language command and slot-cue grammars for en/hi/kn/ml; tcy→kn and kok→hi command paths |
| `src/engines/voice/nlu/parser.ts` | Compound/origin-only/destination-only parsing and confidence bands |
| `src/engines/voice/nlu/dialogue.ts` | Dialogue state machine, confirmation/disambiguation prompts, route actions |
| `src/engines/voice/nlu/index.ts` | Public boundary |
| `src/features/voice/nlu/wrongPhraseLog.ts` | Local-only, capped wrong-phrase report log |
| `scripts/voice-nlu-report.ts` | Corpus metrics/lexicon coverage report |
| `tests/voice/utterances/{en,hi,kn,ml}.json` | ≥40 tagged utterances per language |
| `tests/voice/utterances/README.md` | Fixture rules and the Tulu/Konkani native-speaker block |
| Unit tests beside the modules | Normaliser, transliteration, lexicon, parser, dialogue, feedback log, corpus metrics |

## 3. Files to modify

| File | Change |
| --- | --- |
| `src/components/search/SearchBar.tsx` | Optional additive `onVoiceNlu` callback; legacy `parseVoiceIntent` transcript behaviour is unchanged |
| `src/pages/Search.tsx` | Owns dialogue state, renders confirmation/disambiguation/slot-chip cards, records wrong-phrase reports, and opens the canonical directions URL only after confirmation |
| `src/features/voice/nlu/VoiceNluCard.tsx` | Confirmation, disambiguation, touch-slot, report, and dismiss surface |
| `src/pages/Settings.tsx` | Export or clear the local capped wrong-phrase report log |
| `templates/voice_phrase_pack.template.json` + `src/features/voice/i18n/messages.{en,hi,kn,ml}.json` | Draft NLU confirmation/disambiguation prompts; never add Tulu/Konkani text |
| `package.json` | `voice:eval` script |
| `e2e/built-app.spec.ts` | Stubbed-recogniser end-to-end confirmation, directions URL, and local report flow |
| `docs/PROGRESS_LOG.md`, `docs/QUESTIONS.md` | Evidence and Tulu/Konkani corpus blocker |

## 4. Design decisions

1. **Canonical-only lexicon.** Entries come from `places`, `buildings`, `rooms`,
   `departments`, `aliases` and entrance route nodes. No new place names, translations or
   contacts. Building entries use the canonical entrance node as their routable point.
2. **Script-independent matching.** Native-script place mentions are transliterated to a
   folded Latin key and compared with canonical Latin names. This lets a Kannada/Malayalam
   transcript of “Sanjosh Hall” match without pretending we have official translations.
3. **Deterministic grammars.** Cue phrases per language, not statistical inference.
   Compound parsing looks for an origin cue before a destination cue and extracts the two
   spans; “from … to …” is handled explicitly.
4. **No silent route.** Both slots must resolve to canonical route nodes before a route can
   start. High and medium results read the pair back and wait for confirmation; ambiguous
   slots ask the user to choose; low/unknown results stay in search. The confirmed route uses
   the existing `serializeMapDirectionsUrl` directions preview, not a guessed path.
5. **Tulu/Konkani honesty.** Their command path maps to the Kannada/Hindi grammars and the
   shared lexicon, and the UI keeps touch chips as the guaranteed route. No Tulu/Konkani
   corpus sentences are authored here; native speakers must supply them.
6. **Wrong-phrase reports stay local.** No audio and no transcript leaves the device.
   Reports are opt-in, capped and exportable.

## 5. Verification

```powershell
npm run typecheck
npm run lint
npm test
npm run golden:check
npm run validate:data
npm run i18n:check
npm run build
# For the GitHub Pages base-path preview and e2e suite:
$env:VITE_BASE_PATH='/SJEC-ATLAS/'; npm run build
npm run check:bundle-budget
npm run check:production-data
npm run voice:eval
npm run test:e2e
git diff --check
```

The fixture acceptance test resolves all four language utterances to
`node-admin-main-ent` → `node-admin-sanjosh-hall`, then runs `computeRoute` and asserts the
canonical 51 m route exists.
