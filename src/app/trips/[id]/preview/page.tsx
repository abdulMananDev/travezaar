import type { Metadata } from "next";
import Link from "next/link";

import { requireSession } from "@/lib/auth";
import { publicItineraryBlocksSchema } from "@/lib/schemas";
import { resolveTheme } from "@/lib/themes/registry";
import { getTrip } from "@/lib/trips";

export const metadata: Metadata = { title: "Preview · Travezaar" };

/** What the client will see, before the trip is published. */
export default async function PreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { tenant } = await requireSession();
  const trip = await getTrip((await params).id);
  const Theme = resolveTheme(null); // Docket is the only theme so far

  return (
    <>
      <div className="sticky top-0 z-20 flex items-center justify-between gap-3 bg-ink px-[18px] py-2.5 text-[14px] text-paper print:hidden">
        <span>Preview. Your client can&apos;t see this page.</span>
        <Link href={`/trips/${trip.id}`} className="shrink-0 font-semibold underline">
          Back to editing
        </Link>
      </div>
      <Theme
        blocks={publicItineraryBlocksSchema.parse(trip.blocks)}
        branding={{
          agencyName: tenant.agency_name?.trim() || tenant.name,
          logoUrl: tenant.logo_url,
          accentColor: tenant.accent_color,
          contactEmail: tenant.contact_email,
          contactPhone: tenant.contact_phone,
        }}
      />
    </>
  );
}
