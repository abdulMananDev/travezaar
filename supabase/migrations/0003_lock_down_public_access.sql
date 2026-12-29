-- Two holes closed here.
--
-- 1. The anon policies in 0001/0002 let anyone with the (public) anon key list
--    every published itinerary across every agency, agentNotes included. RLS
--    can't express "only if you already know the slug", so anonymous table
--    access goes away and a function that requires the slug replaces it.
-- 2. profiles_update_self let an agent set their own role to 'owner'.

drop policy if exists itineraries_public_read on public.itineraries;
drop policy if exists tenants_public_read on public.tenants;

-- One published itinerary, by slug, as the client is allowed to see it.
-- Every field is named: anything added to ItineraryBlocks later stays private
-- until it is deliberately added here. `client` is left out because the brief
-- form collects it as "client name or lead ref", which can be internal.
create or replace function public.get_published_itinerary(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $fn$
  select jsonb_build_object(
    'themeKey', th.key,
    'branding', jsonb_build_object(
      'agencyName',   coalesce(nullif(trim(t.agency_name), ''), t.name),
      'logoUrl',      t.logo_url,
      'accentColor',  t.accent_color,
      'contactEmail', t.contact_email,
      'contactPhone', t.contact_phone
    ),
    'blocks', jsonb_build_object(
      'tripTitle',     i.blocks -> 'tripTitle',
      'pax',           i.blocks -> 'pax',
      'nightsTotal',   i.blocks -> 'nightsTotal',
      'hotelCategory', i.blocks -> 'hotelCategory',
      'pace',          i.blocks -> 'pace',
      'inclusions',    i.blocks -> 'inclusions',
      'days', (
        select coalesce(jsonb_agg(
          jsonb_build_object(
            'dayNumber', d.day -> 'dayNumber',
            'place',     d.day -> 'place',
            'hotel',     d.day -> 'hotel',
            'blocks', (
              select coalesce(jsonb_agg(
                jsonb_build_object(
                  'time',   b.block -> 'time',
                  'title',  b.block -> 'title',
                  'body',   b.block -> 'body',
                  'images', coalesce(b.block -> 'images', '[]'::jsonb)
                ) order by b.ord), '[]'::jsonb)
              from jsonb_array_elements(d.day -> 'blocks')
                with ordinality as b(block, ord)
            )
          ) order by d.ord), '[]'::jsonb)
        from jsonb_array_elements(i.blocks -> 'days')
          with ordinality as d(day, ord)
      )
    )
  )
  from public.itineraries i
  join public.tenants t on t.id = i.tenant_id
  left join public.themes th on th.id = i.theme_id
  where i.public_slug = p_slug
    and i.status = 'published'
$fn$;

revoke all on function public.get_published_itinerary(text) from public;
grant execute on function public.get_published_itinerary(text) to anon, authenticated;

-- RLS picks rows, not columns, so the column limit is a grant. Role, tenant and
-- email change only through the service role.
revoke update on public.profiles from anon, authenticated;
grant update (full_name) on public.profiles to authenticated;
