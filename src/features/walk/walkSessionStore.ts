import { VOICE_LANGUAGE_ORDER } from '@/engines/voice/languageRegistry';
import type { RoutePreference } from '@/types/navigation';
import {
  WALK_SESSION_STORAGE_KEY,
  WALK_SESSION_VERSION,
  type WalkConfidence,
  type WalkSession,
  type WalkStatus,
} from './walkSession';

const PREFERENCES = new Set<RoutePreference>(['fastest', 'avoid_stairs', 'avoid_lifts', 'covered']);
const CONFIDENCES = new Set<WalkConfidence>(['confirmed', 'estimated', 'unavailable']);
const STATUSES = new Set<WalkStatus>(['walking', 'arrived', 'stopped']);
const LANGUAGES = new Set<string>(VOICE_LANGUAGE_ORDER);

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function isWalkSession(value: unknown): value is WalkSession {
  if (!value || typeof value !== 'object') return false;
  const session = value as Partial<WalkSession>;
  return session.version === WALK_SESSION_VERSION
    && typeof session.id === 'string' && session.id.length > 0
    && typeof session.routeKey === 'string' && session.routeKey.length > 0
    && typeof session.originNodeId === 'string' && session.originNodeId.length > 0
    && typeof session.destinationNodeId === 'string' && session.destinationNodeId.length > 0
    && typeof session.preference === 'string' && PREFERENCES.has(session.preference as RoutePreference)
    && isFiniteNumber(session.totalSteps) && session.totalSteps >= 1
    && isFiniteNumber(session.currentStepIndex) && session.currentStepIndex >= 0
    && session.currentStepIndex < session.totalSteps
    && typeof session.confidence === 'string' && CONFIDENCES.has(session.confidence as WalkConfidence)
    && isFiniteNumber(session.distanceSinceConfirmMeters) && session.distanceSinceConfirmMeters >= 0
    && isFiniteNumber(session.strideMeters) && session.strideMeters >= 0.45 && session.strideMeters <= 1.1
    && typeof session.language === 'string' && LANGUAGES.has(session.language)
    && typeof session.handsFree === 'boolean'
    && typeof session.status === 'string' && STATUSES.has(session.status as WalkStatus)
    && isFiniteNumber(session.createdAt)
    && isFiniteNumber(session.updatedAt);
}

export function loadWalkSession(storage: Pick<Storage, 'getItem'> | undefined = typeof window === 'undefined' ? undefined : window.localStorage): WalkSession | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(WALK_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isWalkSession(parsed) || parsed.status === 'stopped') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveWalkSession(
  session: WalkSession,
  storage: Pick<Storage, 'setItem'> | undefined = typeof window === 'undefined' ? undefined : window.localStorage
): void {
  if (!storage) return;
  try {
    storage.setItem(WALK_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // A walk can continue even when storage is unavailable; it just cannot resume.
  }
}

export function clearWalkSession(
  storage: Pick<Storage, 'removeItem'> | undefined = typeof window === 'undefined' ? undefined : window.localStorage
): void {
  if (!storage) return;
  try {
    storage.removeItem(WALK_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage restrictions.
  }
}
