import "server-only";

import { Type, type Schema } from "@google/genai";

import type { DaySlot, LibrarySlice } from "@/lib/ai/library";
import type { ItineraryBlocks } from "@/lib/schemas";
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

const GROUNDING_RULES = `GROUNDING — this is the rule that matters most:
- You may only name hotels and activities that appear in the LIBRARY or the BRIEF provided in the user message.
- Never invent a hotel name, an activity name, a price, a distance, a duration claim, or an inclusion.
- If you do not have grounded material for a day, still produce the day, but keep the blocks generic (e.g. "Morning at leisure"), set needsAgentInput to true on that day, and add a specific note to agentNotes saying what is missing.
- Never state a fact you were not given. "A 40-minute drive" is an invention unless the library says so.

AGE GATES:
- The brief lists child ages. An activity with a minAge above the youngest child must not be scheduled. If the client asked for it anyway, do not schedule it: set needsAgentInput on that day and add an agentNotes line naming the activity, its minAge, and the youngest child's age.
- If children are present and any age is missing, schedule no age-sensitive activity at all and say so in agentNotes.`;

export const SYSTEM_INSTRUCTION = `You draft trip itineraries for a travel agency's own agents. Your output is never sent to a client directly — an agent reviews and edits it first.

${GROUNDING_RULES}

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

// ---------------------------------------------------------------------------
// Revisions: the current trip plus one instruction in, only the changed days out.
// ---------------------------------------------------------------------------

export const revisionResponseSchema: Schema = {
  type: Type.OBJECT,
  required: ["days", "inclusions", "agentNotes"],
  properties: {
    days: itineraryResponseSchema.properties!.days,
    inclusions: { type: Type.ARRAY, nullable: true, items: { type: Type.STRING } },
    agentNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
};

export const REVISION_INSTRUCTION = `You revise an existing trip itinerary for a travel agent. INSTRUCTION is what the agent wants changed in TRIP. The agent sees your changes next to the original and accepts or rejects them.

SCOPE — do only what was asked:
- Return only the days that change, each one complete. Leave every other day out.
- Inside a changed day, copy the blocks you are not changing word for word.
- "Lighter" means fewer or shorter blocks. "Fuller" means more, from the LIBRARY.
- You cannot add or remove days, or change a day's dayNumber or place. If asked to, change nothing for that part and say in agentNotes that it needs a new trip brief.
- "inclusions" is the full new list if the instruction changes it, otherwise null.
- If the instruction is unclear or impossible, return no days and say why in agentNotes.

${GROUNDING_RULES}
- Hotels, activities and other names already in TRIP, or named by the agent in INSTRUCTION, may be used.
- BRIEF.mustAvoid still applies.

FORMAT:
- "hotel" is the exact name, copied from TRIP, LIBRARY or INSTRUCTION, or null.
- "ref" is the exact name of the one LIBRARY, BRIEF or INSTRUCTION item a block is about, or null.
- "time" is a rough label such as "Morning". Titles are in sentence case.
- agentNotes is for the agent, never the client: one short line per gap or conflict, and an empty list if there are none.`;

export function buildRevisionPayload(
  instruction: string,
  trip: ItineraryBlocks,
  brief: TripBrief,
  slice: LibrarySlice,
): string {
  return JSON.stringify(
    {
      INSTRUCTION: instruction,
      TRIP: {
        days: trip.days.map((d) => ({
          dayNumber: d.dayNumber,
          place: d.place,
          hotel: d.hotel,
          isDeparture: d.dayNumber > trip.nightsTotal,
          blocks: d.blocks.map(({ time, title, body }) => ({ time, title, body })),
        })),
        inclusions: trip.inclusions,
      },
      BRIEF: {
        pax: brief.pax,
        tripType: brief.tripType,
        hotelCategory: brief.hotelCategory,
        pace: brief.pace,
        mustInclude: brief.mustInclude,
        mustAvoid: brief.mustAvoid,
      },
      LIBRARY: {
        hotels: slice.hotels.map((h) => omitImages(h)),
        activities: slice.activities.map((a) => omitImages(a)),
      },
    },
    null,
    1,
  );
}
