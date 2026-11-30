# Building layout intake

The layout pipeline is prepared for one source deck per canonical building. No PPT/PPTX deck was included in the current workspace, so this work order does not change any real building floors or room positions.

## When a building deck is supplied

1. Identify the canonical building ID from `src/data/buildings.ts`; use that ID in the layout file.
2. Inventory every slide that contains a floor plan. For each floor record, save the deck filename, exact slide number, and slide title in `floors[].plan_source`. Keep the original deck available as the source artifact.
3. Read the floor label and room names from that floor's own slide. Similar drawings can share a geometry reference only when the deck supports it; record floor-specific rooms, labs, halls, and offices separately.
4. Trace corridors, entrances, room doors, stairs, lifts, and durable landmarks from the plan. Keep unreadable labels and unclear connections as questions; don't infer them from nearby floors.
5. Use existing canonical `place_id` values. Add no parallel room or building identities. Unknown distances remain `null`; dimensions retain their `measured`, `stepped`, `plan_scaled`, or `unknown` quality.
6. Keep the imported layout at draft status until a person verifies the plan and route on site.

The `source` object identifies the deck as a whole. Each floor has its own `plan_source`, so a later report can point back to the exact slide even when a building has many floors. Optional hashes help detect a changed deck; they do not imply that a plan was verified.

## Commands

```sh
npm run layout:validate -- data/layouts/<building-id>.layout.yaml
npm run layout:report -- data/layouts/<building-id>.layout.yaml
npm run layout:narrative -- "From <origin> to <destination>: walk ...; arrive at ..."
```

`layout:report` writes the additive graph adapter output, draft English route files, and an intake report under `generated/`. The report includes floor-to-slide coverage, validation warnings, unknown-length edges, unreachable destinations, and reverse-route gaps. It does not publish the generated graph into the live campus route graph.

To print QR checkpoints, set `QR_BASE_URL` to the stable HTTPS app URL first:

```sh
QR_BASE_URL=https://atlas.sjec.ac.in/ npm run layout:qr -- data/layouts/<building-id>.layout.yaml
```

The generator refuses to run without a base URL, rejects fictional fixtures, and warns when the URL uses GitHub Pages.

The narrative helper emits a draft segmentation and explicit questions for missing direction, floor, connector, or destination details. It is a review aid; it does not certify a route or silently fill gaps.
