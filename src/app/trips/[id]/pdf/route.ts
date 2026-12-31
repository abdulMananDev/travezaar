import { NextResponse, type NextRequest } from "next/server";

import { requireSession } from "@/lib/auth";
import { printPage } from "@/lib/pdf";
import { uncheckedDays } from "@/lib/schemas";
import { getTrip } from "@/lib/trips";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The trip as a PDF: its preview page, printed. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  await requireSession();
  const trip = await getTrip((await params).id);

  // A PDF gets forwarded and can't be taken back, so it needs the same check
  // as publishing.
  const unchecked = uncheckedDays(trip.blocks);
  if (unchecked.length > 0) {
    return NextResponse.json(
      { error: `Check day ${unchecked.join(", ")} first.` },
      { status: 409 },
    );
  }

  // The request's own origin comes from its Host header. In production that
  // could point the browser anywhere, so the configured address is used instead.
  const origin =
    process.env.NODE_ENV === "production"
      ? process.env.NEXT_PUBLIC_SITE_URL
      : request.nextUrl.origin;
  if (!origin) {
    console.error("[pdf] NEXT_PUBLIC_SITE_URL is not set");
    return NextResponse.json(
      { error: "PDF export isn't configured on this server yet." },
      { status: 503 },
    );
  }

  try {
    const pdf = await printPage(
      new URL(`/trips/${trip.id}/preview`, origin),
      request.cookies.getAll(),
    );
    return new NextResponse(Buffer.from(pdf), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": "attachment",
        "cache-control": "private, no-store",
      },
    });
  } catch (cause) {
    console.error("[pdf] export failed", cause);
    return NextResponse.json(
      { error: "Couldn't make the PDF. Try again in a moment." },
      { status: 502 },
    );
  }
}
