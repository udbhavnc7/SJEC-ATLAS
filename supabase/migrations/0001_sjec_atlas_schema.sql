-- SJEC ATLAS — Phase 6B PostgreSQL Schema & Row-Level Security (Supabase)
-- Mirrors src/types/atlas.ts with strict verification provenance & staff privacy enforcement.

create type verification_status as enum ('verified', 'needs_review', 'unverified', 'temporarily_unavailable');
create type data_origin as enum ('official_sjec', 'campus_survey', 'shop_confirmed', 'sample_placeholder');
create type place_category as enum ('food', 'shop', 'department', 'lab', 'classroom', 'hall', 'facility', 'sports', 'admin');
create type staff_visibility as enum ('public', 'department_only', 'hidden');

create table buildings (
  id text primary key,
  name text not null,
  abbreviation text not null,
  description text,
  center_lat double precision not null,
  center_lng double precision not null,
  footprint_geojson jsonb,
  image_url text,
  has_indoor_map boolean not null default false,
  verification_status verification_status not null default 'unverified',
  data_origin data_origin not null default 'campus_survey',
  source text not null,
  verified_by text,
  verified_at timestamptz,
  updated_at timestamptz not null default now()
);

create table floors (
  id text primary key,
  building_id text not null references buildings(id) on delete cascade,
  label text not null,
  short_label text not null,
  level_order integer not null,
  svg_asset_path text,
  svg_width integer,
  svg_height integer,
  verification_status verification_status not null default 'unverified',
  source text not null,
  verified_at timestamptz,
  updated_at timestamptz not null default now()
);

create table rooms (
  id text primary key,
  building_id text not null references buildings(id) on delete cascade,
  floor_id text not null references floors(id) on delete cascade,
  room_number text,
  name text not null,
  room_type text not null,
  description text,
  svg_element_id text,
  svg_center_x double precision,
  svg_center_y double precision,
  entrance_node_id text,
  verification_status verification_status not null default 'unverified',
  source text not null,
  verified_at timestamptz,
  updated_at timestamptz not null default now()
);

create table campus_places (
  id text primary key,
  name text not null,
  category place_category not null,
  short_description text,
  long_description text,
  building_id text references buildings(id),
  floor_id text references floors(id),
  room_id text references rooms(id),
  landmark_note text,
  lat double precision,
  lng double precision,
  route_node_id text,
  hours_confirmed boolean not null default false,
  hours_json jsonb,
  temporary_closure_note text,
  has_menu boolean not null default false,
  popular boolean not null default false,
  verification_status verification_status not null default 'unverified',
  source text not null,
  verified_at timestamptz,
  updated_at timestamptz not null default now()
);

create table place_contacts (
  id text primary key,
  place_id text not null references campus_places(id) on delete cascade,
  contact_type text not null check (contact_type in ('phone', 'whatsapp', 'email', 'website')),
  contact_value text not null,
  display_label text not null,
  approved_for_public boolean not null default false
);

create table menu_categories (
  id text primary key,
  place_id text not null references campus_places(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0
);

create table menu_items (
  id text primary key,
  category_id text not null references menu_categories(id) on delete cascade,
  place_id text not null references campus_places(id) on delete cascade,
  name text not null,
  description text,
  price_inr numeric(10, 2), -- NULL means "Price not verified"
  availability text not null default 'unconfirmed',
  verification_status verification_status not null default 'unverified',
  source text not null,
  updated_at timestamptz not null default now()
);

create table departments (
  id text primary key,
  official_name text not null,
  abbreviation text not null,
  description text,
  place_id text not null references campus_places(id),
  official_email text,
  official_phone text,
  office_hours_note text,
  verification_status verification_status not null default 'unverified',
  source text not null,
  verified_at timestamptz,
  updated_at timestamptz not null default now()
);

create table staff (
  id text primary key,
  name text not null,
  designation text not null,
  department_id text not null references departments(id) on delete cascade,
  official_email text,
  approved_work_phone text, -- Institutional/approved office contact ONLY
  office_room_id text references rooms(id),
  office_location_note text,
  office_hours_note text,
  visibility_status staff_visibility not null default 'public',
  verification_status verification_status not null default 'unverified',
  source text not null,
  updated_at timestamptz not null default now()
);

create table route_nodes (
  id text primary key,
  node_type text not null,
  label text not null,
  environment text not null check (environment in ('outdoor', 'indoor')),
  building_id text references buildings(id),
  floor_id text references floors(id),
  lat double precision,
  lng double precision,
  svg_x double precision,
  svg_y double precision,
  qr_checkpoint_code text unique,
  landmark_photo_url text,
  verification_status verification_status not null default 'unverified',
  updated_at timestamptz not null default now()
);

create table route_edges (
  id text primary key,
  from_node_id text not null references route_nodes(id) on delete cascade,
  to_node_id text not null references route_nodes(id) on delete cascade,
  distance_meters double precision not null check (distance_meters >= 0),
  connection_type text not null,
  bidirectional boolean not null default true,
  step_free boolean,
  covered boolean,
  is_available boolean not null default true,
  closure_reason text,
  verification_status verification_status not null default 'unverified',
  updated_at timestamptz not null default now()
);

create table correction_reports (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id text not null,
  issue_type text not null,
  details text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  submitted_at timestamptz not null default now(),
  reviewed_by uuid,
  reviewed_at timestamptz
);

create table admin_roles (
  user_id uuid primary key,
  role text not null check (role in ('campus_admin', 'shop_editor', 'department_editor')),
  assigned_at timestamptz not null default now()
);

-- Enable Row-Level Security (RLS) across all tables
alter table buildings enable row level security;
alter table floors enable row level security;
alter table rooms enable row level security;
alter table campus_places enable row level security;
alter table place_contacts enable row level security;
alter table menu_categories enable row level security;
alter table menu_items enable row level security;
alter table departments enable row level security;
alter table staff enable row level security;
alter table route_nodes enable row level security;
alter table route_edges enable row level security;
alter table correction_reports enable row level security;
alter table admin_roles enable row level security;

-- Public read policies enforcing privacy guardrails at DB layer
create policy "Public read buildings" on buildings for select using (true);
create policy "Public read floors" on floors for select using (true);
create policy "Public read rooms" on rooms for select using (true);
create policy "Public read places" on campus_places for select using (true);
create policy "Public read approved contacts only" on place_contacts for select using (approved_for_public = true);
create policy "Public read menu categories" on menu_categories for select using (true);
create policy "Public read menu items" on menu_items for select using (true);
create policy "Public read departments" on departments for select using (true);
create policy "Public read public staff only" on staff for select using (visibility_status = 'public');
create policy "Public read route nodes" on route_nodes for select using (true);
create policy "Public read route edges" on route_edges for select using (true);

-- Public users may submit correction reports, NEVER overwrite live tables directly
create policy "Public insert correction reports" on correction_reports for insert with check (status = 'pending');

-- Authorized admins may manage data
create policy "Campus admin full write places" on campus_places
  for all using (exists (select 1 from admin_roles where user_id = auth.uid() and role in ('campus_admin', 'shop_editor')));
create policy "Campus admin review reports" on correction_reports
  for select using (exists (select 1 from admin_roles where user_id = auth.uid()));
