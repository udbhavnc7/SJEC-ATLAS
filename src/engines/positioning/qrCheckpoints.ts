import type {
  Building,
  Floor,
  RouteNode,
  VerificationStatus,
} from '../../types/atlas';
import { encodeQr, qrMatrixToSvg } from './qrEncoder';

export interface QrCheckpointCard {
  nodeId: string;
  nodeLabel: string;
  checkpointCode: string;
  buildingLabel: string;
  floorLabel: string;
  url: string;
  svg: string;
  status: VerificationStatus;
  statusLabel: string;
}

export interface QrCheckpointCardOptions {
  /** Production origin + base path, e.g. `https://org.github.io/SJEC-ATLAS/`. */
  baseUrl: string;
  /** Optional allowlist for a specific print run. */
  nodeIds?: readonly string[];
  moduleSize?: number;
}

export interface QrCheckpointSheetOptions {
  title?: string;
  subtitle?: string;
  generatedAt?: string;
  /** When false, only verified checkpoints are printed. Defaults to true. */
  includeUnverified?: boolean;
}

const STATUS_LABELS: Record<VerificationStatus, string> = {
  verified: 'Verified',
  needs_review: 'Needs review',
  unverified: 'Unverified',
  temporarily_unavailable: 'Temporarily unavailable',
};

