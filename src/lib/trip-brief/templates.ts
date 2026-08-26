import type { TripBriefRow } from "@/lib/database.types";
import { emptyTripBrief, tripBriefSchema, type TripBrief } from "@/lib/trip-brief/schema";
import type { BriefTemplate } from "@/lib/trip-brief/types";

/**
 * Past briefs double as templates. Rows written before a schema change (or by
 * an earlier version of the form) may not parse cleanly, so merge onto the
 * empty brief and drop anything that still fails — a template that half-loads
 * is worse than one that isn't offered.
 */
export function briefRowToTemplate(row: TripBriefRow): BriefTemplate | null {
  const candidate: TripBrief = {
    ...emptyTripBrief,
    ...(row.brief ?? {}),
    dates: { from: null, to: null }, // dates never carry over from a past trip
    _meta: { secondsToComplete: 0, unmappedNotes: [], fromTemplateId: row.id },
  };

  const parsed = tripBriefSchema.safeParse(candidate);
  if (!parsed.success) return null;

  return {
    id: row.id,
    label: templateLabel(row, parsed.data),
    meta: templateMeta(parsed.data),
    brief: parsed.data,
  };
}

function templateLabel(row: TripBriefRow, brief: TripBrief): string {
  if (row.template_label?.trim()) return row.template_label.trim();
  const places = brief.legs.map((l) => l.place).filter(Boolean);
  const where = places.length
    ? places.length > 2
      ? `${places[0]} +${places.length - 1}`
      : places.join(" · ")
    : (row.client_name ?? "Untitled trip");
  return brief.tripType ? `${where} ${brief.tripType.toLowerCase()}` : where;
}

function templateMeta(brief: TripBrief): string {
  const nights = brief.legs.reduce((sum, l) => sum + l.nights, 0);
  return [
    nights > 0 ? `${nights}N` : null,
    brief.hotelCategory,
    brief.pace?.toLowerCase(),
  ]
    .filter(Boolean)
    .join(" · ");
}
