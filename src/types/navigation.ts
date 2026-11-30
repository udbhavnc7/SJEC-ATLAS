import type { LngLat, PlaceLocale, RouteEdge, RouteInstructionKey } from './atlas';

export type RoutePreference =
  | 'fastest'
  | 'avoid_stairs'
  | 'avoid_lifts'
  | 'covered';

export type PositionConfidence = 'confirmed' | 'estimated' | 'unavailable';

export type RouteManeuverKind =
  | 'walk' | 'turn' | 'stairs' | 'lift' | 'ramp' | 'enter_building'
  | 'exit_building' | 'junction_hint' | 'landmark_check' | 'cross_road' | 'arrive';

/** Language-neutral route action; messageKey and params drive the sentence localiser. */
export interface RouteManeuver {
  id: string;
  kind: RouteManeuverKind;
  fromNodeId: string;
  toNodeId: string;
  messageKey: string;
  params: Record<string, string | number>;
  connectionType?: RouteEdge['connectionType'];
  instructionKey?: RouteInstructionKey;
  distanceMeters?: number | null;
  exactDistanceMeters?: number | null;
  dimensionQuality?: 'measured' | 'stepped' | 'plan_scaled' | 'unknown';
  turn?: 'straight' | 'slight_left' | 'left' | 'sharp_left' | 'slight_right' | 'right' | 'sharp_right' | 'around';
  vertical?: { mode: 'stairs' | 'lift' | 'ramp'; direction: 'up' | 'down' | 'unknown'; floors: number; toFloorLabel?: string };
  hint?: { opening: 'ahead' | 'left' | 'right'; what: 'corridor' | 'hall' | 'door' | 'open_area' };
  landmark?: { id: string; side: 'left' | 'right' | 'ahead' | 'behind'; kind: string; description: string };
  place?: { name: string; side?: 'left' | 'right' | 'ahead' };
  localizedSlots?: Partial<Record<PlaceLocale, Record<string, string>>>;
  confidence: 'high' | 'medium' | 'low';
}

export interface UserPositionState {
  confidence: PositionConfidence;
  source: 'qr_checkpoint' | 'manual_selection' | 'gps' | 'step_estimate' | 'none';
  nodeId?: string;
  buildingId?: string;
  floorId?: string;
  coordinates?: LngLat;
  accuracyMeters?: number;
  headingDegrees?: number;
  updatedAt: number;
  /** Estimated movement since the last confirmed anchor (step estimation only). */
  unconfirmedDistanceMeters?: number;
}

export interface RouteStep {
  index: number;
  fromNodeId: string;
  toNodeId: string;
  instruction: string;
  instructionKey?: RouteInstructionKey;
  connectionType: RouteEdge['connectionType'];
  distanceMeters: number;
  environment: 'outdoor' | 'indoor';
  buildingId?: string;
  floorId?: string;
  transitionType?: 'enter_building' | 'exit_building' | 'floor_change' | 'arrive';
  landmarkPhotoUrl?: string;
  maneuver?: RouteManeuver;
}

export interface ComputedRoute {
  status: 'ok' | 'no_verified_path' | 'same_node';
  originNodeId: string;
  destinationNodeId: string;
  preference: RoutePreference;
  nodeIds: string[];
  edges: RouteEdge[];
  steps: RouteStep[];
  totalDistanceMeters: number;
  estimatedWalkMinutes: number | null;
  isVerifiedStepFree: boolean;
  isVerifiedCovered: boolean;
  hasUnverifiedSegments: boolean;
  /** Honest, user-facing notes (e.g. preference fallback, unsurveyed step-free access). */
  warnings?: string[];
  /** True when a strict preference (avoid stairs/lifts) had to relax to fastest. */
  fallbackApplied?: boolean;
}
