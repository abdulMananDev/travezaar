import type { HotelRow } from "@/lib/database.types";
import type { HotelSuggestion } from "@/lib/trip-brief/types";

/** The dropdown's mono sub-line: category first, then a hint of the entry. */
export function toSuggestion(
  row: Pick<HotelRow, "id" | "name" | "city" | "category" | "description">,
): HotelSuggestion {
  const meta = [row.category, row.city, firstClause(row.description)]
    .filter((part): part is string => Boolean(part?.trim()))
    .join(" · ");
  return { id: row.id, name: row.name, city: row.city, meta };
}

function firstClause(text: string | null): string | null {
  if (!text) return null;
  const clause = text.split(/[.·—|]/)[0]!.trim();
  if (!clause) return null;
  return clause.length > 42 ? `${clause.slice(0, 42).trimEnd()}…` : clause;
}

/** PostgREST `or()` filters break on these; hotel names legitimately contain them. */
export function sanitizeFilterValue(value: string): string {
  return value.replace(/[,()%*\\]/g, " ").trim();
}

/**
 * Loose destination matching, both directions: a leg typed as "Ubud, Bali"
 * should match a library city of "Ubud", and a leg typed as "Bali" should
 * match "Bali — Seminyak". Ranking, best first:
 *   1. name matches the query AND the city matches the leg
 *   2. name matches the query
 *   3. city matches the leg
 */
export function rankSuggestions(
  rows: HotelSuggestion[],
  place: string,
  query: string,
  limit = 6,
): HotelSuggestion[] {
  const p = place.trim().toLowerCase();
  const q = query.trim().toLowerCase();

  const cityHit = (h: HotelSuggestion) => {
    if (!p) return false;
    const city = h.city.toLowerCase();
    return city.includes(p) || p.includes(city);
  };
  const nameHit = (h: HotelSuggestion) =>
    !q || h.name.toLowerCase().includes(q);

  const score = (h: HotelSuggestion) => {
    if (nameHit(h) && cityHit(h)) return 0;
    if (q && nameHit(h)) return 1;
    if (cityHit(h)) return 2;
    return 3;
  };

  return rows
    .map((h) => ({ h, s: score(h) }))
    .filter(({ s }) => s < 3)
    .sort((a, b) => a.s - b.s || a.h.name.localeCompare(b.h.name))
    .slice(0, limit)
    .map(({ h }) => h);
}

export function isLibraryHotel(
  name: string,
  library: HotelSuggestion[],
): boolean {
  const n = name.trim().toLowerCase();
  return n.length > 0 && library.some((h) => h.name.toLowerCase() === n);
}
