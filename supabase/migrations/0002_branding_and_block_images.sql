-- Branding is tenant identity; theme is layout structure. Client-facing themes
-- (HTML now, PDF later) read these for header/footer/watermark.
alter table public.tenants
  add column if not exists agency_name   text,
  add column if not exists accent_color  text,
  add column if not exists contact_email text,
  add column if not exists contact_phone text;

comment on column public.tenants.agency_name is
  'Client-facing trading name. Falls back to tenants.name when null.';
comment on column public.tenants.accent_color is
  'Hex, e.g. #0E5C55. Overrides the theme accent on client-facing output.';

-- A published itinerary prints its agency's name, logo and contact details, so
-- anonymous visitors must be able to read exactly those rows — and only for
-- tenants that have actually published something. Nothing here is more exposed
-- than what already appears on the published page.
create policy tenants_public_read on public.tenants
  for select to anon
  using (
    exists (
      select 1
      from public.itineraries i
      where i.tenant_id = tenants.id
        and i.status = 'published'
        and i.public_slug is not null
    )
  );

-- Published itineraries are looked up by slug, so the slug needs to be fast and
-- unique-per-tenant reads need an index that matches the anon policy.
create index if not exists itineraries_published_slug_idx
  on public.itineraries (public_slug)
  where status = 'published' and public_slug is not null;
