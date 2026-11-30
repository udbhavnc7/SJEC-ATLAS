# WO-00 visual review notes

**Source:** deployed SJEC ATLAS Pages site
**Viewports observed:** desktop 1440×900 and mobile 390×844
**Mode:** light theme for the main page inventory; current 3D view and existing map geometry preserved.

## Explore

- The 3D campus remains the main desktop canvas. The discovery/navigation panel occupies the left side, while the map mode switch and map controls float above the map.
- Some 3D labels compete for space; far-right scene/control content is close to the viewport edge at 1440×900. This is a presentation issue to address without moving campus buildings.
- Mobile Explore was opened at 390×844. The app adapts to the narrow view; this audit did not save a screenshot artifact or assert every interaction at this size.
- The 2D map rendered after an initial blank first-paint observation. The console reported missing map icons `office`, `gate`, `atm` and a Three.js shadow-mode warning, with no fatal map error observed.

## Search and details

- Search is a compact centered column with category filters and quick needs. Query `3502` returned both “Room 3502 — CS01 / NoSQL / SSCD Lab” and its canonical place entry.
- Building details selected the fifth floor and Room 3502 from its deep link, showing the room summary and SVG floor plan.
- Place, department and staff pages showed their current verification/sample states and did not invent hours or personal contact data.
- Settings displayed four mode choices and three palettes under each Light, Dark and Night theme family. Its long vertical settings content requires scrolling.

## Directory and saved views

- Directory layout was clean at desktop size. It displayed `Sports & Recreation (0)` even though sports ground/court entities appear in the map and canonical place data.
- Saved & Recent showed the empty state cleanly.

## Artifact limitation

The browser-control tool returned screenshots for inline visual inspection but did not expose a documented method to write those screenshot bytes into the repository. These notes are retained; no binary screenshots are included or claimed. Re-capture artifacts when a supported browser screenshot export is available.
