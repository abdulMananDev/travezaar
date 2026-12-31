import { NextResponse } from "next/server";
import { z } from "zod";

import { GenerationError } from "@/lib/ai/gemini";
import { reviseItinerary } from "@/lib/ai/revise";
import { requireSession } from "@/lib/auth";
import { limitAi, limitResponse } from "@/lib/rate-limit";
import { MAX_INSTRUCTION } from "@/lib/revision";
import { createClient } from "@/lib/supabase/server";
import { tripBriefSchema } from "@/lib/trip-brief/schema";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bodySchema = z.object({
  id: z.uuid(),
  instruction: z.string().trim().min(1).max(MAX_INSTRUCTION),
});

/** Suggests a change to a saved trip. Stores nothing: accepting it is a save. */
export async function POST(request: Request) {
  // Middleware has already answered signed-out API calls with a 401.
  const { tenant } = await requireSession();

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json(
      { error: `Describe the change in up to ${MAX_INSTRUCTION} characters.` },
      { status: 422 },
    );
  }

  const supabase = await createClient();
  const { data: trip, error } = await supabase
    .from("itineraries")
    .select("blocks, trip_brief_id")
    .eq("id", body.data.id)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!trip) {
    return NextResponse.json({ error: "This trip no longer exists." }, { status: 404 });
  }

  // The brief holds child ages and things to avoid; revising blind to those
  // could undo the checks the first draft went through.
  const { data: briefRow } = trip.trip_brief_id
    ? await supabase
        .from("trip_briefs")
        .select("brief")
        .eq("id", trip.trip_brief_id)
        .maybeSingle()
    : { data: null };
  const brief = tripBriefSchema.safeParse(briefRow?.brief);
  if (!brief.success) {
    return NextResponse.json(
      { error: "This trip's brief is missing, so AI changes are off. You can still edit it by hand." },
      { status: 409 },
    );
  }

  const limit = await limitAi("revisions", tenant.id);
  if (!limit.ok) return limitResponse(limit);

  try {
    const { revision, usage } = await reviseItinerary(
      supabase,
      trip.blocks,
      brief.data,
      body.data.instruction,
    );
    console.info("[revise] suggested", {
      itineraryId: body.data.id,
      ...usage,
      days: revision.days.length,
      notes: revision.notes.length,
    });
    return NextResponse.json({ revision });
  } catch (cause) {
    if (cause instanceof GenerationError) {
      return NextResponse.json({ error: cause.message }, { status: cause.status });
    }
    throw cause;
  }
}
