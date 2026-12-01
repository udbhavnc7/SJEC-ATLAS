import { describe, expect, it } from 'vitest';
import { computeRoute } from '@/engines/routing/astar';
import { routeEdges, routeNodes } from '@/data/routeGraph';
import {
  advanceWalkSession,
  createWalkSession,
  currentWalkStep,
  isDecisionStep,
  recordWalkEstimate,
  regressWalkSession,
  resyncWalkSession,
  setWalkHandsFree,
  setWalkLanguage,
  setWalkStride,
  stopWalkSession,
  walkDistanceRemainingMeters,
  walkProgressPercent,
  walkRouteKey,
  walkStepNumber,
  walkSessionMatchesRoute,
} from '../walkSession';
import { clearWalkSession, loadWalkSession, saveWalkSession } from '../walkSessionStore';

function fixtureRoute() {
  const route = computeRoute(routeNodes, routeEdges, 'node-admin-main-ent', 'node-admin-sanjosh-hall', 'fastest');
  if (route.status !== 'ok') throw new Error('Fixture route must resolve.');
  return route;
}

function outdoorRoute() {
  const route = computeRoute(routeNodes, routeEdges, 'node-main-gate', 'node-ab3-rm-3502', 'fastest');
  if (route.status !== 'ok') throw new Error('Fixture route must resolve.');
  return route;
}

function sessionFor(route: ReturnType<typeof fixtureRoute>, now = 1_000) {
  return createWalkSession({
    originNodeId: route.originNodeId,
    destinationNodeId: route.destinationNodeId,
    preference: route.preference,
    totalSteps: route.steps.length,
    language: 'en',
    now,
  });
}

