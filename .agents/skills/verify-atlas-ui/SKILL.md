---
name: verify-atlas-ui
description: Audits SJEC ATLAS UI screens in the browser for mobile/desktop responsiveness, dark mode, accessibility, canonical data consistency, and anti-fabrication compliance. Use after completing UI phases or before committing a sprint.
---

# Verify SJEC ATLAS UI & Truthfulness Compliance

Run this structured QA audit against the running Vite dev server (`npm run dev`).

## 1. Visual & Responsive Audit (Browser Tool)
Capture screenshots and inspect both **Mobile (`390×844`)** and **Desktop (`1440×900`)** across **Light** and **Dark** themes for:
- **Explore:** Map visible immediately, floating search bar accessible, category chips filter both pins and list, tapping a pin opens compact preview without overflowing screen.
- **Search:** Fuzzy match (`"3502"`, `"NoSQL"`, `"CSE"`, `"printing"`, `"lunch"`), alias/need-tag results show destination name, category, building/floor, and verification badge.
- **Canonical Place / Shop Details:** Verify opening the same place from Map, Search, and Directory loads the identical record. Verify `"Price not verified"` / `"Hours not confirmed"` display cleanly; verify NO disabled/fake Call buttons exist when no approved phone is present.
- **Directory, Department & Staff:** Official institutional contacts only; no personal mobile placeholders.
- **Building & Indoor Floor Viewer:** Floor switcher preserves context, room click highlights room and shows details, pan/zoom controls are usable on mobile.
- **Route Preview & Active Navigation:** Clear outdoor->indoor transition, floor transitions visible, honest location confidence badge (`Confirmed` / `Estimated` / `Unavailable`), `"I'm lost"` button reachable with one thumb.

## 2. Technical Checks
- Zero console errors or uncaught promise rejections.
- Zero horizontal scrollbars on `390px` width.
- Every icon-only button has a non-empty `aria-label`.
- Run `npx tsc --noEmit`, `npm test`, `npm run validate:data`, and `npm run build`.

## 3. Report Output
Produce a concise pass/fail checklist grouped by **Critical Blockers**, **UX Polish**, and **Truthfulness/Privacy Compliance**, and fix any Critical Blockers immediately.
