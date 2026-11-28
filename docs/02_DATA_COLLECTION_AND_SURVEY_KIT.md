# SJEC ATLAS — Campus Survey & Data Verification Kit

Use this kit during **Phase 2 & Phase 3** to replace sample placeholder records with verified SJEC campus data. Every verified record added to `src/data/` MUST include complete `verification` metadata.

---

## 1. Known Official Seed Records (PRD Section 19)

Start Phase 0–1 with these real SJEC anchors (marked `status: "needs_review"`, `origin: "official_sjec"` until physically walked and measured):

| Destination | Building | Floor | Room / Ref | Category |
|---|---|---|---|---|
| CS01 / NoSQL / SSCD Lab | Academic Block III (`bld-ab3`) | 5th Floor (`flr-ab3-5`) | Room `3502` | `lab` |
| Kalam Auditorium | Academic Block II (`bld-ab2`) | 5th Floor (`flr-ab2-5`) | — | `hall` |
| Spoorthi Conference Hall | Academic Block III (`bld-ab3`) | 7th Floor (`flr-ab3-7`) | — | `hall` |
| Fr Fred Memorial Hall | Academic Block I (`bld-ab1`) | Basement (`flr-ab1-b`) | — | `hall` |
| Prerana Hall | Academic Block III (`bld-ab3`) | Ground Floor (`flr-ab3-0`) | — | `hall` |

---

## 2. Survey Checklist A — Outdoor Campus (Phase 2)

Collect for each outdoor location:
- [ ] Main Gate & any secondary student/pedestrian gates (exact GPS lat/lng).
- [ ] Building footprints (GeoJSON polygon corners) for AB-I, AB-II, AB-III, Admin Block, Library, Hostels, Sports areas, Chapel, Food outlets.
- [ ] Primary and secondary entrances per building (note which entrances have ramps / step-free access).
- [ ] Walkable outdoor path junctions & intersections (note covered walkways for monsoon routing).
- [ ] Exact positions of: Lassi Cafe, Canteen, Cafeteria, Stationery Shop, Parking, Medical Room, ATM/Bank (if present).

---

## 3. Survey Checklist B — Indoor Floor Plan (Phase 3)

Repeat per building and per floor:
- [ ] Confirm SJEC's official floor naming (e.g., `Basement`, `Ground`, `1st`..`7th`).
- [ ] Obtain authorized floor plan reference or clean hallway sketch.
- [ ] Record every room: `roomNumber`, official `name`, `type` (`classroom` | `lab` | `office` | `restroom` | `hall`).
- [ ] Mark all vertical connectors with consistent IDs across floors:
  - Staircases (e.g., `ab3-stairs-east`, `ab3-stairs-west`)
  - Elevators (e.g., `ab3-lift-1`)
  - Ramps / skybridges / inter-block connectors (if any between AB-I, AB-II, AB-III).
- [ ] Export clean SVG into `public/floors/<building-slug>/<floor-slug>.svg` where each interactive room `<path>` or `<rect>` has `id="rm-<building>-<room>"`.

---

## 4. Survey Checklist C — Shops & Food Outlets (Phase 3)

Ask the shop operator directly (never guess):
- [ ] Confirmed display name & short description.
- [ ] Exact building/floor/landmark location.
- [ ] Written permission to list official phone number and/or WhatsApp number.
- [ ] Confirmed weekday & Saturday/Sunday hours.
- [ ] Confirmed menu/catalogue categories & items + verified INR prices (leave `price: null` if fluctuating/unconfirmed).
- [ ] Photo permission (if photographing storefront).
- [ ] Owner/contact person to notify when prices or hours change.

### Shop Record JSON Template
```json
{
  "id": "plc-lassi-cafe",
  "name": "Lassi Cafe",
  "category": "food",
  "shortDescription": "Campus beverage and snack counter.",
  "landmarkNote": "Exact landmark confirmed during survey",
  "contacts": [
    {
      "id": "cnt-lassi-phone",
      "type": "phone",
      "value": "+91XXXXXXXXXX",
      "displayLabel": "Shop Counter",
      "approvedForPublic": true
    }
  ],
  "hoursConfirmed": true,
  "hasMenu": true,
  "verification": {
    "status": "verified",
    "origin": "shop_confirmed",
    "source": "On-site interview with shop operator",
    "verifiedBy": "Team Member Name",
    "verifiedAt": "2026-12-01",
    "updatedAt": "2026-12-01"
  }
}
```

---

## 5. Survey Checklist D — Academic Departments & Staff (Phase 3)

Source exclusively from `https://sjec.ac.in/` and official department offices:
- [ ] Current official department name and abbreviation (do not reuse outdated lists).
- [ ] Department office building, floor, and room number.
- [ ] Official department email (`...@sjec.ac.in`) and published office extension/phone.
- [ ] Current Head of Department (HOD) and approved faculty list.
- [ ] For each staff record: Name, Designation, Official Email, Office Room, and **only** institutionally published or explicitly approved work phone/extension.
