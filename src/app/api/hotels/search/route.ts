import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";
import {
  rankSuggestions,
  sanitizeFilterValue,
  toSuggestion,
} from "@/lib/trip-brief/hotel-search";

export const dynamic = "force-dynamic";

const HOTEL_COLUMNS = "id, name, city, category, description";

/**
 * Autocomplete source for the brief form's hotel field. RLS scopes this to the
 * caller's tenant, so there is no tenant_id in the query or the querystring.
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
  const place = params.get("city")?.slice(0, 120) ?? "";
  const query = params.get("q")?.slice(0, 120) ?? "";

  // Pull a candidate set broad enough for both-directions city matching, then
  // rank in memory. `or()` values are sanitised: PostgREST parses commas and
  // parens as filter syntax.
  const terms = [
    ...tokens(place).map((t) => `city.ilike.%${t}%`),
    ...(query ? [`name.ilike.%${sanitizeFilterValue(query)}%`] : []),
  ];

  let builder = supabase.from("hotels").select(HOTEL_COLUMNS);
  if (terms.length > 0) builder = builder.or(terms.join(","));

  const { data, error } = await builder.order("name").limit(60);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const suggestions = rankSuggestions(
    (data ?? []).map(toSuggestion),
    place,
    query,
  );

  return NextResponse.json({ hotels: suggestions });
}

/** "Ubud, Bali" → ["ubud", "bali"] so either half can match a library city. */
function tokens(place: string): string[] {
  return place
    .split(/[,/–—-]/)
    .map((t) => sanitizeFilterValue(t).toLowerCase())
    .filter((t) => t.length >= 2)
    .slice(0, 4);
}
