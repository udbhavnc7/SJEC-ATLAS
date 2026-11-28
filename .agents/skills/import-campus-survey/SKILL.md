---
name: import-campus-survey
description: Imports verified SJEC campus survey data (from CSVs, SJEC_ATLAS_Field_Survey_Workbook.xlsx, or SVG floor plans) into src/data/ and public/floors/, enforcing strict schema, privacy, and zero-fabrication rules.
---

# Import Surveyed Campus Data into SJEC ATLAS

Follow these steps whenever the user supplies new campus survey rows, shop menus, department details, or traced floor-plan SVGs:

1. **Audit Before Writing:**
   - Check every shop item: if a price is blank or unconfirmed, set `price: null` (never invent or guess INR prices).
   - Check every contact: reject private personal staff mobile numbers; only set `approvedForPublic: true` when explicitly confirmed.
   - Check `VerificationMeta`: stamp accurate `status` (`verified` | `needs_review` | `unverified`), `origin`, `source`, `verifiedBy`, `verifiedAt`, and `updatedAt`.
2. **Update Canonical Modules Only:**
   - Update `src/data/buildings.ts`, `floors.ts`, `rooms.ts`, `places.ts`, `menus.ts`, `departments.ts`, `staff.ts`, `routeGraph.ts`, and `aliases.ts` using deterministic slug IDs.
   - Never duplicate place info across UI files.
3. **Verify SVG Bindings (if floors changed):**
   - Ensure every interactive room shape in `public/floors/<bld>/<flr>.svg` has `id="rm-..."` and `data-room-id="rm-..."` matching `src/data/rooms.ts`.
4. **Run Validation Suite:**
   - Execute `npx tsx scripts/validate-data.ts` (or `npm run validate:data`), `npx tsc --noEmit`, and `npm test`.
   - Report the updated **Campus Verification Coverage** summary to the user.
