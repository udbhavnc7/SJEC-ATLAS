/**
 * Generates the printable QR checkpoint sheet for every route node that has a
 * `qrCheckpointCode`.
 *
 * Usage:
 *   npm run generate:qr -- https://<org>.github.io/SJEC-ATLAS/
 *
 * Falls back to `ATLAS_PUBLIC_BASE_URL` / `VITE_PUBLIC_BASE_URL`, then to a
 * clearly-marked placeholder origin so a forgotten argument can never produce
 * codes that silently point at a real but wrong host.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildings } from '../src/data/buildings';
import { floors } from '../src/data/floors';
import { routeNodes } from '../src/data/routeGraph';
import {
  buildQrCheckpointCards,
  renderQrCheckpointSheet,
} from '../src/engines/positioning/qrCheckpoints';

const PLACEHOLDER_BASE_URL = 'https://sjec-atlas.example.in/';
const baseUrl =
  process.argv[2] ??
  process.env.ATLAS_PUBLIC_BASE_URL ??
  process.env.VITE_PUBLIC_BASE_URL ??
  PLACEHOLDER_BASE_URL;

if (baseUrl.includes('example.in')) {
  console.warn(
    '⚠  Using the placeholder base URL. Re-run with your deployed origin before printing:\n' +
      '   npm run generate:qr -- https://<org>.github.io/SJEC-ATLAS/'
  );
}

const cards = buildQrCheckpointCards(routeNodes, buildings, floors, { baseUrl });
const generatedAt = new Date().toISOString().slice(0, 10);
const html = renderQrCheckpointSheet(cards, { generatedAt });

const outputPath = resolve('public/qr-checkpoints.html');
mkdirSync(resolve('public'), { recursive: true });
writeFileSync(outputPath, html, 'utf8');

const statusCounts = cards.reduce<Record<string, number>>((accumulator, card) => {
  accumulator[card.status] = (accumulator[card.status] ?? 0) + 1;
  return accumulator;
}, {});

console.log(`Wrote public/qr-checkpoints.html (${cards.length} checkpoints)`);
for (const [status, count] of Object.entries(statusCounts)) {
  console.log(`  ${status}: ${count}`);
}
