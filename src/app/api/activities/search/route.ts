import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { sanitizeFilterValue } from "@/lib/trip-brief/hotel-search";
import type { ActivitySuggestion } from "@/lib/trip-brief/types";

export const dynamic = "force-dynamic";

/**
 * Autocomplete source for the brief form's "must include" field. Scoped to the
 * caller's tenant by RLS and narrowed to the cities already on the brief, so
 * the agent is only ever offered activities they actually sell, in places the
 * trip goes.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const params = request.nextUrl.searchParams;
  const query = params.get("q")?.slice(0, 120) ?? "";
  const places = params
    .getAll("city")
    .flatMap((c) => c.slice(0, 120).split(/[,/–—-]/))
    .map((c) => sanitizeFilterValue(c).toLowerCase())
    .filter((c) => c.length >= 2)
    .slice(0, 8);

  const terms = [
    ...places.map((p) => `city.ilike.%${p}%`),
    ...(query ? [`name.ilike.%${sanitizeFilterValue(query)}%`] : []),
  ];

  let builder = supabase
    .from("activities")
    .select("id, name, city, description, min_age");
  if (terms.length > 0) builder = builder.or(terms.join(","));

  const { data, error } = await builder.order("name").limit(60);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const q = query.trim().toLowerCase();
  const cityHit = (city: string) => {
    if (places.length === 0) return true;
    const c = city.toLowerCase();
    return places.some((p) => c.includes(p) || p.includes(c));
  };

  const activities: ActivitySuggestion[] = (data ?? [])
    .map((row) => ({
      id: row.id,
      name: row.name,
      city: row.city,
      minAge: row.min_age,
      meta: [row.city, row.min_age != null ? `min age ${row.min_age}` : null]
        .filter(Boolean)
        .join(" · "),
    }))
    // City matches first: an activity in a city the trip visits beats a name
    // match somewhere the client is never going.
    .map((a) => ({
      a,
      score:
        (cityHit(a.city) ? 0 : 2) +
        (q && a.name.toLowerCase().includes(q) ? 0 : 1),
    }))
    .filter(({ score }) => score < 3)
    .sort((x, y) => x.score - y.score || x.a.name.localeCompare(y.a.name))
    .slice(0, 6)
    .map(({ a }) => a);

  return NextResponse.json({ activities });
}
