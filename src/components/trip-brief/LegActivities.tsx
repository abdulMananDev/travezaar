"use client";

import { useEffect, useState } from "react";

import type { ActivitySuggestion } from "@/lib/trip-brief/types";
import { cn } from "@/lib/utils";

type Props = {
  /** The leg's destination text. Nothing renders until it matches something. */
  place: string;
  /** The whole mustInclude array — chips reflect what's already on the brief. */
  selected: string[];
  /** Lowest captured child age, or null. Drives the age-gate styling. */
  youngestChildAge: number | null;
  onToggle: (name: string, minAge: number | null) => void;
};

/**
 * What this agency sells in this city, offered where the agent is already
 * looking. The brief's mustInclude is a flat array with no per-leg dimension,
 * but that's a storage detail — the agent is typing a city, so the city's
 * activities belong here rather than in a field further down the form.
 */
export function LegActivities({
  place,
  selected,
  youngestChildAge,
  onToggle,
}: Props) {
  const [matches, setMatches] = useState<ActivitySuggestion[]>([]);
  const trimmed = place.trim();

  useEffect(() => {
    if (trimmed.length < 2) {
      setMatches([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ city: trimmed });
        const res = await fetch(`/api/activities/search?${params}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const json: { activities: ActivitySuggestion[] } = await res.json();
        setMatches(json.activities);
      } catch {
        // Aborted or offline — the must-include field is still available.
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  if (matches.length === 0) return null;

  return (
    <div className="mt-2.5 border-t border-dashed border-rule pt-2.5">
      <p className="t-stub mb-1.5 text-[9px]">In your library for {trimmed}</p>

      <div className="flex flex-wrap gap-1.5">
        {matches.map((activity) => {
          const on = selected.includes(activity.name);
          // Age-gated below the youngest traveller: still selectable, because
          // the agent may know something the brief doesn't, but never silently.
          const gated =
            activity.minAge != null &&
            youngestChildAge != null &&
            youngestChildAge < activity.minAge;

          return (
            <button
              key={activity.id}
              type="button"
              aria-pressed={on}
              title={
                gated
                  ? `${activity.name} is ${activity.minAge}+ — youngest traveller is ${youngestChildAge}`
                  : undefined
              }
              onClick={() => onToggle(activity.name, activity.minAge)}
              className={cn(
                "flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12.5px] transition-colors",
                "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-desk",
                on
                  ? "border-desk bg-desk font-medium text-white"
                  : "border-rule bg-card text-ink-soft hover:border-rule-strong hover:text-ink",
                gated && !on && "border-warn/50 text-warn",
                gated && on && "border-warn bg-warn text-white",
              )}
            >
              {activity.name}
              {activity.minAge != null && (
                <span className="tnum font-mono text-[9.5px] opacity-75">
                  {activity.minAge}+
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
