import { describe, expect, it } from 'vitest';
import type { SupabaseLikeClient, SupabaseRow } from '../supabase/supabaseGateway';
import { SupabaseGateway } from '../supabase/supabaseGateway';
import { SupabaseDataRepository } from '../supabaseDataRepository';
import { LocalDataRepository } from '../dataService';
import { buildings as localBuildings } from '../../data/buildings';

interface FakeOptions {
  failTables?: Set<string>;
  onQuery?: (table: string) => void;
}

function createFakeClient(
  tables: Record<string, SupabaseRow[]>,
  options: FakeOptions = {}
): SupabaseLikeClient {
  return {
    from(table: string) {
      return {
        select() {
          const filters: Array<{ type: 'eq' | 'in'; column: string; value: unknown }> = [];
          let order: { column: string; ascending: boolean } | null = null;
          let limit: number | null = null;

          const apply = (): SupabaseRow[] => {
            let rows = [...(tables[table] ?? [])];
            for (const filter of filters) {
              if (filter.type === 'eq') {
                rows = rows.filter((row) => row[filter.column] === filter.value);
              } else {
                const values = filter.value as unknown[];
                rows = rows.filter((row) => values.includes(row[filter.column]));
              }
            }
            if (order) {
              const { column, ascending } = order;
              rows = [...rows].sort((a, b) => {
                const left = String(a[column] ?? '');
                const right = String(b[column] ?? '');
                return ascending ? left.localeCompare(right) : right.localeCompare(left);
              });
            }
            if (limit !== null) rows = rows.slice(0, limit);
            return rows;
          };

          const builder = {
            eq(column: string, value: unknown) {
              filters.push({ type: 'eq', column, value });
              return builder;
            },
            in(column: string, values: readonly unknown[]) {
              filters.push({ type: 'in', column, value: values });
              return builder;
            },
            order(column: string, opts?: { ascending?: boolean }) {
              order = { column, ascending: opts?.ascending ?? true };
              return builder;
            },
            limit(count: number) {
              limit = count;
              return builder;
            },
            maybeSingle() {
              options.onQuery?.(table);
              const rows = apply();
              return Promise.resolve({ data: rows[0] ?? null, error: null });
            },
            then(
              resolve: (value: { data: SupabaseRow[] | null; error: { message: string } | null }) => unknown,
              reject?: (reason: unknown) => unknown
            ) {
              options.onQuery?.(table);
              const response = options.failTables?.has(table)
                ? { data: null, error: { message: `simulated ${table} failure` } }
                : { data: apply(), error: null };
              return Promise.resolve(response).then(resolve, reject);
            },
          };

          return builder;
        },
      };
    },
  } as SupabaseLikeClient;
}

const buildingRow: SupabaseRow = {
  id: 'bld-ab3',
  name: 'Academic Block III',
  abbreviation: 'AB-III',
  description: 'Academic block',
  center_lng: 74.89936,
  center_lat: 12.91037,
  footprint_polygon: [
    { lng: 74.899, lat: 12.91 },
    { lng: 74.9, lat: 12.91 },
    { lng: 74.9, lat: 12.911 },
  ],
  entrance_node_ids: ['node-ab3-main-ent'],
  accessible_entrance_node_ids: [],
  floor_ids: ['flr-ab3-0', 'flr-ab3-5'],
  has_indoor_map: true,
  verification_status: 'verified',
  data_origin: 'campus_survey',
  source: 'survey-2026',
  updated_at: '2026-11-29T00:00:00.000Z',
};

const floorRow: SupabaseRow = {
  id: 'flr-ab3-5',
  building_id: 'bld-ab3',
  label: 'Floor 5',
  short_label: '5',
  level_order: 5,
  svg_asset_path: '/floors/ab3/floor-5.svg',
  svg_view_box: { width: 640, height: 480 },
  verification_status: 'verified',
  data_origin: 'campus_survey',
  source: 'survey-2026',
  updated_at: '2026-11-29T00:00:00.000Z',
};

const placeRow: SupabaseRow = {
  id: 'plc-lassi-cafe',
  name: 'Lassi Cafe',
  category: 'food',
  short_description: 'Campus drinks counter',
  building_id: 'bld-canteen',
  coordinates_lng: 74.89992,
  coordinates_lat: 12.910575,
  route_node_id: 'node-lassi-cafe',
  image_urls: [],
  hours_confirmed: false,
  has_menu: true,
  popular: true,
  verification_status: 'needs_review',
  data_origin: 'shop_confirmed',
  source: 'shop interview',
  updated_at: '2026-11-29T00:00:00.000Z',
};

const staffRow: SupabaseRow = {
  id: 'staff-hod-cse',
  name: 'Dr Sample HOD',
  designation: 'Professor & Head',
  department_id: 'dept-cse',
  official_email: 'hod.cse@sjec.ac.in',
  specializations: ['Databases', 'Distributed Systems'],
  visibility_status: 'public',
  verification_status: 'verified',
  data_origin: 'official_sjec',
  source: 'sjec.ac.in',
  updated_at: '2026-11-29T00:00:00.000Z',
};

const hiddenStaffRow: SupabaseRow = {
  ...staffRow,
  id: 'staff-hidden',
  name: 'Private Person',
  visibility_status: 'hidden',
};

const tourRow: SupabaseRow = {
  id: 'tour-first-day',
  title: 'First-Day Campus Orientation',
  subtitle: 'Sample sequence',
  estimated_minutes: 20,
  verification_status: 'unverified',
  data_origin: 'sample_placeholder',
  source: 'seed',
  updated_at: '2026-11-29T00:00:00.000Z',
};

