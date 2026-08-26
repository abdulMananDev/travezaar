import type { Metadata } from "next";

import { TripBriefForm } from "@/components/trip-brief/TripBriefForm";
import { requireSession } from "@/lib/auth";
import type { TripBriefRow } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { toSuggestion } from "@/lib/trip-brief/hotel-search";
import { briefRowToTemplate } from "@/lib/trip-brief/templates";
import type { BriefTemplate, HotelSuggestion } from "@/lib/trip-brief/types";

export const metadata: Metadata = { title: "New trip brief · Travezaar" };

export default async function NewTripPage() {
  await requireSession();
  const supabase = await createClient();

  // Both queries are RLS-scoped to the caller's tenant. The hotel slice seeds
  // the autocomplete so the first keystroke has something to match against;
  // /api/hotels/search takes over once a destination narrows it.
  const [hotels, briefs] = await Promise.all([
    supabase
      .from("hotels")
      .select("id, name, city, category, description")
      .order("updated_at", { ascending: false })
      .limit(60),
    supabase
      .from("trip_briefs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const hotelSeed: HotelSuggestion[] = (hotels.data ?? []).map(toSuggestion);
  const templates: BriefTemplate[] = ((briefs.data ?? []) as TripBriefRow[])
    .map(briefRowToTemplate)
    .filter((t): t is BriefTemplate => t !== null);

  return (
    <main>
      <TripBriefForm hotelSeed={hotelSeed} templates={templates} />
    </main>
  );
}
