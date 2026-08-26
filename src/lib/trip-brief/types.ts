import type { TripBrief } from "@/lib/trip-brief/schema";

/** A hotel row trimmed to what the autocomplete needs. */
export type HotelSuggestion = {
  id: string;
  name: string;
  city: string;
  /** Mono sub-line in the dropdown: "5★ · pool villas · agency rate". */
  meta: string;
};

/** A past brief offered as a starting point on the quick-start strip. */
export type BriefTemplate = {
  id: string;
  label: string;
  /** "6N · 4★ · relaxed" */
  meta: string;
  brief: TripBrief;
};

/** An activity row trimmed to what the must-include autocomplete needs. */
export type ActivitySuggestion = {
  id: string;
  name: string;
  city: string;
  /** Null = no age restriction recorded. Drives the age-gate warning. */
  minAge: number | null;
  /** Mono sub-line: "Gulmarg · min age 13". */
  meta: string;
};
