import { z } from "zod";

/**
 * TripBrief — the agent form's output and the AI's input.
 *
 * The shape mirrors CLAUDE.md exactly, plus a `_meta` block that carries
 * product-research instrumentation (how long the brief took, and everything
 * the agent could not say in a field). `_meta` is never sent to the model.
 */

// ---------------------------------------------------------------------------
// Chip option lists — data, not JSX. The form renders whatever is here.
// ---------------------------------------------------------------------------

export const TRIP_TYPE_OPTIONS = [
  "Honeymoon",
  "Family",
  "Group",
  "Corporate / MICE",
  "Pilgrimage",
  "Solo",
  "Bachelor / Bachelorette",
] as const;

export const HOTEL_CATEGORY_OPTIONS = [
  "3★",
  "4★",
  "5★",
  "Villa / Boutique",
  "Homestay",
  "Mixed",
] as const;

export const PACE_OPTIONS = ["Relaxed", "Balanced", "Packed"] as const;

export const MUST_INCLUDE_OPTIONS = [
  "Airport transfers",
  "Breakfast",
  "All meals",
  "Private car",
  "Guide",
  "Candlelight dinner",
  "Water sports",
  "Visa assistance",
  "Insurance",
] as const;

export const BUDGET_BAND_OPTIONS = [
  "Under ₹50k pp",
  "₹50k–1L pp",
  "₹1L–2L pp",
  "₹2L+ pp",
  "Not shared",
] as const;

export type TripPace = (typeof PACE_OPTIONS)[number];

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

export const legSchema = z.object({
  place: z.string().min(1, "Add a city or area"),
  nights: z.number().int().min(1).max(30),
  hotel: z.string().nullable(),
  /** True only when the hotel resolved to a row in this tenant's library. */
  hotelFromLibrary: z.boolean(),
});

export const paxSchema = z
  .object({
    adults: z.number().int().min(1).max(60),
    children: z.number().int().min(0).max(30),
    childAges: z.array(z.number().int().min(0).max(17)),
  })
  /**
   * Dry-run gap this exists to close: template prefill set `children: 2` and
   * captured no ages, so the brief reached generation with `childAges: []` and
   * the model confidently recommended age-gated activities. Ages are required
   * whenever children > 0, no matter how the field was populated — enforced
   * here rather than only in the form, so template prefill cannot route around
   * it and neither can a direct POST to /api/generate.
   */
  .refine((p) => p.children === 0 || p.childAges.length === p.children, {
    message: "Enter an age for every child",
    path: ["childAges"],
  });

export const unmappedNoteSchema = z.object({
  /** Seconds since first interaction — where in the flow the gap was felt. */
  at: z.number().int().min(0),
  note: z.string().min(1),
  loggedAt: z.iso.datetime(),
});

export const tripBriefMetaSchema = z.object({
  secondsToComplete: z.number().int().min(0),
  unmappedNotes: z.array(unmappedNoteSchema),
  /** Set when the brief was started from a saved template. */
  fromTemplateId: z.string().uuid().nullable().optional(),
});

export const tripBriefSchema = z.object({
  client: z.string().nullable(),
  legs: z.array(legSchema).min(1, "Add at least one destination"),
  dates: z.object({
    from: z.iso.date().nullable(),
    to: z.iso.date().nullable(),
  }),
  pax: paxSchema,
  tripType: z.string().nullable(),
  hotelCategory: z.string().nullable(),
  pace: z.enum(PACE_OPTIONS).nullable(),
  mustInclude: z.array(z.string()),
  mustAvoid: z.string().nullable(),
  budgetBand: z.string().nullable(),
  _meta: tripBriefMetaSchema,
});

export type Leg = z.infer<typeof legSchema>;
export type Pax = z.infer<typeof paxSchema>;
export type UnmappedNote = z.infer<typeof unmappedNoteSchema>;
export type TripBriefMeta = z.infer<typeof tripBriefMetaSchema>;
export type TripBrief = z.infer<typeof tripBriefSchema>;

export const emptyTripBrief: TripBrief = {
  client: null,
  legs: [],
  dates: { from: null, to: null },
  pax: { adults: 2, children: 0, childAges: [] },
  tripType: null,
  hotelCategory: null,
  pace: null,
  mustInclude: [],
  mustAvoid: null,
  budgetBand: null,
  _meta: { secondsToComplete: 0, unmappedNotes: [], fromTemplateId: null },
};

// ---------------------------------------------------------------------------
// Completion count — the "n / 10" readout in the submit bar. Ten fields is the
// validated ceiling for a sub-90s brief; if this list grows, re-run the timing.
// ---------------------------------------------------------------------------

export const BRIEF_FIELD_COUNT = 10;

export function countCompletedFields(brief: TripBrief): number {
  const checks: boolean[] = [
    Boolean(brief.client?.trim()),
    brief.legs.some((l) => l.place.trim().length > 0),
    Boolean(brief.dates.from && brief.dates.to),
    brief.pax.adults > 0,
    Boolean(brief.tripType),
    Boolean(brief.hotelCategory),
    Boolean(brief.pace),
    brief.mustInclude.length > 0,
    Boolean(brief.mustAvoid?.trim()),
    Boolean(brief.budgetBand),
  ];
  return checks.filter(Boolean).length;
}

/** Target from the dry run; the header clock turns over past this. */
export const TARGET_SECONDS = 90;
