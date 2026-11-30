// @vitest-environment node
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { beforeAll, describe, expect, it } from 'vitest';
import { computeRoute } from '../../routing/astar';
import { routeNodes } from '../../../data/routeGraph';
import { buildings } from '../../../data/buildings';
import { places } from '../../../data/places';
import { adaptLayoutToRouteGraph } from '../graphAdapter';
import { generateLayoutOutputs } from '../intakeReport';
import { parseWalkthroughNarrative } from '../narrative';
import type { BuildingLayout } from '../types';
import { validateBuildingLayout } from '../validate';
import { bearingFromCoordinates, bearingsFromNarrative } from '../bearings';
import { checkQrBaseUrl } from '../qrPolicy';

let fixture: BuildingLayout;

beforeAll(() => {
  fixture = parse(
    readFileSync('fixtures/layouts/fictional_admin_to_sanjosh.layout.yaml', 'utf8')
  ) as BuildingLayout;
});

function cloneFixture(): BuildingLayout {
  return structuredClone(fixture);
}

function codes(layout: unknown, options: Parameters<typeof validateBuildingLayout>[1] = {}): string[] {
  return validateBuildingLayout(layout, options).result.issues.map(({ code }) => code);
}

function makeCanonical(layout: BuildingLayout): BuildingLayout {
  const copy = structuredClone(layout);
  copy.fictional = false;
  copy.building.id = 'bld-admin';
  copy.spaces[0].place_id = places[0].id;
  copy.entrances[0].outdoor_node_ref = routeNodes.find((node) => node.environment === 'outdoor')!.id;
  return copy;
}

