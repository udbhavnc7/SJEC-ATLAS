# SJEC ATLAS V2 — Hand-off Pack

## How to use with Codex or Antigravity
1. Copy this folder's contents into your repo: `AGENTS.md` → repo root; `docs/`, `templates/`, `fixtures/` → e.g. `docs/atlas-v2/` (keep relative links working or adjust paths).
2. Commit on a new branch (e.g. `v2/handoff`).
3. Start an agent session, paste the **Kickoff prompt** from `docs/08_WORK_ORDERS.md`, then: **"Execute WO-00."**
4. Review the report, then run WO-01, WO-02, … one at a time. The voice/layout track (WO-05→10) and replica track (WO-11→12) can run in parallel after WO-04 on separate branches.

## What you must supply later (the agent will never invent these)
| What | Template | Needed for |
|---|---|---|
| Building layouts / route walkthroughs | `templates/building_layout.template.yaml`, `templates/walkthrough_narrative.template.md`, `templates/survey_walkthrough_sheet.md` | Exact voice directions (WO-06/07/10) |
| Photos, tree inventory, measurements, logo | `templates/visual_capture_checklist.md` | Replica look (WO-11/12) |
| Tulu & Konkani wording + audio, native reviewers | `docs/04 §8, §13`, `templates/voice_phrase_pack.template.json` | Six-language voice |
| Names of places in all six languages + spoken variants | layout template `names`, `spoken_variants` | Voice recognition of place names |
| Stable domain/short-link for QR codes | `docs/02 §6` | Printing QR codes safely |

## Contents
```
AGENTS.md
docs/01_MASTER_PRD_V2.md … docs/08_WORK_ORDERS.md
templates/  (layout YAML, walkthrough, survey sheet, visual capture checklist, voice phrase pack)
fixtures/   (FICTIONAL test route — never ship)
```
