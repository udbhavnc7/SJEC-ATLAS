-- SJEC ATLAS — initial PostgreSQL schema (Supabase)
-- Migration: 0001_initial_schema.sql
--
-- Design rules:
--  * Every canonical entity from src/types/atlas.ts has a table.
--  * Verification metadata is stored on every campus entity.
--  * Public read access is allowed only for public records; staff contacts and
--    unapproved place contacts are hidden at the database level.
--  * Writes require an authenticated editor in public.admin_roles.
--  * correction_reports is the only anonymous write surface and it only accepts
--    pending reports (user submissions never mutate live data).
--
-- This migration intentionally contains no seed rows: canonical seed data lives
-- in src/data/* until the survey import is approved.

begin;

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.verification_status as enum
    ('verified', 'needs_review', 'unverified', 'temporarily_unavailable');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.data_origin as enum
    ('official_sjec', 'campus_survey', 'shop_confirmed', 'sample_placeholder');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.place_category as enum
    ('food', 'shop', 'department', 'lab', 'classroom', 'hall', 'facility', 'sports', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.room_type as enum
    ('classroom', 'lab', 'office', 'auditorium', 'seminar_hall', 'restroom',
     'stairs', 'elevator', 'ramp', 'utility');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.route_node_type as enum
    ('campus_gate', 'outdoor_junction', 'building_entrance', 'indoor_junction',
     'room_door', 'stairs_landing', 'elevator_landing', 'ramp_node', 'destination');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.edge_connection_type as enum
    ('outdoor_path', 'corridor', 'stairs', 'elevator', 'ramp', 'doorway');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.correction_entity_type as enum
    ('place', 'building', 'floor', 'room', 'department', 'staff', 'route_edge');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.correction_issue_type as enum
    ('wrong_price', 'wrong_hours', 'room_moved', 'closed_path',
     'contact_outdated', 'wrong_location', 'other');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.correction_status as enum ('pending', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.admin_role as enum
    ('campus_admin', 'shop_editor', 'department_editor');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Shared updated_at trigger
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Buildings
-- ---------------------------------------------------------------------------
create table if not exists public.buildings (
  id text primary key,
  name text not null,
  abbreviation text not null,
  description text,
  center_lng double precision not null,
  center_lat double precision not null,
  footprint_polygon jsonb,
  entrance_node_ids text[] not null default '{}',
  accessible_entrance_node_ids text[] not null default '{}',
  floor_ids text[] not null default '{}',
  image_url text,
  has_indoor_map boolean not null default false,
  verification_status public.verification_status not null default 'unverified',
  data_origin public.data_origin not null default 'campus_survey',
  source text not null default 'pending campus survey',
  verified_by text,
  verified_at timestamptz,
  notes text,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Floors
-- ---------------------------------------------------------------------------
create table if not exists public.floors (
  id text primary key,
  building_id text not null references public.buildings(id) on delete cascade,
  label text not null,
  short_label text not null,
  level_order integer not null,
  svg_asset_path text,
  svg_view_box jsonb,
  verification_status public.verification_status not null default 'unverified',
  data_origin public.data_origin not null default 'campus_survey',
  source text not null default 'pending campus survey',
  verified_by text,
  verified_at timestamptz,
  notes text,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Rooms
-- ---------------------------------------------------------------------------
create table if not exists public.rooms (
  id text primary key,
  building_id text not null references public.buildings(id) on delete cascade,
  floor_id text not null references public.floors(id) on delete cascade,
  room_number text,
  name text not null,
  type public.room_type not null,
  description text,
  svg_element_id text,
  svg_center jsonb,
  entrance_node_id text,
  place_id text,
  verification_status public.verification_status not null default 'unverified',
  data_origin public.data_origin not null default 'campus_survey',
  source text not null default 'pending campus survey',
  verified_by text,
  verified_at timestamptz,
  notes text,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Places
-- ---------------------------------------------------------------------------
create table if not exists public.places (
  id text primary key,
  name text not null,
  category public.place_category not null,
  short_description text,
  long_description text,
  building_id text references public.buildings(id) on delete set null,
  floor_id text references public.floors(id) on delete set null,
  room_id text references public.rooms(id) on delete set null,
  landmark_note text,
  coordinates_lng double precision,
  coordinates_lat double precision,
  route_node_id text,
  image_urls text[] not null default '{}',
  hours jsonb,
  hours_confirmed boolean not null default false,
  temporary_closure_note text,
  has_menu boolean not null default false,
  department_id text,
  popular boolean not null default false,
  verification_status public.verification_status not null default 'unverified',
  data_origin public.data_origin not null default 'campus_survey',
  source text not null default 'pending campus survey',
  verified_by text,
  verified_at timestamptz,
  notes text,
  updated_at timestamptz not null default now()
);

create table if not exists public.place_contacts (
  id text primary key,
  place_id text not null references public.places(id) on delete cascade,
  type text not null check (type in ('phone', 'whatsapp', 'email', 'website')),
  value text not null,
  display_label text not null,
  approved_for_public boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Menus
-- ---------------------------------------------------------------------------
create table if not exists public.menu_categories (
  id text primary key,
  place_id text not null references public.places(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.menu_items (
  id text primary key,
  category_id text not null references public.menu_categories(id) on delete cascade,
  place_id text not null references public.places(id) on delete cascade,
  name text not null,
  description text,
  price numeric(10, 2),
  currency text not null default 'INR' check (currency = 'INR'),
  image_url text,
  availability text not null default 'unconfirmed'
    check (availability in ('available', 'out_of_stock', 'seasonal', 'unconfirmed')),
  verification_status public.verification_status not null default 'unverified',
  data_origin public.data_origin not null default 'campus_survey',
  source text not null default 'pending campus survey',
  verified_by text,
  verified_at timestamptz,
  notes text,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Departments & staff
-- ---------------------------------------------------------------------------
create table if not exists public.departments (
  id text primary key,
  official_name text not null,
  abbreviation text not null,
  description text,
  place_id text not null references public.places(id) on delete cascade,
  building_id text references public.buildings(id) on delete set null,
  floor_id text references public.floors(id) on delete set null,
  room_id text references public.rooms(id) on delete set null,
  official_email text,
  official_phone text,
  hod_staff_id text,
  office_hours_note text,
  verification_status public.verification_status not null default 'unverified',
  data_origin public.data_origin not null default 'campus_survey',
  source text not null default 'pending campus survey',
  verified_by text,
  verified_at timestamptz,
  notes text,
  updated_at timestamptz not null default now()
);

create table if not exists public.staff (
  id text primary key,
  name text not null,
  designation text not null,
  department_id text not null references public.departments(id) on delete cascade,
  official_email text,
  approved_work_phone text,
  office_building_id text references public.buildings(id) on delete set null,
  office_floor_id text references public.floors(id) on delete set null,
  office_room_id text references public.rooms(id) on delete set null,
  office_location_note text,
  office_hours_note text,
  specializations text[] not null default '{}',
  photo_url text,
  visibility_status text not null default 'hidden'
    check (visibility_status in ('public', 'department_only', 'hidden')),
  verification_status public.verification_status not null default 'unverified',
  data_origin public.data_origin not null default 'campus_survey',
  source text not null default 'pending campus survey',
  verified_by text,
  verified_at timestamptz,
  notes text,
  updated_at timestamptz not null default now()
);

-- Circular references are added after both tables exist.
do $$ begin
  alter table public.departments
    add constraint departments_hod_staff_id_fkey
    foreign key (hod_staff_id) references public.staff(id) on delete set null;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.places
    add constraint places_department_id_fkey
    foreign key (department_id) references public.departments(id) on delete set null;
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Unified route graph
-- ---------------------------------------------------------------------------
create table if not exists public.route_nodes (
  id text primary key,
  type public.route_node_type not null,
  label text not null,
  environment text not null check (environment in ('outdoor', 'indoor')),
  building_id text references public.buildings(id) on delete set null,
  floor_id text references public.floors(id) on delete set null,
  coordinates_lng double precision,
  coordinates_lat double precision,
  svg_x double precision,
  svg_y double precision,
  qr_checkpoint_code text unique,
  landmark_photo_url text,
  verification_status public.verification_status not null default 'unverified',
  data_origin public.data_origin not null default 'campus_survey',
  source text not null default 'pending campus survey',
  verified_by text,
  verified_at timestamptz,
  notes text,
  updated_at timestamptz not null default now()
);

create table if not exists public.route_edges (
  id text primary key,
  from_node_id text not null references public.route_nodes(id) on delete cascade,
  to_node_id text not null references public.route_nodes(id) on delete cascade,
  distance_meters numeric(10, 2) not null check (distance_meters >= 0),
  connection_type public.edge_connection_type not null,
  bidirectional boolean not null default true,
  step_free boolean,
  covered boolean,
  is_available boolean not null default true,
  closure_reason text,
  verification_status public.verification_status not null default 'unverified',
  data_origin public.data_origin not null default 'campus_survey',
  source text not null default 'pending campus survey',
  verified_by text,
  verified_at timestamptz,
  notes text,
  updated_at timestamptz not null default now(),
  constraint route_edges_distinct_nodes check (from_node_id <> to_node_id)
);

-- ---------------------------------------------------------------------------
-- Search aliases & guided tours
-- ---------------------------------------------------------------------------
create table if not exists public.search_aliases (
  id text primary key,
  entity_type text not null check (entity_type in ('place', 'building', 'room', 'department', 'staff')),
  entity_id text not null,
  aliases text[] not null default '{}',
  need_tags text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.guided_tours (
  id text primary key,
  title text not null,
  subtitle text not null,
  estimated_minutes integer check (estimated_minutes is null or estimated_minutes > 0),
  verification_status public.verification_status not null default 'unverified',
  data_origin public.data_origin not null default 'campus_survey',
  source text not null default 'pending campus survey',
  verified_by text,
  verified_at timestamptz,
  notes text,
  updated_at timestamptz not null default now()
);

create table if not exists public.guided_tour_stops (
  tour_id text not null references public.guided_tours(id) on delete cascade,
  stop_order integer not null check (stop_order > 0),
  place_id text not null references public.places(id) on delete cascade,
  highlight_note text not null,
  image_url text,
  primary key (tour_id, stop_order)
);

-- ---------------------------------------------------------------------------
-- Moderation queue & admin roles
-- ---------------------------------------------------------------------------
create table if not exists public.correction_reports (
  id uuid primary key default gen_random_uuid(),
  entity_type public.correction_entity_type not null,
  entity_id text not null,
  issue_type public.correction_issue_type not null,
  note text not null default '' check (char_length(note) <= 500),
  reporter_contact text check (reporter_contact is null or char_length(reporter_contact) <= 120),
  page_url text check (page_url is null or char_length(page_url) <= 500),
  status public.correction_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  review_note text
);

create table if not exists public.admin_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.admin_role not null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index if not exists idx_floors_building on public.floors(building_id, level_order);
create index if not exists idx_rooms_floor on public.rooms(floor_id);
create index if not exists idx_rooms_building on public.rooms(building_id);
create index if not exists idx_places_category on public.places(category);
create index if not exists idx_places_building on public.places(building_id);
create index if not exists idx_place_contacts_place on public.place_contacts(place_id);
create index if not exists idx_menu_items_place on public.menu_items(place_id);
create index if not exists idx_staff_department on public.staff(department_id);
create index if not exists idx_route_nodes_building_floor on public.route_nodes(building_id, floor_id);
create index if not exists idx_route_edges_from on public.route_edges(from_node_id);
create index if not exists idx_route_edges_to on public.route_edges(to_node_id);
create index if not exists idx_search_aliases_entity on public.search_aliases(entity_type, entity_id);
create index if not exists idx_tour_stops_place on public.guided_tour_stops(place_id);
create index if not exists idx_correction_reports_status on public.correction_reports(status, created_at desc);
create index if not exists idx_correction_reports_entity on public.correction_reports(entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
do $$
declare
  target_table text;
  target_tables text[] := array[
    'buildings', 'floors', 'rooms', 'places', 'menu_categories', 'menu_items',
    'departments', 'staff', 'route_nodes', 'route_edges', 'search_aliases',
    'guided_tours', 'correction_reports'
  ];
begin
  foreach target_table in array target_tables loop
    execute format('drop trigger if exists set_updated_at on public.%I', target_table);
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      target_table
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row-Level Security
-- ---------------------------------------------------------------------------
create or replace function public.is_campus_editor()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_roles
    where user_id = auth.uid()
      and role in ('campus_admin', 'shop_editor', 'department_editor')
  );
$$;

revoke all on function public.is_campus_editor() from public;
grant execute on function public.is_campus_editor() to authenticated;

create or replace function public.is_campus_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_roles
    where user_id = auth.uid()
      and role = 'campus_admin'
  );
$$;

revoke all on function public.is_campus_admin() from public;
grant execute on function public.is_campus_admin() to authenticated;

alter table public.buildings enable row level security;
alter table public.floors enable row level security;
alter table public.rooms enable row level security;
alter table public.places enable row level security;
alter table public.place_contacts enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.departments enable row level security;
alter table public.staff enable row level security;
alter table public.route_nodes enable row level security;
alter table public.route_edges enable row level security;
alter table public.search_aliases enable row level security;
alter table public.guided_tours enable row level security;
alter table public.guided_tour_stops enable row level security;
alter table public.correction_reports enable row level security;
alter table public.admin_roles enable row level security;

-- Public read policies ------------------------------------------------------
do $$
declare
  target_table text;
  public_tables text[] := array[
    'buildings', 'floors', 'rooms', 'places', 'menu_categories', 'menu_items',
    'departments', 'route_nodes', 'route_edges', 'search_aliases',
    'guided_tours', 'guided_tour_stops'
  ];
begin
  foreach target_table in array public_tables loop
    execute format('drop policy if exists "public read" on public.%I', target_table);
    execute format(
      'create policy "public read" on public.%I for select to anon, authenticated using (true)',
      target_table
    );
  end loop;
end;
$$;

drop policy if exists "public read public staff" on public.staff;
create policy "public read public staff"
  on public.staff for select to anon, authenticated
  using (visibility_status = 'public');

drop policy if exists "public read approved contacts" on public.place_contacts;
create policy "public read approved contacts"
  on public.place_contacts for select to anon, authenticated
  using (approved_for_public = true);

-- Editors can manage campus data --------------------------------------------
do $$
declare
  target_table text;
  editor_tables text[] := array[
    'buildings', 'floors', 'rooms', 'places', 'place_contacts',
    'menu_categories', 'menu_items', 'departments', 'staff',
    'route_nodes', 'route_edges', 'search_aliases',
    'guided_tours', 'guided_tour_stops'
  ];
begin
  foreach target_table in array editor_tables loop
    execute format('drop policy if exists "editors manage" on public.%I', target_table);
    execute format(
      'create policy "editors manage" on public.%I for all to authenticated using (public.is_campus_editor()) with check (public.is_campus_editor())',
      target_table
    );
  end loop;
end;
$$;

-- Correction reports --------------------------------------------------------
drop policy if exists "anyone may submit pending reports" on public.correction_reports;
create policy "anyone may submit pending reports"
  on public.correction_reports for insert to anon, authenticated
  with check (
    status = 'pending'
    and reviewed_at is null
    and reviewed_by is null
    and char_length(note) <= 500
  );

drop policy if exists "editors review reports" on public.correction_reports;
create policy "editors review reports"
  on public.correction_reports for select to authenticated
  using (public.is_campus_editor());

drop policy if exists "editors update reports" on public.correction_reports;
create policy "editors update reports"
  on public.correction_reports for update to authenticated
  using (public.is_campus_editor())
  with check (public.is_campus_editor());

-- Admin roles ---------------------------------------------------------------
drop policy if exists "users read own roles" on public.admin_roles;
create policy "users read own roles"
  on public.admin_roles for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "campus admins manage roles" on public.admin_roles;
create policy "campus admins manage roles"
  on public.admin_roles for all to authenticated
  using (public.is_campus_admin())
  with check (public.is_campus_admin());

commit;
