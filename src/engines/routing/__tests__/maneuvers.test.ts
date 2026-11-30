// @vitest-environment node
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { beforeAll, describe, expect, it } from 'vitest';
import type { RouteEdge, RouteNode } from '../../../types/atlas';
import type { RouteManeuver } from '../../../types/navigation';
import { routeEdges, routeNodes } from '../../../data/routeGraph';
import { adaptLayoutToRouteGraph } from '../../layouts/graphAdapter';
import type { BuildingLayout } from '../../layouts/types';
import { computeRoute } from '../astar';
import { classifyBearingTurn, generateRouteManeuvers } from '../maneuvers';
import { formatRouteNumber, getRoutePhraseReviewStatus, localizeManeuver, localizeRouteMessage, roundDistanceForSpeech, validateRoutePhraseCatalogue } from '../localizer';

let fixture: BuildingLayout;

beforeAll(() => {
  fixture = parse(readFileSync('fixtures/layouts/fictional_admin_to_sanjosh.layout.yaml', 'utf8')) as BuildingLayout;
});

function fixtureRoute(origin = 'fx-admin-main-entrance', destination = 'fx-admin-sanjosh-entrance') {
  const adapted = adaptLayoutToRouteGraph(fixture, { generatedAt: '2026-11-30T00:00:00.000Z' });
  return computeRoute(adapted.nodes, adapted.edges, origin, destination);
}

function testNode(id: string, extra: Partial<RouteNode> = {}): RouteNode {
  return {
    id,
    label: id,
    type: 'indoor_junction',
    environment: 'indoor',
    verification: { status: 'unverified', origin: 'sample_placeholder', source: 'test', updatedAt: '2026-11-30' },
    ...extra,
  };
}

function testEdge(id: string, fromNodeId: string, toNodeId: string, extra: Partial<RouteEdge> = {}): RouteEdge {
  return {
    id,
    fromNodeId,
    toNodeId,
    distanceMeters: 12,
    bearingDeg: 0,
    dimensionQuality: 'measured',
    connectionType: 'corridor',
    bidirectional: true,
    isAvailable: true,
    verification: { status: 'unverified', origin: 'sample_placeholder', source: 'test', updatedAt: '2026-11-30' },
    ...extra,
  };
}

