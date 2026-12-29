import "server-only";

import { notFound } from "next/navigation";
import { z } from "zod";

import type { ItineraryRow } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

/** One trip as the signed-in agent; 404 if it isn't in their agency. */
export async function getTrip(id: string): Promise<ItineraryRow> {
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("itineraries")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) notFound();
  return data;
}
