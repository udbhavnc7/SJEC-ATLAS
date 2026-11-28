# SJEC ATLAS — Deployment, Environment & Map Licensing Checklist

## 1. Environment Variables (`.env`)
Copy `.env.example` to `.env.local` for local dev and configure the same keys in **Vercel Project Settings -> Environment Variables**:
- `VITE_MAP_STYLE_LIGHT`: Licensed OpenStreetMap-compatible MapLibre style URL (default: OpenFreeMap Positron / Liberty).
- `VITE_MAP_STYLE_DARK`: Dark-mode MapLibre style URL.
- `VITE_MAP_STYLE_SATELLITE`: Optional licensed satellite imagery style URL (leave blank to cleanly hide the satellite toggle).
- `VITE_PUBLIC_BASE_URL`: Your production URL (e.g., `https://sjec-atlas.vercel.app`) used to generate scannable campus QR checkpoint codes.
- `VITE_DATA_SOURCE`: `local` (Phases 0–5) or `supabase` (Phase 6B).
- `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY`: Only needed in Phase 6B. NEVER put `service_role` keys in any `VITE_*` variable!

## 2. Map Data & Attribution Compliance
- OpenStreetMap data requires visible attribution: `© OpenStreetMap contributors`. MapLibre renders this automatically when the style's `sources.*.attribution` field is preserved — **never hide `.maplibregl-ctrl-attrib`**.
- Never scrape or cache proprietary Apple Maps or Google Maps raster tiles.
- Do not hotlink public `tile.openstreetmap.org` servers in high-traffic production; use a vector tile provider with clear free-tier limits (e.g., OpenFreeMap, Protomaps self-hosted PMTiles on Cloudflare R2, or MapTiler).

## 3. Deploying to Vercel (Static SPA)
1. Push repository to GitHub.
2. Import into Vercel (`Framework Preset: Vite`, `Build Command: npm run build`, `Output Directory: dist`).
3. Include a `vercel.json` SPA rewrite so deep links like `/building/bld-ab3` and `/place/plc-lassi-cafe` don't 404 on page reload:
```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

## 4. Printing & Deploying Campus QR Checkpoints (Phase 5)
1. Open SJEC ATLAS -> Settings / Navigation -> **QR Codes for Checkpoints**.
2. Confirm `Site Base URL` matches your deployed HTTPS domain (`https://...`).
3. Print durable laminated cards for: Main Gate, Building Entrances (AB-I, AB-II, AB-III, Admin), Staircase Landings, and Elevator Lobbies.
4. Scan each mounted card on both Android and iOS native cameras to verify it lands directly on `/?startNode=<node_id>` with `"Location confirmed"`.
