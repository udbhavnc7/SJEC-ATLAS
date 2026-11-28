# Phase 5 — Positioning, QR Checkpoints & Wrong-Turn Recovery

**Goal:** Add practical, honest real-world campus positioning combining outdoor Browser Geolocation, QR checkpoint scanning & printable QR generation (inspired by `sjec-navigator`), optional step-based estimation, explicit 3-state Location Confidence UI, and reliable wrong-turn recovery.
**PRD Mapping:** Phase 5, Sections 8.2–8.5, `POS-01`, `POS-02`, `POS-03`, `POS-04`, `POS-05`.

---

## 1. Deliverables

### 1.1 Pure Positioning & Confidence State Machine (`src/engines/positioning/`)
- `confidenceMachine.ts`: Manages `UserPositionState` transitions cleanly:
  - `confirmed`: Triggered by scanning a verified QR checkpoint OR tapping a manual confirmation (`"I'm here"` / `"I'm on Floor X"`). Confidence degrades to `estimated` after sustained unconfirmed movement or elapsed drift threshold.
  - `estimated`: Triggered by outdoor GPS (within campus bounds) or step-counting between checkpoints. Tracks `accuracyMeters` / estimated drift distance.
  - `unavailable`: Initial default before permission, when GPS/camera is denied, or when GPS accuracy is too poor indoors (`accuracyMeters > 35m` inside a building).
- `gpsMapper.ts`: Maps outdoor `GeolocationCoordinates` to the nearest outdoor `RouteNode` / path segment when inside SJEC campus bounding box; flags `"You appear to be outside SJEC campus"` honestly if the user is testing remotely!
- `stepEstimator.ts`: Optional `DeviceMotion` accelerometer peak detector with configurable parameters (directly inspired by `sjec-navigator`):
  - `stepLengthMeters` (default `0.70 m`, adjustable `0.45 m – 1.00 m` in `0.05 m` increments)
  - `sensitivity` (`firm` | `normal` | `light`)
  - Manual `+1 step` fallback button when sensors are unavailable or denied (e.g., iOS permission declined or desktop testing).
  - **Strict Honesty Rule:** Step estimation ONLY advances an `estimated` progress indicator along the current active route segment — it NEVER claims `confirmed` precision or triggers automatic indoor rerouting.

### 1.2 Outdoor GPS Flow (`POS-01`)
- Request `navigator.geolocation` ONLY after the user taps `Locate Me` or `Use my current location`.
- Display a friendly pre-permission sheet explaining *why* location is used and confirming location history is never stored.
- Provide instant one-tap `"Pick starting point manually"` fallback if denied or unavailable.

### 1.3 QR Checkpoint Ecosystem (`POS-03`, inspired by `sjec-navigator`)
- **Deep-Link Anchor Handling:** Opening `/?startNode=<node_id>` (from the phone's native camera scanning a printed campus QR) immediately sets `UserPositionState` to `confirmed` at that exact building/floor node and either:
  - Starts/resumes active navigation from that node if a destination is already active, OR
  - Opens a quick `"You are at <Node Label> — Where would you like to go?"` sheet.
- **In-App QR Scanner Modal (`src/components/navigation/QrScannerModal.tsx`):**
  - Uses lightweight browser QR scanning (`html5-qrcode` or `BarcodeDetector` with fallback) gated behind an explicit camera permission prompt.
  - Parses valid SJEC ATLAS checkpoint URLs/codes and updates position to `confirmed`.
- **Printable QR Generator Utility (`src/components/navigation/QrDirectoryModal.tsx`):**
  - Accessible from Settings / Navigation tools (matching `sjec-navigator`'s `"QR codes for every place"` feature).
  - Generates clean, printable QR cards (using `qrcode` library) for every `RouteNode` with `qrCheckpointCode`, displaying building, floor, node label, and configurable production base URL so the team can print and mount real checkpoints across SJEC!

### 1.4 Honest Confidence HUD & Wrong-Turn Recovery (`POS-04`, `POS-05`)
- **Visual Confidence Indicator:**
  - `Confirmed` -> Emerald pill + solid marker (`"Confirmed at AB-III Floor 5 Stairs"`).
  - `Estimated` -> Amber pill + translucent uncertainty halo (`"Estimated position — scan a QR or tap a landmark to confirm"`).
  - `Unavailable` -> Neutral slate pill (`"Location unavailable — tap to set position"`).
- **Wrong-Turn Recovery Modal (`"I'm lost / Confirm location"`):**
  Always 1 tap away in Active Navigation:
  1. **Scan nearby QR checkpoint** (primary fastest recovery).
  2. **Confirm floor** (`"I'm on Ground"`, `"I'm on Floor 5"`, etc.) + **Tap nearby verified landmark/room**.
  3. Immediately sets `confidence: 'confirmed'` on the chosen node, recalculates the A* route to the destination, and announces the updated next instruction clearly.

---

## 2. Acceptance Criteria
- [ ] Unit tests verify confidence transitions (`confirmed -> estimated -> unavailable`), out-of-campus GPS handling, and QR deep-link parsing.
- [ ] Scanning or visiting `/?startNode=node-ab3-main-ent` immediately anchors the user with `Confirmed` status.
- [ ] Printable QR generator produces valid scannable QR codes for all checkpoint nodes.
- [ ] Step calibration controls (`step length`, `sensitivity`, `+1 step`) work cleanly and never claim exact indoor GPS precision.
- [ ] `"I'm lost"` recovery flow cleanly re-anchors and reroutes from any confirmed landmark or floor.
