import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { GenerationError, generateJson, type Usage } from "@/lib/ai/gemini";
import { createGrounding, norm } from "@/lib/ai/ground";
import { loadLibrarySlice, type LibrarySlice } from "@/lib/ai/library";
import {
  REVISION_INSTRUCTION,
  buildRevisionPayload,
  revisionResponseSchema,
} from "@/lib/ai/prompt";
import type { Database } from "@/lib/database.types";
import type { Revision } from "@/lib/revision";
import {
  itineraryBlocksSchema,
  type Block,
  type ItineraryBlocks,
  type ItineraryDay,
} from "@/lib/schemas";
import type { TripBrief } from "@/lib/trip-brief/schema";

const replySchema = itineraryBlocksSchema
  .pick({ inclusions: true, agentNotes: true })
  .extend({
    days: itineraryBlocksSchema.shape.days.unwrap().array(),
    inclusions: itineraryBlocksSchema.shape.inclusions.nullable(),
  });
type Reply = ReturnType<typeof replySchema.parse>;

/** Current trip + one instruction → the days that should change. */
export async function reviseItinerary(
  supabase: SupabaseClient<Database>,
  trip: ItineraryBlocks,
  brief: TripBrief,
  instruction: string,
): Promise<{ revision: Revision; usage: Usage }> {
  const slice = await loadLibrarySlice(supabase, brief);
  const { json, usage } = await generateJson({
    system: REVISION_INSTRUCTION,
    payload: buildRevisionPayload(instruction, trip, brief, slice),
    schema: revisionResponseSchema,
  });

  const reply = replySchema.safeParse(json);
  if (!reply.success) {
    throw new GenerationError(
      "The AI's reply wasn't a valid itinerary. Try again.",
      502,
    );
  }
  return {
    revision: groundRevision(reply.data, trip, brief, slice, instruction),
    usage,
  };
}

/**
 * Same rules as a first draft, with one difference: what the agent has already
 * checked, and what they just asked for by name, is theirs and stays allowed.
 */
export function groundRevision(
  reply: Reply,
  trip: ItineraryBlocks,
  brief: TripBrief,
  slice: LibrarySlice,
  instruction: string,
): Revision {
  const notes = new Set(reply.agentNotes.map((n) => n.trim()).filter(Boolean));
  // A day still waiting for the agent's check vouches for nothing.
  const checked = trip.days.filter((d) => !d.needsAgentInput);
  const rules = createGrounding(brief, slice, notes, {
    instruction,
    hotels: checked.flatMap((d) => d.hotel ?? []),
    inclusions: trip.inclusions,
    texts: checked.flatMap((d) => [
      d.hotel ?? "",
      ...d.blocks.flatMap((b) => [b.title, b.body]),
    ]),
  });

  const existing = new Map<string, Block>();
  for (const d of trip.days) {
    for (const b of d.blocks) existing.set(norm(b.title), b);
  }
  const approved = new Set(checked.flatMap((d) => d.blocks.map((b) => norm(b.title))));

  const days: ItineraryDay[] = [];
  for (const current of trip.days) {
    const drafted = reply.days.find((d) => d.dayNumber === current.dayNumber);
    if (!drafted) continue;

    const day = rules.groundDay(
      {
        dayNumber: current.dayNumber,
        place: current.place,
        legHotel: current.hotel,
        isDeparture: current.dayNumber > trip.nightsTotal,
        hotelOptional: !current.hotel && !current.needsAgentInput,
      },
      {
        ...drafted,
        // Pointing at an item the agent already approved claims nothing new.
        blocks: drafted.blocks.map((b) =>
          b.ref && approved.has(norm(b.ref)) ? { ...b, ref: null } : b,
        ),
      },
    );
    // A rejected hotel leaves the booked one in place (a departure day has none).
    if (current.dayNumber <= trip.nightsTotal) day.hotel ??= current.hotel;
    // Rewording a flagged day isn't the same as checking it.
    if (current.needsAgentInput) day.needsAgentInput = true;
    // Items that were already there keep the photos the agent left on them.
    day.blocks = day.blocks.map((b) => {
      const before = existing.get(norm(b.title));
      return before ? { ...b, images: before.images, ref: before.ref } : b;
    });
    if (!sameDay(current, day)) days.push(day);
  }

  const known = new Set(trip.days.map((d) => d.dayNumber));
  if (reply.days.some((d) => !known.has(d.dayNumber))) {
    notes.add("Days can't be added here. A longer trip needs a new trip brief.");
  }

  const inclusions = reply.inclusions && rules.groundInclusions(reply.inclusions);
  return {
    days,
    inclusions:
      inclusions && inclusions.join("\n") !== trip.inclusions.join("\n")
        ? inclusions
        : null,
    notes: [...notes],
  };
}

function sameDay(a: ItineraryDay, b: ItineraryDay): boolean {
  const text = (d: ItineraryDay) =>
    JSON.stringify([
      d.hotel,
      d.blocks.map((x) => [x.time.trim(), x.title.trim(), x.body.trim()]),
    ]);
  return text(a) === text(b);
}
