import { describe, expect, it } from 'vitest';
import type { Building, Floor, RouteNode } from '../../../types/atlas';
import {
  buildCheckpointUrl,
  buildQrCheckpointCards,
  renderQrCheckpointSheet,
} from '../qrCheckpoints';

const meta = (status: RouteNode['verification']['status']) => ({
  status,
  origin: 'campus_survey' as const,
  source: 'unit-test',
  updatedAt: '2026-11-29T00:00:00.000Z',
});

const buildings: Building[] = [
  {
    id: 'bld-ab3',
    name: 'Academic Block III',
    abbreviation: 'AB-III',
    center: { lng: 74.899, lat: 12.91 },
    entranceNodeIds: [],
    accessibleEntranceNodeIds: [],
    floorIds: ['flr-ab3-0'],
    hasIndoorMap: true,
    verification: meta('verified'),
  },
];

const floors: Floor[] = [
  {
    id: 'flr-ab3-0',
    buildingId: 'bld-ab3',
    label: 'Ground Floor',
    shortLabel: 'G',
    levelOrder: 0,
    verification: meta('verified'),
  },
];

const nodes: RouteNode[] = [
  {
    id: 'node-ab3-main-ent',
    type: 'building_entrance',
    label: 'AB-III Main Entrance',
    environment: 'indoor',
    buildingId: 'bld-ab3',
    floorId: 'flr-ab3-0',
    qrCheckpointCode: 'QR-AB3-ENT',
    verification: meta('verified'),
  },
  {
    id: 'node-plaza',
    type: 'outdoor_junction',
    label: 'Central Plaza',
    environment: 'outdoor',
    qrCheckpointCode: 'QR-PLAZA-01',
    verification: meta('needs_review'),
  },
  {
    id: 'node-no-qr',
    type: 'outdoor_junction',
    label: 'Unmarked Junction',
    environment: 'outdoor',
    verification: meta('unverified'),
  },
  {
    id: 'node-closed',
    type: 'outdoor_junction',
    label: 'Closed Gate',
    environment: 'outdoor',
    qrCheckpointCode: 'QR-CLOSED',
    verification: meta('temporarily_unavailable'),
  },
];

describe('Phase 5.3 — printable QR checkpoint cards', () => {
  it('builds deep links for base URLs with and without a trailing slash', () => {
    expect(buildCheckpointUrl('https://org.github.io/SJEC-ATLAS/', 'node-ab3-main-ent')).toBe(
      'https://org.github.io/SJEC-ATLAS/?startNode=node-ab3-main-ent'
    );
    expect(buildCheckpointUrl('https://org.github.io/SJEC-ATLAS', 'node-ab3-main-ent')).toBe(
      'https://org.github.io/SJEC-ATLAS/?startNode=node-ab3-main-ent'
    );
    expect(buildCheckpointUrl('https://example.com/app?theme=dark#top', 'node a/b')).toBe(
      'https://example.com/app/?startNode=node%20a%2Fb'
    );
  });

  it('rejects an empty base URL instead of emitting relative codes', () => {
    expect(() => buildCheckpointUrl('   ', 'node-x')).toThrow(/base URL/i);
  });

  it('creates cards only for checkpoint nodes and sorts verified first', () => {
    const cards = buildQrCheckpointCards(nodes, buildings, floors, {
      baseUrl: 'https://org.github.io/SJEC-ATLAS/',
    });

    expect(cards.map((card) => card.nodeId)).toEqual([
      'node-ab3-main-ent',
      'node-plaza',
      'node-closed',
    ]);
    expect(cards[0].buildingLabel).toBe('AB-III — Academic Block III');
    expect(cards[0].floorLabel).toBe('G · Ground Floor');
    expect(cards[1].buildingLabel).toBe('Campus');
    expect(cards[1].floorLabel).toBe('Outdoor');
    expect(cards[0].svg.startsWith('<svg')).toBe(true);
    expect(cards[0].url).toContain('?startNode=node-ab3-main-ent');
  });

  it('supports a print-run allowlist', () => {
    const cards = buildQrCheckpointCards(nodes, buildings, floors, {
      baseUrl: 'https://org.github.io/SJEC-ATLAS/',
      nodeIds: ['node-plaza'],
    });

    expect(cards).toHaveLength(1);
    expect(cards[0].nodeId).toBe('node-plaza');
  });

  it('renders a self-contained A4 sheet with statuses and an honest warning', () => {
    const cards = buildQrCheckpointCards(nodes, buildings, floors, {
      baseUrl: 'https://org.github.io/SJEC-ATLAS/',
    });
    const html = renderQrCheckpointSheet(cards, { generatedAt: '2026-11-29' });

    expect(html).toContain('@page { size: A4 portrait;');
    expect(html).toContain('data-node-id="node-ab3-main-ent"');
    expect(html).toContain('status-verified');
    expect(html).toContain('status-needs_review');
    expect(html).toContain('Do not mount unverified cards.');
    expect(html).toContain('Generated 2026-11-29');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('src="http');
  });

  it('can exclude unverified checkpoints for a verified-only print run', () => {
    const cards = buildQrCheckpointCards(nodes, buildings, floors, {
      baseUrl: 'https://org.github.io/SJEC-ATLAS/',
    });
    const html = renderQrCheckpointSheet(cards, { includeUnverified: false });

    expect(html).toContain('node-ab3-main-ent');
    expect(html).not.toContain('node-plaza');
    expect(html).not.toContain('node-closed');
    expect(html).not.toContain('Do not mount unverified cards.');
  });

  it('escapes labels and URLs so a hostile node name cannot inject markup', () => {
    const hostile: RouteNode = {
      ...nodes[0],
      id: 'node-<script>',
      label: '<img src=x onerror=alert(1)>',
      qrCheckpointCode: 'QR-"X"&',
    };
    const cards = buildQrCheckpointCards([hostile], buildings, floors, {
      baseUrl: 'https://org.github.io/SJEC-ATLAS/',
    });
    const html = renderQrCheckpointSheet(cards);

    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('QR-&quot;X&quot;&amp;');
  });
});
