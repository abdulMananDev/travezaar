import "server-only";

import { Type, type Schema } from "@google/genai";

import type { DaySlot, LibrarySlice } from "@/lib/ai/library";
import type { TripBrief } from "@/lib/trip-brief/schema";

/**
 * Response schema for ItineraryBlocks. Structured output constrains the shape;
 * it does not constrain the *content*, which is why lib/ai/ground.ts re-checks
 * every hotel, place and age gate after the model returns.
 */
export const itineraryResponseSchema: Schema = {
  type: Type.OBJECT,
  required: [
    "tripTitle",
    "client",
    "pax",
    "nightsTotal",
    "hotelCategory",
    "pace",
    "days",
    "inclusions",
    "agentNotes",
  ],
  properties: {
    tripTitle: { type: Type.STRING },
    client: { type: Type.STRING },
    pax: { type: Type.STRING },
    nightsTotal: { type: Type.INTEGER },
    hotelCategory: { type: Type.STRING },
    pace: { type: Type.STRING },
    days: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["dayNumber", "place", "hotel", "blocks"],
        properties: {
          dayNumber: { type: Type.INTEGER },
          place: { type: Type.STRING },
          hotel: { type: Type.STRING, nullable: true },
          needsAgentInput: { type: Type.BOOLEAN },
          blocks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              required: ["time", "title", "body", "ref"],
              properties: {
                time: { type: Type.STRING },
                title: { type: Type.STRING },
                body: { type: Type.STRING },
                ref: { type: Type.STRING, nullable: true },
              },
            },
          },
        },
      },
    },
    inclusions: { type: Type.ARRAY, items: { type: Type.STRING } },
    agentNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
};

export const SYSTEM_INSTRUCTION = `You draft trip itineraries for a travel agency's own agents. Your output is never sent to a client directly — an agent reviews and edits it first.

GROUNDING — this is the rule that matters most:
- You may only name hotels and activities that appear in the LIBRARY or the BRIEF provided in the user message.
- Never invent a hotel name, an activity name, a price, a distance, a duration claim, or an inclusion.
- If you do not have grounded material for a day, still produce the day, but keep the blocks generic (e.g. "Morning at leisure"), set needsAgentInput to true on that day, and add a specific note to agentNotes saying what is missing.
- Never state a fact you were not given. "A 40-minute drive" is an invention unless the library says so.

AGE GATES:
- The brief lists child ages. An activity with a minAge above the youngest child must not be scheduled. If the client asked for it anyway, do not schedule it: set needsAgentInput on that day and add an agentNotes line naming the activity, its minAge, and the youngest child's age.
- If children are present and any age is missing, schedule no age-sensitive activity at all and say so in agentNotes.

STRUCTURE:
- Produce exactly one day per DAY_SPINE entry, in order. Day 1 is arrival.
- The entry with isDeparture true is the journey home: hotel is null, and it gets one short departure block with no activities, whatever the pace.
- Each day's "place" must be the leg's place, copied exactly.
- Each day's "hotel" must be copied exactly from the brief's leg hotel or a LIBRARY hotel in that city, or be null.
- Each block's "ref" is the exact name of the one LIBRARY hotel, LIBRARY activity or BRIEF item it is about, or null for generic blocks (arrival, transfers, leisure). Do not name anything in title or body that is not in the LIBRARY or BRIEF.
- Write titles in sentence case; capitalise only real names.
- 1 activity block per day for a Relaxed pace, 2 for Balanced, 3+ for Packed, plus arrival/departure logistics where they belong.
- "time" is a rough label ("Morning", "13:00", "Evening"), not a promise.

INCLUSIONS:
- Only list inclusions that came from the brief's mustInclude or from a LIBRARY hotel's inclusions.

IMAGES:
- Never output image URLs. Images are attached afterwards from the agency's own library. Naming a library activity or hotel exactly is what lets an image be matched to your block.

agentNotes is for the agent, never the client. Put every gap, assumption and conflict there. An itinerary with honest notes is worth more than a confident one. Write plainly, in sentence case, no marketing voice.`;

export function buildUserPayload(
  brief: TripBrief,
  slice: LibrarySlice,
  daySpine: DaySlot[],
): string {
  // _meta is instrumentation (timings, gap log) — it never reaches the model.
  const briefForModel = { ...brief };
  delete (briefForModel as Partial<TripBrief>)._meta;

  return JSON.stringify(
    {
      BRIEF: briefForModel,
      DAY_SPINE: daySpine.map(({ dayNumber, place, isDeparture }) => ({
        dayNumber,
        place,
        isDeparture,
      })),
      // Image URLs are stripped from the slice: the model has no use for them
      // and must never echo one back.
      LIBRARY: {
        hotels: slice.hotels.map((h) => omitImages(h)),
        activities: slice.activities.map((a) => omitImages(a)),
      },
      YOUNGEST_CHILD_AGE: brief.pax.childAges.length
        ? Math.min(...brief.pax.childAges)
        : null,
    },
    null,
    1,
  );
}

/** The model has no use for image URLs and must never echo one back. */
function omitImages<T extends { images: string[] }>(entry: T): Omit<T, "images"> {
  const copy: Partial<T> = { ...entry };
  delete copy.images;
  return copy as Omit<T, "images">;
}