const stopRows: SupabaseRow[] = [
  { tour_id: 'tour-first-day', stop_order: 2, place_id: 'plc-lab-3502', highlight_note: 'Second' },
  { tour_id: 'tour-first-day', stop_order: 1, place_id: 'plc-prerana-hall', highlight_note: 'First' },
];

function createRepository(tables: Record<string, SupabaseRow[]>, options: FakeOptions = {}) {
  const client = createFakeClient(tables, options);
  const repository = new SupabaseDataRepository(
    new SupabaseGateway(client),
    new LocalDataRepository(),
    {
      cacheTtlMs: 60_000,
      circuitBreakerMs: 30_000,
      now: () => 1_000_000,
    }
  );
  return { repository, client };
}

describe('Phase 6B — Supabase repository mapping', () => {
  it('maps building rows to canonical entities', async () => {
    const { repository } = createRepository({ buildings: [buildingRow] });
    const [building] = await repository.getBuildings();

    expect(building.id).toBe('bld-ab3');
    expect(building.center).toEqual({ lng: 74.89936, lat: 12.91037 });
    expect(building.footprintPolygon).toHaveLength(3);
    expect(building.hasIndoorMap).toBe(true);
    expect(building.verification.status).toBe('verified');
    expect(building.verification.source).toBe('survey-2026');
  });

  it('orders floors by level order per building', async () => {
    const { repository } = createRepository({
      floors: [
        { ...floorRow, id: 'flr-ab3-0', label: 'Ground', short_label: 'G', level_order: 0 },
        floorRow,
      ],
    });

    const floors = await repository.getFloorsByBuilding('bld-ab3');
    expect(floors.map((floor) => floor.id)).toEqual(['flr-ab3-0', 'flr-ab3-5']);
  });

  it('attaches only publicly approved place contacts', async () => {
    const { repository } = createRepository({
      places: [placeRow],
      place_contacts: [
        {
          id: 'ct-1',
          place_id: 'plc-lassi-cafe',
          type: 'phone',
          value: '+91-000',
          display_label: 'Counter',
          approved_for_public: true,
        },
        {
          id: 'ct-2',
          place_id: 'plc-lassi-cafe',
          type: 'whatsapp',
          value: '+91-111',
          display_label: 'Private',
          approved_for_public: false,
        },
      ],
    });

    const place = await repository.getPlaceById('plc-lassi-cafe');
    expect(place?.contacts).toHaveLength(1);
    expect(place?.contacts[0].approvedForPublic).toBe(true);
    expect(place?.coordinates).toEqual({ lng: 74.89992, lat: 12.910575 });
  });

  it('never returns non-public staff records', async () => {
    const { repository } = createRepository({
      staff: [staffRow, hiddenStaffRow],
    });

    const publicStaff = await repository.getAllPublicStaff();
    expect(publicStaff.map((member) => member.id)).toEqual(['staff-hod-cse']);

    expect(await repository.getStaffById('staff-hidden')).toBeUndefined();
    expect((await repository.getStaffById('staff-hod-cse'))?.specializations).toEqual([
      'Databases',
      'Distributed Systems',
    ]);
  });

  it('groups and orders guided tour stops', async () => {
    const { repository } = createRepository({
      guided_tours: [tourRow],
      guided_tour_stops: stopRows,
    });

    const [tour] = await repository.getTours();
    expect(tour.stops.map((stop) => stop.order)).toEqual([1, 2]);
    expect(tour.stops[0].placeId).toBe('plc-prerana-hall');
    expect(tour.estimatedMinutes).toBe(20);
  });

  it('maps menu categories and items', async () => {
    const { repository } = createRepository({
      menu_categories: [
        { id: 'cat-1', place_id: 'plc-lassi-cafe', name: 'Drinks', sort_order: 1 },
        { id: 'cat-0', place_id: 'plc-lassi-cafe', name: 'Snacks', sort_order: 0 },
      ],
      menu_items: [
        {
          id: 'item-1',
          category_id: 'cat-1',
          place_id: 'plc-lassi-cafe',
          name: 'Lassi',
          price: null,
          availability: 'unconfirmed',
          verification_status: 'needs_review',
          data_origin: 'shop_confirmed',
          source: 'shop interview',
          updated_at: '2026-11-29T00:00:00.000Z',
        },
      ],
    });

    const menu = await repository.getMenuByPlaceId('plc-lassi-cafe');
    expect(menu.categories.map((category) => category.id)).toEqual(['cat-0', 'cat-1']);
    expect(menu.items[0].price).toBeNull();
  });

  it('caches successful reads', async () => {
    let queries = 0;
    const { repository } = createRepository(
      { buildings: [buildingRow] },
      { onQuery: () => { queries += 1; } }
    );

    await repository.getBuildings();
    await repository.getBuildings();

    expect(queries).toBe(1);
  });

  it('falls back to local data when the backend fails', async () => {
    const { repository } = createRepository(
      { buildings: [buildingRow] },
      { failTables: new Set(['buildings']) }
    );

    const result = await repository.getBuildings();
    const publishedBuildings = localBuildings.filter((building) => building.id !== 'bld-depot');
    expect(result).toHaveLength(publishedBuildings.length);
    expect(result[0].id).toBe(publishedBuildings[0].id);
  });

  it('opens a circuit breaker after a failure instead of hammering the backend', async () => {
    let queries = 0;
    const { repository } = createRepository(
      { buildings: [buildingRow] },
      { failTables: new Set(['buildings']), onQuery: () => { queries += 1; } }
    );

    await repository.getBuildings();
    const afterFirst = queries;
    await repository.getBuildings();

    expect(queries).toBe(afterFirst);
  });
});
