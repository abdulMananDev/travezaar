"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ActivityField } from "@/components/trip-brief/ActivityField";
import { ChipGroup } from "@/components/trip-brief/ChipGroup";
import { DocketHeader } from "@/components/trip-brief/DocketHeader";
import { GapLog } from "@/components/trip-brief/GapLog";
import { DestinationLegs } from "@/components/trip-brief/DestinationLegs";
import { PaxStepper } from "@/components/trip-brief/PaxStepper";
import { TemplateStrip } from "@/components/trip-brief/TemplateStrip";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  BRIEF_FIELD_COUNT,
  BUDGET_BAND_OPTIONS,
  HOTEL_CATEGORY_OPTIONS,
  MUST_INCLUDE_OPTIONS,
  PACE_OPTIONS,
  TARGET_SECONDS,
  TRIP_TYPE_OPTIONS,
  countCompletedFields,
  tripBriefSchema,
  type Leg,
  type TripPace,
  type UnmappedNote,
} from "@/lib/trip-brief/schema";
import type { ItineraryBlocks } from "@/lib/schemas";
import type { TripBrief } from "@/lib/trip-brief/schema";
import type { BriefTemplate, HotelSuggestion } from "@/lib/trip-brief/types";
import { cn } from "@/lib/utils";

type Props = {
  hotelSeed: HotelSuggestion[];
  templates: BriefTemplate[];
};

type FormState = {
  client: string;
  legs: Leg[];
  from: string;
  to: string;
  adults: number;
  children: number;
  /** null = a child with no age captured yet; blocks submit. */
  childAges: (number | null)[];
  tripType: string | null;
  hotelCategory: string | null;
  pace: TripPace | null;
  mustInclude: string[];
  /** minAge for mustInclude entries that came from the library, by name. */
  activityMinAges: Record<string, number>;
  mustAvoid: string;
  budgetBand: string | null;
  notes: UnmappedNote[];
  fromTemplateId: string | null;
};

const initialState: FormState = {
  client: "",
  legs: [{ place: "", nights: 3, hotel: null, hotelFromLibrary: false }],
  from: "",
  to: "",
  adults: 2,
  children: 0,
  childAges: [],
  tripType: null,
  hotelCategory: null,
  pace: null,
  mustInclude: [],
  activityMinAges: {},
  mustAvoid: "",
  budgetBand: null,
  notes: [],
  fromTemplateId: null,
};

type Submission =
  | { status: "idle" }
  | { status: "sending" }
  | {
      status: "sent";
      seconds: number;
      brief: TripBrief;
      message: string;
      blocks: ItineraryBlocks | null;
      itineraryId: string | null;
    }
  | { status: "error"; message: string };

