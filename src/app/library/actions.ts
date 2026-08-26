"use server";

import { revalidatePath } from "next/cache";

import { requireSession } from "@/lib/auth";
import {
  activityInputSchema,
  hotelInputSchema,
  idleFormState,
  type LibraryFormState,
} from "@/lib/library/schema";
import { createClient } from "@/lib/supabase/server";

/** Postgres unique_violation — the (tenant, name, city) index in 0001_init.sql. */
const UNIQUE_VIOLATION = "23505";

export async function createHotel(
  _prev: LibraryFormState,
  formData: FormData,
): Promise<LibraryFormState> {
  const parsed = hotelInputSchema.safeParse({
    name: formData.get("name") ?? "",
    city: formData.get("city") ?? "",
    category: formData.get("category") ?? "",
    description: formData.get("description") ?? "",
    inclusions: formData.getAll("inclusions").map(String),
  });

  if (!parsed.success) return toErrorState(parsed.error);

  const { tenant } = await requireSession();
  const supabase = await createClient();

  const { error } = await supabase.from("hotels").insert({
    tenant_id: tenant.id,
    name: parsed.data.name,
    city: parsed.data.city,
    category: parsed.data.category,
    description: parsed.data.description,
    inclusions: parsed.data.inclusions,
    images: [],
  });

  if (error) {
    return {
      ...idleFormState,
      status: "error",
      message:
        error.code === UNIQUE_VIOLATION
          ? `${parsed.data.name} is already in your library for ${parsed.data.city}.`
          : error.message,
    };
  }

  revalidatePath("/library/hotels");
  return {
    ...idleFormState,
    status: "success",
    message: `${parsed.data.name} added to your library.`,
  };
}

export async function createActivity(
  _prev: LibraryFormState,
  formData: FormData,
): Promise<LibraryFormState> {
  const rawMinAge = String(formData.get("minAge") ?? "").trim();

  const parsed = activityInputSchema.safeParse({
    name: formData.get("name") ?? "",
    city: formData.get("city") ?? "",
    description: formData.get("description") ?? "",
    minAge: rawMinAge === "" ? null : Number(rawMinAge),
  });

  if (!parsed.success) return toErrorState(parsed.error);

  const { tenant } = await requireSession();
  const supabase = await createClient();

  const { error } = await supabase.from("activities").insert({
    tenant_id: tenant.id,
    name: parsed.data.name,
    city: parsed.data.city,
    description: parsed.data.description,
    min_age: parsed.data.minAge,
    images: [],
  });

  if (error) {
    return {
      ...idleFormState,
      status: "error",
      message:
        error.code === UNIQUE_VIOLATION
          ? `${parsed.data.name} is already in your library for ${parsed.data.city}.`
          : error.message,
    };
  }

  revalidatePath("/library/activities");
  return {
    ...idleFormState,
    status: "success",
    message: `${parsed.data.name} added to your library.`,
  };
}

/**
 * Deletes are RLS-scoped, so a stray id from another tenant matches no row
 * rather than deleting one. Generation reads this table, so a typo'd entry
 * needs a way out — otherwise it grounds an itinerary forever.
 */
export async function deleteHotel(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const supabase = await createClient();
  await supabase.from("hotels").delete().eq("id", id);
  revalidatePath("/library/hotels");
}

export async function deleteActivity(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const supabase = await createClient();
  await supabase.from("activities").delete().eq("id", id);
  revalidatePath("/library/activities");
}

function toErrorState(error: {
  issues: { path: PropertyKey[]; message: string }[];
}): LibraryFormState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    fieldErrors[key] ??= issue.message;
  }
  return {
    status: "error",
    message: "Check the highlighted fields.",
    fieldErrors,
  };
}
