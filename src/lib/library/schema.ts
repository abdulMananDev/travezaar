import { z } from "zod";

/**
 * Content library input contracts — what the manual-entry forms produce.
 *
 * Images are absent by design in this pass: agency-uploaded images are the
 * only legal source, and upload is not built yet. The columns default to '{}'.
 */

const trimmed = (max: number) => z.string().trim().max(max);

/** "" from an untouched optional input means "not provided", not empty string. */
const optionalText = (max: number) =>
  trimmed(max)
    .transform((v) => (v.length === 0 ? null : v))
    .nullable();

export const hotelInputSchema = z.object({
  name: trimmed(160).min(1, "Hotel name is required"),
  city: trimmed(120).min(1, "City is required"),
  category: optionalText(80),
  description: optionalText(2000),
  inclusions: z.array(trimmed(120).min(1)).max(25),
});

export const activityInputSchema = z.object({
  name: trimmed(160).min(1, "Activity name is required"),
  city: trimmed(120).min(1, "City is required"),
  description: optionalText(2000),
  /**
   * Not cosmetic. This is the field generation reads to refuse an age-gated
   * activity — Gulmarg Gondola Phase 2 has a real minimum, and a brief whose
   * child ages fall under it must produce a needsAgentInput flag rather than a
   * confident recommendation. Unbounded above deliberately: plenty of
   * activities are 18+, so this is not the 0–17 range childAges uses.
   */
  minAge: z
    .number()
    .int()
    .min(0, "Minimum age can't be negative")
    .max(99)
    .nullable(),
});

export type HotelInput = z.infer<typeof hotelInputSchema>;
export type ActivityInput = z.infer<typeof activityInputSchema>;

/** Shape returned by the library server actions to `useActionState`. */
export type LibraryFormState = {
  status: "idle" | "success" | "error";
  message: string | null;
  /** Field name → first error, for inline display. */
  fieldErrors: Record<string, string>;
};

export const idleFormState: LibraryFormState = {
  status: "idle",
  message: null,
  fieldErrors: {},
};
