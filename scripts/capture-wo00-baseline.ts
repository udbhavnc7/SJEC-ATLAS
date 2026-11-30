import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildings as allBuildings,
  departments,
  floors as allFloors,
  places,
  rooms as allRooms,
  routeEdges as allRouteEdges,
  routeNodes as allRouteNodes,
  searchAliases,
  staff,
} from '../src/data';
import { computeRoute } from '../src/engines/routing/astar';
import { runUniversalSearch } from '../src/engines/search/searchEngine';
import {
  parseBuildingUrl,
  parseExploreUrl,
  parseNavigationUrl,
  parseStartNode,
  parseTourUrl,
  serializeBuildingUrl,
  serializeExploreUrl,
  serializeMapDirectionsUrl,
  serializeNavigationUrl,
  serializeTourUrl,
} from '../src/engines/mapping/urlState';
import type { SearchIndexInput } from '../src/engines/search/searchEngine';

const outputRoot = join(process.cwd(), 'tests', 'golden');
const checkOnly = process.argv.includes('--check');
const activeBuildings = allBuildings.filter((building) => building.id !== 'bld-depot');
const activeBuildingIds = new Set(activeBuildings.map((building) => building.id));
const activeFloors = allFloors.filter((floor) => activeBuildingIds.has(floor.buildingId));
const activeRooms = allRooms.filter((room) => activeBuildingIds.has(room.buildingId));
const activeNodes = allRouteNodes.filter((node) => node.buildingId !== 'bld-depot');
const activeNodeIds = new Set(activeNodes.map((node) => node.id));
const activeEdges = allRouteEdges.filter(
  (edge) => activeNodeIds.has(edge.fromNodeId) && activeNodeIds.has(edge.toNodeId)
);

const searchIndex: SearchIndexInput = {
  places,
  buildings: activeBuildings,
  floors: activeFloors,
  rooms: activeRooms,
  departments,
  staff: staff.filter((member) => member.visibilityStatus === 'public'),
  aliases: searchAliases,
};

function writeJson(relativePath: string, value: unknown) {
  const path = join(outputRoot, relativePath);
  const generated = `${JSON.stringify(value, null, 2)}\n`;
  if (checkOnly) {
    const existing = readFileSync(path, 'utf8');
    if (JSON.stringify(JSON.parse(existing)) !== JSON.stringify(value)) {
      throw new Error(`Golden mismatch: ${relativePath}. Inspect the diff before running npm run golden:update.`);
    }
    return;
  }
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, generated, 'utf8');
}

const nodeLabels = new Map(activeNodes.map((node) => [node.id, node.label]));
const routeCases = [
  ['node-main-gate', 'node-central-plaza'],
  ['node-main-gate', 'node-lassi-cafe'],
  ['node-main-gate', 'node-ab1-main-ent'],
  ['node-main-gate', 'node-library-main-ent'],
  ['node-main-gate', 'node-ab2-main-ent'],
  ['node-main-gate', 'node-ab3-main-ent'],
  ['node-main-gate', 'node-admin-main-ent'],
  ['node-main-gate', 'node-ab4-main-ent'],
  ['node-main-gate', 'node-mech-complex-main-ent'],
  ['node-main-gate', 'node-civil-south-main-ent'],
  ['node-main-gate', 'node-mech-workshop-main-ent'],
  ['node-main-gate', 'node-chapel-main-ent'],
  ['node-main-gate', 'node-canteen-main-ent'],
  ['node-main-gate', 'node-cafeteria-josarena'],
  ['node-main-gate', 'node-josarena'],
  ['node-main-gate', 'node-sports-ground'],
  ['node-main-gate', 'node-basketball-court'],
  ['node-main-gate', 'node-gents-hostel-main-ent'],
  ['node-main-gate', 'node-girls-hostel-main-ent'],
  ['node-main-gate', 'node-bethania-main-ent'],
  ['node-main-gate', 'node-scholars-a-main-ent'],
  ['node-main-gate', 'node-scholars-b-main-ent'],
  ['node-main-gate', 'node-substation-main-ent'],
  ['node-main-gate', 'node-substation-parking-lot'],
  ['node-main-gate', 'node-ab3-prerana'],
  ['node-main-gate', 'node-ab3-rm-3502'],
  ['node-main-gate', 'node-ab3-spoorthi-hall'],
  ['node-main-gate', 'node-ab2-kalam-entrance'],
  ['node-main-gate', 'node-admin-sanjosh-hall'],
  ['node-main-gate', 'node-ab1-frfred-hall'],
  ['node-bethania-main-ent', 'node-gents-hostel-main-ent'],
  ['node-bethania-main-ent', 'node-substation-main-ent'],
] as const;

