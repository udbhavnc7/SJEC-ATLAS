import type {
  Building,
  CampusPlace,
  Department,
  Floor,
  Room,
  SearchAlias,
  StaffMember,
} from '../../types/atlas';
import type { SearchQuery, SearchResult } from '../../types/search';

export interface SearchIndexInput {
  places: CampusPlace[];
  buildings: Building[];
  floors: Floor[];
  rooms: Room[];
  departments: Department[];
  staff: StaffMember[];
  aliases: SearchAlias[];
}

function normalize(str: string): string {
  return str.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[b.length];
}

function scoreMatch(
  queryNorm: string,
  primaryFields: string[],
  aliasFields: string[],
  needTags: string[]
): { score: number; matchedBy: SearchResult['matchedBy'] } | null {
  for (const field of primaryFields) {
    const f = normalize(field);
    if (!f) continue;
    if (f === queryNorm) return { score: 100, matchedBy: 'exact' };
    if (f.startsWith(queryNorm)) return { score: 85, matchedBy: 'prefix' };
    if (f.includes(queryNorm)) return { score: 75, matchedBy: 'prefix' };
  }

  for (const alias of aliasFields) {
    const a = normalize(alias);
    if (!a) continue;
    if (a === queryNorm) return { score: 92, matchedBy: 'alias' };
    if (a.includes(queryNorm) || queryNorm.includes(a)) {
      return { score: 80, matchedBy: 'alias' };
    }
  }

  const queryTokens = queryNorm.split(' ').filter(Boolean);
  for (const tag of needTags) {
    const t = normalize(tag);
    if (!t) continue;
    if (t === queryNorm || queryNorm.includes(t) || t.includes(queryNorm) || queryTokens.includes(t)) {
      return { score: 70, matchedBy: 'need_tag' };
    }
  }

  // Fuzzy token fallback (handles 1-2 character typos on single or multi-word queries)
  const candidateTokens = [...primaryFields, ...aliasFields, ...needTags]
    .flatMap((field) => normalize(field).split(' '))
    .filter((token) => token.length >= 3);

  let bestFuzzyScore = 0;
  for (const qToken of queryTokens) {
    if (qToken.length < 3) continue;
    const maxAllowed = qToken.length >= 6 ? 2 : 1;
    for (const token of candidateTokens) {
      const dist = levenshtein(qToken, token);
      if (dist <= maxAllowed) {
        bestFuzzyScore = Math.max(bestFuzzyScore, 55 - dist * 10);
      }
    }
  }
  if (bestFuzzyScore > 0) {
    return { score: bestFuzzyScore, matchedBy: 'fuzzy' };
  }

  return null;
}

