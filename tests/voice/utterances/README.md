# Voice utterance corpora

Tagged utterances used by the WO-09 NLU tests. Each file has the same shape:

```json
{
  "language": "en",
  "reviewStatus": "source | draft | native-reviewed",
  "utterances": [
    {
      "id": "en-nav-001",
      "text": "Take me from the Admin Block main entrance to Sanjosh Hall",
      "intent": "navigate",
      "originNode": "node-admin-main-ent",
      "destinationNode": "node-admin-sanjosh-hall",
      "expectBand": "high",
      "tags": ["navigate_compound"]
    }
  ]
}
```

Fields:

- **id** — stable test id.
- **text** — exactly what the test feeds to `parseNlu`.
- **intent** — expected `NluResult.intent`.
- **originNode / destinationNode** — expected canonical `routeNodeId`, not an English label. This catches name drift and accidental approximate routes.
- **category** — expected nearest-category key for `find_nearest`.
- **languageTarget** — expected target for `change_language`.
- **expectBand** — optional confidence band assertion (`high`, `medium`, `low`).
- **expectAmbiguous / minCandidates** — optional disambiguation assertion.
- **tags** — one or more WO-09 corpus tags. Every corpus must cover:
  `navigate_compound`, `origin_only`, `destination_only`, `nearest`,
  `commands`, `confirm`, `disambiguation`, `code_mixed`, `noisy_asr`.

## Corpus size

| File | Utterances | Review status |
| --- | --- | --- |
| `en.json` | 53 | `source` |
| `hi.json` | 50 | `draft` |
| `kn.json` | 50 | `draft` |
| `ml.json` | 50 | `draft` |

## Review status

| File | Status | Notes |
| --- | --- | --- |
| `en.json` | `source` | Authored against the canonical English campus records. |
| `hi.json` | `draft` | Hindi command grammar and transliterated canonical names. Needs a native-speaker review before being called verified. |
| `kn.json` | `draft` | Kannada command grammar and transliterated canonical names. Needs a native-speaker review before being called verified. |
| `ml.json` | `draft` | Malayalam command grammar and transliterated canonical names. Needs a native-speaker review before being called verified. |

The Indic-language place strings are **transliterations of the canonical English
names** (for example `ಸಂಜೋಶ್ ಹಾಲ್` for “Sanjosh Hall”), not invented native
translations. The lexicon itself is built from `places`, `buildings`, `rooms`,
`departments`, `aliases` and `routeNodes`; no name is maintained twice.

## Tulu and Konkani are intentionally absent

There is no trustworthy browser recogniser for Tulu or Konkani in this project,
and no native-speaker-authored command corpus exists yet. WO-09 therefore keeps
these languages at **command level only**:

- Tulu uses the Kannada grammar/recogniser as a proxy.
- Konkani uses the Hindi grammar/recogniser as a proxy.
- Both expose canonical touch chips (`VOICE_TOUCH_CHIP_IDS`) for places.

Adding `tcy.json` or `kok.json` before native review would fabricate language
data, so those files are deliberately not created. This is the honest fallback,
not a completed native-language experience.

## Running

```bash
npx vitest run tests/voice/nluCorpus.test.ts
```

The acceptance utterance for every reviewed language must resolve:

`node-admin-main-ent` → `node-admin-sanjosh-hall`

in the **high** band, with `ambiguous: false`. If a change breaks that, the test
fails before a route preview can be shown.
