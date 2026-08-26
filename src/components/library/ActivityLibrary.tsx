"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";

import { DeleteEntryButton } from "@/components/library/DeleteEntryButton";
import { LibraryField } from "@/components/library/LibraryField";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createActivity, deleteActivity } from "@/app/library/actions";
import { idleFormState } from "@/lib/library/schema";
import { cn } from "@/lib/utils";

export type ActivityEntry = {
  id: string;
  name: string;
  city: string;
  description: string | null;
  minAge: number | null;
};

export function ActivityLibrary({
  activities,
}: {
  activities: ActivityEntry[];
}) {
  const [state, formAction, pending] = useActionState(
    createActivity,
    idleFormState,
  );
  const [filter, setFilter] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.status === "success") formRef.current?.reset();
  }, [state]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return activities;
    return activities.filter(
      (a) =>
        a.city.toLowerCase().includes(q) || a.name.toLowerCase().includes(q),
    );
  }, [activities, filter]);

  const cities = useMemo(
    () => [...new Set(activities.map((a) => a.city))].sort().slice(0, 12),
    [activities],
  );

  const gated = activities.filter((a) => a.minAge != null).length;

  return (
    <div>
      <h1 className="t-page mb-1">Activities</h1>
      <p className="t-body mb-7 max-w-[54ch]">
        What generation is allowed to schedule, and the age limits it has to
        respect when it does.
      </p>

      <form
        ref={formRef}
        action={formAction}
        className="coupon mb-9 items-stretch"
      >
        <div className="coupon-rail">
          <span className="t-stub coupon-rail-vert text-[9px]">Add</span>
        </div>

        <div className="coupon-body p-4">
          <div className="grid gap-x-3 min-[560px]:grid-cols-2">
            <LibraryField
              label="Activity name"
              htmlFor="activity-name"
              error={state.fieldErrors.name}
            >
              <Input
                id="activity-name"
                name="name"
                required
                maxLength={160}
                placeholder="Gondola Phase 2"
                aria-invalid={Boolean(state.fieldErrors.name)}
              />
            </LibraryField>

            <LibraryField
              label="City"
              htmlFor="activity-city"
              hint="Write it how you'd write it on a brief — this is what a stop matches against."
              error={state.fieldErrors.city}
            >
              <Input
                id="activity-city"
                name="city"
                required
                maxLength={120}
                placeholder="Gulmarg"
                aria-invalid={Boolean(state.fieldErrors.city)}
              />
            </LibraryField>
          </div>

          <LibraryField
            label="Description"
            htmlFor="activity-description"
            optional
            error={state.fieldErrors.description}
          >
            <Textarea
              id="activity-description"
              name="description"
              maxLength={2000}
              placeholder="Cable car to Apharwat Peak, 3,979m. Snow year-round; heavy jackets needed."
            />
          </LibraryField>

          {/*
            Generation reads min_age against the brief's childAges: an activity
            gated above a child's age must come back as needsAgentInput, never
            as a confident recommendation.
          */}
          <LibraryField
            label="Minimum age"
            htmlFor="activity-min-age"
            optional
            hint="Leave blank if there's no restriction. Set it and generation refuses this activity for younger children instead of guessing."
            error={state.fieldErrors.minAge}
          >
            <Input
              id="activity-min-age"
              name="minAge"
              type="number"
              min={0}
              max={99}
              inputMode="numeric"
              placeholder="13"
              aria-invalid={Boolean(state.fieldErrors.minAge)}
              className="tnum w-[110px]"
            />
          </LibraryField>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={pending}
              className="focus-desk flex cursor-pointer items-center gap-1.5 rounded-sm bg-desk px-4 py-2.5 font-display text-[14px] font-semibold text-white transition-colors hover:bg-desk-deep disabled:pointer-events-none disabled:opacity-60 [&_svg]:size-3.5"
            >
              <Plus />
              {pending ? "Saving…" : "Add activity"}
            </button>

            {state.message && (
              <p
                className={cn(
                  "t-stub",
                  state.status === "error" ? "text-warn" : "text-desk",
                )}
              >
                {state.message}
              </p>
            )}
          </div>
        </div>
      </form>

      <div className="band mb-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <h2 className="t-page text-[22px]">
            {activities.length}{" "}
            {activities.length === 1 ? "activity" : "activities"}
            {gated > 0 && (
              <span className="t-stub ml-2 align-middle text-stamp">
                {gated} age-gated
              </span>
            )}
          </h2>
          <Input
            type="search"
            value={filter}
            aria-label="Filter activities by city or name"
            placeholder="Filter by city or name"
            onChange={(e) => setFilter(e.target.value)}
            className="w-full max-w-[260px]"
          />
        </div>

        {cities.length > 1 && (
          <div className="flex flex-wrap gap-[7px] pb-4">
            {cities.map((city) => (
              <button
                key={city}
                type="button"
                aria-pressed={filter.toLowerCase() === city.toLowerCase()}
                onClick={() =>
                  setFilter((f) =>
                    f.toLowerCase() === city.toLowerCase() ? "" : city,
                  )
                }
                className="chip focus-desk t-stub px-3 py-1"
              >
                {city}
              </button>
            ))}
          </div>
        )}
      </div>

      {activities.length === 0 ? (
        <div className="rounded-sm border border-dashed border-rule-strong bg-card/60 px-5 py-9 text-center">
          <p className="t-entry text-[17px]">
            No activities yet — add the ones you actually sell
          </p>
          <p className="t-body mx-auto mt-1.5 max-w-[46ch]">
            Generation only schedules what&apos;s in here. Set a minimum age
            wherever the operator has one, and a brief with younger children
            will get a flag instead of a bad recommendation.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <p className="rounded-sm border border-dashed border-rule-strong px-4 py-6 text-center text-[13.5px] text-ink-soft">
          Nothing matches “{filter}”.
        </p>
      ) : (
        <ul className="space-y-2">
          {filtered.map((activity) => (
            <li key={activity.id} className="coupon">
              <div className="coupon-rail">
                <span
                  className="t-stub coupon-rail-vert text-[9px]"
                  title={activity.city}
                >
                  {activity.city}
                </span>
              </div>

              <div className="coupon-body">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="t-entry min-w-0">{activity.name}</h3>

                  <div className="flex shrink-0 items-center gap-2">
                    {activity.minAge != null && (
                      <span className="t-stub tnum rounded-full border border-stamp/40 bg-stamp/10 px-2.5 py-1 text-[9.5px] text-stamp">
                        {activity.minAge}+
                      </span>
                    )}
                    <DeleteEntryButton
                      id={activity.id}
                      name={activity.name}
                      action={deleteActivity}
                    />
                  </div>
                </div>

                {activity.description && (
                  <p className="t-body mt-2">{activity.description}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
