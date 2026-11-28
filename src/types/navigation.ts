import type { LngLat, RouteEdge } from './atlas';

export type RoutePreference =
  | 'fastest'
  | 'avoid_stairs'
  | 'avoid_lifts'
  | 'covered';

export type PositionConfidence = 'confirmed' | 'estimated' | 'unavailable';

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
}

export interface RouteStep {
  index: number;
  fromNodeId: string;
  toNodeId: string;
  instruction: string;
  distanceMeters: number;
  environment: 'outdoor' | 'indoor';
  buildingId?: string;
  floorId?: string;
  transitionType?: 'enter_building' | 'exit_building' | 'floor_change' | 'arrive';
  landmarkPhotoUrl?: string;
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
}