describe('building layout intake validation', () => {
  it('accepts only the marked fictional fixture without promoting it', () => {
    const { layout, result } = validateBuildingLayout(fixture);
    expect(result.valid).toBe(true);
    expect(layout?.fictional).toBe(true);
    expect(codes(fixture, { production: true })).toContain('FICTIONAL_PRODUCTION');
  });

  it.each([
    ['DUPLICATE_ID', (layout: BuildingLayout) => { layout.nodes[0].id = layout.floors[0].id; }],
    ['MISSING_FLOOR', (layout: BuildingLayout) => { layout.nodes[0].floor_id = 'missing-floor'; }],
    ['MISSING_NODE', (layout: BuildingLayout) => { layout.edges[0].from = 'missing-node'; }],
    ['MISSING_NODE', (layout: BuildingLayout) => { layout.edges[0].to = 'missing-node'; }],
    ['LENGTH_WITHOUT_TIER', (layout: BuildingLayout) => { layout.edges[0].dim_quality = 'unknown'; }],
    ['INVALID_LENGTH', (layout: BuildingLayout) => { layout.edges[0].length_m = 0; }],
    ['ABSURD_INDOOR_LENGTH', (layout: BuildingLayout) => { layout.edges[0].length_m = 151; }],
    ['CONNECTOR_FLOOR_MISMATCH', (layout: BuildingLayout) => { layout.connectors[0].floors = 2; }],
    ['MISSING_CONNECTOR_NODE', (layout: BuildingLayout) => { layout.connectors[0].node_bottom = 'missing-node'; }],
    ['CHECKPOINT_FACING', (layout: BuildingLayout) => { layout.nodes[0].checkpoint!.facing_description = null; layout.nodes[0].checkpoint!.facing_bearing_deg = null; }],
    ['MISSING_SPACE_ENTRANCE', (layout: BuildingLayout) => { layout.spaces[0].entrance_node = 'missing-door'; }],
    ['MISSING_SPACE_FLOOR', (layout: BuildingLayout) => { layout.spaces[0].floor_id = 'missing-floor'; }],
    ['MISSING_BEARING', (layout: BuildingLayout) => { layout.edges[0].bearing_deg = null; }],
    ['SPACE_FLOOR_MISMATCH', (layout: BuildingLayout) => { layout.spaces[0].floor_id = 'fx-admin-f1'; }],
  ])('blocks invalid layout rule %s', (code, mutate) => {
    const layout = cloneFixture();
    mutate(layout);
    expect(codes(layout)).toContain(code);
  });

  it('blocks missing entrance-to-outdoor links and noncanonical place IDs for real layouts', () => {
    const layout = makeCanonical(fixture);
    layout.entrances[0].outdoor_node_ref = null;
    layout.spaces[0].place_id = 'not-a-canonical-place';
    const result = validateBuildingLayout(layout, {
      canonicalBuildingIds: buildings.map(({ id }) => id),
      canonicalPlaceIds: places.map(({ id }) => id),
      outdoorNodeIds: routeNodes.filter((node) => node.environment === 'outdoor').map(({ id }) => id),
    });
    expect(result.result.issues.map(({ code }) => code)).toEqual(expect.arrayContaining(['ENTRANCE_OUTDOOR_LINK', 'UNKNOWN_PLACE_ID']));
  });

  it('blocks unknown building and outdoor graph references for real layouts', () => {
    const layout = makeCanonical(fixture);
    layout.building.id = 'new-building-id';
    layout.entrances[0].outdoor_node_ref = 'missing-outdoor-node';
    const result = validateBuildingLayout(layout, {
      canonicalBuildingIds: buildings.map(({ id }) => id),
      canonicalPlaceIds: places.map(({ id }) => id),
      outdoorNodeIds: routeNodes.filter((node) => node.environment === 'outdoor').map(({ id }) => id),
    });
    expect(result.result.issues.map(({ code }) => code)).toEqual(expect.arrayContaining(['UNKNOWN_BUILDING', 'MISSING_OUTDOOR_NODE']));
  });

  it('requires verification provenance when a layout claims verified status', () => {
    const layout = makeCanonical(fixture);
    layout.building.survey.review_status = 'verified';
    layout.building.survey.verified_by = null;
    layout.building.survey.verified_on = null;
    expect(codes(layout)).toEqual(expect.arrayContaining(['MISSING_VERIFIER', 'MISSING_VERIFICATION_DATE']));
  });

  it('validates landmark references and reports missing landmark side', () => {
    const layout = cloneFixture();
    layout.nodes[0].landmark_ids = ['unknown-landmark'];
    layout.landmarks.push({ id: 'fx-marker', floor_id: 'fx-admin-f0', near_node: 'fx-admin-main-entrance', near_edge: null, side: null, kind: 'signboard', durability: 'permanent', description: 'Fixture marker', photo: null });
    expect(codes(layout)).toEqual(expect.arrayContaining(['MISSING_LANDMARK', 'LANDMARK_SIDE_UNKNOWN']));
  });

  it('blocks a published destination disconnected from the entrance', () => {
    const layout = cloneFixture();
    layout.nodes.push({ id: 'fx-isolated-room', floor_id: 'fx-admin-f2', kind: 'room_door', label: 'Isolated room', landmark_ids: [] });
    layout.spaces[0].entrance_node = 'fx-isolated-room';
    expect(codes(layout)).toContain('DISCONNECTED_DESTINATION');
  });

  it('warns when a PowerPoint floor has no exact slide provenance', () => {
    const layout = cloneFixture();
    layout.source = { file: 'admin-plans.pptx', kind: 'powerpoint' };
    expect(codes(layout)).toContain('FLOOR_SOURCE_MISSING');
    layout.floors.forEach((floor, index) => {
      floor.plan_source = { file: 'admin-plans.pptx', slide_number: index + 1, slide_title: floor.label };
    });
    expect(codes(layout)).not.toContain('FLOOR_SOURCE_MISSING');
  });

  it('prints exact per-floor PPT slide references in the intake report', () => {
    const layout = cloneFixture();
    layout.source = { file: 'AB-III-plans.pptx', kind: 'powerpoint', sha256: 'fixture-sha' };
    layout.floors.forEach((floor, index) => {
      floor.plan_source = { file: 'AB-III-plans.pptx', slide_number: index + 4, slide_title: `${floor.label} Floor Plan` };
    });
    const { result } = validateBuildingLayout(layout);
    const output = generateLayoutOutputs(layout, result.issues, '2026-11-30T00:00:00.000Z');
    expect(output.reportMarkdown).toContain('AB-III-plans.pptx, slide 4');
    expect(output.reportMarkdown).toContain('AB-III-plans.pptx, slide 6');
  });

  it('warns for plan geometry mismatches, nonstandard bearings, and plan-scaled verified segments', () => {
    const layout = cloneFixture();
    layout.nodes[0].xy_m = [0, 0];
    layout.nodes[1].xy_m = [100, 100];
    layout.edges[0].bearing_deg = 13;
    layout.building.survey.review_status = 'verified';
    layout.building.survey.verified_by = 'Fixture verifier';
    layout.building.survey.verified_on = '2026-11-30';
    layout.edges[0].dim_quality = 'plan_scaled';
    expect(codes(layout)).toEqual(expect.arrayContaining(['XY_LENGTH_MISMATCH', 'UNUSUAL_BEARING', 'PLAN_SCALED_VERIFIED']));
  });

  it('warns when connector arrival and floor signage do not match their source labels', () => {
    const layout = cloneFixture();
    layout.connectors[0].to_floor_label = 'Wrong label';
    layout.connectors[0].exit_bearing_deg = null;
    const result = validateBuildingLayout(layout, { floorSignageLabels: ['Ground Floor'] });
    expect(result.result.issues.map(({ code }) => code)).toEqual(expect.arrayContaining(['CONNECTOR_LABEL_MISMATCH', 'CONNECTOR_EXIT_BEARING_UNKNOWN', 'FLOOR_LABEL_UNCONFIRMED']));
  });
});

