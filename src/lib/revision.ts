import type { ItineraryBlocks, ItineraryDay } from "@/lib/schemas";

export const MAX_INSTRUCTION = 500;

/** A change the AI suggests. Nothing is stored until the agent accepts it. */
export type Revision = {
  /** Only the days that differ, each complete. */
  days: ItineraryDay[];
  /** The full new list, or null when it doesn't change. */
  inclusions: string[] | null;
  notes: string[];
};

export function applyRevision(
  trip: ItineraryBlocks,
  revision: Revision,
): ItineraryBlocks {
  return {
    ...trip,
    days: trip.days.map(
      (day) => revision.days.find((d) => d.dayNumber === day.dayNumber) ?? day,
    ),
    inclusions: revision.inclusions ?? trip.inclusions,
    agentNotes: [...new Set([...trip.agentNotes, ...revision.notes])],
  };
}
