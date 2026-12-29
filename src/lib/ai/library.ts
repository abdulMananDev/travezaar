import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/database.types";
import { sanitizeFilterValue } from "@/lib/trip-brief/hotel-search";
import type { TripBrief } from "@/lib/trip-brief/schema";

/**
 * The grounded slice: everything the model is allowed to use, and nothing else.
 * If a hotel or activity is not in here, the model may not name it — and
 * lib/ai/ground.ts enforces that after the fact rather than trusting it to.
 */
export type LibrarySlice = {
  hotels: {
    name: string;
    city: string;
    category: string | null;
    description: string | null;
    inclusions: string[];
    images: string[];
  }[];
  activities: {
    name: string;
    city: string;
    description: string | null;
    minAge: number | null;
    images: string[];
  }[];
};

// Caps keep the prompt bounded no matter how big the agency's library grows.
const MAX_HOTELS = 14;
const MAX_ACTIVITIES = 30;
const MAX_DESCRIPTION = 320;

export async function loadLibrarySlice(
  supabase: SupabaseClient<Database>,
  brief: TripBrief,
): Promise<LibrarySlice> {
  const places = brief.legs
    .flatMap((leg) => leg.place.split(/[,/–—-]/))
    .map((p) => sanitizeFilterValue(p).toLowerCase())
    .filter((p) => p.length >= 2)
    .slice(0, 10);

  if (places.length === 0) return { hotels: [], activities: [] };

  const cityFilter = places.map((p) => `city.ilike.%${p}%`).join(",");

  // Both queries run as the signed-in agent, so RLS scopes them to the tenant.
  const [hotelRes, activityRes] = await Promise.all([
    supabase
      .from("hotels")
      .select("name, city, category, description, inclusions, images")
      .or(cityFilter)
      .order("name")
      .limit(MAX_HOTELS),
    supabase
      .from("activities")
      .select("name, city, description, min_age, images")
      .or(cityFilter)
      .order("name")
      .limit(MAX_ACTIVITIES),
  ]);

  return {
    hotels: (hotelRes.data ?? []).map((h) => ({
      name: h.name,
      city: h.city,
      category: h.category,
      description: clip(h.description),
      inclusions: h.inclusions ?? [],
      images: h.images ?? [],
    })),
    activities: (activityRes.data ?? []).map((a) => ({
      name: a.name,
      city: a.city,
      description: clip(a.description),
      minAge: a.min_age,
      images: a.images ?? [],
    })),
  };
}

function clip(text: string | null): string | null {
  if (!text) return null;
  const trimmed = text.trim();
  return trimmed.length > MAX_DESCRIPTION
    ? `${trimmed.slice(0, MAX_DESCRIPTION).trimEnd()}…`
    : trimmed;
}

export type DaySlot = {
  dayNumber: number;
  place: string;
  legHotel: string | null;
  /** The morning after the last night: no hotel, just getting home. */
  isDeparture: boolean;
};

/**
 * The itinerary's spine: one day per night plus the departure day, so a
 * 4-night trip reads as 4N/5D the way it is sold.
 */
export function expandDays(brief: TripBrief): DaySlot[] {
  const days: DaySlot[] = [];
  for (const leg of brief.legs) {
    for (let i = 0; i < leg.nights; i++) {
      days.push({
        dayNumber: days.length + 1,
        place: leg.place,
        legHotel: leg.hotel?.trim() || null,
        isDeparture: false,
      });
    }
  }
  const last = days[days.length - 1];
  if (last) {
    days.push({
      dayNumber: last.dayNumber + 1,
      place: last.place,
      legHotel: null,
      isDeparture: true,
    });
  }
  return days;
}
