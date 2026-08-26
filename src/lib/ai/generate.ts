import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { DRAFT_MODEL, MAX_OUTPUT_TOKENS, gemini } from "@/lib/ai/gemini";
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
  usage: { model: string; inputTokens: number; outputTokens: number };
};

export class GenerationError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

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

  let response;
  try {
    response = await gemini().models.generateContent({
      model: DRAFT_MODEL,
      contents: buildUserPayload(brief, slice, daySpine),
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseSchema: itineraryResponseSchema,
        temperature: 0.4,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
      },
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    // Quota and key problems are the agent's to see, not a generic 500.
    const status = /quota|RESOURCE_EXHAUSTED|429/i.test(message) ? 429 : 502;
    throw new GenerationError(
      status === 429
        ? "Gemini quota exhausted. Try again shortly."
        : `Gemini call failed: ${message.slice(0, 200)}`,
      status,
    );
  }

  const text = response.text?.trim();
  if (!text) {
    throw new GenerationError("Gemini returned an empty draft.", 502);
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(text);
  } catch {
    throw new GenerationError("Gemini returned malformed JSON.", 502);
  }

  const parsed = itineraryBlocksSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new GenerationError(
      `Draft did not match the itinerary schema: ${parsed.error.issues[0]?.message ?? "unknown"}`,
      502,
    );
  }

  const usage = response.usageMetadata ?? {};

  return {
    blocks: enforceGrounding(parsed.data, brief, slice),
    slice,
    usage: {
      model: DRAFT_MODEL,
      inputTokens: usage.promptTokenCount ?? 0,
      outputTokens: usage.candidatesTokenCount ?? 0,
    },
  };
}
