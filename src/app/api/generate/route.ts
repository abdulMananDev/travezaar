import { NextResponse } from "next/server";

import { GenerationError, generateItinerary } from "@/lib/ai/generate";
import { requireSession } from "@/lib/auth";
import { limitDrafts } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { tripBriefSchema } from "@/lib/trip-brief/schema";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Brief in → grounded ItineraryBlocks out, saved as a draft itinerary.
 *
 * The brief is validated here as well as in the form, so a direct POST can't
 * route around the child-ages rule, and the model's output is re-grounded in
 * lib/ai/ground.ts before anything is written.
 */
export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = tripBriefSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid trip brief", issues: parsed.error.issues },
      { status: 422 },
    );
  }

  const brief = parsed.data;
  const { tenant, profile } = await requireSession();

  const limit = await limitDrafts(tenant.id);
  if (!limit.ok) {
    return NextResponse.json(
      { error: limit.message },
      {
        status: limit.status,
        headers: limit.retryAfter
          ? { "retry-after": String(limit.retryAfter) }
          : undefined,
      },
    );
  }

  let result;
  try {
    result = await generateItinerary(supabase, brief);
  } catch (cause) {
    if (cause instanceof GenerationError) {
      return NextResponse.json({ error: cause.message }, { status: cause.status });
    }
    throw cause;
  }

  const { blocks, slice, usage } = result;

  // Persist the brief first — it doubles as a template for the next trip.
  const { data: briefRow, error: briefError } = await supabase
    .from("trip_briefs")
    .insert({
      tenant_id: tenant.id,
      created_by: profile.id,
      client_name: brief.client,
      trip_type: brief.tripType,
      brief,
    })
    .select("id")
    .single();

  if (briefError) {
    return NextResponse.json({ error: briefError.message }, { status: 500 });
  }

  const { data: itinerary, error: itineraryError } = await supabase
    .from("itineraries")
    .insert({
      tenant_id: tenant.id,
      trip_brief_id: briefRow.id,
      created_by: profile.id,
      title: blocks.tripTitle,
      blocks,
      status: "draft",
    })
    .select("id")
    .single();

  if (itineraryError) {
    return NextResponse.json({ error: itineraryError.message }, { status: 500 });
  }

  console.info("[generate] drafted", {
    itineraryId: itinerary.id,
    model: usage.model,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    days: blocks.days.length,
    flaggedDays: blocks.days.filter((d) => d.needsAgentInput).length,
    agentNotes: blocks.agentNotes.length,
    librarySize: slice.hotels.length + slice.activities.length,
    secondsToComplete: brief._meta.secondsToComplete,
  });

  return NextResponse.json({
    itineraryId: itinerary.id,
    tripBriefId: briefRow.id,
    blocks,
    usage,
    message: `Drafted ${blocks.days.length} days · ${blocks.agentNotes.length} note${blocks.agentNotes.length === 1 ? "" : "s"} for you.`,
  });
}
