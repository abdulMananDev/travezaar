-- Travezaar initial schema: multi-tenant, one tenant per agency.
-- Pattern: every row carries tenant_id; RLS scopes every read/write to the
-- caller's tenant via public.current_tenant_id().

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('owner', 'agent');
create type public.itinerary_status as enum ('draft', 'published', 'archived');
create type public.trip_pace as enum ('Relaxed', 'Balanced', 'Packed');

-- ---------------------------------------------------------------------------
-- Tenants + profiles
-- ---------------------------------------------------------------------------
create table public.tenants (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text not null unique,
  logo_url    text,
  brand       jsonb not null default '{}'::jsonb, -- { primary, accent, ... }
  created_at  timestamptz not null default now()
);

-- One row per auth.users row; carries the tenant binding used by RLS.
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  tenant_id   uuid not null references public.tenants (id) on delete cascade,
  email       text not null,
  full_name   text,
  role        public.user_role not null default 'agent',
  created_at  timestamptz not null default now()
);
create index profiles_tenant_id_idx on public.profiles (tenant_id);

-- Reads the caller's tenant. SECURITY DEFINER so policies on other tables can
-- consult profiles without recursing through profiles' own RLS.
create or replace function public.current_tenant_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $fn$
  select tenant_id from public.profiles where id = auth.uid()
$fn$;

-- ---------------------------------------------------------------------------
-- Agency content library (the moat) - hotels + activities
-- ---------------------------------------------------------------------------
create table public.hotels (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants (id) on delete cascade,
  name        text not null,
  city        text not null,
  category    text,                                   -- e.g. '4*', '5* Luxury'
  description text,
  images      text[] not null default '{}',           -- agency-uploaded only
  inclusions  text[] not null default '{}',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index hotels_tenant_city_idx on public.hotels (tenant_id, city);
create unique index hotels_tenant_name_city_key
  on public.hotels (tenant_id, lower(name), lower(city));

create table public.activities (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants (id) on delete cascade,
  name        text not null,
  city        text not null,
  description text,
  images      text[] not null default '{}',
  min_age     int,                                    -- drives age-gating checks
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index activities_tenant_city_idx on public.activities (tenant_id, city);
create unique index activities_tenant_name_city_key
  on public.activities (tenant_id, lower(name), lower(city));

-- ---------------------------------------------------------------------------
-- Themes: client-facing itinerary renderers. Global rows (tenant_id null) are
-- the 3 shipped themes; tenants may later add their own.
-- ---------------------------------------------------------------------------
create table public.themes (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid references public.tenants (id) on delete cascade,
  key         text not null,          -- renderer component key, e.g. 'docket'
  name        text not null,
  tokens      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create unique index themes_scope_key_idx
  on public.themes (coalesce(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid), key);

-- ---------------------------------------------------------------------------
-- Trip briefs (agent form output -> AI input)
-- ---------------------------------------------------------------------------
create table public.trip_briefs (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references public.tenants (id) on delete cascade,
  created_by      uuid references public.profiles (id) on delete set null,
  client_name     text,
  trip_type       text,
  brief           jsonb not null,      -- full TripBrief; see src/lib/schemas.ts
  is_template     boolean not null default false,
  template_label  text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index trip_briefs_tenant_idx on public.trip_briefs (tenant_id, created_at desc);
create index trip_briefs_template_idx on public.trip_briefs (tenant_id) where is_template;

-- ---------------------------------------------------------------------------
-- Itineraries (ItineraryBlocks JSON) + version history for the revision loop
-- ---------------------------------------------------------------------------
create table public.itineraries (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references public.tenants (id) on delete cascade,
  trip_brief_id  uuid references public.trip_briefs (id) on delete set null,
  created_by     uuid references public.profiles (id) on delete set null,
  theme_id       uuid references public.themes (id) on delete set null,
  title          text not null,
  blocks         jsonb not null,       -- ItineraryBlocks
  status         public.itinerary_status not null default 'draft',
  public_slug    text unique,          -- live link: /i/<public_slug>
  version        int not null default 1,
  published_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index itineraries_tenant_idx on public.itineraries (tenant_id, updated_at desc);

create table public.itinerary_versions (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references public.tenants (id) on delete cascade,
  itinerary_id   uuid not null references public.itineraries (id) on delete cascade,
  version        int not null,
  blocks         jsonb not null,
  change_note    text,                 -- e.g. the NL revision instruction
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  unique (itinerary_id, version)
);
create index itinerary_versions_itinerary_idx
  on public.itinerary_versions (itinerary_id, version desc);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $fn$
begin
  new.updated_at = now();
  return new;
end;
$fn$;

create trigger hotels_touch      before update on public.hotels      for each row execute function public.touch_updated_at();
create trigger activities_touch  before update on public.activities  for each row execute function public.touch_updated_at();
create trigger trip_briefs_touch before update on public.trip_briefs for each row execute function public.touch_updated_at();
create trigger itineraries_touch before update on public.itineraries for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.tenants            enable row level security;
alter table public.profiles           enable row level security;
alter table public.hotels             enable row level security;
alter table public.activities         enable row level security;
alter table public.themes             enable row level security;
alter table public.trip_briefs        enable row level security;
alter table public.itineraries        enable row level security;
alter table public.itinerary_versions enable row level security;

-- Tenants: members read their own agency; owners update it.
create policy tenants_select on public.tenants
  for select to authenticated
  using (id = public.current_tenant_id());

create policy tenants_update on public.tenants
  for update to authenticated
  using (id = public.current_tenant_id()
         and exists (select 1 from public.profiles p
                     where p.id = auth.uid() and p.role = 'owner'))
  with check (id = public.current_tenant_id());

-- Profiles: see colleagues, edit only yourself. tenant_id is never
-- self-assignable - provisioning happens with the service role.
create policy profiles_select on public.profiles
  for select to authenticated
  using (tenant_id = public.current_tenant_id());

create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and tenant_id = public.current_tenant_id());

-- Tenant-scoped content tables: identical full-access-within-tenant policy.
create policy hotels_tenant_all on public.hotels
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

create policy activities_tenant_all on public.activities
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

create policy trip_briefs_tenant_all on public.trip_briefs
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

create policy itineraries_tenant_all on public.itineraries
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

create policy itinerary_versions_tenant_all on public.itinerary_versions
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

-- Themes: global themes are readable by everyone; tenant themes by that tenant.
create policy themes_select on public.themes
  for select to authenticated
  using (tenant_id is null or tenant_id = public.current_tenant_id());

create policy themes_write on public.themes
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

-- Published live links are read by anonymous clients. Only published rows,
-- and only ever looked up by public_slug.
create policy itineraries_public_read on public.itineraries
  for select to anon
  using (status = 'published' and public_slug is not null);

create policy themes_public_read on public.themes
  for select to anon
  using (true);

-- ---------------------------------------------------------------------------
-- Seed: the three shipped client-facing themes (renderer keys only; the actual
-- palettes get their own design pass - do not inherit the agent-app tokens).
-- ---------------------------------------------------------------------------
insert into public.themes (tenant_id, key, name) values
  (null, 'docket',   'Docket'),
  (null, 'atlas',    'Atlas'),
  (null, 'postcard', 'Postcard');
