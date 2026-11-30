import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { buildCheckpointUrl } from '../src/engines/positioning/qrCheckpoints';
import { encodeQr, qrMatrixToSvg } from '../src/engines/positioning/qrEncoder';
import { checkQrBaseUrl } from '../src/engines/layouts/qrPolicy';
import { readLayoutFile } from './lib/layoutFiles';

const input = process.argv[2];
const output = resolve(process.argv[3] ?? 'generated/qr/layout-checkpoints.html');
const baseUrlCheck = checkQrBaseUrl(process.env.QR_BASE_URL);
if (baseUrlCheck.error) {
  console.error(baseUrlCheck.error);
  process.exit(1);
}
const baseUrl = baseUrlCheck.normalizedUrl!;
if (baseUrlCheck.warning) console.warn(`Warning: ${baseUrlCheck.warning}`);
if (!input) {
  console.error('Usage: QR_BASE_URL=https://stable.example npm run layout:qr -- <layout.yaml> [output.html]');
  process.exit(1);
}

const { layout, result } = readLayoutFile(input);
if (layout?.fictional) {
  console.error('Fictional fixtures cannot produce printable QR checkpoints.');
  process.exit(1);
}
if (!layout || !result.valid) {
  console.error(result.issues.map(({ severity, code, path, message }) => `${severity.toUpperCase()} ${code} ${path}: ${message}`).join('\n'));
  process.exit(1);
}
const checkpoints = layout.nodes.flatMap((node) =>
  node.checkpoint
    ? [{
        label: node.checkpoint.display_name,
        code: node.checkpoint.id,
        floor: node.floor_id ? layout.floors.find((floor) => floor.id === node.floor_id)?.label ?? node.floor_id : 'Outdoor',
        url: buildCheckpointUrl(baseUrl, node.id),
      }]
    : []
);
if (!checkpoints.length) {
  console.error('This layout has no checkpoint definitions; no QR sheet was generated.');
  process.exit(1);
}
const escape = (value: string) => value.replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]!));
const cards = checkpoints.map((checkpoint) => {
  const svg = qrMatrixToSvg(encodeQr(checkpoint.url), { moduleSize: 5, label: `QR checkpoint ${checkpoint.code}` });
  return `<article><div class="qr">${svg}</div><div><h2>${escape(checkpoint.label)}</h2><p>${escape(layout.building.id)} · ${escape(checkpoint.floor)}</p><p>Checkpoint: ${escape(checkpoint.code)}</p><small>Draft layout checkpoint · verify placement before mounting</small></div></article>`;
}).join('\n');
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>SJEC ATLAS · ${escape(layout.building.id)} QR checkpoints</title><style>@page{size:A4;margin:14mm}body{font:15px/1.4 Arial,sans-serif;color:#15202b}h1{font-size:22px}article{display:flex;align-items:center;gap:20px;padding:18px 0;border-bottom:1px solid #bbb;break-inside:avoid}.qr{width:172px;flex:none}.qr svg{width:100%;height:auto}h2{margin:0 0 7px}p{margin:4px 0}small{color:#8a4b08}.draft{padding:10px;background:#fff2d4}</style></head><body><h1>SJEC ATLAS — ${escape(layout.building.id)} checkpoints</h1><p class="draft">Draft layout checkpoint codes. Verify physical placement and route data before mounting or publishing.</p>${cards}</body></html>`;
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, html, 'utf8');
console.log(`Wrote print-ready sheet: ${output} (${checkpoints.length} checkpoint(s)).`);
