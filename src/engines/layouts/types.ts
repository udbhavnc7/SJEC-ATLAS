export type LayoutReviewStatus = 'draft' | 'surveyed' | 'verified';
export type LayoutDimensionQuality = 'measured' | 'stepped' | 'plan_scaled' | 'unknown';
export type LayoutNodeKind =
  | 'entrance'
  | 'junction'
  | 'corridor_end'
  | 'door'
  | 'stair_landing'
  | 'lift_lobby'
  | 'room_door'
  | 'checkpoint'
  | 'outdoor_link';

export interface LayoutSourceReference {
  file: string;
  kind: 'powerpoint' | 'pdf' | 'walkthrough' | 'survey' | 'other';
  sha256?: string | null;
}

export interface FloorPlanSource {
  file: string;
  slide_number: number;
  slide_title: string | null;
  source_hash?: string | null;
}

export interface LayoutFloor {
  id: string;
  label: string;
  level_order: number;
  height_m: number | null;
  plan_asset: string | null;
  plan_source?: FloorPlanSource | null;
}

export interface LayoutNode {
  id: string;
  floor_id: string | null;
  kind: LayoutNodeKind;
  label: string;
  xy_m?: [number, number] | null;
  checkpoint?: {
    id: string;
    facing_bearing_deg: number | null;
    facing_description: string | null;
    display_name: string;
  } | null;
  landmark_ids: string[];
  arrival_view?: {
    opening: 'ahead' | 'left' | 'right' | null;
    what: 'corridor' | 'hall' | 'door' | 'open_area' | null;
    text: string | null;
  } | null;
}

export interface LayoutEdge {
  id: string;
  from: string;
  to: string;
  length_m: number | null;
  dim_quality: LayoutDimensionQuality;
  bearing_deg: number | null;
  bearing_source?: 'plan' | 'derived_from_narrative' | null;
  width_m: number | null;
  tags: string[];
  covered: boolean | null;
  step_free: boolean | null;
  notes: string | null;
  override_reason?: string | null;
}

export interface LayoutConnector {
  id: string;
  kind: 'stairs' | 'lift' | 'ramp';
  node_bottom: string;
  node_top: string;
  floors: number;
  flights: number | null;
  landing_turn: 'none' | 'left' | 'right' | 'u_turn' | null;
  exit_bearing_deg: number | null;
  step_free: boolean | null;
  to_floor_label: string | null;
  notes: string | null;
}

export interface LayoutEntrance {
  id: string;
  node_id: string;
  label: string;
  outdoor_node_ref: string | null;
  accessible: boolean | null;
}

export interface LayoutSpace {
  id: string;
  place_id: string | null;
  floor_id: string;
  name_on_sign: string;
  room_no: string | null;
  entrance_node: string;
  side_of_corridor: 'left' | 'right' | 'ahead' | null;
  spoken_variants: string[];
}

export interface LayoutLandmark {
  id: string;
  floor_id: string;
  near_node: string | null;
  near_edge: string | null;
  side: 'left' | 'right' | 'ahead' | 'behind' | null;
  kind: string;
  durability: 'permanent' | 'semi' | 'temporary';
  description: string;
  photo: string | null;
}

export interface BuildingLayout {
  schema_version: 1;
  fictional: boolean;
  source?: LayoutSourceReference | null;
  building: {
    id: string;
    names: Record<string, { text: string | null }>;
    georef?: {
      origin_lat: number | null;
      origin_lon: number | null;
      plan_north_offset_deg: number | null;
    } | null;
    survey: {
      surveyed_by: string | null;
      surveyed_on: string | null;
      verified_by?: string | null;
      verified_on?: string | null;
      stride_m?: number | null;
      review_status: LayoutReviewStatus;
    };
  };
  floors: LayoutFloor[];
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  connectors: LayoutConnector[];
  entrances: LayoutEntrance[];
  spaces: LayoutSpace[];
  landmarks: LayoutLandmark[];
}

export interface LayoutIssue {
  severity: 'error' | 'warning';
  code: string;
  path: string;
  message: string;
}

export interface LayoutValidationResult {
  valid: boolean;
  issues: LayoutIssue[];
}
