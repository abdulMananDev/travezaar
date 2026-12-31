import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getPublicItinerary } from "@/lib/public-itinerary";
import { resolveTheme } from "@/lib/themes/registry";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const itinerary = await getPublicItinerary((await params).slug);
  return {
    title: itinerary
      ? `${itinerary.blocks.tripTitle} · ${itinerary.branding.agencyName}`
      : "Itinerary not found",
    description: itinerary
      ? `Your itinerary from ${itinerary.branding.agencyName}.`
      : undefined,
    // The link is shared with one client; it doesn't belong in search results.
    robots: { index: false, follow: false },
  };
}

export default async function PublicItineraryPage({ params }: Props) {
  const itinerary = await getPublicItinerary((await params).slug);
  if (!itinerary) notFound();

  const Theme = resolveTheme(itinerary.themeKey);
  return <Theme blocks={itinerary.blocks} branding={itinerary.branding} />;
}
