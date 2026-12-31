import { z } from "zod";

/**
 * The two contracts the whole product hangs off:
 *   TripBrief       - agent form output, AI input   (lib/trip-brief/schema.ts)
 *   ItineraryBlocks - AI output, deterministic renderer input  (below)
 *
 * The AI never writes prose straight into a document; it only ever emits
 * ItineraryBlocks, and this file is where that gets enforced server-side
 * rather than merely prompted for.
 */

// TripBrief lives with the form that produces it; re-exported here so the two
// contracts can still be imported from one place.
export {
  emptyTripBrief,
  legSchema,
  paxSchema,
  tripBriefSchema,
  type Leg,
  type Pax,
  type TripBrief,
  type TripPace,
} from "@/lib/trip-brief/schema";

// ---------------------------------------------------------------------------
// ItineraryBlocks
// ---------------------------------------------------------------------------

export const blockSchema = z.object({
  time: z.string(),
  title: z.string().min(1),
  body: z.string(),
  /**
   * Resolved server-side, never by the model. A block that references a
   * library hotel or activity inherits its images; agents may later attach
   * ad-hoc ones from the tenant's own storage bucket. Agency-uploaded only —
   * no scraped or third-party URLs, which is a legal constraint, not a
   * preference. See lib/ai/ground.ts.
   */
  images: z.array(z.string()).optional(),
  /**
   * The library or brief entry this block is about. Claimed by the model,
   * verified in lib/ai/ground.ts; null means generic or unverified.
   */
  ref: z.string().nullable().optional(),
});

export const itineraryDaySchema = z.object({
  dayNumber: z.number().int().min(1),
  place: z.string().min(1),
  hotel: z.string().nullable(),
  /** Set by the model when it lacked grounded input for this day. */
  needsAgentInput: z.boolean().optional(),
  blocks: z.array(blockSchema),
});

export const itineraryBlocksSchema = z.object({
  tripTitle: z.string().min(1),
  client: z.string(),
  pax: z.string(),
  nightsTotal: z.number().int().min(0),
  hotelCategory: z.string(),
  pace: z.string(),
  days: z.array(itineraryDaySchema).min(1),
  inclusions: z.array(z.string()),
  /** Never shown to the client - the guardrail surface. */
  agentNotes: z.array(z.string()),
});

export type Block = z.infer<typeof blockSchema>;
export type ItineraryDay = z.infer<typeof itineraryDaySchema>;
export type ItineraryBlocks = z.infer<typeof itineraryBlocksSchema>;

/**
 * What a client may see. Themes take this type, so agent-only fields can't be
 * rendered by accident; get_published_itinerary() enforces it in the database.
 * `client` is omitted because the form accepts an internal lead ref there.
 */
export const publicItineraryBlocksSchema = itineraryBlocksSchema.omit({
  agentNotes: true,
  client: true,
});
export type PublicItineraryBlocks = z.infer<typeof publicItineraryBlocksSchema>;

/** Days the agent still has to check before anything goes to a client. */
export function uncheckedDays(blocks: ItineraryBlocks): number[] {
  return blocks.days.filter((d) => d.needsAgentInput).map((d) => d.dayNumber);
}

// Content library input contracts live with the forms that produce them:
// see @/lib/library/schema — hotelInputSchema / activityInputSchema.
