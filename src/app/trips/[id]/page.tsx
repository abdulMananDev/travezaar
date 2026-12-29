import type { Metadata } from "next";

import { AppHeader } from "@/components/AppHeader";
import { TripEditor } from "@/components/trips/TripEditor";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getTrip } from "@/lib/trips";

export const metadata: Metadata = { title: "Edit trip · Travezaar" };

export default async function TripPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireSession();
  const trip = await getTrip((await params).id);
  const supabase = await createClient();
  const { data: hotels } = await supabase
    .from("hotels")
    .select("name, city")
    .order("name")
    .limit(500);

  return (
    <div className="mx-auto max-w-[860px] px-[18px] pb-24">
      <AppHeader section="Trip" />
      <TripEditor
        key={trip.id}
        trip={{
          id: trip.id,
          blocks: trip.blocks,
          updatedAt: trip.updated_at,
          status: trip.status,
          slug: trip.public_slug,
        }}
        hotels={hotels ?? []}
        siteUrl={process.env.NEXT_PUBLIC_SITE_URL ?? ""}
      />
    </div>
  );
}
