import type { RouteEdge, RouteNode } from '../../types/atlas';
import type { RouteStep } from '../../types/navigation';
import { computeRoute } from '../routing/astar';
import { adaptLayoutToRouteGraph } from './graphAdapter';
import type { BuildingLayout, LayoutIssue } from './types';

export interface GeneratedLayoutOutputs {
  graph: { nodes: RouteNode[]; edges: RouteEdge[] };
  instructions: Array<{
    routeId: string;
    language: 'en';
    reviewStatus: 'draft';
    steps: Array<RouteStep & {
      arrivalHint?: string;
      connectorDetails?: {
        kind: 'stairs' | 'lift' | 'ramp';
        floors: number;
        flights: number | null;
        landingTurn: string | null;
        exitBearingDeg: number | null;
        destinationFloorLabel: string | null;
      };
    }>;
  }>;
  unreachableSpaces: string[];
  reverseRouteGaps: string[];
  reportMarkdown: string;
}

function markdownCell(value: string): string {
  return value.replaceAll('|', '\\|').replaceAll('\n', ' ');
}

export function generateLayoutOutputs(
  layout: BuildingLayout,
  issues: LayoutIssue[],
  generatedAt = new Date().toISOString(),
  existingOutdoorNodes: RouteNode[] = []
): GeneratedLayoutOutputs {
  const adapted = adaptLayoutToRouteGraph(layout, { generatedAt, existingOutdoorNodes });
  const instructions: GeneratedLayoutOutputs['instructions'] = [];
  const unreachableSpaces: string[] = [];
  const reverseRouteGaps: string[] = [];
  const startNode = layout.entrances[0]?.node_id;
  if (startNode) {
    for (const space of layout.spaces) {
      const route = computeRoute(adapted.nodes, adapted.edges, startNode, space.entrance_node);
      if (route.status !== 'ok' && route.status !== 'same_node') {
        unreachableSpaces.push(space.name_on_sign);
        continue;
      }
      const reverseRoute = computeRoute(adapted.nodes, adapted.edges, space.entrance_node, startNode);
      if (reverseRoute.status !== 'ok' && reverseRoute.status !== 'same_node') {
        reverseRouteGaps.push(`${space.name_on_sign}: reverse graph route is unavailable.`);
      }
      if (reverseRoute.status === 'ok') {
        for (const edge of reverseRoute.edges) {
          if (!['stairs', 'elevator', 'ramp'].includes(edge.connectionType)) continue;
          const connector = layout.connectors.find((item) =>
            (item.node_bottom === edge.fromNodeId && item.node_top === edge.toNodeId) ||
            (item.node_top === edge.fromNodeId && item.node_bottom === edge.toNodeId)
          );
          if (connector && connector.exit_bearing_deg === null && !connector.landing_turn) {
            reverseRouteGaps.push(`${space.name_on_sign}: reverse orientation after connector "${connector.id}" is unknown.`);
          }
        }
      }
      const steps = route.steps.map((step) => {
        const arrival = layout.nodes.find((node) => node.id === step.toNodeId)?.arrival_view;
        const arrivalHint = arrival?.text ?? (arrival?.opening && arrival.what
          ? `${arrival.what === 'open_area' ? 'An open area' : `A ${arrival.what}`} opens ${arrival.opening === 'ahead' ? 'straight ahead' : `to your ${arrival.opening}`}.`
          : undefined);
        const connector = layout.connectors.find((item) =>
          (item.node_bottom === step.fromNodeId && item.node_top === step.toNodeId) ||
          (item.node_top === step.fromNodeId && item.node_bottom === step.toNodeId)
        );
        return {
          ...step,
          ...(arrivalHint ? { arrivalHint } : {}),
          ...(connector ? {
            connectorDetails: {
              kind: connector.kind,
              floors: connector.floors,
              flights: connector.flights,
              landingTurn: connector.landing_turn,
              exitBearingDeg: connector.exit_bearing_deg,
              destinationFloorLabel: connector.to_floor_label,
            },
          } : {}),
        };
      });
      instructions.push({
        routeId: `${layout.building.id}:${startNode}:${space.id}`,
        language: 'en',
        reviewStatus: 'draft',
        steps,
      });
    }
  }

  const tierCounts = new Map<string, number>();
  for (const edge of layout.edges) tierCounts.set(edge.dim_quality, (tierCounts.get(edge.dim_quality) ?? 0) + 1);
  const sourceName = layout.source?.file ?? 'Not provided';
  const warningRows = issues.filter((item) => item.severity === 'warning');
  const errorRows = issues.filter((item) => item.severity === 'error');
  const floorRows = layout.floors.map((floor) => {
    const source = floor.plan_source;
    const slideRef = source ? `${source.file}, slide ${source.slide_number}${source.slide_title ? ` (“${source.slide_title}”)` : ''}` : 'Not recorded';
    return `| ${markdownCell(floor.label)} | ${floor.level_order} | ${markdownCell(slideRef)} | ${floor.plan_asset ?? 'Not provided'} |`;
  });
  const routeRows = instructions.flatMap((route) =>
    route.steps.flatMap((step) => [
      `| ${markdownCell(route.routeId)} | ${step.index} | ${markdownCell(step.instruction)} | ${step.distanceMeters} m |`,
      ...(step.arrivalHint ? [`| ${markdownCell(route.routeId)} | ${step.index} arrival | ${markdownCell(step.arrivalHint)} | — |`] : []),
    ])
  );
  const lines = [
    `# Layout intake — ${layout.building.id}`,
    '',
    `- **Generated:** ${generatedAt}`,
    `- **Layout status:** ${layout.building.survey.review_status}${layout.fictional ? ' — FICTIONAL TEST ONLY' : ''}`,
    `- **Building source:** ${sourceName}`,
    `- **Floors / nodes / edges / connectors / spaces:** ${layout.floors.length} / ${layout.nodes.length} / ${layout.edges.length} / ${layout.connectors.length} / ${layout.spaces.length}`,
    `- **Validation:** ${errorRows.length ? `${errorRows.length} blocking error(s)` : 'passed'}; ${warningRows.length} warning(s)`,
    `- **Unresolved outdoor node references:** ${adapted.unresolvedOutdoorReferences.length}`,
    '',
    '## Floor source coverage',
    '',
    '| Floor label | Level order | Exact source slide | Plan asset |',
    '| --- | ---: | --- | --- |',
    ...(floorRows.length ? floorRows : ['| No floors provided | — | — | — |']),
    '',
    'For PowerPoint intake, each floor must retain the exact source file and slide number. Similar-looking floors are not merged unless the source deck explicitly identifies them as the same plan.',
    '',
    '## Distance quality',
    '',
    '| Tier | Edge count |',
    '| --- | ---: |',
    ...['measured', 'stepped', 'plan_scaled', 'unknown'].map((tier) => `| ${tier} | ${tierCounts.get(tier) ?? 0} |`),
    `| Unknown-length edges excluded from route output | ${adapted.omittedUnknownLengthEdges.length} |`,
    ...(adapted.omittedUnknownLengthEdges.length
      ? ['', `Excluded edges: ${adapted.omittedUnknownLengthEdges.join(', ')}`]
      : []),
    '',
    '## Draft English instructions',
    '',
    ...(routeRows.length
      ? ['| Route | Step | Instruction | Distance cost |', '| --- | ---: | --- | ---: |', ...routeRows]
      : ['No connected destination instructions could be generated from the supplied known-distance edges.']),
    '',
    '## Unreachable destinations',
    '',
    ...(unreachableSpaces.length ? unreachableSpaces.map((name) => `- ${markdownCell(name)}`) : ['- None in this layout graph.']),
    '',
    '## Reverse-route gaps',
    '',
    ...(reverseRouteGaps.length ? [...new Set(reverseRouteGaps)].map((gap) => `- ${markdownCell(gap)}`) : ['- No structural reverse-route gaps found; directional wording still needs review.']),
    '',
    'Vertical connector travel is routable but is excluded from walking-distance totals because this graph model does not contain measured stair/lift travel distances.',
    '',
    '## Ambiguities and checks',
    '',
    ...(warningRows.length
      ? warningRows.map((item) => `- **${item.code}** \`${item.path}\`: ${item.message}`)
      : ['- No validation warnings.']),
    ...(errorRows.length
      ? errorRows.map((item) => `- **BLOCKING ${item.code}** \`${item.path}\`: ${item.message}`)
      : []),
    '',
    'Routes and text above are draft output. They do not mark any floor, room, or direction verified.',
    '',
  ];

  return {
    graph: { nodes: adapted.nodes, edges: adapted.edges },
    instructions,
    unreachableSpaces,
    reverseRouteGaps: [...new Set(reverseRouteGaps)],
    reportMarkdown: lines.join('\n'),
  };
}
