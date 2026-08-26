import {
  HotelLibrary,
  type HotelEntry,
} from "@/components/library/HotelLibrary";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function HotelsLibraryPage() {
  await requireSession();
  const supabase = await createClient();

  // RLS scopes this to the caller's tenant — no tenant_id filter needed here.
  const { data, error } = await supabase
    .from("hotels")
    .select("id, name, city, category, description, inclusions")
    .order("city")
    .order("name");

  if (error) {
    return (
      <p className="rounded-sm border border-warn/40 bg-warn/5 px-3.5 py-2.5 text-[13px] text-warn">
        Couldn&apos;t load your hotels: {error.message}
      </p>
    );
  }

  const hotels: HotelEntry[] = (data ?? []).map((h) => ({
    id: h.id,
    name: h.name,
    city: h.city,
    category: h.category,
    description: h.description,
    inclusions: h.inclusions ?? [],
  }));

  return <HotelLibrary hotels={hotels} />;
}
