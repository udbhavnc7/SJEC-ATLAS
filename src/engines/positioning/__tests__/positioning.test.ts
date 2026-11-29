import { describe, expect, it } from 'vitest';
import type { RouteNode } from '../../../types/atlas';
import { routeNodes } from '../../../data/routeGraph';
import {
  CONFIRMED_POSITION_TTL_MS,
  ESTIMATED_POSITION_TTL_MS,
  applyOutdoorGpsReading,
  confirmPositionAtNode,
  createUnavailablePosition,
  degradePositionConfidence,
  parseQrCheckpointInput,
  recoverPositionAtNode,
  resolveQrCheckpointInput,
} from '../confidenceMachine';
import {
  GPS_MAX_SNAP_DISTANCE_METERS,
  findNearestOutdoorNode,
  isWithinCampusBounds,
  mapGpsFixToPosition,
} from '../gpsMapper';
import {
  DEFAULT_STEP_LENGTH_METERS,
  STEP_THRESHOLDS,
  applyStepMovementToPosition,
  clampStepLength,
  createStepEstimatorState,
  estimateSegmentProgress,
  processStepSample,
  recordManualStep,
} from '../stepEstimator';

const verifiedMeta = {
  status: 'verified' as const,
  origin: 'campus_survey' as const,
  source: 'unit-test',
  updatedAt: '2026-11-29T00:00:00.000Z',
};

function indoorNodeWithCoordinates(): RouteNode {
  return {
    id: 'node-indoor-test',
    type: 'indoor_junction',
    label: 'Indoor Test Node',
    environment: 'indoor',
    coordinates: { lat: 12.9102, lng: 74.8986 },
    verification: verifiedMeta,
  };
}

describe('Phase 5 — QR checkpoints and deep links', () => {
  it('parses full checkpoint URLs, plain QR codes and node ids', () => {
    expect(parseQrCheckpointInput('https://atlas.sjec.ac.in/?startNode=node-ab3-main-ent')).toBe(
      'node-ab3-main-ent'
    );
    expect(parseQrCheckpointInput('QR-AB3-ENT')).toBe('QR-AB3-ENT');
    expect(parseQrCheckpointInput('node-ab3-main-ent')).toBe('node-ab3-main-ent');
    expect(parseQrCheckpointInput('')).toBeNull();
    expect(parseQrCheckpointInput('not-a-checkpoint')).toBeNull();
  });

  it('resolves a QR deep link to a confirmed position state', () => {
    const resolved = resolveQrCheckpointInput(
      'https://atlas.sjec.ac.in/?startNode=node-ab3-main-ent',
      routeNodes,
      1_700_000_000_000
    );

    expect(resolved).not.toBeNull();
    expect(resolved!.node.id).toBe('node-ab3-main-ent');
    expect(resolved!.state.confidence).toBe('confirmed');
    expect(resolved!.state.source).toBe('qr_checkpoint');
    expect(resolved!.state.nodeId).toBe('node-ab3-main-ent');
    expect(resolved!.state.updatedAt).toBe(1_700_000_000_000);
  });

  it('resolves a printed QR checkpoint code', () => {
    const resolved = resolveQrCheckpointInput('QR-AB3-3502', routeNodes);
    expect(resolved?.node.id).toBe('node-ab3-rm-3502');
  });

  it('returns null for unknown checkpoint codes instead of guessing', () => {
    expect(resolveQrCheckpointInput('QR-UNKNOWN-999', routeNodes)).toBeNull();
  });

  it('re-anchors and clears drift after wrong-turn recovery', () => {
    const node = routeNodes.find((candidate) => candidate.id === 'node-ab3-f5-stairs')!;
    const recovered = recoverPositionAtNode(node, 'manual_selection', 1_700_000_000_000);

    expect(recovered.confidence).toBe('confirmed');
    expect(recovered.nodeId).toBe('node-ab3-f5-stairs');
    expect(recovered.unconfirmedDistanceMeters).toBe(0);
  });
});

