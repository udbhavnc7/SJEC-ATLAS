---
trigger: always_on
description: Strict rules governing data verification metadata, anti-fabrication, shop menus, and staff contact privacy.
---

# Data Truthfulness, Verification & Privacy Rules

## 1. Anti-Fabrication Policy
SJEC ATLAS is a trust-first campus utility. Fake data destroys student trust.
- **Sample data labeling:** During Phases 0–2 (before physical campus surveys are imported), sample/placeholder records MUST have `verificationStatus: "unverified"` and `dataOrigin: "sample_placeholder"`, and the UI MUST visibly display a subtle `"Sample data"` or `"Unverified"` badge.
- **Never invent real-world facts:**
  - Do NOT fabricate prices for Lassi Cafe, Canteen, Cafeteria, or Stationery Shop. Use `price: null` -> render `"Price not verified"`.
  - Do NOT fabricate phone numbers or WhatsApp numbers. Use `contacts: []` or only approved entries.
  - Do NOT fabricate opening hours. Render `"Hours not confirmed"`.
  - Do NOT invent SJEC faculty names, personal mobile numbers, or outdated department codes.
  - Do NOT label a route `"Step-free"` or `"Covered"` unless every edge in that path has verified `stepFree: true` / `covered: true` metadata.

## 2. Seed Records Allowed From Official SJEC Sources (Still Subject to Survey Verification)
From PRD Section 19, these destinations may be seeded with `verificationStatus: "needs_review"` and source `"SJEC Official Website (pending physical survey)"`:
- **CS01 / NoSQL / SSCD Lab** — Academic Block III, 5th Floor, Room 3502
- **Kalam Auditorium** — Academic Block II, 5th Floor
- **Spoorthi Conference Hall** — Academic Block III, 7th Floor
- **Fr Fred Memorial Hall** — Academic Block I, Basement
- **Prerana Hall** — Academic Block III, Ground Floor

## 3. Contact & Privacy UI Rules
- **Telephone links:** Render `<a href="tel:...">` ONLY when an approved public/official phone number exists.
- **WhatsApp links:** Render `https://wa.me/...` ONLY when `channel === "whatsapp"` AND `approvedForPublic === true`.
- **No dead buttons:** If a place or staff member has no published phone number, OMIT the Call button completely. Offer `"Email Department"` or `"Get Directions"` instead.
- **Staff privacy:** Staff records support `officialEmail` and `approvedWorkPhone`. Never add fields for personal mobile numbers or home addresses.

## 4. Location Permission & Telemetry Privacy
- Request Browser Geolocation or Camera (QR) permission **only** when the user explicitly clicks a location/scan trigger, preceded by a short plain-language explanation.
- Never silently track or persist continuous user GPS trails.
