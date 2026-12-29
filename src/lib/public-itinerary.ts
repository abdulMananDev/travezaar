import "server-only";

import { cache } from "react";
import { z } from "zod";

import { publicItineraryBlocksSchema } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";

const publicItinerarySchema = z.object({
  themeKey: z.string().nullable(),
  branding: z.object({
    agencyName: z.string(),
    logoUrl: z.string().nullable(),
    accentColor: z.string().nullable(),
    contactEmail: z.string().nullable(),
    contactPhone: z.string().nullable(),
  }),
  blocks: publicItineraryBlocksSchema,
});

export type PublicItinerary = z.infer<typeof publicItinerarySchema>;

/**
 * The only way the app reads an itinerary for a client. The database function
 * strips agent-only fields, so they never reach this process. Cached per
 * request because the page and its metadata both need it.
 */
export const getPublicItinerary = cache(
  async (slug: string): Promise<PublicItinerary | null> => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_published_itinerary", {
      p_slug: slug,
    });
    if (error) throw new Error(`Couldn't load itinerary: ${error.message}`);
    return data === null ? null : publicItinerarySchema.parse(data);
  },
);
