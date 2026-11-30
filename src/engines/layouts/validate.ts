import { buildingLayoutSchema } from './schema';
import type { BuildingLayout, LayoutIssue, LayoutValidationResult } from './types';
import { bearingForEdge } from './bearings';

export interface LayoutValidationOptions {
  production?: boolean;
  canonicalBuildingIds?: Iterable<string>;
  canonicalPlaceIds?: Iterable<string>;
  outdoorNodeIds?: Iterable<string>;
  publishedPlaceIds?: Iterable<string>;
  floorSignageLabels?: Iterable<string>;
}

function issue(
  severity: LayoutIssue['severity'],
  code: string,
  path: string,
  message: string
): LayoutIssue {
  return { severity, code, path, message };
}

function allIds(layout: BuildingLayout): Array<[string, string]> {
  return [
    ...layout.floors.map(({ id }, index) => [id, `floors[${index}].id`] as [string, string]),
    ...layout.nodes.map(({ id }, index) => [id, `nodes[${index}].id`] as [string, string]),
    ...layout.edges.map(({ id }, index) => [id, `edges[${index}].id`] as [string, string]),
    ...layout.connectors.map(({ id }, index) => [id, `connectors[${index}].id`] as [string, string]),
    ...layout.entrances.map(({ id }, index) => [id, `entrances[${index}].id`] as [string, string]),
    ...layout.spaces.map(({ id }, index) => [id, `spaces[${index}].id`] as [string, string]),
    ...layout.landmarks.map(({ id }, index) => [id, `landmarks[${index}].id`] as [string, string]),
    ...layout.nodes.flatMap((node, index) =>
      node.checkpoint ? [[node.checkpoint.id, `nodes[${index}].checkpoint.id`] as [string, string]] : []
    ),
  ];
}