describe('Phase 5 — honest confidence decay', () => {
  it('keeps a fresh confirmed anchor confirmed', () => {
    const node = routeNodes[0];
    const confirmed = confirmPositionAtNode(node, 'qr_checkpoint', 1_000_000);
    const decayed = degradePositionConfidence(confirmed, 1_000_000 + 60_000);

    expect(decayed.confidence).toBe('confirmed');
    expect(decayed.nodeId).toBe(node.id);
  });

  it('downgrades a stale confirmed anchor to estimated and drops the exact node', () => {
    const node = routeNodes[0];
    const confirmed = confirmPositionAtNode(node, 'qr_checkpoint', 1_000_000);
    const decayed = degradePositionConfidence(
      confirmed,
      1_000_000 + CONFIRMED_POSITION_TTL_MS + 1
    );

    expect(decayed.confidence).toBe('estimated');
    expect(decayed.nodeId).toBeUndefined();
  });

  it('downgrades a stale estimated position to unavailable', () => {
    const estimated = {
      confidence: 'estimated' as const,
      source: 'gps' as const,
      updatedAt: 1_000_000,
    };
    const decayed = degradePositionConfidence(
      estimated,
      1_000_000 + ESTIMATED_POSITION_TTL_MS + 1
    );

    expect(decayed.confidence).toBe('unavailable');
  });

  it('never upgrades an unavailable position', () => {
    const unavailable = createUnavailablePosition();
    const decayed = degradePositionConfidence(unavailable, Date.now() + 999_999_999);

    expect(decayed.confidence).toBe('unavailable');
  });
});

describe('Phase 5 — outdoor GPS mapping', () => {
  it('recognises the SJEC campus bounding box', () => {
    expect(isWithinCampusBounds({ lat: 12.9102, lng: 74.8986 })).toBe(true);
    expect(isWithinCampusBounds({ lat: 12.95, lng: 74.95 })).toBe(false);
  });

  it('marks an accurate on-campus fix as estimated and snaps to a nearby path node', () => {
    const gate = routeNodes.find((node) => node.id === 'node-main-gate')!;
    const { state, snap } = mapGpsFixToPosition(
      { ...gate.coordinates!, accuracyMeters: 10 },
      routeNodes
    );

    expect(snap.isOnCampus).toBe(true);
    expect(snap.snapped).toBe(true);
    expect(snap.nearestOutdoorNode?.id).toBe('node-main-gate');
    expect(state.confidence).toBe('estimated');
    expect(state.nodeId).toBe('node-main-gate');
    expect(snap.message).toMatch(/Estimated near/);
  });

  it('refuses to snap with poor GPS accuracy', () => {
    const gate = routeNodes.find((node) => node.id === 'node-main-gate')!;
    const { state, snap } = mapGpsFixToPosition(
      { ...gate.coordinates!, accuracyMeters: 45 },
      routeNodes
    );

    expect(snap.snapped).toBe(false);
    expect(state.confidence).toBe('estimated');
    expect(state.nodeId).toBeUndefined();
    expect(snap.message).toMatch(/accuracy is low/i);
  });

  it('reports an off-campus fix honestly as unavailable', () => {
    const { state, snap } = mapGpsFixToPosition(
      { lat: 12.95, lng: 74.95, accuracyMeters: 10 },
      routeNodes
    );

    expect(snap.isOnCampus).toBe(false);
    expect(state.confidence).toBe('unavailable');
    expect(snap.message).toMatch(/outside SJEC campus/i);
  });

  it('treats unusable accuracy as unavailable', () => {
    const gate = routeNodes.find((node) => node.id === 'node-main-gate')!;
    const { state, snap } = mapGpsFixToPosition(
      { ...gate.coordinates!, accuracyMeters: 80 },
      routeNodes
    );

    expect(state.confidence).toBe('unavailable');
    expect(snap.message).toMatch(/too low/i);
  });

  it('never snaps to indoor nodes (GPS cannot resolve a floor)', () => {
    const indoor = indoorNodeWithCoordinates();
    expect(findNearestOutdoorNode(indoor.coordinates!, [indoor])).toBeNull();
  });

  it('respects the maximum snap distance', () => {
    const gate = routeNodes.find((node) => node.id === 'node-main-gate')!;
    // ~90 m north of the gate, still inside campus bounds.
    const farFix = { lat: gate.coordinates!.lat + 0.0008, lng: gate.coordinates!.lng };
    const nearest = findNearestOutdoorNode(farFix, routeNodes);

    expect(nearest).not.toBeNull();
    expect(nearest!.distanceMeters).toBeGreaterThan(GPS_MAX_SNAP_DISTANCE_METERS);

    const { snap } = mapGpsFixToPosition({ ...farFix, accuracyMeters: 10 }, routeNodes);
    expect(snap.snapped).toBe(false);
    expect(snap.message).toMatch(/No surveyed path node is close enough/i);
  });

  it('keeps legacy applyOutdoorGpsReading behaviour intact', () => {
    const inside = applyOutdoorGpsReading({ lat: 12.9102, lng: 74.8986 }, 12);
    const outside = applyOutdoorGpsReading({ lat: 12.95, lng: 74.95 }, 12);

    expect(inside.isOnCampus).toBe(true);
    expect(inside.state.confidence).toBe('estimated');
    expect(outside.isOnCampus).toBe(false);
    expect(outside.state.confidence).toBe('unavailable');
  });
});