describe('route maneuver generation', () => {
  it('classifies turn boundary angles with clockwise-positive bearings', () => {
    expect(classifyBearingTurn(0, 24)).toBe('straight');
    expect(classifyBearingTurn(0, 26)).toBe('slight_right');
    expect(classifyBearingTurn(0, 59)).toBe('slight_right');
    expect(classifyBearingTurn(0, 61)).toBe('right');
    expect(classifyBearingTurn(0, 119)).toBe('right');
    expect(classifyBearingTurn(0, 121)).toBe('sharp_right');
    expect(classifyBearingTurn(0, 160)).toBe('sharp_right');
    expect(classifyBearingTurn(0, 161)).toBe('around');
    expect(classifyBearingTurn(0, 270)).toBe('left');
  });

  it('merges collinear edges and carries the less precise distance quality forward', () => {
    const nodes = [
      testNode('a', { facingBearingDeg: 0, floorId: 'f1' }),
      testNode('b', { floorId: 'f1' }),
      testNode('c', { floorId: 'f1', type: 'destination' }),
    ];
    const edges = [
      testEdge('a-b', 'a', 'b', { distanceMeters: 12, dimensionQuality: 'measured' }),
      testEdge('b-c', 'b', 'c', { distanceMeters: 12, dimensionQuality: 'plan_scaled' }),
    ];
    const result = generateRouteManeuvers(['a', 'b', 'c'], edges, new Map(nodes.map((node) => [node.id, node])));
    const walk = result.maneuvers.filter((maneuver) => maneuver.kind === 'walk');

    expect(walk).toHaveLength(1);
    expect(walk[0]).toMatchObject({ messageKey: 'walk.about', distanceMeters: 25, exactDistanceMeters: 24, dimensionQuality: 'plan_scaled' });
  });

  it.each([
    [1.9, 'measured', null],
    [2, 'measured', 2],
    [4.6, 'measured', 5],
    [12, 'measured', 10],
    [14, 'measured', 15],
    [53, 'measured', 50],
    [56, 'measured', 60],
    [203, 'measured', 200],
    [18, 'unknown', null],
    [Number.NaN, 'measured', null],
  ] as const)('rounds %s m as %s', (distance, quality, expected) => {
    expect(roundDistanceForSpeech(distance, quality)).toBe(expected);
  });

  it('generates the six worked-example maneuvers from the fictional layout only', () => {
    const route = fixtureRoute();
    expect(route.status).toBe('ok');
    const steps = route.steps;
    expect(steps).toHaveLength(6);
    expect(steps.map((step) => step.maneuver?.messageKey)).toEqual([
      'walk.straight',
      'turn.left_stairs_up',
      'junction.opening_ahead',
      'walk.along',
      'stairs.up',
      'arrive.entrance',
    ]);

    const languageLines = (language: 'en' | 'hi' | 'kn' | 'ml', slots: Record<string, string> = {}) =>
      steps.map((step) => localizeManeuver(step.maneuver!, language, slots));
    expect(languageLines('en')).toEqual([
      'Walk 25 metres straight ahead.',
      'Turn left and take the stairs up to the next floor.',
      'A corridor opens straight ahead of you.',
      'Walk 10 metres along it.',
      'Take the stairs up to the next floor.',
      'You have reached the entrance of Sanjosh Hall.',
    ]);
    expect(languageLines('hi', { place: 'संजोष हॉल' })).toEqual([
      'सीधे 25 मीटर चलिए।',
      'बाएँ मुड़िए और अगली मंज़िल के लिए सीढ़ियाँ चढ़िए।',
      'आपके सामने एक गलियारा खुलता है।',
      'उसमें 10 मीटर चलिए।',
      'अगली मंज़िल के लिए सीढ़ियाँ चढ़िए।',
      'आप संजोष हॉल के प्रवेश द्वार पर पहुँच गए हैं।',
    ]);
    expect(languageLines('kn', { place_gen: 'ಸಂಜೋಷ್ ಹಾಲ್‌ನ' })).toEqual([
      'ನೇರವಾಗಿ 25 ಮೀಟರ್ ನಡೆಯಿರಿ.',
      'ಎಡಕ್ಕೆ ತಿರುಗಿ, ಮುಂದಿನ ಮಹಡಿಗೆ ಮೆಟ್ಟಿಲುಗಳನ್ನು ಹತ್ತಿ.',
      'ನಿಮ್ಮ ಎದುರಿಗೆ ಒಂದು ಕಾರಿಡಾರ್ ತೆರೆದುಕೊಳ್ಳುತ್ತದೆ.',
      'ಅದರಲ್ಲಿ 10 ಮೀಟರ್ ನಡೆಯಿರಿ.',
      'ಮುಂದಿನ ಮಹಡಿಗೆ ಮೆಟ್ಟಿಲುಗಳನ್ನು ಹತ್ತಿ.',
      'ನೀವು ಸಂಜೋಷ್ ಹಾಲ್‌ನ ಪ್ರವೇಶದ್ವಾರದಲ್ಲಿದ್ದೀರಿ.',
    ]);
    expect(languageLines('ml', { place_gen: 'സഞ്ജോഷ് ഹാളിന്റെ' })).toEqual([
      'നേരെ 25 മീറ്റർ നടക്കുക.',
      'ഇടത്തോട്ട് തിരിഞ്ഞ് പടികൾ കയറി അടുത്ത നിലയിലേക്ക് പോകുക.',
      'നിങ്ങളുടെ മുന്നിൽ ഒരു ഇടനാഴി തുറക്കും.',
      'അതിലൂടെ 10 മീറ്റർ നടക്കുക.',
      'പടികൾ കയറി അടുത്ത നിലയിലേക്ക് പോകുക.',
      'നിങ്ങൾ സഞ്ജോഷ് ഹാളിന്റെ പ്രവേശന കവാടത്തിൽ എത്തി.',
    ]);
  });

  it('routes in reverse using reversed bearing metadata and reports missing orientation', () => {
    const reverse = fixtureRoute('fx-admin-sanjosh-entrance', 'fx-admin-main-entrance');
    expect(reverse.status).toBe('ok');
    expect(reverse.steps.some((step) => step.maneuver?.messageKey === 'stairs.down')).toBe(true);
    expect(reverse.steps.some((step) => step.maneuver?.messageKey === 'turn.right_stairs_down')).toBe(true);
    expect(reverse.warnings).toEqual([]);

    const nodes = [testNode('top', { floorId: 'floor-top' }), testNode('bottom', { floorId: 'floor-bottom' })];
    const missing = testEdge('unknown-stair', 'bottom', 'top', {
      distanceMeters: 0,
      bearingDeg: undefined,
      dimensionQuality: 'unknown',
      connectionType: 'stairs',
    });
    const route = generateRouteManeuvers(['top', 'bottom'], [missing], new Map(nodes.map((node) => [node.id, node])));
    expect(route.gaps).toContain('Floor direction is unknown at connector unknown-stair.');
    expect(route.maneuvers[0].confidence).toBe('low');
  });

  it('does not reuse forward-only curated sentences when the live route is reversed', () => {
    const reverse = computeRoute(routeNodes, routeEdges, 'node-admin-sanjosh-hall', 'node-main-gate');
    expect(reverse.status).toBe('ok');
    expect(reverse.steps.every((step) => step.instructionKey === undefined)).toBe(true);
    expect(reverse.steps.some((step) => step.instruction.includes('to the Sanjosh Hall entrance'))).toBe(false);
    expect(reverse.steps.some((step) => step.maneuver?.messageKey === 'stairs.down')).toBe(true);
  });

  it('names a multi-floor connector destination only when the floor label is present', () => {
    const nodes = [
      testNode('ground', { floorId: 'g', floorOrder: 0 }),
      testNode('fifth', { floorId: 'f5', floorOrder: 5, type: 'destination' }),
    ];
    const edge = testEdge('lift-five', 'ground', 'fifth', {
      distanceMeters: 0,
      connectionType: 'elevator',
      vertical: { floors: 5, exitBearingDeg: 0 },
    });
    const result = generateRouteManeuvers(['ground', 'fifth'], [edge], new Map(nodes.map((node) => [node.id, node])));
    const lift = result.maneuvers[0];
    expect(lift.messageKey).toBe('lift.unknown');
    expect(lift.vertical).toMatchObject({ direction: 'up', floors: 5 });
    expect(result.gaps).toContain('Destination floor label is missing for connector lift-five.');

    edge.vertical = { floors: 5, exitBearingDeg: 0, toFloorLabel: 'Fifth Floor' };
    const labeled = generateRouteManeuvers(['ground', 'fifth'], [edge], new Map(nodes.map((node) => [node.id, node])));
    expect(labeled.maneuvers[0].messageKey).toBe('lift.up');
    expect(localizeManeuver(labeled.maneuvers[0], 'en')).toBe('Take the lift up to Fifth Floor.');
    expect(localizeManeuver(labeled.maneuvers[0], 'kn')).toBe('Take the lift up to Fifth Floor.');
  });

  it('never includes a number for unknown distances and falls back when case-inflection slots are absent', () => {
    const nodes = [testNode('start', { facingBearingDeg: 0 }), testNode('door', { type: 'destination', placeName: 'Hall' })];
    const edge = testEdge('unknown-walk', 'start', 'door', { dimensionQuality: 'unknown', distanceMeters: 18 });
    const result = generateRouteManeuvers(['start', 'door'], [edge], new Map(nodes.map((node) => [node.id, node])));
    const walk = result.maneuvers[0];
    expect(walk.messageKey).toBe('walk.straight.unknown');
    expect(walk.distanceMeters).toBeNull();
    expect(walk.params.distance).toBeUndefined();
    for (const language of ['en', 'hi', 'kn', 'ml'] as const) {
      const text = localizeManeuver(walk, language)!;
      expect(text).not.toMatch(/\d/);
      expect(text).not.toMatch(/\{[^}]+\}/);
    }
    const arrival = result.maneuvers.at(-1)!;
    expect(localizeManeuver(arrival, 'kn')).toBe('You have reached the entrance of Hall.');
    expect(localizeRouteMessage('arrive.entrance', 'kn', { place: 'Hall' }, { place_gen: 'ಹಾಲ್‌ನ' }))
      .toBe('ನೀವು ಹಾಲ್‌ನ ಪ್ರವೇಶದ್ವಾರದಲ್ಲಿದ್ದೀರಿ.');
  });

  it('uses only durable, sided landmarks at decision points', () => {
    const nodes = [
      testNode('a', { facingBearingDeg: 0 }),
      testNode('turn', { landmarks: [
        { id: 'permanent', side: 'left', kind: 'signboard', description: 'notice board' },
        { id: 'behind', side: 'behind', kind: 'signboard', description: 'rear marker' },
      ] }),
      testNode('b', { type: 'destination' }),
    ];
    const edges = [
      testEdge('a-turn', 'a', 'turn', { bearingDeg: 0 }),
      testEdge('turn-b', 'turn', 'b', { bearingDeg: 90 }),
    ];
    const result = generateRouteManeuvers(['a', 'turn', 'b'], edges, new Map(nodes.map((node) => [node.id, node])));
    expect(result.maneuvers.map((item) => item.messageKey)).toContain('landmark.left');
    expect(result.maneuvers.some((item) => item.params.landmark === 'rear marker')).toBe(false);
  });

  it('keeps Tulu/Konkani on English fallback and validates all catalogue placeholders', () => {
    const maneuver: RouteManeuver = {
      id: 'walk', kind: 'walk', fromNodeId: 'a', toNodeId: 'b', messageKey: 'walk.straight',
      params: { distance: 25 }, confidence: 'high', distanceMeters: 25,
    };
    expect(localizeManeuver(maneuver, 'tcy')).toBe('Walk 25 metres straight ahead.');
    expect(localizeManeuver(maneuver, 'kok')).toBe('Walk 25 metres straight ahead.');
    expect(validateRoutePhraseCatalogue()).toEqual([]);
    expect(['hi', 'kn', 'ml'].map((language) => getRoutePhraseReviewStatus(language as 'hi' | 'kn' | 'ml')))
      .toEqual(['draft', 'draft', 'draft']);
    expect(formatRouteNumber(2500, 'en')).toBe('2500');
    expect(formatRouteNumber(25.4, 'kn')).toBe('25');
  });
});
