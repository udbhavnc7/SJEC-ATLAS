# 04 — Voice-First "Talk and Walk" Companion Spec

**Languages:** English, Hindi, Kannada, Malayalam, Tulu, Konkani — for **understanding** (voice input) and **speaking** (voice output), plus UI text.

## 1. Concept

The user says where they are and where they want to go. ATLAS confirms, then walks them through the route one instruction at a time, speaking exact, human-style directions with metres, turns, stairs, corridors and landmarks.

Reference experience (owner's example; the numbers are **illustrative**, real values come from surveyed layout data):

> **User:** "I'm at the main entrance of the Admin Block. Take me to Sanjosh Hall."
> **ATLAS:** "From the Admin Block main entrance to Sanjosh Hall. Ready?" → *"Yes."*
> 1. "Walk 25 metres straight ahead."
> 2. "Turn left and take the stairs up to the next floor."
> 3. "A corridor opens straight ahead of you."
> 4. "Walk 10 metres along it."
> 5. "Take the stairs in the corridor. You have reached the entrance of Sanjosh Hall."

Voice-first ≠ voice-only: every spoken line is also shown as text, every voice action has a touch equivalent, and the app works silently.

## 2. Modes

| Mode | Behaviour |
|---|---|
| **Ask** | Push-to-talk. Parse intent, show what was heard, confirm, act. Used from the search bar mic or the Walk tab. |
| **Walk with me** | After route start: speak instruction → wait for progress signal → next instruction. Supports commands anytime. |
| **Hands-free (earphones)** | Same as Walk with me with larger auto-listen windows after each instruction (user opt-in), screen kept awake. |
| **Silent** | Text + haptics only. |

Not in V2: always-on wake word ("Hey ATLAS"), background operation with the screen locked (browsers cannot reliably do this for a PWA; say so in Settings help).

## 3. Conversation flows

### 3.1 Start (compound utterance)
1. User taps mic (or says nothing and taps a chip).
2. Capture → ASR → normalise → NLU yields `{intent: navigate, origin?, destination?}`.
3. Resolve slots against the place lexicon. If both resolved with confidence ≥ HIGH → read back once: "From {origin} to {destination}. Start?" If MEDIUM → "Did you mean {top match}?" with 2–3 tappable alternatives. If LOW → ask once, then fall back to the search UI with the transcript pre-filled.
4. If origin missing: "Where are you now?" (offers: current location if outdoors and accurate, nearest QR checkpoint scan, or say/pick a place).
5. Calculate route. If no verified route: say so and show what is known (building/floor of destination). **Never improvise steps.**

### 3.2 Walking
After each instruction ATLAS enters `awaitProgress`. Progress sources (priority order):
1. **QR checkpoint scan** (confirmed).
2. **User confirmation** ("done", "next", "I'm here", tap button) (confirmed for that step).
3. **Landmark confirmation** at decision points: "Do you see the notice board on your left?" → yes/no.
4. **Step estimate** (DeviceMotion step count × calibrated stride) → *estimated*; used to time the next prompt ("About 5 more metres…") and to ask for confirmation, never to silently advance past a decision point.
If the user does nothing: after a timeout based on estimated walking time, gently re-prompt ("Are you at the stairs?"). After a second timeout, offer "Repeat / I'm lost / Stop".

### 3.3 Lost / off-route
"I'm lost" or detected inconsistency → "Let's find where you are. Do you see any of these?" (nearest 3 landmarks/checkpoints with photos if available) or "Scan the nearest QR code." After confirmation, recompute and speak the new first step.

### 3.4 Arrival
"You have reached {place}. The entrance is on your {left/right/ahead}." Then offer: place info (hours/contact), "Save this place", "Done".

### 3.5 Always-available commands
`repeat` · `slower` / `faster` · `next` · `back` · `where am I` · `I'm lost` · `stop` / `cancel` · `change language` · `louder` (system volume is not controllable; show the hint) · `what's nearby` · `take me to the nearest {washroom|food|printing|…}`.

## 4. Pipeline architecture

```
Mic ─► VAD/Capture ─► ASR adapter ─► Normaliser ─► NLU (intent+slots) ─► Dialogue manager
                                                                      │
Place lexicon ◄───────────── built from canonical place data ─────────┤
                                                                      ▼
                                    Router (existing engine, via adapter) ─► Instruction Generator
                                                                      │             (language-neutral)
                                                                      ▼
                                           Localiser (message catalog, inflections, numerals)
                                                                      │
                                              TTS manager ─► {device voice | audio pack | pre-rendered}
                                                                      ▼
                                                      Speaker + captions + haptics
```
Everything between ASR and TTS is plain TypeScript, pure and unit-testable. The ASR and TTS adapters are replaceable and capability-probed at runtime.

Folder: `src/features/voice/{asr,tts,nlu,dialogue,lexicon,i18n,audio}/`, `src/features/walk/{progress,session,ui}/`, `src/engines/instructions/` (generator; depends only on the graph types).

## 5. Language strategy (honest capability map)

> Verify every row in WO-08 with real devices before promising it in the UI. Browsers do not expose a list of supported recognition languages; probe by starting recognition with the language tag and handling `language-not-supported` errors, and read `speechSynthesis.getVoices()` for TTS.

| Language | Voice **input** (ASR) | Voice **output** (TTS) | Tier at launch |
|---|---|---|---|
| English (en-IN) | Browser `SpeechRecognition` (Chromium, Safari) | Device voice | Stable |
| Hindi (hi-IN) | Browser `SpeechRecognition` | Device voice | Stable |
| Kannada (kn-IN) | Browser `SpeechRecognition` | Device voice if installed; else audio pack | Stable (input) / Stable-if-voice (output) |
| Malayalam (ml-IN) | Browser `SpeechRecognition` | Device voice if installed; else audio pack | Stable-if-voice |
| Konkani | Not offered by mainstream browser recognisers as far as could be verified. Options: Kannada recogniser + Konkani lexicon; **AI4Bharat IndicConformer** has a Konkani model (server/on-device WASM); touch chips always | No device voice generally. **AI4Bharat Indic Parler-TTS** officially lists Konkani — use **at build time** to pre-render fixed phrases; or native recordings (preferred). Verify licences. | Beta |
| Tulu | Not offered by browser recognisers. **IISc SraVaani** lists Tulu, but its own benchmark shows high error rates, so free-form Tulu dictation must not be relied on. Use closed-vocabulary commands + lexicon + Kannada-recogniser trick + touch chips | No TTS voice. **Native-speaker recorded phrase packs** (small fixed vocabulary). Fallback: Kannada-script text spoken by a Kannada voice, labelled Beta | Beta |

Notes:
- Browser recognition on Android Chrome is cloud-backed and needs a connection; Safari support is partial; Firefox has none → always offer the touch path and a "Voice isn't available on this browser" explanation.
- Place names are proper nouns that speakers of all six languages tend to say in English or a local variant ("Sanjosh Hall", "Admin Block"). The lexicon handles this code-mixing (§6.3).
- **Tiers are shown in the UI** (Stable / Beta) and in Settings. Beta languages must offer a one-tap "Switch to English/Kannada/Hindi" and a "Report a wrong phrase" action.

### 5.1 Tier-2 options for Konkani/Tulu input (implement in this order)
1. **Command grammar + lexicon + fuzzy phonetic match** over transcripts from the Kannada (or Hindi) recogniser. Works best for short commands and place names.
2. **Tiny on-device keyword-spotting model** (≈ 30–60 command words per language, < 5 MB, ONNX/TFLite via WASM) trained on recordings collected from SJEC students — see the data collection kit in §13. This is the realistic way to get dependable Tulu commands.
3. **Server ASR proxy** (IndicConformer for Konkani; SraVaani for Tulu if accuracy is acceptable on the command domain) behind a serverless function with rate limiting. Opt-in, disclosed, off by default. No API keys in the client.
4. Touch chips for destinations/origins are always present as the guaranteed path.

## 6. NLU

### 6.1 Intents
`navigate{origin?,destination}` · `set_origin{place}` · `set_destination{place}` · `find_nearest{category}` · `place_info{place, field?}` · `repeat` · `next` · `back` · `slower` · `faster` · `where_am_i` · `lost` · `stop` · `change_language{lang}` · `confirm_yes` · `confirm_no` · `help`.

### 6.2 Approach: deterministic first
- Intent detection by **per-language pattern grammars** (regex/phrase tables) + keyword scoring; slot extraction by **lexicon matching**. No LLM required for P0.
- Handle **compound sentences**: split on language-specific connectors ("and", "then", "और", "ಮತ್ತು", "…"), detect origin cues ("I am at", "I'm in", "from", "मैं … पर हूँ", "ನಾನು … ಇದ್ದೇನೆ", "ഞാൻ … ആണ്") and destination cues ("take me to", "go to", "I want to go to", "… जाना है", "… ಹೋಗಬೇಕು", "… പോകണം").
- Reference test sentences (extend per language in `tests/voice/utterances/*.json`):

| Lang | Example |
|---|---|
| en | "I'm at the Admin Block main entrance, take me to Sanjosh Hall." |
| hi | "मैं एडमिन ब्लॉक के मुख्य प्रवेश द्वार पर हूँ, मुझे संजोश हॉल जाना है।" |
| kn | "ನಾನು ಅಡ್ಮಿನ್ ಬ್ಲಾಕ್‌ನ ಮುಖ್ಯ ಪ್ರವೇಶದ್ವಾರದಲ್ಲಿದ್ದೇನೆ, ನನಗೆ ಸಂಜೋಷ್ ಹಾಲ್‌ಗೆ ಹೋಗಬೇಕು." |
| ml | "ഞാൻ അഡ്മിൻ ബ്ലോക്കിന്റെ പ്രധാന കവാടത്തിലാണ്, എനിക്ക് സഞ്ജോഷ് ഹാളിലേക്ക് പോകണം." |
| tcy, kok | **To be collected from native speakers (§13). Do not invent.** |

### 6.3 Place lexicon (built at build time from canonical data)
For every place/building/department/checkpoint, index:
- names and aliases in all six languages and scripts (Latin, Devanagari, Kannada, Malayalam), common abbreviations ("AB3", "Admin", "CSE"), room numbers (spoken forms: "three five zero two", "thirty-five oh two", and in each language), and **transliteration/spelling variants** of each name (for example "Sanjosh Hall" may be spelled and said several ways; the owner supplies the real variants per place — never invent them).
- **Phonetic keys:** normalise script → Latin phonemes (a transliteration like ISO 15919-lite), collapse aspirate/retroflex distinctions, vowel length, doubled consonants, ZWJ/ZWNJ; then use Double Metaphone-style or Soundex-adapted keys plus edit-distance.
- Scoring: exact > alias > phonetic > fuzzy; boost verified, boost places near the user's last known location, boost recently used.
- Confidence bands: HIGH ≥ 0.85 (read back), MEDIUM 0.6–0.85 (offer top 3), LOW < 0.6 (ask once → fallback to text search).
- Disambiguation: when several places match ("lab", "hall", "washroom"), ask a narrowing question using building/floor.

### 6.4 Normaliser
Unicode NFC; strip filler words per language; expand digits and number words (incl. native numerals and code-mixed "three five zero two"); lowercase Latin; remove punctuation; map common ASR errors (a per-language substitution table that grows from test logs).

## 7. Instruction Generator (language-neutral)

Input: a route (existing router output) enriched with layout data (`docs/05`). Output: an ordered list of **maneuvers** — structured objects, not strings.

### 7.1 Maneuver model (TypeScript sketch)
```ts
type Maneuver = {
  id: string;
  kind:
    | 'start' | 'walk' | 'turn' | 'stairs' | 'lift' | 'ramp'
    | 'enter_building' | 'exit_building' | 'pass_door'
    | 'junction_hint' | 'cross_road' | 'landmark_check' | 'arrive';
  turn?: 'straight' | 'slight_left' | 'left' | 'sharp_left' | 'slight_right' | 'right' | 'sharp_right' | 'around';
  distance_m?: number | null;          // rounded for speech
  distance_exact_m?: number | null;
  dim_quality?: 'measured' | 'stepped' | 'plan_scaled' | 'unknown';
  vertical?: { mode: 'stairs' | 'lift' | 'ramp'; direction: 'up' | 'down'; floors: number; flights?: number; to_floor_label: string; to_floor_ref: 'next' | 'previous' | 'named' };
  landmark?: { id: string; side: 'left' | 'right' | 'ahead' | 'behind'; kind: string };
  place?: { id: string; arrival_side?: 'left' | 'right' | 'ahead' };
  hint?: { opening: 'ahead' | 'left' | 'right'; what: 'corridor' | 'hall' | 'door' | 'open_area' };
  warnings?: Array<'vehicles' | 'slippery' | 'steps' | 'narrow' | 'low_light'>;
  from_node: string; to_node: string; floor_id?: string;
  confidence: 'high' | 'medium' | 'low';
  messageKey: string;                   // e.g. 'walk.straight'
  params: Record<string, string | number>;
};
```

### 7.2 Egocentric heading model
- Each edge has `bearing_deg` (direction of travel from `from` to `to`, 0–360 in the building's plan frame; reverse = +180). The **start checkpoint** declares which way the user faces (`facing_bearing_deg` or a described facing, e.g. "facing the reception desk").
- Turn at a node = normalise(`bearing_out − bearing_in`) into (−180, 180]. Classification: |Δ| < 25° straight; 25–60 slight; 60–120 left/right; 120–160 sharp; > 160 turn around. Positive = right (clockwise).
- Stairs/lifts: after a vertical connector, the user's facing is the connector's `exit_bearing_deg`. If unspecified, do **not** assume; use a neutral phrasing ("At the top, …") and ask the owner for data.

### 7.3 Merging and phrasing rules
- Merge collinear consecutive edges into one `walk` maneuver (sum lengths; propagate the worst `dim_quality`).
- **One instruction = at most one turn + one action.** Allowed combos: "Turn left and take the stairs", "Walk 25 m, then turn left". Do not chain 3+ actions.
- A `turn` immediately followed by a `stairs` at the same node becomes one combined instruction (matches the owner's example: "take a left to take the stairs to the next floor").
- Add a **`junction_hint`** after a vertical transition or at a corridor junction **only when the node has `arrival_view` data** ("A corridor opens straight ahead of you."). No data → no hint.
- Add a **`landmark_check`** at decision points when a landmark with side is available and the next step is a turn (e.g., "The notice board will be on your left.").
- **Arrival:** announce entrance and side if known.
- **Outdoors:** add `cross_road` warnings ("Cross carefully — vehicles use this road") when the edge is tagged; speak distances as metres, optionally with "about N steps" (setting).
- **Reverse-direction** routes use the same edges; derive turn labels from bearings, never by negating text.

### 7.4 Distance rounding for speech
Below 10 m: nearest 1 m (≥ 2 m); 10–50 m: nearest 5 m; 50–200 m: nearest 10 m; > 200 m: nearest 50 m. `dim_quality = unknown` → **no number**; use non-numeric phrasing ("Walk straight along the corridor until you reach the stairs"). `plan_scaled` → say "about". Never state fractional metres.

### 7.5 Message catalogue (ICU-style, per language)
`src/features/voice/i18n/messages.<lang>.json`, keys stable across languages. Core keys (extend as needed):

`walk.straight` · `walk.straight.unknown` · `walk.along` · `walk.about` · `turn.left` · `turn.right` · `turn.slight_left` · `turn.slight_right` · `turn.around` · `turn.left_then_walk` · `turn.right_then_walk` · `stairs.up` · `stairs.down` · `turn.left_stairs_up` · `turn.left_stairs_down` · `turn.right_stairs_up` · `turn.right_stairs_down` · `lift.up` · `lift.down` · `ramp.up` · `ramp.down` · `junction.opening_ahead` · `junction.opening_left` · `junction.opening_right` · `door.pass` · `building.enter` · `building.exit` · `landmark.left` · `landmark.right` · `landmark.ahead` · `cross.road` · `arrive.entrance` · `arrive.side.left` · `arrive.side.right` · `arrive.side.ahead` · `confirm.landmark` · `lost.prompt` · `reroute.ok` · `offroute` · `ready.prompt` · `repeat.ack` · `slower.ack` · `no_route` · `no_data.step`.

A starter catalogue with hi/kn/ml drafts and blank tcy/kok is in `templates/voice_phrase_pack.template.json`.

### 7.6 Localiser rules (why templates must be full sentences)
- **Word order differs**: Hindi/Konkani/Kannada/Malayalam/Tulu are verb-final; do not build sentences by concatenating English-ordered fragments. Each message key is a **complete sentence template per language**.
- **Case suffixes/inflection** (Dravidian especially): templates receive **pre-inflected forms** — `{place}`, `{place_gen}` (of), `{place_dat}` (to), `{place_loc}` (at), `{floor_ref}`, `{floor_ref_dat}`. Store these per place/floor in the i18n data (`inflections`). Reject a language's catalogue in CI if a template uses a case slot with no data.
- **Numbers**: pass digits to the UI text; for TTS, normalise to spoken words in the target language when the engine mishandles digits (Hindi/Kannada/Malayalam device voices often do). Maintain `numbers.<lang>.ts` for 0–1000.
- **Politeness**: Hindi uses the respectful imperative (आप-form: "चलिए"); Kannada "ಬನ್ನಿ/ನಡೆಯಿರಿ"; Malayalam polite "-ുക"; keep consistent across all keys.
- **Floor names**: use the building's real labels (Ground, First, Basement, …) from layout data; "next floor" / "previous floor" are allowed relative forms.
- **Left/right** words must be reviewed by native speakers per language; left/right confusion is a safety issue.

### 7.7 Worked example (English, Hindi, Kannada, Malayalam — all **draft, native review required**)

Route maneuvers (from the fictional fixture): `walk 25 → turn left + stairs up (1 floor) → junction hint (corridor ahead) → walk 10 → stairs up → arrive`.

| # | English | हिन्दी | ಕನ್ನಡ | മലയാളം |
|---|---|---|---|---|
| 1 | Walk 25 metres straight ahead. | सीधे 25 मीटर चलिए। | ನೇರವಾಗಿ 25 ಮೀಟರ್ ನಡೆಯಿರಿ. | നേരെ 25 മീറ്റർ നടക്കുക. |
| 2 | Turn left and take the stairs up to the next floor. | बाएँ मुड़िए और अगली मंज़िल के लिए सीढ़ियाँ चढ़िए। | ಎಡಕ್ಕೆ ತಿರುಗಿ, ಮುಂದಿನ ಮಹಡಿಗೆ ಮೆಟ್ಟಿಲುಗಳನ್ನು ಹತ್ತಿ. | ഇടത്തോട്ട് തിരിഞ്ഞ് പടികൾ കയറി അടുത്ത നിലയിലേക്ക് പോകുക. |
| 3 | A corridor opens straight ahead of you. | आपके सामने एक गलियारा खुलता है। | ನಿಮ್ಮ ಎದುರಿಗೆ ಒಂದು ಕಾರಿಡಾರ್ ತೆರೆದುಕೊಳ್ಳುತ್ತದೆ. | നിങ്ങളുടെ മുന്നിൽ ഒരു ഇടനാഴി തുറക്കും. |
| 4 | Walk 10 metres along it. | उसमें 10 मीटर चलिए। | ಅದರಲ್ಲಿ 10 ಮೀಟರ್ ನಡೆಯಿರಿ. | അതിലൂടെ 10 മീറ്റർ നടക്കുക. |
| 5 | Take the stairs in the corridor. | गलियारे की सीढ़ियाँ लीजिए। | ಕಾರಿಡಾರ್‌ನಲ್ಲಿರುವ ಮೆಟ್ಟಿಲುಗಳನ್ನು ಹತ್ತಿ. | ഇടനാഴിയിലെ പടികൾ കയറുക. |
| 6 | You have reached the entrance of Sanjosh Hall. | आप संजोश हॉल के प्रवेश द्वार पर पहुँच गए हैं। | ನೀವು ಸಂಜೋಷ್ ಹಾಲ್‌ನ ಪ್ರವೇಶದ್ವಾರದಲ್ಲಿದ್ದೀರಿ. | നിങ്ങൾ സഞ്ജോഷ് ഹാളിന്റെ പ്രവേശന കവാടത്തിൽ എത്തി. |

Tulu and Konkani rows are **intentionally absent**; see §8.

## 8. Tulu and Konkani content process (do not machine-guess)

1. Agent generates the **English source catalogue** and a spreadsheet/JSON with: key, English text, context note, placeholders, max length, and (where available) the hi/kn rendering as a *helper only*.
2. **Native speakers** (SJEC students/staff — recruit 2–3 per language for author + reviewer) fill Tulu (Kannada script + Latin transliteration) and Konkani (Kannada script, Devanagari, Latin as chosen) versions, including inflected place names and numbers.
3. Record audio: studio-quiet room, same speaker per language, fixed script, 44.1/48 kHz WAV → Opus/AAC. Segment design: full-sentence clips for fixed messages; **number clips** (0–20, then 25, 30 … 200 in steps of 5; plus 250, 300…), unit clip ("metres"), floor labels, **destination name clips** for every place the owner marks as voice-addressable.
4. Build manifest `public/audio/<lang>/manifest.json` (key → file, duration, speaker, review status).
5. Until a language reaches `review_status: native_reviewed`, the UI shows **Beta** and keeps the fallback chain: Tulu → Kannada → English; Konkani → Kannada/Hindi → English (user-configurable), always telling the user which language is actually being spoken.
6. Optional: pre-render Konkani fixed phrases with Indic Parler-TTS **after** native text is finalised, then have a native speaker audit the audio before release.

## 9. Walk progress model

State per session: `routeId`, `maneuverIndex`, `confidence` (`confirmed | estimated | unavailable`), `lastConfirmedNode`, `estimatedDistanceSinceConfirm_m`, `strideCalibration_m`, `language`, `rate`.

- **Stride calibration:** optional 10-step calibration ("Walk 10 normal steps and tap done") storing `stride_m` locally; default 0.65 m; shown as "approx".
- **Never auto-advance past** a stairs/lift/door/turn without a confirmation, QR scan or landmark check. Straight corridors may auto-prompt "You should be nearing the stairs" based on estimated distance.
- Confidence is visible (icon + label), never a precise live dot indoors.
- QR checkpoints resync instantly and reset estimates.
- Session survives app backgrounding/refresh (persist to IndexedDB) and can resume.
- Haptics (where supported): short pulse on new instruction; patterns for left (two short), right (one long), arrival (triple). Disabled by setting and when unsupported (iOS Safari has no Vibration API).

## 10. Audio UX rules
- Speak one short sentence at a time (≤ 12 words in English; keep proportional elsewhere).
- Interrupt/barge-in: tapping the mic or saying a command stops TTS immediately.
- Duck/pause on phone calls and when another audio session starts; resume prompts politely.
- Earphone/Bluetooth friendly: no assumptions about speaker; show a "Use earphones in noisy areas" tip once.
- Respect system silent mode with a visible "Sound is off" hint and automatic captions.
- Screen Wake Lock during active walk (with consent) to keep the page alive; release on stop/arrival.
- Show **what was heard** (editable) after every utterance; one tap to correct.
- Language switch mid-route re-renders remaining maneuvers in the new language without recalculating the route.
- Rate control 0.7×–1.3×; "slower" steps down by 0.15.

## 11. Privacy and security
- Microphone permission requested only on first tap of the mic, with a plain-language explanation. Camera for QR likewise.
- Default pipeline keeps audio **on the device/browser vendor's recogniser**; disclose that browser recognition may use the vendor's cloud. Server ASR (if ever enabled) is opt-in, disclosed, rate-limited, stores nothing.
- No audio, transcripts or location trails are stored by default. Optional "Help improve voice" is opt-in and collects only anonymised, short command transcripts the user explicitly submits via "Report a wrong phrase".
- No API keys in client; proxy functions validate input, limit size/rate, and never log audio.

## 12. Offline
- Instruction generation, NLU, lexicon, catalogues and (for Beta languages) audio packs work offline.
- Device TTS works offline when the voice is installed; browser ASR typically needs the network → in offline mode, voice input degrades to **touch chips + typed search**, with a clear banner. Spoken output continues.
- Audio packs are optional downloads per language with size shown, progress, and storage-eviction handling.

## 13. Data collection kit for Tulu/Konkani commands (owner runs this)
- Recruit ≥ 10 native speakers per language, mixed gender and accent.
- Each reads/records the **command list** (≈ 40 commands × 3 repetitions) and **place-name list** (every voice-addressable place) in quiet and corridor-noise conditions. Include natural code-mixed phrasing ("Admin block ge hogu…", transcribed as spoken — the speakers supply it).
- Store raw audio privately (not in the public repo), with consent forms; publish only the trained model/derived artefacts.
- The agent builds the recording web page (simple, local), the file naming scheme, and the training/eval scripts for the keyword-spotting model and the intent-test corpus.

## 14. Accessibility
Caption every utterance; support screen readers (live region for instructions, not duplicate audio when a screen reader is active — offer "Use screen reader instead of voice"); large-type mode; works with Switch/keyboard; haptic cues; high-contrast; slow-speech and repeat. Test with at least one low-vision and one hard-of-hearing user in WO-14.

## 15. Testing (see also `docs/07`)
- **Unit/golden:** maneuver generation and localised strings for every verified route in every language that has a catalogue; snapshot the text.
- **Property tests:** reverse routes; merging collinear edges; turn classification at 24°/26°/59°/61°/119°/121°…; rounding rules; null-distance handling.
- **NLU corpus:** ≥ 40 utterances per language (navigate, origin-only, destination-only, compound, commands, place disambiguation, code-mixed). Report intent accuracy and slot F1 per language. Provisional targets: hi/kn/ml/en intent ≥ 90%, slots ≥ 85% on clean text; Tulu/Konkani **command** intents ≥ 85% in supervised tests before the Beta label may be dropped (adjust after baseline).
- **ASR/TTS field tests:** 3+ real phones (Android mid-range, Android low-end, iPhone), corridor noise, earphones, each language.
- **Walk-through tests:** a person who does not know the building follows only the voice instructions for the golden routes; any hesitation is logged against the maneuver and fixed in data or phrasing.
- **Safety review:** native speakers check left/right, up/down, stairs/lift words in each language.

## 16. Open decisions for the owner (agent records defaults)
1. Which buildings/places are voice-addressable at launch (default: all places with verified layout).
2. Tulu/Konkani script preference and recruiting of speakers.
3. Whether a small serverless proxy is acceptable (default: not for P0).
4. Whether to pre-render Konkani with Indic Parler-TTS or record humans only (default: record humans; use TTS only for drafts).
5. Stride/step-count display ("about 35 steps") on or off by default (default: off).
