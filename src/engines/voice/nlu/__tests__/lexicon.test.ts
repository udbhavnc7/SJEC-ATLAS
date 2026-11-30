import { describe, expect, it } from 'vitest';
import {
  buildVoiceLexicon,
  dedupeByRouteNode,
  NEAREST_CATEGORIES,
  resolveNearestCategory,
  resolveSlot,
  type VoiceLexicon,
} from '../lexicon';
import { campusLexicon, getVoiceTouchChips, VOICE_TOUCH_CHIP_IDS } from '../campusLexicon';
import type { LexiconBuildInput } from '../types';

const fixtureInput: LexiconBuildInput = {
  places: [
    {
      id: 'p-alpha',
      name: 'Alpha Hall',
      category: 'hall',
      routeNodeId: 'n-alpha',
      verification: { status: 'verified' },
    },
    {
      id: 'p-beta',
      name: 'Beta Hall',
      category: 'hall',
      routeNodeId: 'n-beta',
      verification: { status: 'needs_review' },
    },
    {
      id: 'p-gamma',
      name: 'Gamma Room',
      category: 'facility',
      verification: { status: 'needs_review' },
    },
  ],
  buildings: [
    {
      id: 'b-alpha',
      name: 'Alpha Block',
      abbreviation: 'AB',
      entranceNodeIds: ['n-alpha'],
      verification: { status: 'verified' },
    },
  ],
  rooms: [
    {
      id: 'r-101',
      name: 'Room 101',
      buildingId: 'b-alpha',
      floorId: 'f-1',
      roomNumber: '101',
      type: 'lab',
      entranceNodeId: 'n-r101',
      verification: { status: 'verified' },
    },
    {
      id: 'r-102',
      name: 'Room 102',
      buildingId: 'b-alpha',
      floorId: 'f-1',
      roomNumber: '102',
      type: 'lab',
      verification: { status: 'needs_review' },
    },
  ],
  departments: [],
  aliases: [
    {
      entityType: 'place',
      entityId: 'p-alpha',
      aliases: ['Alpha auditorium'],
      needTags: ['event'],
    },
  ],
  nodes: [
    { id: 'n-alpha', type: 'entrance', label: 'Alpha Block main entrance', verification: { status: 'verified' } },
    { id: 'n-beta', type: 'entrance', label: 'Beta Hall entrance', verification: { status: 'verified' } },
    { id: 'n-r101', type: 'door', label: 'Room 101 door', verification: { status: 'verified' } },
    { id: 'n-r102', type: 'door', label: 'Room 102 door', verification: { status: 'needs_review' } },
  ],
};

function fixtureLexicon(): VoiceLexicon {
  return buildVoiceLexicon(fixtureInput);
}

describe('WO-09 canonical lexicon', () => {
  it('builds entries from canonical IDs without duplicating names', () => {
    const lexicon = fixtureLexicon();
    expect(lexicon.byId.get('place:p-alpha')?.label).toBe('Alpha Hall');
    expect(lexicon.byId.get('building:b-alpha')?.routeNodeId).toBe('n-alpha');
    expect(lexicon.byId.get('room:r-101')?.routeNodeId).toBe('n-r101');
    expect(lexicon.byId.get('room:r-102')).toBeUndefined();
  });

  it('indexes entries by canonical route node', () => {
    const lexicon = fixtureLexicon();
    const atAlpha = lexicon.byRouteNodeId.get('n-alpha')?.map((entry) => entry.id) ?? [];
    expect(atAlpha).toContain('place:p-alpha');
    expect(atAlpha).toContain('building:b-alpha');
  });

  it('resolves exact canonical names and aliases', () => {
    const lexicon = fixtureLexicon();
    const exact = resolveSlot(lexicon, 'Alpha Hall', { language: 'en', requireRoute: true });
    expect(exact.best?.entry.id).toBe('place:p-alpha');
    expect(exact.best?.matchedBy).toBe('exact');

    const alias = resolveSlot(lexicon, 'Alpha auditorium', { language: 'en', requireRoute: true });
    expect(alias.best?.entry.id).toBe('place:p-alpha');
    expect(alias.best?.matchedBy).toBe('alias');
  });

  it('filters entries without a route node when requested', () => {
    const lexicon = fixtureLexicon();
    const routed = resolveSlot(lexicon, 'Gamma Room', { language: 'en', requireRoute: true });
    expect(routed.matches.map((match) => match.entry.id)).not.toContain('place:p-gamma');

    const withoutRouteRequirement = resolveSlot(lexicon, 'Gamma Room', { language: 'en' });
    expect(withoutRouteRequirement.best?.entry.id).toBe('place:p-gamma');
  });

  it('deduplicates candidates that share one route node', () => {
    const resolution = resolveSlot(campusLexicon, 'Central Library', {
      language: 'en',
      requireRoute: true,
      limit: 5,
    });
    expect(resolution.matches.map((match) => match.entry.id)).toEqual(
      expect.arrayContaining(['place:plc-central-library', 'building:bld-library'])
    );
    const deduped = dedupeByRouteNode(resolution.matches.filter((match) => match.score >= 0.9));
    expect(deduped).toHaveLength(1);
    expect(deduped[0]?.entry.routeNodeId).toBe('node-library-main-ent');
  });

  it('marks equally scoring distinct route nodes as ambiguous', () => {
    const lexicon = fixtureLexicon();
    const result = resolveSlot(lexicon, 'hall', { language: 'en', requireRoute: true, limit: 5 });
    expect(result.matches.length).toBeGreaterThan(1);
    expect(result.ambiguous).toBe(true);
  });

  it('resolves canonical English names from Kannada and Malayalam transliterations', () => {
    const kn = resolveSlot(campusLexicon, 'ಸಂಜೋಶ್ ಹಾಲ್', {
      language: 'kn',
      requireRoute: true,
      limit: 5,
    });
    expect(kn.best?.entry.routeNodeId).toBe('node-admin-sanjosh-hall');

    const ml = resolveSlot(campusLexicon, 'സൻജോഷ് ഹാൾ', {
      language: 'ml',
      requireRoute: true,
      limit: 5,
    });
    expect(ml.best?.entry.routeNodeId).toBe('node-admin-sanjosh-hall');
  });

  it('exposes only canonical touch chips', () => {
    const chips = getVoiceTouchChips();
    expect(chips.map((chip) => chip.id)).toEqual([...VOICE_TOUCH_CHIP_IDS]);
    expect(chips.every((chip) => Boolean(chip.routeNodeId))).toBe(true);
  });

  it('resolves nearest categories from localised terms', () => {
    expect(resolveNearestCategory('washroom', 'en')?.category.key).toBe('washroom');
    expect(resolveNearestCategory('शौचालय', 'hi')?.category.key).toBe('washroom');
    expect(resolveNearestCategory('ಶೌಚಾಲಯ', 'kn')?.category.key).toBe('washroom');
    expect(resolveNearestCategory('ശുചിമുറി', 'ml')?.category.key).toBe('washroom');
    expect(NEAREST_CATEGORIES.map((category) => category.key)).toContain('food');
  });
});