export function TripBriefForm({ hotelSeed, templates }: Props) {
  const [state, setState] = useState<FormState>(initialState);
  const [invalid, setInvalid] = useState(false);
  const [submission, setSubmission] = useState<Submission>({ status: "idle" });

  const { seconds, running, start, stop } = useBriefTimer();
  const resultRef = useRef<HTMLDivElement>(null);

  const patch = useCallback(
    (next: Partial<FormState>) => setState((s) => ({ ...s, ...next })),
    [],
  );

  const brief = useMemo(
    () => buildBrief(state, seconds),
    [state, seconds],
  );
  const completed = countCompletedFields(brief);

  const applyTemplate = (template: BriefTemplate) => {
    start();
    const t = template.brief;
    setState({
      ...initialState,
      client: "", // a template is a shape, never a previous client's name
      legs: t.legs.length ? t.legs.map((l) => ({ ...l })) : initialState.legs,
      adults: t.pax.adults,
      children: t.pax.children,
      /*
        Deliberately NOT carried over. The dry-run failure was a Family brief
        reaching generation with children and no ages; carrying stale ages from
        a trip taken a year ago is the same bug with better camouflage, since
        age-gated activities are recommended off these numbers. The count
        prefills, the ages must be re-entered, and validation blocks submit
        until they are.
      */
      childAges: Array.from({ length: t.pax.children }, () => null),
      tripType: t.tripType,
      hotelCategory: t.hotelCategory,
      pace: t.pace,
      mustInclude: [...t.mustInclude],
      // Age gates are re-resolved from the library, not trusted from a past brief.
      activityMinAges: {},
      mustAvoid: t.mustAvoid ?? "",
      budgetBand: t.budgetBand,
      notes: [],
      fromTemplateId: template.id,
    });
    setInvalid(false);
    setSubmission({ status: "idle" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Lowest captured age; null while a child's age is still blank.
  const youngestChildAge = state.childAges.reduce<number | null>(
    (min, age) => (age == null ? min : min == null ? age : Math.min(min, age)),
    null,
  );

  /** One handler for both the per-leg chips and the must-include field. */
  const toggleActivity = (name: string, minAge: number | null) => {
    setState((s) => {
      const has = s.mustInclude.includes(name);
      const activityMinAges = { ...s.activityMinAges };
      if (has) delete activityMinAges[name];
      else if (minAge != null) activityMinAges[name] = minAge;
      return {
        ...s,
        mustInclude: has
          ? s.mustInclude.filter((v) => v !== name)
          : [...s.mustInclude, name],
        activityMinAges,
      };
    });
  };

  const setChildCount = (n: number) => {
    setState((s) => {
      const childAges = Array.from({ length: n }, (_, i) => s.childAges[i] ?? null);
      return { ...s, children: n, childAges };
    });
  };

  const submit = async () => {
    const parsed = tripBriefSchema.safeParse(buildBrief(state, seconds));

    if (!parsed.success) {
      setInvalid(true);
      const path = parsed.error.issues[0]?.path.join(".") ?? "";
      const anchor = path.startsWith("pax") ? "child-ages" : "legs";
      document
        .getElementById(anchor)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    stop();
    setInvalid(false);
    setSubmission({ status: "sending" });

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const json: {
        message?: string;
        error?: string;
        blocks?: ItineraryBlocks;
        itineraryId?: string;
      } = await res.json().catch(() => ({}));

      if (!res.ok) {
        setSubmission({
          status: "error",
          message: json.error ?? `Generation failed (${res.status}).`,
        });
        return;
      }

      setSubmission({
        status: "sent",
        seconds: parsed.data._meta.secondsToComplete,
        brief: parsed.data,
        message: json.message ?? "Brief accepted.",
        blocks: json.blocks ?? null,
        itineraryId: json.itineraryId ?? null,
      });
      requestAnimationFrame(() =>
        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
    } catch {
      setSubmission({
        status: "error",
        message: "Couldn't reach the server. The brief is still on screen.",
      });
    }
  };

  return (
    <div
      // First keystroke or first press starts the clock, wherever it lands.
      onInputCapture={start}
      onPointerDownCapture={start}
      className="mx-auto max-w-[680px] px-[18px] pb-[120px]"
    >
      <DocketHeader seconds={seconds} running={running} />

      <TemplateStrip
        templates={templates}
        activeId={state.fromTemplateId}
        onPick={applyTemplate}
      />

      <h1 className="t-page mb-1">Who &amp; where</h1>
      <p className="t-body mb-6">
        Enough to draft from. Anything you can&apos;t say in a field goes in
        the log at the bottom.
      </p>

      <Field label="Client name or lead ref" htmlFor="client">
        <Input
          id="client"
          type="text"
          value={state.client}
          placeholder="Sharma family — WA lead 4412"
          onChange={(e) => patch({ client: e.target.value })}
        />
      </Field>

      <Field
        label="Destinations & nights"
        hint="Split the trip the way you'd sell it, not the way the map looks."
      >
        <div id="legs">
          <DestinationLegs
            legs={state.legs}
            hotelSeed={hotelSeed}
            invalid={invalid}
            onChange={(legs) => patch({ legs })}
            mustInclude={state.mustInclude}
            youngestChildAge={youngestChildAge}
            onToggleActivity={toggleActivity}
          />
        </div>
      </Field>

      <div className="mb-6 grid gap-2.5 max-[420px]:grid-cols-1 min-[421px]:grid-cols-2">
        <div>
          <FieldLabel htmlFor="from">Departs</FieldLabel>
          <Input
            id="from"
            type="date"
            value={state.from}
            onChange={(e) => patch({ from: e.target.value })}
          />
        </div>
        <div>
          <FieldLabel htmlFor="to">Returns</FieldLabel>
          <Input
            id="to"
            type="date"
            value={state.to}
            min={state.from || undefined}
            onChange={(e) => patch({ to: e.target.value })}
          />
        </div>
      </div>

      <Field label="Travellers">
        <PaxStepper
          adults={state.adults}
          childCount={state.children}
          childAges={state.childAges}
          invalid={invalid}
          onAdultsChange={(adults) => patch({ adults })}
          onChildCountChange={setChildCount}
          onChildAgeChange={(i, age) =>
            setState((s) => {
              const childAges = [...s.childAges];
              childAges[i] = age;
              return { ...s, childAges };
            })
          }
        />
      </Field>

      <div className="band mt-9 mb-6">
        <h2 className="t-page mb-1 text-[26px]">Shape of the trip</h2>
        <p className="t-body pb-5">How it should feel, not what&apos;s in it.</p>
      </div>

      <Field label="Trip type">
        <ChipGroup
          mode="single"
          options={TRIP_TYPE_OPTIONS}
          value={state.tripType}
          onChange={(tripType) => patch({ tripType })}
        />
      </Field>

      <Field label="Hotel category">
        <ChipGroup
          mode="single"
          options={HOTEL_CATEGORY_OPTIONS}
          value={state.hotelCategory}
          onChange={(hotelCategory) => patch({ hotelCategory })}
        />
      </Field>

      <Field label="Pace" hint="Relaxed = 1 activity a day. Packed = 3+.">
        <ChipGroup
          mode="single"
          options={PACE_OPTIONS}
          value={state.pace}
          onChange={(pace) => patch({ pace: pace as TripPace | null })}
        />
      </Field>

      <Field label="Must include">
        <ChipGroup
          mode="multi"
          options={MUST_INCLUDE_OPTIONS}
          value={state.mustInclude}
          onChange={(mustInclude) => patch({ mustInclude })}
        />
        {/* Library-backed: picking here is what lets generation schedule the
            activity from its own description instead of flagging it. */}
        <ActivityField
          cities={state.legs.map((l) => l.place).filter(Boolean)}
          value={state.mustInclude}
          minAges={state.activityMinAges}
          youngestChildAge={youngestChildAge}
          onToggle={toggleActivity}
        />
      </Field>

      <Field
        label="Must avoid"
        htmlFor="avoid"
        hint="Dietary, mobility, budget red lines, past complaints."
      >
        <Textarea
          id="avoid"
          value={state.mustAvoid}
          placeholder="No trekking — client's knee. Strictly veg. No early starts."
          onChange={(e) => patch({ mustAvoid: e.target.value })}
          className="min-h-20"
        />
      </Field>

      <Field label="Budget band" optional>
        <ChipGroup
          mode="single"
          options={BUDGET_BAND_OPTIONS}
          value={state.budgetBand}
          onChange={(budgetBand) => patch({ budgetBand })}
        />
      </Field>

      <GapLog
        notes={state.notes}
        elapsed={seconds}
        onAdd={(note) => patch({ notes: [...state.notes, note] })}
      />

      {submission.status === "sent" && (
        <ResultPanel
          ref={resultRef}
          seconds={submission.seconds}
          brief={submission.brief}
          message={submission.message}
          blocks={submission.blocks}
        />
      )}

      {submission.status === "error" && (
        <p className="mt-6 rounded-sm border border-warn/40 bg-warn/5 px-3.5 py-2.5 text-[13.5px] text-warn">
          {submission.message}
        </p>
      )}

      {/* Fixed submit bar — the count is the only progress affordance; there
          are no wizard steps, by design. */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-paper px-[18px] pt-[11px] pb-[calc(11px+env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-[680px] items-center gap-[11px]">
          <span className="t-stub shrink-0 text-[11px]">
            <span className="tnum text-ink">{completed}</span> / {BRIEF_FIELD_COUNT}
          </span>
          <button
            type="button"
            onClick={submit}
            disabled={submission.status === "sending"}
            className={cn(
              "focus-desk flex-1 cursor-pointer rounded-sm bg-desk py-[13px] font-display text-[15px] font-semibold text-white transition-colors",
              "hover:bg-desk-deep",
              "disabled:pointer-events-none disabled:opacity-60",
            )}
          >
            {submission.status === "sending"
              ? "Drafting…"
              : "Generate itinerary"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function buildBrief(state: FormState, seconds: number): TripBrief {
  return {
    client: state.client.trim() || null,
    legs: state.legs
      .filter((l) => l.place.trim())
      .map((l) => ({
        place: l.place.trim(),
        nights: l.nights,
        hotel: l.hotel?.trim() || null,
        // Free text stays allowed but never claims library provenance —
        // grounded generation keys off this flag.
        hotelFromLibrary: Boolean(l.hotel?.trim()) && l.hotelFromLibrary,
      })),
    dates: { from: state.from || null, to: state.to || null },
    pax: {
      adults: state.adults,
      children: state.children,
      // Nulls are dropped, which makes a missing age fail the length check in
      // paxSchema rather than silently shrinking the array.
      childAges: state.childAges.filter((a): a is number => a != null),
    },
    tripType: state.tripType,
    hotelCategory: state.hotelCategory,
    pace: state.pace,
    mustInclude: [...state.mustInclude],
    mustAvoid: state.mustAvoid.trim() || null,
    budgetBand: state.budgetBand,
    _meta: {
      secondsToComplete: seconds,
      unmappedNotes: state.notes,
      fromTemplateId: state.fromTemplateId,
    },
  };
}

/** Counts from first interaction to submit; freezes once the brief is sent. */
function useBriefTimer() {
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(false);
  const startedAt = useRef<number | null>(null);

  const start = useCallback(() => {
    if (startedAt.current !== null) return;
    startedAt.current = Date.now();
    setRunning(true);
  }, []);

  const stop = useCallback(() => setRunning(false), []);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      if (startedAt.current === null) return;
      setSeconds(Math.floor((Date.now() - startedAt.current) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  return { seconds, running, start, stop };
}

// ---------------------------------------------------------------------------

function Field({
  label,
  htmlFor,
  hint,
  optional,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-6">
      <FieldLabel htmlFor={htmlFor}>
        {label}
        {optional && (
          <span className="font-sans text-[13px] font-normal text-ink-soft">
            {" "}
            — optional
          </span>
        )}
      </FieldLabel>
      {hint && <p className="t-body mt-[-3px] mb-2 text-[13px]">{hint}</p>}
      {children}
    </div>
  );
}

function FieldLabel({
  htmlFor,
  children,
}: {
  htmlFor?: string;
  children: React.ReactNode;
}) {
  const className = "t-field mb-[7px]";
  return htmlFor ? (
    <label htmlFor={htmlFor} className={className}>
      {children}
    </label>
  ) : (
    <span className={className}>{children}</span>
  );
}

function ResultPanel({
  ref,
  seconds,
  brief,
  message,
  blocks,
}: {
  ref: React.Ref<HTMLDivElement>;
  seconds: number;
  brief: TripBrief;
  message: string;
  blocks: ItineraryBlocks | null;
}) {
  const ungrounded = brief.legs.filter(
    (l) => l.hotel && !l.hotelFromLibrary,
  ).length;

  return (
    <div ref={ref} className="mt-[30px]">
      <div className="rounded-sm border-l-[3px] border-stamp bg-ink px-[17px] py-4 text-paper">
        <span className="t-stub text-paper/60">Brief captured in</span>
        <b className="t-page tnum block text-[26px]">
          {Math.floor(seconds / 60)}m {seconds % 60}s
        </b>
        <p className="mt-2 text-[13.5px] text-paper/85">
          {seconds <= TARGET_SECONDS
            ? "Under target. Check how much of the generated draft needs rewriting."
            : "Over 90 seconds. Either cut fields or move the slow ones into library pickers."}
        </p>
        {ungrounded > 0 && (
          <p className="mt-2 text-[13.5px] text-stamp">
            {ungrounded} hotel{ungrounded > 1 ? "s" : ""} not in your library —
            generation will flag {ungrounded > 1 ? "them" : "it"} for review
            rather than describe {ungrounded > 1 ? "them" : "it"}.
          </p>
        )}
      </div>

      <p className="t-stub mt-2.5">{message}</p>

      {blocks && <DraftPreview blocks={blocks} />}

      <details className="mt-3">
        <summary className="t-stub cursor-pointer">Brief sent to the model</summary>
        <pre className="mt-2 overflow-auto rounded-sm border border-rule bg-card p-3.5 font-mono text-[11.5px] leading-[1.55]">
          {JSON.stringify(brief, null, 2)}
        </pre>
      </details>
    </div>
  );
}

/**
 * The draft, read the way an agent reads it: flagged days and agent notes
 * first, because those are the edits they're about to make.
 */
function DraftPreview({ blocks }: { blocks: ItineraryBlocks }) {
  const flagged = blocks.days.filter((d) => d.needsAgentInput);

  return (
    <div className="mt-4">
      {blocks.agentNotes.length > 0 && (
        <section className="mb-4 rounded-sm border border-stamp/30 border-l-[3px] border-l-stamp bg-stamp/[0.06] px-4 py-3">
          <h3 className="t-entry text-[15px]">
            {blocks.agentNotes.length} thing
            {blocks.agentNotes.length === 1 ? "" : "s"} to check
          </h3>
          <p className="t-body mt-0.5 mb-2 text-[13px]">
            Never shown to the client.
          </p>
          <ul className="space-y-1.5">
            {blocks.agentNotes.map((note, i) => (
              <li key={i} className="t-body flex gap-2 text-[13.5px] text-ink">
                <span className="t-stub mt-[3px] shrink-0 text-stamp">
                  {String(i + 1).padStart(2, "0")}
                </span>
                {note}
              </li>
            ))}
          </ul>
        </section>
      )}

      {flagged.length > 0 && (
        <p className="t-stub mb-2 text-warn">
          {flagged.length} of {blocks.days.length} days need your input
        </p>
      )}

      <ul className="space-y-2">
        {blocks.days.map((day) => (
          <li key={day.dayNumber} className="coupon">
            <div className="coupon-rail">
              <span className="t-figure text-[13px] leading-none">
                {day.dayNumber}
              </span>
            </div>
            <div className="coupon-body">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <h4 className="t-entry">{day.place}</h4>
                {day.dayNumber > blocks.nightsTotal ? (
                  <span className="t-stub">departure</span>
                ) : day.hotel ? (
                  <span className="t-stub">{day.hotel}</span>
                ) : (
                  <span className="t-stub text-stamp">no hotel set</span>
                )}
                {day.needsAgentInput && (
                  <span className="t-stub ml-auto text-warn">needs input</span>
                )}
              </div>

              <ul className="mt-2 space-y-2">
                {day.blocks.map((block, i) => (
                  <li key={i} className="grid grid-cols-[72px_1fr] gap-2">
                    <span className="t-stub pt-[3px]">{block.time}</span>
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium">{block.title}</p>
                      {block.body && (
                        <p className="t-body mt-0.5 text-[13.5px]">{block.body}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ul>

      {blocks.inclusions.length > 0 && (
        <div className="mt-4">
          <p className="t-stub mb-1.5">Inclusions</p>
          <ul className="flex flex-wrap gap-1.5">
            {blocks.inclusions.map((inc) => (
              <li
                key={inc}
                className="t-stub rounded-full bg-manila px-2.5 py-1 text-[9.5px]"
              >
                {inc}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