describe('Phase 5 — step estimation (never claims confirmed precision)', () => {
  it('detects two clear footfalls from a synthetic walking signal', () => {
    const config = { sensitivity: 'normal' as const, minStepIntervalMs: 280 };
    let state = createStepEstimatorState();
    let steps = 0;

    const samples = [
      { magnitude: 9.8, timestamp: 0 },
      { magnitude: 14, timestamp: 200 },
      { magnitude: 5.5, timestamp: 400 },
      { magnitude: 14, timestamp: 600 },
      { magnitude: 5.5, timestamp: 800 },
    ];

    for (const sample of samples) {
      const result = processStepSample(state, sample, config);
      state = result.state;
      if (result.stepDetected) steps += 1;
    }

    expect(steps).toBe(2);
    expect(state.stepCount).toBe(2);
    expect(state.distanceMeters).toBeCloseTo(DEFAULT_STEP_LENGTH_METERS * 2, 5);
  });

  it('honours sensitivity thresholds', () => {
    expect(STEP_THRESHOLDS.firm).toBeGreaterThan(STEP_THRESHOLDS.normal);
    expect(STEP_THRESHOLDS.normal).toBeGreaterThan(STEP_THRESHOLDS.light);

    const samples = [
      { magnitude: 9.8, timestamp: 0 },
      { magnitude: 12.2, timestamp: 200 },
      { magnitude: 8.5, timestamp: 400 },
    ];

    const run = (sensitivity: 'normal' | 'light') => {
      let state = createStepEstimatorState();
      let steps = 0;
      for (const sample of samples) {
        const result = processStepSample(state, sample, { sensitivity });
        state = result.state;
        if (result.stepDetected) steps += 1;
      }
      return steps;
    };

    expect(run('light')).toBe(1);
    expect(run('normal')).toBe(0);
  });

  it('supports the manual +1 step fallback', () => {
    let state = createStepEstimatorState();
    state = recordManualStep(state, { stepLengthMeters: 0.8 });
    state = recordManualStep(state, { stepLengthMeters: 0.8 });

    expect(state.stepCount).toBe(2);
    expect(state.distanceMeters).toBeCloseTo(1.6, 5);
  });

  it('clamps step length to the surveyed 0.45 – 1.00 m range', () => {
    expect(clampStepLength(0.2)).toBe(0.45);
    expect(clampStepLength(2)).toBe(1);
    expect(clampStepLength(Number.NaN)).toBe(DEFAULT_STEP_LENGTH_METERS);
  });

  it('computes segment progress without overshooting', () => {
    expect(estimateSegmentProgress(30, 120)).toEqual({
      ratio: 0.25,
      remainingMeters: 90,
      isComplete: false,
    });
    expect(estimateSegmentProgress(130, 120)).toEqual({
      ratio: 1,
      remainingMeters: 0,
      isComplete: true,
    });
    expect(estimateSegmentProgress(10, 0)).toEqual({
      ratio: 0,
      remainingMeters: 0,
      isComplete: false,
    });
  });

  it('downgrades a confirmed anchor to estimated after sustained movement', () => {
    const node = routeNodes.find((candidate) => candidate.id === 'node-ab3-rm-3502')!;
    const confirmed = confirmPositionAtNode(node, 'manual_selection', 1_000_000);

    const afterShortWalk = applyStepMovementToPosition(confirmed, 10, 1_001_000);
    expect(afterShortWalk.confidence).toBe('confirmed');
    expect(afterShortWalk.unconfirmedDistanceMeters).toBe(10);

    const afterLongWalk = applyStepMovementToPosition(afterShortWalk, 20, 1_002_000);
    expect(afterLongWalk.confidence).toBe('estimated');
    expect(afterLongWalk.nodeId).toBeUndefined();
    expect(afterLongWalk.source).toBe('step_estimate');
  });

  it('never upgrades an unavailable position through step counting', () => {
    const unavailable = createUnavailablePosition();
    const moved = applyStepMovementToPosition(unavailable, 40, Date.now());

    expect(moved.confidence).toBe('unavailable');
    expect(moved.unconfirmedDistanceMeters).toBe(40);
  });
});
