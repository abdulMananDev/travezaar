import type { PublicItineraryBlocks } from "@/lib/schemas";

type Day = PublicItineraryBlocks["days"][number];

export type Stay = {
  place: string;
  nights: number;
  hotels: string[];
  days: Day[];
};

/** Consecutive days in one place, which is how a client thinks of a trip. */
export function groupStays(blocks: PublicItineraryBlocks): Stay[] {
  const stays: Stay[] = [];
  for (const day of blocks.days) {
    let stay = stays[stays.length - 1];
    if (!stay || stay.place !== day.place) {
      stay = { place: day.place, nights: 0, hotels: [], days: [] };
      stays.push(stay);
    }
    stay.days.push(day);
    // Days past the last night are the journey home.
    if (day.dayNumber <= blocks.nightsTotal) stay.nights += 1;
    if (day.hotel && !stay.hotels.includes(day.hotel)) stay.hotels.push(day.hotel);
  }
  return stays;
}
