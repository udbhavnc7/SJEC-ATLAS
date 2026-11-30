import { z } from 'zod';

const nullableNumber = z.number().finite().nullable();
const nullableText = z.string().nullable();
const bearing = nullableNumber.refine(
  (value) => value === null || (value >= 0 && value < 360),
  'Bearing must be in [0, 360).'
);

export const floorPlanSourceSchema = z.object({
  file: z.string().min(1),
  slide_number: z.number().int().positive(),
  slide_title: nullableText,
  source_hash: z.string().nullable().optional(),
});

export const buildingLayoutSchema = z.object({
  schema_version: z.literal(1),
  fictional: z.boolean(),
  source: z
    .object({
      file: z.string().min(1),
      kind: z.enum(['powerpoint', 'pdf', 'walkthrough', 'survey', 'other']),
      sha256: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  building: z.object({
    id: z.string().min(1),
    names: z.record(z.object({ text: nullableText })),
    georef: z
      .object({
        origin_lat: nullableNumber,
        origin_lon: nullableNumber,
        plan_north_offset_deg: bearing,
      })
      .nullable()
      .optional(),
    survey: z.object({
      surveyed_by: nullableText,
      surveyed_on: z.string().date().nullable(),
      verified_by: nullableText.optional(),
      verified_on: z.string().date().nullable().optional(),
      stride_m: z.number().positive().nullable().optional(),
      review_status: z.enum(['draft', 'surveyed', 'verified']),
    }),
  }),
  floors: z.array(
    z.object({
      id: z.string().min(1),
      label: z.string().min(1),
      level_order: z.number().int(),
      height_m: z.number().positive().nullable(),
      plan_asset: nullableText,
      plan_source: floorPlanSourceSchema.nullable().optional(),
    })
  ),
  nodes: z.array(
    z.object({
      id: z.string().min(1),
      floor_id: z.string().nullable(),
      kind: z.enum([
        'entrance',
        'junction',
        'corridor_end',
        'door',
        'stair_landing',
        'lift_lobby',
        'room_door',
        'checkpoint',
        'outdoor_link',
      ]),
      label: z.string().min(1),
      xy_m: z.tuple([z.number().finite(), z.number().finite()]).nullable().optional(),
      checkpoint: z
        .object({
          id: z.string().min(1),
          facing_bearing_deg: bearing,
          facing_description: nullableText,
          display_name: z.string().min(1),
        })
        .nullable()
        .optional(),
      landmark_ids: z.array(z.string()).default([]),
      arrival_view: z
        .object({
          opening: z.enum(['ahead', 'left', 'right']).nullable(),
          what: z.enum(['corridor', 'hall', 'door', 'open_area']).nullable(),
          text: nullableText,
        })
        .nullable()
        .optional(),
    })
  ),
  edges: z.array(
    z.object({
      id: z.string().min(1),
      from: z.string().min(1),
      to: z.string().min(1),
      length_m: nullableNumber,
      dim_quality: z.enum(['measured', 'stepped', 'plan_scaled', 'unknown']),
      bearing_deg: bearing,
      bearing_source: z.enum(['plan', 'derived_from_narrative']).nullable().optional(),
      width_m: z.number().positive().nullable().optional().default(null),
      tags: z.array(z.string()),
      covered: z.boolean().nullable(),
      step_free: z.boolean().nullable(),
      notes: nullableText.optional().default(null),
      override_reason: nullableText.optional(),
    })
  ),
  connectors: z.array(
    z.object({
      id: z.string().min(1),
      kind: z.enum(['stairs', 'lift', 'ramp']),
      node_bottom: z.string().min(1),
      node_top: z.string().min(1),
      floors: z.number().int().positive(),
      flights: z.number().int().positive().nullable().optional().default(null),
      landing_turn: z.enum(['none', 'left', 'right', 'u_turn']).nullable().optional().default(null),
      exit_bearing_deg: bearing.optional().default(null),
      step_free: z.boolean().nullable().optional().default(null),
      to_floor_label: nullableText.optional().default(null),
      notes: nullableText.optional().default(null),
    })
  ),
  entrances: z.array(
    z.object({
      id: z.string().min(1),
      node_id: z.string().min(1),
      label: z.string().min(1),
      outdoor_node_ref: z.string().nullable(),
      accessible: z.boolean().nullable(),
    })
  ),
  spaces: z.array(
    z.object({
      id: z.string().min(1),
      place_id: z.string().nullable(),
      floor_id: z.string().min(1),
      name_on_sign: z.string().min(1),
      room_no: z.string().nullable(),
      entrance_node: z.string().min(1),
      side_of_corridor: z.enum(['left', 'right', 'ahead']).nullable(),
      spoken_variants: z.array(z.string()),
    })
  ),
  landmarks: z.array(
    z.object({
      id: z.string().min(1),
      floor_id: z.string().min(1),
      near_node: z.string().nullable(),
      near_edge: z.string().nullable(),
      side: z.enum(['left', 'right', 'ahead', 'behind']).nullable(),
      kind: z.string().min(1),
      durability: z.enum(['permanent', 'semi', 'temporary']),
      description: z.string().min(1),
      photo: nullableText,
    })
  ),
});

export type ParsedBuildingLayout = z.infer<typeof buildingLayoutSchema>;
