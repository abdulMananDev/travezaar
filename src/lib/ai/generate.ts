import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { GenerationError, generateJson, type Usage } from "@/lib/ai/gemini";
import { enforceGrounding } from "@/lib/ai/ground";
import { expandDays, loadLibrarySlice, type LibrarySlice } from "@/lib/ai/library";
import {
  SYSTEM_INSTRUCTION,
  buildUserPayload,
  itineraryResponseSchema,
} from "@/lib/ai/prompt";
import type { Database } from "@/lib/database.types";
import { itineraryBlocksSchema, type ItineraryBlocks } from "@/lib/schemas";
import type { TripBrief } from "@/lib/trip-brief/schema";

export type GenerationResult = {
  blocks: ItineraryBlocks;
  slice: LibrarySlice;
  usage: Usage;
};

/**
 * Brief + library slice → ItineraryBlocks.
 *
 * Three gates, in order: structured output constrains the shape, zod rejects
 * anything still malformed, and enforceGrounding decides what the model was
 * actually allowed to say. Only the third one is trusted.
 */
export async function generateItinerary(
  supabase: SupabaseClient<Database>,
  brief: TripBrief,
): Promise<GenerationResult> {
  const slice = await loadLibrarySlice(supabase, brief);
  const daySpine = expandDays(brief);

  if (daySpine.length === 0) {
    throw new GenerationError("The brief has no nights to plan.", 422);
  }

  const { json, usage } = await generateJson({
    system: SYSTEM_INSTRUCTION,
    payload: buildUserPayload(brief, slice, daySpine),
    schema: itineraryResponseSchema,
  });

  const parsed = itineraryBlocksSchema.safeParse(json);
  if (!parsed.success) {
    throw new GenerationError(
      `Draft did not match the itinerary schema: ${parsed.error.issues[0]?.message ?? "unknown"}`,
      502,
    );
  }

  return {
    blocks: enforceGrounding(parsed.data, brief, slice),
    slice,
    usage,
  };
}
