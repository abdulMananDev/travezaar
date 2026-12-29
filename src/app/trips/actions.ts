"use server";

import { randomBytes } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { ItineraryRow } from "@/lib/database.types";
import { itineraryBlocksSchema, type ItineraryBlocks } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";

/*
  Every query here runs as the signed-in agent, so RLS decides which rows exist.
  `updatedAt` is the version the agent was looking at: a write only lands if the
  row hasn't moved since, so two open tabs can't silently overwrite each other.
*/

export type TripResult =
  | {
      ok: true;
      updatedAt: string;
      status: ItineraryRow["status"];
      slug: string | null;
    }
  | { ok: false; error: string };

export async function saveTrip(
  id: string,
  updatedAt: string,
  blocks: ItineraryBlocks,
): Promise<TripResult> {
  const parsed = itineraryBlocksSchema.safeParse(blocks);
  if (!parsed.success) {
    return { ok: false, error: "The trip and every item in it need a title." };
  }
  return update(id, updatedAt, {
    blocks: parsed.data,
    title: parsed.data.tripTitle,
  });
}

export async function publishTrip(
  id: string,
  updatedAt: string,
): Promise<TripResult> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("itineraries")
    .select("blocks, public_slug")
    .eq("id", id)
    .maybeSingle();
  if (!data) return { ok: false, error: "This trip no longer exists." };

  // The approval step in "AI drafts, agent approves": checked here, not just
  // in the button, so nothing unreviewed reaches a client.
  const flagged = data.blocks.days.filter((d) => d.needsAgentInput);
  if (flagged.length > 0) {
    return {
      ok: false,
      error: `Check day ${flagged.map((d) => d.dayNumber).join(", ")} first.`,
    };
  }

  return update(id, updatedAt, {
    status: "published",
    published_at: new Date().toISOString(),
    // Unguessable, and kept on unpublish so a link already sent works again.
    public_slug: data.public_slug ?? randomBytes(12).toString("base64url"),
  });
}

export async function unpublishTrip(
  id: string,
  updatedAt: string,
): Promise<TripResult> {
  return update(id, updatedAt, { status: "draft" });
}

async function update(
  id: string,
  updatedAt: string,
  values: Partial<ItineraryRow>,
): Promise<TripResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("itineraries")
    .update(values)
    .eq("id", id)
    .eq("updated_at", updatedAt)
    .select("updated_at, status, public_slug")
    .maybeSingle();

  if (error) return { ok: false, error: `Couldn't save: ${error.message}` };
  if (!data) {
    return {
      ok: false,
      error: "This trip was changed somewhere else. Reload to get the latest.",
    };
  }
  // Also clears the browser's cached copy, so Back never shows an old version.
  revalidatePath("/trips", "layout");
  return {
    ok: true,
    updatedAt: data.updated_at,
    status: data.status,
    slug: data.public_slug,
  };
}

// --- List actions ----------------------------------------------------------

export async function duplicateTrip(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data: source, error: readError } = await supabase
    .from("itineraries")
    .select("tenant_id, trip_brief_id, theme_id, title, blocks")
    .eq("id", String(formData.get("id")))
    .single();
  if (readError) throw new Error(readError.message);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("itineraries")
    .insert({ ...source, created_by: user?.id ?? null })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  revalidatePath("/trips");
  redirect(`/trips/${data.id}`);
}

/** Published trips are excluded: archiving one would kill a client's link. */
export async function archiveTrip(formData: FormData): Promise<void> {
  await moveTrip(formData, "draft", "archived");
}

export async function restoreTrip(formData: FormData): Promise<void> {
  await moveTrip(formData, "archived", "draft");
}

async function moveTrip(
  formData: FormData,
  from: ItineraryRow["status"],
  to: ItineraryRow["status"],
): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("itineraries")
    .update({ status: to })
    .eq("id", String(formData.get("id")))
    .eq("status", from);
  if (error) throw new Error(error.message);
  revalidatePath("/trips");
}