describe('walk session progress', () => {
  it('creates a resumable session with canonical route identity and clamped stride', () => {
    const route = fixtureRoute();
    const session = createWalkSession({
      originNodeId: route.originNodeId,
      destinationNodeId: route.destinationNodeId,
      preference: route.preference,
      totalSteps: route.steps.length,
      language: 'kn',
      strideMeters: 3,
      now: 42,
    });

    expect(session).toMatchObject({
      originNodeId: 'node-admin-main-ent',
      destinationNodeId: 'node-admin-sanjosh-hall',
      totalSteps: route.steps.length,
      currentStepIndex: 0,
      confidence: 'unavailable',
      language: 'kn',
      strideMeters: 1.1,
      status: 'walking',
      createdAt: 42,
      updatedAt: 42,
    });
    expect(session.routeKey).toBe(
      walkRouteKey(route.originNodeId, route.destinationNodeId, route.preference, route.steps.length)
    );
    expect(walkSessionMatchesRoute(session, session.routeKey)).toBe(true);
    expect(walkSessionMatchesRoute(session, 'another-route')).toBe(false);
  });

  it('treats turns, stairs, doorways and arrival as decision points', () => {
    const route = fixtureRoute();
    expect(isDecisionStep(route.steps[0])).toBe(true); // enter building
    expect(isDecisionStep(route.steps[1])).toBe(true); // stairs
    expect(isDecisionStep(route.steps[2])).toBe(true); // arrival

    const outdoor = outdoorRoute();
    expect(isDecisionStep(outdoor.steps[1])).toBe(true); // explicit turn
    expect(isDecisionStep(outdoor.steps[0])).toBe(false); // straight walk
    expect(isDecisionStep(outdoor.steps[3])).toBe(true); // enter building
  });

  it('never auto-advances past a decision from step estimates', () => {
    const route = fixtureRoute();
    const session = sessionFor(route);

    const first = recordWalkEstimate(session, route.steps, 50, 1_100);
    expect(first.advanced).toBe(false);
    expect(first.requiresConfirmation).toBe(true);
    expect(first.session.currentStepIndex).toBe(0);

    const confirm = advanceWalkSession(first.session, route.steps, 'user_confirmation', 1_200);
    expect(confirm.outcome).toBe('advanced');
    expect(confirm.session.currentStepIndex).toBe(1);
    expect(confirm.session.confidence).toBe('confirmed');
    expect(confirm.session.lastConfirmedNodeId).toBe('node-admin-ug-upper-staircase');
    expect(confirm.session.distanceSinceConfirmMeters).toBe(0);

    const stairs = recordWalkEstimate(confirm.session, route.steps, 100, 1_300);
    expect(stairs.advanced).toBe(false);
    expect(stairs.requiresConfirmation).toBe(true);
    expect(stairs.session.currentStepIndex).toBe(1);
  });

  it('auto-advances straight walking from a step estimate but marks it estimated', () => {
    const route = outdoorRoute();
    const session = createWalkSession({
      originNodeId: route.originNodeId,
      destinationNodeId: route.destinationNodeId,
      preference: route.preference,
      totalSteps: route.steps.length,
      language: 'en',
      strideMeters: 0.7,
      now: 1_000,
    });

    const first = recordWalkEstimate(session, route.steps, 130, 1_100);
    expect(first.advanced).toBe(false);
    expect(first.nearing).toBe(true);
    expect(first.session.confidence).toBe('estimated');

    const second = recordWalkEstimate(first.session, route.steps, 60, 1_200);
    expect(second.advanced).toBe(true);
    expect(second.session.currentStepIndex).toBe(1);
    expect(second.session.confidence).toBe('estimated');
  });

  it('asks for confirmation instead of advancing when an estimate reaches a turn', () => {
    const route = outdoorRoute();
    let session = createWalkSession({
      originNodeId: route.originNodeId,
      destinationNodeId: route.destinationNodeId,
      preference: route.preference,
      totalSteps: route.steps.length,
      language: 'en',
      now: 1_000,
    });
    session = advanceWalkSession(session, route.steps, 'user_confirmation', 1_050).session;
    expect(session.currentStepIndex).toBe(1);
    expect(currentWalkStep(session, route.steps)?.maneuver?.kind).toBe('turn');

    const estimate = recordWalkEstimate(session, route.steps, 10, 1_100);
    expect(estimate.advanced).toBe(false);
    expect(estimate.requiresConfirmation).toBe(true);
    expect(estimate.session.currentStepIndex).toBe(1);
  });

  it('reaches arrival only after confirming the final instruction', () => {
    const route = fixtureRoute();
    let session = sessionFor(route);

    session = advanceWalkSession(session, route.steps, 'user_confirmation', 1_100).session;
    session = advanceWalkSession(session, route.steps, 'user_confirmation', 1_200).session;
    expect(session.currentStepIndex).toBe(2);
    expect(session.status).toBe('walking');

    const arrival = advanceWalkSession(session, route.steps, 'user_confirmation', 1_300);
    expect(arrival.outcome).toBe('arrived');
    expect(arrival.session.status).toBe('arrived');
    expect(arrival.session.confidence).toBe('confirmed');
    expect(arrival.session.lastConfirmedNodeId).toBe('node-admin-sanjosh-hall');
    expect(walkProgressPercent(arrival.session)).toBe(100);
  });

  it('resyncs at a QR checkpoint ahead and keeps the next instruction ready', () => {
    const route = fixtureRoute();
    const session = sessionFor(route);
    const resync = resyncWalkSession(
      session,
      route.steps,
      'node-admin-ug-upper-staircase',
      'qr_checkpoint',
      1_100
    );

    expect(resync.matched).toBe(true);
    expect(resync.session.currentStepIndex).toBe(1);
    expect(resync.session.confidence).toBe('confirmed');
    expect(resync.session.lastConfirmedNodeId).toBe('node-admin-ug-upper-staircase');
  });

  it('resyncs at the origin of the current step without skipping it', () => {
    const route = fixtureRoute();
    const session = sessionFor(route);
    const resync = resyncWalkSession(session, route.steps, 'node-admin-main-ent', 'user_confirmation', 1_100);
    expect(resync.matched).toBe(true);
    expect(resync.session.currentStepIndex).toBe(0);
  });

  it('reports unmatched checkpoints so the UI can recompute from the confirmed node', () => {
    const route = fixtureRoute();
    const session = sessionFor(route);
    const resync = resyncWalkSession(session, route.steps, 'node-ab3-main-ent', 'qr_checkpoint', 1_100);
    expect(resync.matched).toBe(false);
    expect(resync.session).toBe(session);
  });

  it('steps back without pretending the location was confirmed, and stops cleanly', () => {
    const route = fixtureRoute();
    const session = advanceWalkSession(sessionFor(route), route.steps, 'user_confirmation', 1_100).session;

    const back = regressWalkSession(session, 1_200);
    expect(back.currentStepIndex).toBe(0);
    expect(back.status).toBe('walking');
    expect(back.distanceSinceConfirmMeters).toBe(0);

    const stopped = stopWalkSession(back, 1_300);
    expect(stopped.status).toBe('stopped');
    expect(advanceWalkSession(stopped, route.steps, 'user_confirmation', 1_400).outcome).toBe('inactive');
  });

  it('reports progress, current step and remaining distance', () => {
    const route = fixtureRoute();
    let session = sessionFor(route);
    expect(walkStepNumber(session)).toBe(1);
    expect(walkProgressPercent(session)).toBe(0);
    const total = walkDistanceRemainingMeters(route.steps, session);
    expect(total).toBe(51);

    session = advanceWalkSession(session, route.steps, 'user_confirmation', 1_100).session;
    expect(walkStepNumber(session)).toBe(2);
    expect(walkProgressPercent(session)).toBe(33);
    expect(walkDistanceRemainingMeters(route.steps, session)).toBe(37);
  });

  it('updates language, hands-free and calibrated stride without touching progress', () => {
    const route = fixtureRoute();
    const session = sessionFor(route);
    const changed = setWalkStride(setWalkHandsFree(setWalkLanguage(session, 'ml', 1_100), true, 1_100), 0.5, 1_100);
    expect(changed.language).toBe('ml');
    expect(changed.handsFree).toBe(true);
    expect(changed.strideMeters).toBe(0.5);
    expect(changed.currentStepIndex).toBe(0);
    expect(changed.confidence).toBe('unavailable');
  });

  it('rejects a step list that no longer matches the persisted session', () => {
    const route = fixtureRoute();
    const session = sessionFor(route);
    const result = advanceWalkSession(session, route.steps.slice(0, 2), 'user_confirmation', 1_100);
    expect(result.outcome).toBe('invalid');
    expect(result.session).toBe(session);
  });
});

describe('walk session storage', () => {
  it('saves, loads and clears a walk session', () => {
    const route = fixtureRoute();
    const session = sessionFor(route);
    const storage = new Map<string, string>();
    const adapter = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
      removeItem: (key: string) => void storage.delete(key),
    };

    saveWalkSession(session, adapter);
    expect(loadWalkSession(adapter)).toEqual(session);

    clearWalkSession(adapter);
    expect(loadWalkSession(adapter)).toBeNull();
  });

  it('ignores corrupt or stopped sessions', () => {
    const storage = new Map<string, string>();
    const adapter = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
      removeItem: (key: string) => void storage.delete(key),
    };
    storage.set('atlas.walk.session.v1', '{not-json');
    expect(loadWalkSession(adapter)).toBeNull();

    const route = fixtureRoute();
    saveWalkSession(stopWalkSession(sessionFor(route)), adapter);
    expect(loadWalkSession(adapter)).toBeNull();
  });
});
