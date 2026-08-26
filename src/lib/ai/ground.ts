import "server-only";

import type { LibrarySlice } from "@/lib/ai/library";
import type { ItineraryBlocks, ItineraryDay } from "@/lib/schemas";
import type { TripBrief } from "@/lib/trip-brief/schema";

/**
 * Server-side grounding enforcement.
 *
 * CLAUDE.md is explicit that the grounding and needsAgentInput rules are
 * "enforced server-side, not just prompted for". The prompt asks; this decides.
 * Everything here is deterministic — no second model call — and it always fails
 * toward a flag rather than toward a confident claim.
 */
export function enforceGrounding(
  draft: ItineraryBlocks,
  brief: TripBrief,
  slice: LibrarySlice,
): ItineraryBlocks {
  const notes = new Set(draft.agentNotes.map((n) => n.trim()).filter(Boolean));

  const allowedHotels = new Map<string, string>();
  for (const h of slice.hotels) allowedHotels.set(norm(h.name), h.name);
  for (const leg of brief.legs) {
    // A hotel typed by the agent is grounded too — they know their own trip.
    if (leg.hotel?.trim()) allowedHotels.set(norm(leg.hotel), leg.hotel.trim());
  }

  const allowedPlaces = new Map<string, string>();
  for (const leg of brief.legs) allowedPlaces.set(norm(leg.place), leg.place);

  const youngest = brief.pax.childAges.length
    ? Math.min(...brief.pax.childAges)
    : null;
  const hasChildren = brief.pax.children > 0;

  /*
    Activities the age gate rules out. A client asking for one does not
    override an operator's minimum, so these can never appear in inclusions
    either — otherwise the notes say "not scheduled" while the inclusions list
    still promises it.
  */
  const blockedActivities = new Map<string, { name: string; minAge: number }>();
  if (hasChildren) {
    for (const activity of slice.activities) {
      if (activity.minAge == null) continue;
      if (youngest == null || youngest < activity.minAge) {
        blockedActivities.set(norm(activity.name), {
          name: activity.name,
          minAge: activity.minAge,
        });
      }
    }
  }

  /*
    Image resolution is deterministic and server-side. The model is never shown
    image URLs and never asked for them, so there is nothing to sanitise — a
    block inherits the images of whichever library entry it names. That is what
    keeps the "agency-uploaded only, no scraped images" rule enforceable rather
    than merely requested.
  */
  const imageSources: { needle: string; images: string[] }[] = [
    ...slice.activities.map((a) => ({
      needle: a.name.toLowerCase(),
      images: a.images,
    })),
    ...slice.hotels.map((h) => ({
      needle: h.name.toLowerCase(),
      images: h.images,
    })),
  ].filter((sourceEntry) => sourceEntry.images.length > 0);

  const resolveImages = (block: { title: string; body: string }): string[] => {
    const text = `${block.title} ${block.body}`.toLowerCase();
    const found: string[] = [];
    for (const source of imageSources) {
      if (!text.includes(source.needle)) continue;
      for (const image of source.images) {
        if (!found.includes(image)) found.push(image);
      }
    }
    return found.slice(0, 3);
  };

  // Rebuild the spine from the brief; the model does not get to decide length.
  const spine: { dayNumber: number; place: string; legHotel: string | null }[] = [];
  let n = 1;
  for (const leg of brief.legs) {
    for (let i = 0; i < leg.nights; i++) {
      spine.push({ dayNumber: n++, place: leg.place, legHotel: leg.hotel });
    }
  }

  if (draft.days.length !== spine.length) {
    notes.add(
      `Draft returned ${draft.days.length} days for a ${spine.length}-night trip. Days were realigned to the brief; check the pacing.`,
    );
  }

  const days: ItineraryDay[] = spine.map((slot, i) => {
    const drafted = draft.days[i];
    let needsAgentInput = drafted?.needsAgentInput === true;

    if (!drafted) {
      notes.add(
        `Day ${slot.dayNumber} in ${slot.place} came back empty and needs writing.`,
      );
      return {
        dayNumber: slot.dayNumber,
        place: slot.place,
        hotel: slot.legHotel,
        needsAgentInput: true,
        blocks: [],
      };
    }

    // Place is never the model's to choose.
    if (norm(drafted.place) !== norm(slot.place)) {
      notes.add(
        `Day ${slot.dayNumber} was drafted for "${drafted.place}" but the brief says ${slot.place}. Corrected.`,
      );
      needsAgentInput = true;
    }

    // Hotel must resolve to the library or the brief. Anything else is invented.
    let hotel: string | null = null;
    const draftedHotel = drafted.hotel?.trim();
    if (draftedHotel) {
      const match = allowedHotels.get(norm(draftedHotel));
      if (match) {
        hotel = match;
      } else {
        notes.add(
          `"${draftedHotel}" (day ${slot.dayNumber}) is not in your library or the brief — removed. Add it to the library or set the hotel on the brief.`,
        );
        needsAgentInput = true;
      }
    } else if (slot.legHotel?.trim()) {
      hotel = slot.legHotel.trim();
    } else {
      needsAgentInput = true;
      notes.add(`No hotel set for ${slot.place} (day ${slot.dayNumber}).`);
    }

    // Age gates, checked against the library rather than the model's judgement.
    const dayText = drafted.blocks
      .map((b) => `${b.title} ${b.body}`)
      .join(" ")
      .toLowerCase();

    for (const activity of slice.activities) {
      if (activity.minAge == null) continue;
      if (!dayText.includes(activity.name.toLowerCase())) continue;

      if (!hasChildren) continue;
      if (youngest == null) {
        notes.add(
          `${activity.name} is age-restricted (${activity.minAge}+) and no child ages were captured. Confirm before sending.`,
        );
        needsAgentInput = true;
      } else if (youngest < activity.minAge) {
        notes.add(
          `${activity.name} is ${activity.minAge}+ but the youngest traveller is ${youngest}. Scheduled on day ${slot.dayNumber} — replace it.`,
        );
        needsAgentInput = true;
      }
    }

    return {
      dayNumber: slot.dayNumber,
      place: slot.place,
      hotel,
      ...(needsAgentInput ? { needsAgentInput: true } : {}),
      blocks: drafted.blocks.map((b) => {
        const block = {
          time: b.time.trim(),
          title: b.title.trim(),
          body: b.body.trim(),
        };
        const images = resolveImages(block);
        return images.length > 0 ? { ...block, images } : block;
      }),
    };
  });

  // Inclusions may only come from the brief or a library hotel.
  const allowedInclusions = new Map<string, string>();
  for (const inc of brief.mustInclude) allowedInclusions.set(norm(inc), inc);
  for (const h of slice.hotels) {
    for (const inc of h.inclusions) allowedInclusions.set(norm(inc), inc);
  }

  const inclusions: string[] = [];
  const addInclusion = (value: string) => {
    const blocked = blockedActivities.get(norm(value));
    if (blocked) {
      notes.add(
        `${blocked.name} is ${blocked.minAge}+ and the youngest traveller is ${youngest ?? "unknown"}, so it is not in the inclusions. Tell the client before they expect it.`,
      );
      return;
    }
    if (!inclusions.includes(value)) inclusions.push(value);
  };

  for (const inc of draft.inclusions) {
    const match = allowedInclusions.get(norm(inc));
    if (match) {
      addInclusion(match);
    } else {
      notes.add(
        `Dropped "${inc}" from inclusions — it isn't in the brief or any library hotel.`,
      );
    }
  }
  // Anything the client asked for stays — unless the age gate rules it out.
  for (const inc of brief.mustInclude) {
    if (!inclusions.includes(inc)) addInclusion(inc);
  }

  if (hasChildren && brief.pax.childAges.length !== brief.pax.children) {
    notes.add(
      "Child ages are incomplete. No age-sensitive activity should go out until they're filled in.",
    );
  }

  const nightsTotal = brief.legs.reduce((sum, leg) => sum + leg.nights, 0);

  return {
    // Header facts come from the brief, not the model.
    tripTitle: draft.tripTitle.trim() || defaultTitle(brief),
    client: brief.client ?? "",
    pax: describePax(brief),
    nightsTotal,
    hotelCategory: brief.hotelCategory ?? "",
    pace: brief.pace ?? "",
    days,
    inclusions,
    agentNotes: [...notes],
  };
}

function norm(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function defaultTitle(brief: TripBrief): string {
  const places = brief.legs.map((l) => l.place).filter(Boolean);
  const nights = brief.legs.reduce((s, l) => s + l.nights, 0);
  return places.length
    ? `${places.join(" & ")} — ${nights} nights`
    : `${nights}-night trip`;
}

function describePax(brief: TripBrief): string {
  const { adults, children, childAges } = brief.pax;
  const parts = [`${adults} adult${adults === 1 ? "" : "s"}`];
  if (children > 0) {
    const ages = childAges.length ? ` (${childAges.join(", ")})` : "";
    parts.push(`${children} child${children === 1 ? "" : "ren"}${ages}`);
  }
  return parts.join(", ");
}
