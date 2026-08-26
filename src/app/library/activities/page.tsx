import {
  ActivityLibrary,
  type ActivityEntry,
} from "@/components/library/ActivityLibrary";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function ActivitiesLibraryPage() {
  await requireSession();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("activities")
    .select("id, name, city, description, min_age")
    .order("city")
    .order("name");

  if (error) {
    return (
      <p className="rounded-sm border border-warn/40 bg-warn/5 px-3.5 py-2.5 text-[13px] text-warn">
        Couldn&apos;t load your activities: {error.message}
      </p>
    );
  }

  const activities: ActivityEntry[] = (data ?? []).map((a) => ({
    id: a.id,
    name: a.name,
    city: a.city,
    description: a.description,
    minAge: a.min_age,
  }));

  return <ActivityLibrary activities={activities} />;
}
