import type { VoiceLanguageCode } from '@/engines/voice/languageRegistry';
import type { RouteManeuverKind, RoutePreference, RouteStep } from '@/types/navigation';

export const WALK_SESSION_VERSION = 1;
export const WALK_SESSION_STORAGE_KEY = 'atlas.walk.session.v1';
export const MIN_STRIDE_METERS = 0.45;
export const MAX_STRIDE_METERS = 1.1;
export const DEFAULT_STRIDE_METERS = 0.7;

export type WalkConfidence = 'confirmed' | 'estimated' | 'unavailable';
export type WalkStatus = 'walking' | 'arrived' | 'stopped';

export type WalkProgressSource =
  | 'qr_checkpoint'
  | 'user_confirmation'
  | 'landmark_confirmation'
  | 'step_estimate';

export type WalkAdvanceOutcome =
  | 'advanced'
  | 'arrived'
  | 'confirmation_required'
  | 'inactive'
  | 'invalid';

export interface WalkSession {
  version: typeof WALK_SESSION_VERSION;
  id: string;
  routeKey: string;
  originNodeId: string;
  destinationNodeId: string;
  preference: RoutePreference;
  totalSteps: number;
  currentStepIndex: number;
  confidence: WalkConfidence;
  lastConfirmedNodeId?: string;
  distanceSinceConfirmMeters: number;
  strideMeters: number;
  language: VoiceLanguageCode;
  handsFree: boolean;
  status: WalkStatus;
  createdAt: number;
  updatedAt: number;
}

export interface CreateWalkSessionInput {
  originNodeId: string;
  destinationNodeId: string;
  preference: RoutePreference;
  totalSteps: number;
  language: VoiceLanguageCode;
  strideMeters?: number;
  now?: number;
}

export interface WalkAdvanceResult {
  session: WalkSession;
  outcome: WalkAdvanceOutcome;
}

export interface WalkEstimateResult {
  session: WalkSession;
  advanced: boolean;
  nearing: boolean;
  requiresConfirmation: boolean;
}

export interface WalkResyncResult {
  session: WalkSession;
  matched: boolean;
}

const CONFIRM_REQUIRED_KINDS: ReadonlySet<RouteManeuverKind> = new Set([
  'turn',
  'stairs',
  'lift',
  'ramp',
  'enter_building',
  'exit_building',
  'landmark_check',
  'cross_road',
  'arrive',
]);

const CONFIRM_REQUIRED_CONNECTIONS: ReadonlySet<RouteStep['connectionType']> = new Set([
  'stairs',
  'elevator',
  'ramp',
  'doorway',
]);

export function walkRouteKey(
  originNodeId: string,
  destinationNodeId: string,
  preference: RoutePreference,
  totalSteps: number
): string {
  return `${originNodeId}>${destinationNodeId}|${preference}|${totalSteps}`;
}

function clampStride(value: number | undefined): number {
  const stride = typeof value === 'number' && Number.isFinite(value) ? value : DEFAULT_STRIDE_METERS;
  return Math.max(MIN_STRIDE_METERS, Math.min(MAX_STRIDE_METERS, Math.round(stride * 100) / 100));
}

/**
 * A decision point is a turn, stairs/lift/ramp, a doorway or the arrival.
 * Straight corridor walking may be estimated from steps; crossings must be
 * confirmed by the walker, a landmark or a QR checkpoint.
 */
export function isDecisionStep(step: RouteStep | undefined): boolean {
  if (!step) return true;
  if (step.maneuver?.kind === 'arrive') return true;
  if (step.maneuver?.kind && CONFIRM_REQUIRED_KINDS.has(step.maneuver.kind)) return true;
  if (step.maneuver?.turn && step.maneuver.turn !== 'straight') return true;
  if (step.transitionType && step.transitionType !== 'arrive') return true;
  if (step.connectionType && CONFIRM_REQUIRED_CONNECTIONS.has(step.connectionType)) return true;
  return false;
}

