import "server-only";

import { expandDays, type DaySlot, type LibrarySlice } from "@/lib/ai/library";
import { buildVocabulary, findUnknownNames } from "@/lib/ai/names";
import type { ItineraryBlocks, ItineraryDay } from "@/lib/schemas";
import type { TripBrief } from "@/lib/trip-brief/schema";

/** What the agent has already vouched for beyond the brief and library. */
export type Trusted = {
  hotels?: string[];
  inclusions?: string[];
  texts?: string[];
  /** The agent's own words; a hotel or activity they name is theirs to use. */
  instruction?: string;
};

type Slot = DaySlot & {
  /** The agent has already accepted this night having no hotel. */
  hotelOptional?: boolean;
};

/**
 * The grounding rules, shared by first drafts and revisions. Findings are added
 * to `notes`.
 */
export function createGrounding(
  brief: TripBrief,
  slice: LibrarySlice,
  notes: Set<string>,
  trusted: Trusted = {},
) {
  const allowedHotels = new Map<string, string>();
  for (const h of slice.hotels) allowedHotels.set(norm(h.name), h.name);
  for (const leg of brief.legs) {
    // A hotel typed by the agent is grounded too — they know their own trip.
    if (leg.hotel?.trim()) allowedHotels.set(norm(leg.hotel), leg.hotel.trim());
  }
  for (const h of trusted.hotels ?? []) allowedHotels.set(norm(h), h);
  // So is anything the agent just asked for by name.
  const asked = norm(trusted.instruction ?? "");
  const isAsked = (name: string) => norm(name).length > 2 && asked.includes(norm(name));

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

  // Everything a block may claim to be about, and every word a name may use.
  const allowedRefs = new Map(allowedHotels);
  for (const a of slice.activities) allowedRefs.set(norm(a.name), a.name);
  for (const inc of brief.mustInclude) allowedRefs.set(norm(inc), inc);

  const vocabulary = buildVocabulary([
    ...slice.hotels.flatMap((h) => [h.name, h.city, h.description, ...h.inclusions]),
    ...slice.activities.flatMap((a) => [a.name, a.city, a.description]),
    ...brief.legs.flatMap((l) => [l.place, l.hotel]),
    ...brief.mustInclude,
    brief.mustAvoid,
    brief.client,
    brief.tripType,
    ...(trusted.texts ?? []),
    trusted.instruction,
  ]);

  // Inclusions may only come from the brief, a library hotel or the agent.
  const allowedInclusions = new Map<string, string>();
  for (const inc of brief.mustInclude) allowedInclusions.set(norm(inc), inc);
  for (const h of slice.hotels) {
    for (const inc of h.inclusions) allowedInclusions.set(norm(inc), inc);
  }
  for (const inc of trusted.inclusions ?? []) allowedInclusions.set(norm(inc), inc);

  const groundDay = (slot: Slot, drafted: ItineraryDay): ItineraryDay => {
    let needsAgentInput = drafted.needsAgentInput === true;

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
    if (slot.isDeparture) {
      // Nobody sleeps anywhere on the way home, so no hotel and no flag.
    } else if (draftedHotel) {
      const match =
        allowedHotels.get(norm(draftedHotel)) ??
        (isAsked(draftedHotel) ? draftedHotel : undefined);
      if (match) {
        hotel = match;
      } else {
        notes.add(
          `"${draftedHotel}" (day ${slot.dayNumber}) is not in your library or the brief — removed. Add it to the library or set the hotel on the brief.`,
        );
        needsAgentInput = true;
      }
    } else if (slot.legHotel) {
      hotel = slot.legHotel;
    } else if (!slot.hotelOptional) {
      needsAgentInput = true;
      notes.add(`No hotel set for ${slot.place} (day ${slot.dayNumber}).`);
    }

    // Age gates, checked against the library rather than the model's judgement.
    const dayText = drafted.blocks
      .map((b) => `${b.title} ${b.body} ${b.ref ?? ""}`)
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

    const blocks = drafted.blocks.map((b) => {
      const claimed = b.ref?.trim();
      const ref = claimed
        ? (allowedRefs.get(norm(claimed)) ?? (isAsked(claimed) ? claimed : null))
        : null;
      if (claimed && !ref) {
        notes.add(
          `"${claimed}" (day ${slot.dayNumber}) is not in your library or the brief. Replace it, or add it to the library.`,
        );
        needsAgentInput = true;
      }

      const block = {
        time: b.time.trim(),
        title: b.title.trim(),
        body: b.body.trim(),
        ref,
      };

      // The prose is checked too: a ref can be honest while the text isn't.
      for (const text of [block.title, block.body]) {
        for (const name of findUnknownNames(text, vocabulary)) {
          if (claimed && norm(name) === norm(claimed)) continue; // noted above
          notes.add(
            `Day ${slot.dayNumber} mentions "${name}", which isn't in your library or the brief. Check it before sending.`,
          );
          needsAgentInput = true;
        }
      }

      const images = resolveImages(block);
      return images.length > 0 ? { ...block, images } : block;
    });

    return {
      dayNumber: slot.dayNumber,
      place: slot.place,
      hotel,
      ...(needsAgentInput ? { needsAgentInput: true } : {}),
      blocks,
    };
  };

  const groundInclusions = (values: string[]): string[] => {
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

    for (const inc of values) {
      const match =
        allowedInclusions.get(norm(inc)) ?? (isAsked(inc) ? inc : undefined);
      if (match) {
        addInclusion(match);
      } else {
        notes.add(
          `Dropped "${inc}" from inclusions — it isn't in the brief or any library hotel.`,
        );
      }
    }
    return inclusions;
  };

  return { groundDay, groundInclusions, vocabulary };
}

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
  const rules = createGrounding(brief, slice, notes);

  // Rebuild the spine from the brief; the model does not get to decide length.
  const spine = expandDays(brief);

  if (draft.days.length !== spine.length) {
    notes.add(
      `Draft returned ${draft.days.length} days where the brief needs ${spine.length}. Days were realigned to the brief; check the pacing.`,
    );
  }

  const days: ItineraryDay[] = spine.map((slot, i) => {
    const drafted = draft.days[i];
    if (drafted) return rules.groundDay(slot, drafted);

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
  });

  // Anything the client asked for stays — unless the age gate rules it out.
  const inclusions = rules.groundInclusions([
    ...draft.inclusions,
    ...brief.mustInclude,
  ]);

  if (brief.pax.children > 0 && brief.pax.childAges.length !== brief.pax.children) {
    notes.add(
      "Child ages are incomplete. No age-sensitive activity should go out until they're filled in.",
    );
  }

  for (const name of findUnknownNames(draft.tripTitle, rules.vocabulary)) {
    notes.add(
      `The trip title mentions "${name}", which isn't in your library or the brief. Check it before sending.`,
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

export function norm(value: string): string {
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