writeJson('routes/baseline.json', {
  format: 1,
  scope: 'Current A* behavior over the bundled active graph; verification flags describe source metadata, not a physical survey.',
  cases: routeCases.map(([originNodeId, destinationNodeId]) => {
    const result = computeRoute(activeNodes, activeEdges, originNodeId, destinationNodeId);
    return {
      origin: { id: originNodeId, label: nodeLabels.get(originNodeId) },
      destination: { id: destinationNodeId, label: nodeLabels.get(destinationNodeId) },
      status: result.status,
      preference: result.preference,
      nodeIds: result.nodeIds,
      edgeIds: result.edges.map((edge) => edge.id),
      edges: result.edges.map((edge) => ({
        id: edge.id,
        type: edge.connectionType,
        distanceMeters: edge.distanceMeters,
        verification: edge.verification.status,
        instructionKey: edge.instructionKey,
      })),
      totalDistanceMeters: result.totalDistanceMeters,
      estimatedWalkMinutes: result.estimatedWalkMinutes,
      hasUnverifiedSegments: result.hasUnverifiedSegments,
      steps: result.steps.map((step) => ({
        fromNodeId: step.fromNodeId,
        toNodeId: step.toNodeId,
        instruction: step.instruction,
        connectionType: step.connectionType,
        distanceMeters: step.distanceMeters,
        environment: step.environment,
        transitionType: step.transitionType,
      })),
      warnings: result.warnings,
    };
  }),
});

function typoVariant(value: string): string | undefined {
  const match = /[a-z]{4,}/i.exec(value);
  if (!match) return undefined;
  const token = match[0];
  for (let index = 1; index < token.length - 1; index += 1) {
    if (token[index] !== token[index + 1]) {
      const swapped = `${token.slice(0, index)}${token[index + 1]}${token[index]}${token.slice(index + 2)}`;
      return `${value.slice(0, match.index)}${swapped}${value.slice(match.index + token.length)}`;
    }
  }
  return undefined;
}

const searchCases = new Map<string, { source: string; query: string }>();
function addSearchCase(source: string, query: string | undefined) {
  const trimmed = query?.trim();
  if (!trimmed) return;
  const key = trimmed.toLocaleLowerCase('en');
  if (!searchCases.has(key)) searchCases.set(key, { source, query: trimmed });
}

activeBuildings.forEach((building) => addSearchCase('building-abbreviation', building.abbreviation));
places.forEach((place) => addSearchCase('place-name', place.name));
[...new Set(activeRooms.map((room) => room.roomNumber).filter((value): value is string => Boolean(value)))].forEach(
  (roomNumber) => addSearchCase('room-number', roomNumber)
);
searchAliases.forEach((record) => {
  record.aliases.forEach((alias) => addSearchCase(`${record.entityType}-alias`, alias));
  record.needTags.forEach((tag) => addSearchCase(`${record.entityType}-need-tag`, tag));
});
[
  ...activeBuildings.map((building) => building.abbreviation),
  ...places.map((place) => place.name),
].slice(0, 12).forEach((name) => addSearchCase('derived-adjacent-letter-typo', typoVariant(name)));

writeJson('search/baseline.json', {
  format: 1,
  scope: 'Queries are derived from current canonical records and aliases. Results are snapshots of the local index, not factual verification.',
  queryCount: searchCases.size,
  cases: [...searchCases.values()].map(({ source, query }) => ({
    source,
    query,
    results: runUniversalSearch(searchIndex, { text: query, limit: 5 }).map((result) => ({
      id: result.id,
      entityType: result.entityType,
      entityId: result.entityId,
      title: result.title,
      canonicalPath: result.canonicalPath,
      matchedBy: result.matchedBy,
      score: result.score,
      verificationStatus: result.verificationStatus,
    })),
  })),
});

const exploreQuery = '?cat=food,lab&place=plc-lassi-cafe&building=bld-ab3&startNode=node-main-gate&directions=1&routeFrom=node-main-gate&routeTo=node-ab3-rm-3502&routeMode=avoid_stairs&cam=74.89928,12.91037,18.5';
const buildingPath = '/building/bld-ab3?floor=flr-ab3-5&room=rm-ab3-3502';
const legacyPath = '/navigate?from=node-main-gate&to=node-ab3-rm-3502&mode=avoid_stairs';
const legacyNavigation = parseNavigationUrl(legacyPath.slice(legacyPath.indexOf('?')));
const tourPath = '/tour/tour-campus-highlights';

