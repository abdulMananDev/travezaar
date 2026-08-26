"use client";

import { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { MUST_INCLUDE_OPTIONS } from "@/lib/trip-brief/schema";
import type { ActivitySuggestion } from "@/lib/trip-brief/types";
import { cn } from "@/lib/utils";

type Props = {
  /** Destinations on the brief — narrows suggestions to where the trip goes. */
  cities: string[];
  /** The whole mustInclude array; preset chips and custom entries share it. */
  value: string[];
  /**
   * Minimum ages for entries that came from the library, keyed by name. Owned
   * by the form so the per-leg chips and this field agree on what's gated.
   */
  minAges: Record<string, number>;
  youngestChildAge: number | null;
  /** Adds when absent, removes when present. minAge is null for free text. */
  onToggle: (name: string, minAge: number | null) => void;
};

/**
 * Catch-all must-include field, backed by the tenant's activities table. The
 * per-leg chips cover "what do we sell in this city"; this covers anything the
 * client asked for by name, whether or not it's in the library.
 */
export function ActivityField({
  cities,
  value,
  minAges,
  youngestChildAge,
  onToggle,
}: Props) {
  const listId = useId();
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [suggestions, setSuggestions] = useState<ActivitySuggestion[]>([]);
  const boxRef = useRef<HTMLDivElement>(null);

  const custom = value.filter(
    (v) =>
      !MUST_INCLUDE_OPTIONS.includes(v as (typeof MUST_INCLUDE_OPTIONS)[number]),
  );

  const placeKey = cities.filter(Boolean).join("|");

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        for (const city of placeKey.split("|").filter(Boolean)) {
          params.append("city", city);
        }
        if (draft.trim()) params.set("q", draft.trim());

        const res = await fetch(`/api/activities/search?${params}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const json: { activities: ActivitySuggestion[] } = await res.json();
        setSuggestions(json.activities);
      } catch {
        // Aborted or offline — free text still works.
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, placeKey, draft]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const rows = suggestions.filter((s) => !value.includes(s.name));
  const typed = draft.trim();
  const showFreeText =
    typed.length > 0 &&
    !rows.some((r) => r.name.toLowerCase() === typed.toLowerCase());

  const add = (name: string, minAge: number | null) => {
    if (!value.includes(name)) onToggle(name, minAge);
    setDraft("");
    setOpen(false);
    setActive(-1);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      const total = rows.length + (showFreeText ? 1 : 0);
      if (total === 0) return;
      setActive((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + total) % total);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (open && active >= 0 && active < rows.length) {
        const pick = rows[active]!;
        add(pick.name, pick.minAge);
      } else if (typed) {
        add(typed, null);
      }
    }
  };

  /*
    Why min_age is in the library at all: a 7-year-old on the brief and an
    age-gated activity in mustInclude is a conflict the agent should see while
    filling the form, not discover in the generated draft. Generation enforces
    the same rule server-side; this is the early warning.
  */
  const conflicts = Object.entries(minAges).filter(
    ([name, minAge]) =>
      value.includes(name) &&
      youngestChildAge != null &&
      youngestChildAge < minAge,
  );

  return (
    <div ref={boxRef} className="relative mt-[9px]">
      {custom.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-[7px]">
          {custom.map((entry) => {
            const minAge = minAges[entry];
            const gated =
              minAge != null &&
              youngestChildAge != null &&
              youngestChildAge < minAge;

            return (
              <li key={entry}>
                <button
                  type="button"
                  onClick={() => onToggle(entry, minAge ?? null)}
                  aria-label={`Remove ${entry}`}
                  className={cn(
                    "flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                    "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-desk",
                    gated
                      ? "border-warn bg-warn text-white"
                      : minAge != null
                        ? "border-desk bg-desk text-white hover:bg-[#0B4A44]"
                        : "border-stamp/50 bg-stamp/10 text-ink hover:border-stamp",
                    "[&_svg]:size-3",
                  )}
                >
                  {entry}
                  {minAge != null && (
                    <span className="tnum font-mono text-[10px] opacity-80">
                      {minAge}+
                    </span>
                  )}
                  <X />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <Input
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        aria-label="Search your activities, or add anything else the client asked for"
        placeholder="Search your activities, or type anything else"
        value={draft}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        onChange={(e) => {
          setDraft(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
      />

      {conflicts.length > 0 && (
        <p className="t-stub mt-[5px] text-warn">
          {conflicts
            .map(([name, minAge]) => `${name} is ${minAge}+`)
            .join(" · ")}{" "}
          — youngest traveller is {youngestChildAge}
        </p>
      )}

      {open && (rows.length > 0 || showFreeText) && (
        <div
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-10 mt-[3px] max-h-[190px] overflow-y-auto rounded-sm border border-rule-strong bg-card shadow-[0_4px_14px_rgba(18,36,46,0.12)]"
        >
          {rows.map((activity, i) => (
            <button
              key={activity.id}
              type="button"
              role="option"
              aria-selected={i === active}
              onClick={() => add(activity.name, activity.minAge)}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "block w-full cursor-pointer border-b border-rule px-[11px] py-2 text-left text-[13.5px] last:border-b-0",
                i === active && "bg-paper",
              )}
            >
              {activity.name}
              <small className="t-stub mt-px block text-[9.5px] tracking-[0.06em] normal-case">
                {activity.meta}
              </small>
            </button>
          ))}

          {showFreeText && (
            <button
              type="button"
              role="option"
              aria-selected={active === rows.length}
              onClick={() => add(typed, null)}
              onMouseEnter={() => setActive(rows.length)}
              className={cn(
                "block w-full cursor-pointer border-t border-rule px-[11px] py-2 text-left text-[13.5px] font-medium text-desk",
                active === rows.length && "bg-paper",
              )}
            >
              Add “{typed}” — not in your library
            </button>
          )}
        </div>
      )}
    </div>
  );
}