export function createWalkSession(input: CreateWalkSessionInput): WalkSession {
  const now = input.now ?? Date.now();
  const totalSteps = Math.max(1, Math.floor(input.totalSteps));
  return {
    version: WALK_SESSION_VERSION,
    id: `walk-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    routeKey: walkRouteKey(input.originNodeId, input.destinationNodeId, input.preference, totalSteps),
    originNodeId: input.originNodeId,
    destinationNodeId: input.destinationNodeId,
    preference: input.preference,
    totalSteps,
    currentStepIndex: 0,
    confidence: 'unavailable',
    distanceSinceConfirmMeters: 0,
    strideMeters: clampStride(input.strideMeters),
    language: input.language,
    handsFree: false,
    status: 'walking',
    createdAt: now,
    updatedAt: now,
  };
}

export function walkSessionMatchesRoute(session: WalkSession, routeKey: string): boolean {
  return session.routeKey === routeKey && session.totalSteps > 0;
}

export function currentWalkStep(session: WalkSession, steps: readonly RouteStep[]): RouteStep | undefined {
  return steps[Math.min(Math.max(0, session.currentStepIndex), Math.max(0, steps.length - 1))];
}

export function walkStepNumber(session: WalkSession): number {
  return Math.min(session.currentStepIndex + 1, session.totalSteps);
}

export function walkProgressPercent(session: WalkSession): number {
  if (session.status === 'arrived') return 100;
  if (session.totalSteps <= 1) return 0;
  return Math.round((session.currentStepIndex / session.totalSteps) * 100);
}

export function walkDistanceRemainingMeters(steps: readonly RouteStep[], session: WalkSession): number {
  return Math.round(
    steps
      .slice(session.currentStepIndex)
      .reduce((total, step) => total + (Number.isFinite(step.distanceMeters) ? step.distanceMeters : 0), 0)
  );
}

function nextSession(
  session: WalkSession,
  changes: Partial<WalkSession>,
  now: number
): WalkSession {
  return { ...session, ...changes, updatedAt: now };
}

function applyConfirmation(
  session: WalkSession,
  source: WalkProgressSource,
  confirmedNodeId: string
): Pick<WalkSession, 'confidence' | 'lastConfirmedNodeId' | 'distanceSinceConfirmMeters'> {
  if (source === 'step_estimate') {
    return {
      confidence: 'estimated',
      lastConfirmedNodeId: session.lastConfirmedNodeId,
      distanceSinceConfirmMeters: session.distanceSinceConfirmMeters,
    };
  }
  return {
    confidence: 'confirmed',
    lastConfirmedNodeId: confirmedNodeId,
    distanceSinceConfirmMeters: 0,
  };
}

export function advanceWalkSession(
  session: WalkSession,
  steps: readonly RouteStep[],
  source: WalkProgressSource,
  now = Date.now()
): WalkAdvanceResult {
  if (session.status !== 'walking') return { session, outcome: 'inactive' };
  if (steps.length !== session.totalSteps) return { session, outcome: 'invalid' };

  const step = currentWalkStep(session, steps);
  if (!step) return { session, outcome: 'invalid' };
  if (source === 'step_estimate' && isDecisionStep(step)) {
    return { session, outcome: 'confirmation_required' };
  }

  const isLast = session.currentStepIndex >= steps.length - 1;
  if (isLast) {
    const confirmed = applyConfirmation(session, source, step.toNodeId);
    return {
      session: nextSession(
        session,
        {
          ...confirmed,
          status: 'arrived',
          currentStepIndex: steps.length - 1,
        },
        now
      ),
      outcome: 'arrived',
    };
  }

  const confirmed = applyConfirmation(session, source, step.toNodeId);
  return {
    session: nextSession(
      session,
      {
        ...confirmed,
        currentStepIndex: session.currentStepIndex + 1,
        lastConfirmedNodeId: source === 'step_estimate'
          ? session.lastConfirmedNodeId
          : step.toNodeId,
        distanceSinceConfirmMeters: 0,
      },
      now
    ),
    outcome: 'advanced',
  };
}

export function regressWalkSession(session: WalkSession, now = Date.now()): WalkSession {
  if (session.status === 'stopped') return session;
  return nextSession(
    session,
    {
      currentStepIndex: Math.max(0, session.currentStepIndex - 1),
      status: 'walking',
      distanceSinceConfirmMeters: 0,
    },
    now
  );
}

/**
 * Re-anchors at a QR checkpoint or landmark. A matching destination node means
 * that step is complete; a matching origin node means the current instruction
 * is still the right one.
 */
export function resyncWalkSession(
  session: WalkSession,
  steps: readonly RouteStep[],
  nodeId: string,
  _source: WalkProgressSource,
  now = Date.now()
): WalkResyncResult {
  if (session.status === 'stopped') return { session, matched: false };
  const currentIndex = Math.min(session.currentStepIndex, Math.max(0, steps.length - 1));

  for (let index = currentIndex; index < steps.length; index += 1) {
    const step = steps[index]!;
    if (step.toNodeId !== nodeId) continue;
    const arrived = index >= steps.length - 1;
    return {
      session: nextSession(
        session,
        {
          currentStepIndex: arrived ? index : index + 1,
          status: arrived ? 'arrived' : 'walking',
          confidence: 'confirmed',
          lastConfirmedNodeId: nodeId,
          distanceSinceConfirmMeters: 0,
        },
        now
      ),
      matched: true,
    };
  }

  for (let index = currentIndex; index < steps.length; index += 1) {
    const step = steps[index]!;
    if (step.fromNodeId !== nodeId) continue;
    return {
      session: nextSession(
        session,
        {
          currentStepIndex: index,
          status: 'walking',
          confidence: 'confirmed',
          lastConfirmedNodeId: nodeId,
          distanceSinceConfirmMeters: 0,
        },
        now
      ),
      matched: true,
    };
  }

  return { session, matched: false };
}

/**
 * Adds dead-reckoned distance. Straight walking advances automatically; a
 * decision point returns a confirmation request and never moves the session.
 */
export function recordWalkEstimate(
  session: WalkSession,
  steps: readonly RouteStep[],
  metres: number,
  now = Date.now()
): WalkEstimateResult {
  if (session.status !== 'walking' || steps.length !== session.totalSteps) {
    return { session, advanced: false, nearing: false, requiresConfirmation: false };
  }
  const added = Math.max(0, Number.isFinite(metres) ? metres : 0);
  if (added === 0) {
    return { session, advanced: false, nearing: false, requiresConfirmation: false };
  }

  const step = currentWalkStep(session, steps);
  if (!step) {
    return { session, advanced: false, nearing: false, requiresConfirmation: false };
  }
  const distance = Math.max(0, step.distanceMeters ?? 0);
  const accumulated = session.distanceSinceConfirmMeters + added;
  const nearing = distance > 0 && accumulated >= distance * 0.75;
  const requiresConfirmation = isDecisionStep(step);

  if (requiresConfirmation) {
    return {
      session: nextSession(
        session,
        {
          confidence: session.confidence === 'confirmed' ? 'confirmed' : 'estimated',
          distanceSinceConfirmMeters: accumulated,
        },
        now
      ),
      advanced: false,
      nearing,
      requiresConfirmation: true,
    };
  }

  if (distance > 0 && accumulated >= distance) {
    const result = advanceWalkSession(
      { ...session, distanceSinceConfirmMeters: accumulated },
      steps,
      'step_estimate',
      now
    );
    return {
      session: result.session,
      advanced: result.outcome === 'advanced' || result.outcome === 'arrived',
      nearing: false,
      requiresConfirmation: false,
    };
  }

  return {
    session: nextSession(
      session,
      {
        confidence: session.confidence === 'confirmed' ? 'confirmed' : 'estimated',
        distanceSinceConfirmMeters: accumulated,
      },
      now
    ),
    advanced: false,
    nearing,
    requiresConfirmation: false,
  };
}

export function setWalkLanguage(session: WalkSession, language: VoiceLanguageCode, now = Date.now()): WalkSession {
  return nextSession(session, { language }, now);
}

export function setWalkHandsFree(session: WalkSession, handsFree: boolean, now = Date.now()): WalkSession {
  return nextSession(session, { handsFree }, now);
}

export function setWalkStride(session: WalkSession, strideMeters: number, now = Date.now()): WalkSession {
  return nextSession(session, { strideMeters: clampStride(strideMeters) }, now);
}

export function stopWalkSession(session: WalkSession, now = Date.now()): WalkSession {
  return nextSession(session, { status: 'stopped' }, now);
}