const STATUS_ORDER: Record<VerificationStatus, number> = {
  verified: 0,
  needs_review: 1,
  unverified: 2,
  temporarily_unavailable: 3,
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

/**
 * Builds the deep link a printed checkpoint opens:
 * `/?startNode=<node-id>` (the format parsed by `parseQrCheckpointInput`).
 */
export function buildCheckpointUrl(baseUrl: string, nodeId: string): string {
  const trimmed = baseUrl.trim();
  if (!trimmed) throw new Error('A base URL is required to build checkpoint links.');

  const withoutHash = trimmed.split('#')[0];
  const withoutQuery = withoutHash.split('?')[0];
  const withSlash = withoutQuery.endsWith('/') ? withoutQuery : `${withoutQuery}/`;
  return `${withSlash}?startNode=${encodeURIComponent(nodeId)}`;
}

function buildingLabelFor(node: RouteNode, buildings: Building[]): string {
  if (!node.buildingId) return 'Campus';
  const building = buildings.find((candidate) => candidate.id === node.buildingId);
  return building ? `${building.abbreviation} — ${building.name}` : node.buildingId;
}

function floorLabelFor(node: RouteNode, floors: Floor[]): string {
  if (!node.floorId) return 'Outdoor';
  const floor = floors.find((candidate) => candidate.id === node.floorId);
  return floor ? `${floor.shortLabel} · ${floor.label}` : node.floorId;
}

function floorOrderFor(node: RouteNode, floors: Floor[]): number {
  if (!node.floorId) return -1;
  return floors.find((floor) => floor.id === node.floorId)?.levelOrder ?? 0;
}

/**
 * Creates printable checkpoint cards for every node that carries a
 * `qrCheckpointCode`. Ordering is deterministic (verified first, then building,
 * floor, label) so regenerated sheets are diff-friendly.
 */
export function buildQrCheckpointCards(
  nodes: RouteNode[],
  buildings: Building[],
  floors: Floor[],
  options: QrCheckpointCardOptions
): QrCheckpointCard[] {
  const allowlist = options.nodeIds ? new Set(options.nodeIds) : null;

  const cards: CardWithSortKey[] = nodes
    .filter((node) => Boolean(node.qrCheckpointCode))
    .filter((node) => !allowlist || allowlist.has(node.id))
    .map((node) => {
      const url = buildCheckpointUrl(options.baseUrl, node.id);
      const matrix = encodeQr(url);
      const status = node.verification.status;
      const buildingLabel = buildingLabelFor(node, buildings);

      return {
        nodeId: node.id,
        nodeLabel: node.label,
        checkpointCode: node.qrCheckpointCode!,
        buildingLabel,
        floorLabel: floorLabelFor(node, floors),
        url,
        svg: qrMatrixToSvg(matrix, {
          moduleSize: options.moduleSize ?? 4,
          label: `QR checkpoint ${node.qrCheckpointCode} at ${node.label}`,
        }),
        status,
        statusLabel: STATUS_LABELS[status],
        sortKey: `${STATUS_ORDER[status]}:${buildingLabel}:${floorOrderFor(
          node,
          floors
        )}:${node.label}`,
      };
    });

  return cards
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .map((card) => {
      const { sortKey, ...rest } = card;
      void sortKey;
      return rest;
    });
}

interface CardWithSortKey extends QrCheckpointCard {
  sortKey: string;
}

/**
 * Renders a complete, self-contained A4 print sheet. No scripts, no external
 * assets — safe to open locally, print, laminate, and mount.
 */
export function renderQrCheckpointSheet(
  cards: QrCheckpointCard[],
  options: QrCheckpointSheetOptions = {}
): string {
  const includeUnverified = options.includeUnverified ?? true;
  const printable = includeUnverified
    ? cards
    : cards.filter((card) => card.status === 'verified');
  const title = options.title ?? 'SJEC ATLAS — QR Checkpoints';
  const subtitle =
    options.subtitle ??
    'Scan a card with the phone camera to open SJEC ATLAS anchored at that exact campus node.';
  const generatedAt = options.generatedAt ?? new Date().toISOString().slice(0, 10);

  const counts = printable.reduce<Record<string, number>>((accumulator, card) => {
    accumulator[card.status] = (accumulator[card.status] ?? 0) + 1;
    return accumulator;
  }, {});

  const legend = (Object.keys(STATUS_LABELS) as VerificationStatus[])
    .filter((status) => (counts[status] ?? 0) > 0)
    .map(
      (status) =>
        `<span class="legend-item" data-status="${status}"><span class="dot"></span>${escapeHtml(
          STATUS_LABELS[status]
        )}: ${counts[status]}</span>`
    )
    .join('');

  const cardsHtml = printable
    .map(
      (card) => `<article class="card" data-node-id="${escapeHtml(
        card.nodeId
      )}" data-status="${card.status}">
  <div class="qr">${card.svg}</div>
  <div class="details">
    <p class="eyebrow">${escapeHtml(card.buildingLabel)}</p>
    <h2>${escapeHtml(card.nodeLabel)}</h2>
    <p class="floor">${escapeHtml(card.floorLabel)}</p>
    <p class="code">${escapeHtml(card.checkpointCode)}</p>
    <span class="status status-${card.status}">${escapeHtml(card.statusLabel)}</span>
    <p class="url">${escapeHtml(card.url)}</p>
  </div>
</article>`
    )
    .join('\n');

  const emptyState = printable.length
    ? ''
    : '<p class="empty">No checkpoints match this print run. Add a <code>qrCheckpointCode</code> to a route node first.</p>';

  const unverifiedNotice = printable.some(
    (card) => card.status !== 'verified'
  )
    ? '<p class="notice"><strong>Do not mount unverified cards.</strong> Cards marked <em>Needs review</em> or <em>Unverified</em> are generated from survey-pending data. Confirm the physical location and node label during the campus survey before printing permanent signage.</p>'
    : '';

  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  :root {
    color-scheme: light;
    --ink: #0b1120;
    --muted: #475569;
    --line: #cbd5e1;
    --accent: #2563eb;
    --verified: #15803d;
    --review: #b45309;
    --unverified: #475569;
    --unavailable: #b91c1c;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 24px;
    background: #f1f5f9;
    color: var(--ink);
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
    line-height: 1.45;
  }
  header { max-width: 190mm; margin: 0 auto 16px; }
  h1 { margin: 0 0 4px; font-size: 22px; letter-spacing: -0.02em; }
  .subtitle { margin: 0 0 10px; color: var(--muted); font-size: 13px; }
  .legend { display: flex; flex-wrap: wrap; gap: 12px; font-size: 11px; color: var(--muted); }
  .legend-item { display: inline-flex; align-items: center; gap: 5px; }
  .dot { width: 8px; height: 8px; border-radius: 999px; background: var(--unverified); }
  .legend-item[data-status="verified"] .dot { background: var(--verified); }
  .legend-item[data-status="needs_review"] .dot { background: var(--review); }
  .legend-item[data-status="temporarily_unavailable"] .dot { background: var(--unavailable); }
  .grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8mm;
    max-width: 190mm;
    margin: 0 auto;
  }
  .card {
    display: flex;
    gap: 4mm;
    align-items: center;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: #fff;
    padding: 4mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .qr { flex: 0 0 34mm; width: 34mm; }
  .qr svg { display: block; width: 100%; height: auto; }
  .details { min-width: 0; }
  .eyebrow {
    margin: 0 0 2px;
    font-size: 8.5px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--accent);
  }
  h2 { margin: 0 0 2px; font-size: 13px; line-height: 1.25; }
  .floor { margin: 0 0 4px; font-size: 10.5px; color: var(--muted); }
  .code {
    margin: 0 0 5px;
    font-family: ui-monospace, "SFMono-Regular", Consolas, monospace;
    font-size: 9.5px;
    color: var(--muted);
  }
  .status {
    display: inline-block;
    border-radius: 999px;
    padding: 1px 7px;
    font-size: 8.5px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: #fff;
    background: var(--unverified);
  }
  .status-verified { background: var(--verified); }
  .status-needs_review { background: var(--review); }
  .status-unverified { background: var(--unverified); }
  .status-temporarily_unavailable { background: var(--unavailable); }
  .url {
    margin: 5px 0 0;
    font-size: 7.5px;
    line-height: 1.3;
    color: #64748b;
    overflow-wrap: anywhere;
  }
  .notice {
    max-width: 190mm;
    margin: 12px auto 0;
    border-left: 3px solid var(--review);
    background: #fffbeb;
    padding: 8px 10px;
    font-size: 11px;
    color: #78350f;
  }
  .notice p { margin: 0; }
  .empty { max-width: 190mm; margin: 24px auto; color: var(--muted); }
  footer {
    max-width: 190mm;
    margin: 14px auto 0;
    font-size: 10px;
    color: var(--muted);
  }
  @page { size: A4 portrait; margin: 10mm; }
  @media print {
    body { background: #fff; padding: 0; }
    .card { box-shadow: none; }
    .notice { background: #fff; }
  }
</style>
</head>
<body>
<header>
  <h1>${escapeHtml(title)}</h1>
  <p class="subtitle">${escapeHtml(subtitle)}</p>
  <div class="legend">${legend}<span class="legend-item">Generated ${escapeHtml(
    generatedAt
  )}</span></div>
</header>
<main class="grid">
${cardsHtml}
</main>
${emptyState}
${unverifiedNotice}
<footer>
  <p>Checkpoint links use <code>?startNode=&lt;node-id&gt;</code>. Each code is encoded at error-correction level M with a 4-module quiet zone; print at 100% scale and keep the white border clear of tape or lamination bubbles.</p>
</footer>
</body>
</html>
`;
}