export function runUniversalSearch(
  index: SearchIndexInput,
  query: SearchQuery
): SearchResult[] {
  const queryNorm = normalize(query.text);
  if (!queryNorm) return [];

  const buildingMap = new Map(index.buildings.map((b) => [b.id, b]));
  const floorMap = new Map(index.floors.map((f) => [f.id, f]));
  const departmentMap = new Map(index.departments.map((d) => [d.id, d]));
  const aliasByKey = new Map<string, SearchAlias>();
  for (const a of index.aliases) {
    aliasByKey.set(`${a.entityType}:${a.entityId}`, a);
  }

  const results: SearchResult[] = [];
  const allowType = (t: SearchResult['entityType']) =>
    !query.entityFilter || query.entityFilter === 'all' || query.entityFilter === t;

  if (allowType('place')) {
    for (const place of index.places) {
      if (query.categoryFilter?.length && !query.categoryFilter.includes(place.category)) continue;
      const aliasRec = aliasByKey.get(`place:${place.id}`);
      const match = scoreMatch(
        queryNorm,
        [place.name, place.shortDescription ?? '', place.category],
        aliasRec?.aliases ?? [],
        aliasRec?.needTags ?? []
      );
      if (match) {
        results.push({
          id: `place:${place.id}`,
          entityType: 'place',
          entityId: place.id,
          title: place.name,
          subtitle: place.landmarkNote ?? place.shortDescription ?? place.category,
          category: place.category,
          buildingLabel: place.buildingId ? buildingMap.get(place.buildingId)?.abbreviation : undefined,
          floorLabel: place.floorId ? floorMap.get(place.floorId)?.label : undefined,
          routeNodeId: place.routeNodeId,
          canonicalPath: `/place/${place.id}`,
          verificationStatus: place.verification.status,
          ...match,
        });
      }
    }
  }

  if (allowType('building')) {
    for (const bld of index.buildings) {
      const aliasRec = aliasByKey.get(`building:${bld.id}`);
      const match = scoreMatch(
        queryNorm,
        [bld.name, bld.abbreviation],
        aliasRec?.aliases ?? [],
        aliasRec?.needTags ?? []
      );
      if (match) {
        results.push({
          id: `building:${bld.id}`,
          entityType: 'building',
          entityId: bld.id,
          title: bld.name,
          subtitle: `${bld.abbreviation} · ${bld.floorIds.length} mapped floor(s)`,
          buildingLabel: bld.abbreviation,
          routeNodeId: bld.entranceNodeIds[0],
          canonicalPath: `/building/${bld.id}`,
          verificationStatus: bld.verification.status,
          ...match,
        });
      }
    }
  }

  if (allowType('room')) {
    for (const room of index.rooms) {
      const aliasRec = aliasByKey.get(`room:${room.id}`);
      const match = scoreMatch(
        queryNorm,
        [room.name, room.roomNumber ?? '', room.type],
        aliasRec?.aliases ?? [],
        aliasRec?.needTags ?? []
      );
      if (match) {
        const bld = buildingMap.get(room.buildingId);
        const flr = floorMap.get(room.floorId);
        results.push({
          id: `room:${room.id}`,
          entityType: 'room',
          entityId: room.id,
          title: room.roomNumber ? `Room ${room.roomNumber} — ${room.name}` : room.name,
          subtitle: [bld?.abbreviation, flr?.label].filter(Boolean).join(' · '),
          buildingLabel: bld?.abbreviation,
          floorLabel: flr?.label,
          routeNodeId: room.entranceNodeId,
          canonicalPath: `/building/${room.buildingId}?floor=${room.floorId}&room=${room.id}`,
          verificationStatus: room.verification.status,
          ...match,
        });
      }
    }
  }

  if (allowType('department')) {
    for (const dept of index.departments) {
      const aliasRec = aliasByKey.get(`department:${dept.id}`);
      const match = scoreMatch(
        queryNorm,
        [dept.officialName, dept.abbreviation],
        aliasRec?.aliases ?? [],
        aliasRec?.needTags ?? []
      );
      if (match) {
        const bld = dept.buildingId ? buildingMap.get(dept.buildingId) : undefined;
        const flr = dept.floorId ? floorMap.get(dept.floorId) : undefined;
        results.push({
          id: `department:${dept.id}`,
          entityType: 'department',
          entityId: dept.id,
          title: `${dept.officialName} (${dept.abbreviation})`,
          subtitle: dept.officialEmail ?? ([bld?.abbreviation, flr?.label].filter(Boolean).join(' · ') || 'Academic Department'),
          category: 'department',
          buildingLabel: bld?.abbreviation,
          floorLabel: flr?.label,
          canonicalPath: `/department/${dept.id}`,
          verificationStatus: dept.verification.status,
          ...match,
        });
      }
    }
  }

  if (allowType('staff')) {
    for (const member of index.staff) {
      if (member.visibilityStatus !== 'public') continue;
      const aliasRec = aliasByKey.get(`staff:${member.id}`);
      const dept = departmentMap.get(member.departmentId);
      const match = scoreMatch(
        queryNorm,
        [member.name, member.designation, dept?.abbreviation ?? '', ...(member.specializations ?? [])],
        aliasRec?.aliases ?? [],
        aliasRec?.needTags ?? []
      );
      if (match) {
        const bld = member.officeBuildingId ? buildingMap.get(member.officeBuildingId) : undefined;
        const flr = member.officeFloorId ? floorMap.get(member.officeFloorId) : undefined;
        results.push({
          id: `staff:${member.id}`,
          entityType: 'staff',
          entityId: member.id,
          title: member.name,
          subtitle: [member.designation, dept?.abbreviation].filter(Boolean).join(' · '),
          buildingLabel: bld?.abbreviation,
          floorLabel: flr?.label,
          canonicalPath: `/staff/${member.id}`,
          verificationStatus: member.verification.status,
          ...match,
        });
      }
    }
  }

  return results
    .sort((a, b) => b.score - a.score)
    .slice(0, query.limit ?? 20);
}