describe('layout route adapter and outputs', () => {
  it('adapts the fixture additively and routes to the fictional Sanjosh destination', () => {
    const { layout, result } = validateBuildingLayout(fixture);
    expect(result.valid).toBe(true);
    const adapted = adaptLayoutToRouteGraph(layout!, { generatedAt: '2026-11-30T00:00:00.000Z' });
    expect(adapted.nodes).toHaveLength(fixture.nodes.length);
    expect(adapted.nodes.find(({ id }) => id === 'fx-admin-main-entrance')?.type).toBe('building_entrance');
    expect(adapted.edges).toHaveLength(fixture.edges.length + fixture.connectors.length);
    const route = computeRoute(adapted.nodes, adapted.edges, 'fx-admin-main-entrance', 'fx-admin-sanjosh-entrance');
    expect(route.status).toBe('ok');
    expect(route.totalDistanceMeters).toBe(35);
    expect(route.edges.map(({ connectionType }) => connectionType)).toEqual(['corridor', 'stairs', 'corridor', 'stairs']);
  });

  it('excludes unknown-distance edges rather than inventing a route cost', () => {
    const layout = cloneFixture();
    layout.edges[0].length_m = null;
    const adapted = adaptLayoutToRouteGraph(layout);
    expect(adapted.omittedUnknownLengthEdges).toEqual(['fx-e1']);
    expect(adapted.edges.some(({ id }) => id.endsWith(':fx-e1'))).toBe(false);
  });

  it('keeps existing outdoor nodes canonical and does not auto-create missing outdoor nodes', () => {
    const layout = makeCanonical(fixture);
    const outdoor = routeNodes.find((node) => node.id === layout.entrances[0].outdoor_node_ref)!;
    const adapted = adaptLayoutToRouteGraph(layout, { existingOutdoorNodes: [outdoor] });
    expect(adapted.nodes.some(({ id }) => id === outdoor.id)).toBe(false);
    expect(adapted.edges.some(({ fromNodeId }) => fromNodeId === outdoor.id)).toBe(true);

    layout.entrances[0].outdoor_node_ref = 'needs-owner-approval';
    const missing = adaptLayoutToRouteGraph(layout);
    expect(missing.nodes.some(({ id }) => id === 'needs-owner-approval')).toBe(false);
    expect(missing.unresolvedOutdoorReferences).toEqual(['needs-owner-approval']);
  });

  it('generates an intake report and draft English directions', () => {
    const { layout, result } = validateBuildingLayout(fixture);
    const output = generateLayoutOutputs(layout!, result.issues, '2026-11-30T00:00:00.000Z');
    expect(output.instructions).toHaveLength(1);
    expect(output.instructions[0].reviewStatus).toBe('draft');
    expect(output.reportMarkdown).toContain('FICTIONAL TEST ONLY');
    expect(output.reportMarkdown).toContain('Take the stairs');
    expect(output.reportMarkdown).toContain('## Unreachable destinations');
    expect(output.reportMarkdown).toContain('## Reverse-route gaps');
    expect(output.instructions[0].steps.find((step) => step.arrivalHint)?.arrivalHint).toBe('A corridor opens straight ahead.');
    expect(output.instructions[0].steps.find((step) => step.connectorDetails)?.connectorDetails?.kind).toBe('stairs');
  });
});

describe('bearing and narrative helpers', () => {
  it('derives plan-up clockwise bearings and local narrative bearings', () => {
    expect(bearingFromCoordinates([0, 0], [0, -10])).toBe(0);
    expect(bearingFromCoordinates([0, 0], [10, 0])).toBe(90);
    expect(bearingFromCoordinates([0, 0], [0, 10])).toBe(180);
    expect(bearingsFromNarrative([{ kind: 'walk' }, { kind: 'left' }, { kind: 'walk' }, { kind: 'right' }])).toEqual([0, 270, 270, 0]);
  });

  it('keeps narrative ambiguity visible and draft-only', () => {
    const draft = parseWalkthroughNarrative('From Main Gate to Room 3502: walk 12 m straight; take the stairs; arrive at Room 3502.');
    expect(draft.origin).toBe('Main Gate');
    expect(draft.destination).toBe('Room 3502');
    expect(draft.ambiguityQuestions).toContain('Does step 2 go up or down?');
    expect(draft.publishable).toBe(false);
  });

  it('preserves a left turn embedded in a stairs sentence', () => {
    const draft = parseWalkthroughNarrative('From Admin entrance to Sanjosh Hall: take a left to take the stairs to the next floor; you face a corridor opening right towards you; arrive at entrance of Sanjosh Hall.');
    expect(draft.actions.map(({ kind }) => kind)).toEqual(['turn', 'stairs', 'arrival_view', 'arrive']);
    expect(draft.actions[0]).toMatchObject({ kind: 'turn', direction: 'left' });
    expect(draft.actions[2]).toMatchObject({ kind: 'arrival_view', opening: 'right', what: 'corridor' });
  });
});

describe('printable checkpoint QR policy', () => {
  it('requires an HTTPS base URL and warns about github.io hosts', () => {
    expect(checkQrBaseUrl(undefined).error).toContain('QR_BASE_URL');
    expect(checkQrBaseUrl('http://campus.example').error).toContain('HTTPS');
    expect(checkQrBaseUrl('https://owner.github.io/SJEC-ATLAS/').warning).toContain('GitHub Pages');
    expect(checkQrBaseUrl('https://atlas.sjec.ac.in/').warning).toBeUndefined();
  });
});