writeJson('deep-links/baseline.json', {
  format: 1,
  basePath: '/SJEC-ATLAS/',
  registeredRoutes: [
    '/', '/search', '/directory', '/saved', '/settings', '/place/:placeId',
    '/building/:buildingId', '/department/:deptId', '/staff/:staffId', '/navigate',
  ],
  cases: [
    { kind: 'home', routeLocalPath: '/', parsedExplore: parseExploreUrl('') },
    { kind: 'search', routeLocalPath: '/search?q=3502', supported: true, queryIsHandledBySearchPage: true },
    { kind: 'directory', routeLocalPath: '/directory', supported: true },
    { kind: 'saved', routeLocalPath: '/saved', supported: true },
    { kind: 'settings', routeLocalPath: '/settings', supported: true },
    { kind: 'place', routeLocalPath: '/place/plc-lab-3502', supported: true, entityId: 'plc-lab-3502' },
    {
      kind: 'building-floor-room',
      routeLocalPath: buildingPath,
      parsed: parseBuildingUrl('/building/bld-ab3', '?floor=flr-ab3-5&room=rm-ab3-3502'),
      serialized: serializeBuildingUrl({ buildingId: 'bld-ab3', floorId: 'flr-ab3-5', roomId: 'rm-ab3-3502' }),
    },
    {
      kind: 'explore-route-and-camera-state',
      routeLocalPath: `/${exploreQuery}`,
      parsed: parseExploreUrl(exploreQuery),
      serialized: serializeExploreUrl(parseExploreUrl(exploreQuery)),
      startNode: parseStartNode(exploreQuery),
    },
    { kind: 'department', routeLocalPath: '/department/dept-cse', supported: true, entityId: 'dept-cse' },
    { kind: 'staff', routeLocalPath: '/staff/staff-sample-hod-cse', supported: true, entityId: 'staff-sample-hod-cse' },
    {
      kind: 'legacy-navigation-redirect',
      routeLocalPath: legacyPath,
      parsed: legacyNavigation,
      serializedLegacy: serializeNavigationUrl(legacyNavigation),
      redirectedExploreUrl: serializeMapDirectionsUrl({
        fromNodeId: legacyNavigation.fromNodeId,
        toNodeId: legacyNavigation.toNodeId ?? 'node-ab3-rm-3502',
        mode: legacyNavigation.mode,
      }),
    },
    {
      kind: 'tour-parser-without-mounted-page',
      routeLocalPath: tourPath,
      parsed: parseTourUrl(tourPath),
      serialized: serializeTourUrl('tour-campus-highlights'),
      supported: false,
      note: 'The URL helpers recognize tours, but App.tsx has no mounted /tour route.',
    },
  ],
});

writeJson('persistence-keys/baseline.json', {
  format: 1,
  localStorage: [
    { key: 'atlas-theme', owner: 'src/hooks/useTheme.ts', purpose: 'Selected light/dark/night/system mode.' },
    { key: 'atlas-palette', owner: 'src/hooks/useTheme.ts', purpose: 'Selected palette.' },
    { key: 'atlas-directions-language', owner: 'src/pages/Explore.tsx', purpose: 'Directions language selection.' },
    { key: 'atlas-preferences', owner: 'src/hooks/usePreferences.ts', purpose: 'Route preference, step length and reduced-motion setting.' },
    { key: 'atlas.v2.flags', owner: 'src/config/flags.ts', purpose: 'Optional QA-only feature flag overrides; new namespaced key.' },
    { key: 'atlas.v2.onboarding', owner: 'src/ui-v2/languages.ts', purpose: 'V2 onboarding completion and preferred guidance language.' },
    { key: 'atlas-recent-searches', owner: 'src/hooks/useRecentSearches.ts', purpose: 'Recent search strings, capped at eight.' },
    { key: 'atlas-saved-places', owner: 'src/hooks/useSavedPlaces.ts', purpose: 'Saved canonical place IDs.' },
    { key: 'atlas-recent-views', owner: 'src/hooks/useSavedPlaces.ts', purpose: 'Recent canonical place IDs, capped at twenty.' },
    { key: 'atlas-step-calibration', owner: 'src/services/stepCalibrationStorage.ts', purpose: 'Step length and sensitivity; no location history.' },
    { key: 'atlas-tour-progress', owner: 'src/services/tourProgressStorage.ts', purpose: 'Per-tour active stop index.' },
    { key: 'atlas-correction-reports', owner: 'src/services/correctionReports.ts', purpose: 'Locally queued correction reports.' },
  ],
  sessionStorage: [
    { key: 'atlas-splash-seen', owner: 'src/components/common/SplashScreen.tsx', purpose: 'Dismissed welcome screen for current tab session.' },
  ],
  transientBrowserEvents: [
    { name: 'atlas-storage-sync', owner: 'src/hooks/useSavedPlaces.ts', purpose: 'In-tab synchronization event; not a stored key.' },
  ],
  cacheStorage: [
    'atlas-shell-v3', 'atlas-immutable-v3', 'atlas-survey-v3',
  ],
});

console.log(`${checkOnly ? 'Verified' : 'Wrote'} WO-00 baselines (${routeCases.length} route cases, ${searchCases.size} search queries).`);