function connectedFromEntrances(layout: BuildingLayout): Set<string> {
  const adjacency = new Map(layout.nodes.map((node) => [node.id, new Set<string>()]));
  const link = (from: string, to: string): void => {
    adjacency.get(from)?.add(to);
    adjacency.get(to)?.add(from);
  };
  for (const edge of layout.edges) link(edge.from, edge.to);
  for (const connector of layout.connectors) link(connector.node_bottom, connector.node_top);

  const starts = layout.entrances.map((entrance) => entrance.node_id);
  const seen = new Set(starts);
  const queue = [...starts];
  while (queue.length) {
    const current = queue.shift()!;
    for (const next of adjacency.get(current) ?? []) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

function addSchemaErrors(error: { issues: Array<{ path: PropertyKey[]; message: string }> }): LayoutIssue[] {
  return error.issues.map((entry) =>
    issue('error', 'SCHEMA', entry.path.map(String).join('.'), entry.message)
  );
}

export function validateBuildingLayout(
  input: unknown,
  options: LayoutValidationOptions = {}
): { layout?: BuildingLayout; result: LayoutValidationResult } {
  const parsed = buildingLayoutSchema.safeParse(input);
  if (!parsed.success) {
    const issues = addSchemaErrors(parsed.error);
    return { result: { valid: false, issues } };
  }

  const layout = parsed.data as BuildingLayout;
  const issues: LayoutIssue[] = [];
  const nodeById = new Map(layout.nodes.map((node) => [node.id, node]));
  const floorById = new Map(layout.floors.map((floor) => [floor.id, floor]));
  const edgeById = new Map(layout.edges.map((edge) => [edge.id, edge]));
  const addError = (code: string, path: string, message: string): void => {
    issues.push(issue('error', code, path, message));
  };
  const addWarning = (code: string, path: string, message: string): void => {
    issues.push(issue('warning', code, path, message));
  };

  const seenIds = new Map<string, string>();
  for (const [id, path] of allIds(layout)) {
    const previousPath = seenIds.get(id);
    if (previousPath) addError('DUPLICATE_ID', path, `ID "${id}" is already used at ${previousPath}.`);
    else seenIds.set(id, path);
  }

  const canonicalBuildings = options.canonicalBuildingIds
    ? new Set(options.canonicalBuildingIds)
    : null;
  if (canonicalBuildings && !canonicalBuildings.has(layout.building.id) && !layout.fictional) {
    addError('UNKNOWN_BUILDING', 'building.id', `"${layout.building.id}" is not a canonical building ID.`);
  }

  if (options.production && layout.fictional) {
    addError('FICTIONAL_PRODUCTION', 'fictional', 'Fictional layout data cannot enter production.');
  }

  if (layout.building.survey.review_status === 'verified' && !layout.building.survey.verified_by) {
    addError('MISSING_VERIFIER', 'building.survey.verified_by', 'Verified layouts must name the verifier.');
  }
  if (layout.building.survey.review_status === 'verified' && !layout.building.survey.verified_on) {
    addError('MISSING_VERIFICATION_DATE', 'building.survey.verified_on', 'Verified layouts must include the verification date.');
  }

  for (const [index, node] of layout.nodes.entries()) {
    if (node.floor_id !== null && !floorById.has(node.floor_id)) {
      addError('MISSING_FLOOR', `nodes[${index}].floor_id`, `Unknown floor "${node.floor_id}".`);
    }
    if (node.floor_id === null && node.kind !== 'outdoor_link') {
      addError('NODE_FLOOR_REQUIRED', `nodes[${index}].floor_id`, 'Only outdoor_link nodes may have no floor.');
    }
    if (node.kind === 'checkpoint' && !node.checkpoint) {
      addError('CHECKPOINT_DETAILS_REQUIRED', `nodes[${index}]`, 'Checkpoint nodes need permanent checkpoint details.');
    }
    if (node.checkpoint && node.checkpoint.facing_bearing_deg === null && !node.checkpoint.facing_description) {
      addError('CHECKPOINT_FACING', `nodes[${index}].checkpoint`, 'A checkpoint needs a facing bearing or description.');
    }
    for (const landmarkId of node.landmark_ids) {
      if (!layout.landmarks.some((landmark) => landmark.id === landmarkId)) {
        addError('MISSING_LANDMARK', `nodes[${index}].landmark_ids`, `Unknown landmark "${landmarkId}".`);
      }
    }
  }

  for (const [index, edge] of layout.edges.entries()) {
    const from = nodeById.get(edge.from);
    const to = nodeById.get(edge.to);
    if (!from) addError('MISSING_NODE', `edges[${index}].from`, `Unknown node "${edge.from}".`);
    if (!to) addError('MISSING_NODE', `edges[${index}].to`, `Unknown node "${edge.to}".`);
    if (edge.length_m !== null && edge.dim_quality === 'unknown') {
      addError('LENGTH_WITHOUT_TIER', `edges[${index}].dim_quality`, 'A measured length must declare its dimension quality.');
    }
    if (edge.length_m !== null && edge.length_m <= 0) {
      addError('INVALID_LENGTH', `edges[${index}].length_m`, 'Edge lengths must be greater than zero.');
    }
    if (edge.length_m !== null && edge.length_m > 150 && !edge.override_reason) {
      addError('ABSURD_INDOOR_LENGTH', `edges[${index}].length_m`, 'Indoor edges over 150 m need an explicit override_reason.');
    }
    if (!bearingForEdge(edge, layout)) {
      addError('MISSING_BEARING', `edges[${index}].bearing_deg`, 'P0 route edges need a bearing or coordinates from which one can be derived.');
    }
    if (from?.xy_m && to?.xy_m && edge.length_m !== null) {
      const geometricLength = Math.hypot(to.xy_m[0] - from.xy_m[0], to.xy_m[1] - from.xy_m[1]);
      const relativeDifference = Math.abs(geometricLength - edge.length_m) / edge.length_m;
      if (relativeDifference > 0.15) {
        addWarning('XY_LENGTH_MISMATCH', `edges[${index}]`, `Plan geometry differs from the stated length by ${Math.round(relativeDifference * 100)}%.`);
      }
    }
    if (edge.bearing_deg !== null) {
      const nearest45 = Math.round(edge.bearing_deg / 45) * 45;
      const delta = Math.abs((((edge.bearing_deg - nearest45) % 360) + 540) % 360 - 180);
      if (delta > 8) addWarning('UNUSUAL_BEARING', `edges[${index}].bearing_deg`, 'Bearing is not close to a 45° increment; confirm it against the plan.');
    }
    if (edge.dim_quality === 'plan_scaled' && layout.building.survey.review_status === 'verified') {
      addWarning('PLAN_SCALED_VERIFIED', `edges[${index}].dim_quality`, 'A plan-scaled edge is included in a verified layout.');
    }
  }

  for (const [index, connector] of layout.connectors.entries()) {
    const bottom = nodeById.get(connector.node_bottom);
    const top = nodeById.get(connector.node_top);
    if (!bottom) addError('MISSING_CONNECTOR_NODE', `connectors[${index}].node_bottom`, `Unknown node "${connector.node_bottom}".`);
    if (!top) addError('MISSING_CONNECTOR_NODE', `connectors[${index}].node_top`, `Unknown node "${connector.node_top}".`);
    if (!bottom || !top) continue;
    const bottomFloor = bottom.floor_id ? floorById.get(bottom.floor_id) : undefined;
    const topFloor = top.floor_id ? floorById.get(top.floor_id) : undefined;
    if (!bottomFloor || !topFloor) {
      addError('CONNECTOR_FLOOR_REQUIRED', `connectors[${index}]`, 'Both ends of a vertical connector must be on known floors.');
      continue;
    }
    const floorDelta = Math.abs(topFloor.level_order - bottomFloor.level_order);
    if (floorDelta !== connector.floors) {
      addError('CONNECTOR_FLOOR_MISMATCH', `connectors[${index}].floors`, `Connector declares ${connector.floors} floors but endpoint levels differ by ${floorDelta}.`);
    }
    if (connector.to_floor_label && connector.to_floor_label !== topFloor.label) {
      addWarning('CONNECTOR_LABEL_MISMATCH', `connectors[${index}].to_floor_label`, `Expected destination label "${topFloor.label}" from the floor record.`);
    }
    if (connector.exit_bearing_deg === null) {
      addWarning('CONNECTOR_EXIT_BEARING_UNKNOWN', `connectors[${index}].exit_bearing_deg`, 'Arrival direction after the connector is unknown.');
    }
  }

  const outdoorNodeIds = new Set(options.outdoorNodeIds ?? []);
  for (const [index, entrance] of layout.entrances.entries()) {
    if (!nodeById.has(entrance.node_id)) {
      addError('MISSING_ENTRANCE_NODE', `entrances[${index}].node_id`, `Unknown node "${entrance.node_id}".`);
    }
    if (!entrance.outdoor_node_ref && !layout.fictional) {
      addError('ENTRANCE_OUTDOOR_LINK', `entrances[${index}].outdoor_node_ref`, 'A real building entrance must link to an outdoor graph node.');
    }
    if (entrance.outdoor_node_ref && outdoorNodeIds.size > 0 && !outdoorNodeIds.has(entrance.outdoor_node_ref) && !nodeById.has(entrance.outdoor_node_ref)) {
      addError('MISSING_OUTDOOR_NODE', `entrances[${index}].outdoor_node_ref`, `Outdoor node "${entrance.outdoor_node_ref}" is not in the existing campus graph.`);
    }
  }

  const canonicalPlaces = options.canonicalPlaceIds ? new Set(options.canonicalPlaceIds) : null;
  for (const [index, space] of layout.spaces.entries()) {
    if (!floorById.has(space.floor_id)) addError('MISSING_SPACE_FLOOR', `spaces[${index}].floor_id`, `Unknown floor "${space.floor_id}".`);
    const spaceEntrance = nodeById.get(space.entrance_node);
    if (!spaceEntrance) addError('MISSING_SPACE_ENTRANCE', `spaces[${index}].entrance_node`, `Unknown entrance node "${space.entrance_node}".`);
    else if (spaceEntrance.floor_id !== space.floor_id) {
      addError('SPACE_FLOOR_MISMATCH', `spaces[${index}].floor_id`, `Space floor "${space.floor_id}" differs from its entrance node floor "${spaceEntrance.floor_id}".`);
    }
    if (!space.place_id && !layout.fictional) addError('MISSING_PLACE_ID', `spaces[${index}].place_id`, 'Real spaces must reference an existing canonical place ID.');
    if (space.place_id && canonicalPlaces && !canonicalPlaces.has(space.place_id) && !layout.fictional) {
      addError('UNKNOWN_PLACE_ID', `spaces[${index}].place_id`, `"${space.place_id}" is not a canonical place ID.`);
    }
  }

  for (const [index, landmark] of layout.landmarks.entries()) {
    if (!floorById.has(landmark.floor_id)) addError('MISSING_LANDMARK_FLOOR', `landmarks[${index}].floor_id`, `Unknown floor "${landmark.floor_id}".`);
    if (landmark.near_node && !nodeById.has(landmark.near_node)) addError('MISSING_LANDMARK_NODE', `landmarks[${index}].near_node`, `Unknown node "${landmark.near_node}".`);
    if (landmark.near_edge && !edgeById.has(landmark.near_edge)) addError('MISSING_LANDMARK_EDGE', `landmarks[${index}].near_edge`, `Unknown edge "${landmark.near_edge}".`);
    if (landmark.side === null) addWarning('LANDMARK_SIDE_UNKNOWN', `landmarks[${index}].side`, 'Landmark side is unspecified.');
  }

  const reachable = connectedFromEntrances(layout);
  const publishedPlaces = new Set(options.publishedPlaceIds ?? []);
  for (const [index, space] of layout.spaces.entries()) {
    if ((publishedPlaces.size === 0 || (space.place_id && publishedPlaces.has(space.place_id))) && !reachable.has(space.entrance_node)) {
      addError('DISCONNECTED_DESTINATION', `spaces[${index}].entrance_node`, `Destination "${space.name_on_sign}" is disconnected from all building entrances.`);
    }
  }

  const decisionKinds = new Set(['junction', 'corridor_end', 'stair_landing', 'lift_lobby']);
  layout.nodes.forEach((node, index) => {
    const hasPhoto = node.landmark_ids.some((id) => layout.landmarks.some((landmark) => landmark.id === id && landmark.photo));
    if (decisionKinds.has(node.kind) && !hasPhoto) {
      addWarning('DECISION_PHOTO_MISSING', `nodes[${index}]`, 'No decision-point photo is linked to this node yet.');
    }
  });

  const signage = new Set(options.floorSignageLabels ?? []);
  if (signage.size) {
    layout.floors.forEach((floor, index) => {
      if (!signage.has(floor.label)) addWarning('FLOOR_LABEL_UNCONFIRMED', `floors[${index}].label`, `"${floor.label}" is not in the supplied signage label list.`);
    });
  }

  if (layout.source?.kind === 'powerpoint') {
    layout.floors.forEach((floor, index) => {
      if (!floor.plan_source) {
        addWarning('FLOOR_SOURCE_MISSING', `floors[${index}].plan_source`, `No source slide is recorded for "${floor.label}".`);
      } else if (floor.plan_source.file !== layout.source?.file) {
        addWarning('FLOOR_SOURCE_FILE_MISMATCH', `floors[${index}].plan_source.file`, 'Floor source file differs from the building deck provenance.');
      }
    });
  }

  return { layout, result: { valid: !issues.some(({ severity }) => severity === 'error'), issues } };
}
