"use client";

import { Plus, X } from "lucide-react";

import { HotelField } from "@/components/trip-brief/HotelField";
import { LegActivities } from "@/components/trip-brief/LegActivities";
import { Input } from "@/components/ui/input";
import type { Leg } from "@/lib/trip-brief/schema";
import type { HotelSuggestion } from "@/lib/trip-brief/types";
import { cn } from "@/lib/utils";

type Props = {
  legs: Leg[];
  hotelSeed: HotelSuggestion[];
  invalid: boolean;
  onChange: (legs: Leg[]) => void;
  /** mustInclude, so the per-leg activity chips can show what's selected. */
  mustInclude: string[];
  youngestChildAge: number | null;
  onToggleActivity: (name: string, minAge: number | null) => void;
};

/**
 * Each stop is a coupon. The rail carries the segment number because a
 * multi-city trip genuinely is an ordered sequence — remove a stop and the
 * numbers renumber, which is the information the agent needs.
 */
export function DestinationLegs({
  legs,
  hotelSeed,
  invalid,
  onChange,
  mustInclude,
  youngestChildAge,
  onToggleActivity,
}: Props) {
  const patch = (index: number, next: Partial<Leg>) =>
    onChange(legs.map((leg, i) => (i === index ? { ...leg, ...next } : leg)));

  const remove = (index: number) => {
    if (legs.length === 1) return;
    onChange(legs.filter((_, i) => i !== index));
  };

  const add = () =>
    onChange([
      ...legs,
      { place: "", nights: 2, hotel: null, hotelFromLibrary: false },
    ]);

  const noPlaces = legs.every((l) => !l.place.trim());
  const totalNights = legs.reduce((sum, l) => sum + l.nights, 0);

  return (
    <div>
      {legs.map((leg, i) => (
        <div key={i} className="coupon coupon-enter mb-2">
          <div className="coupon-rail">
            <span className="t-figure text-[13px] leading-none">{i + 1}</span>
          </div>

          <div className="coupon-body">
            <div className="grid grid-cols-[1fr_74px_32px] items-center gap-2">
              <Input
                type="text"
                placeholder="City or area"
                aria-label={`Destination ${i + 1}`}
                aria-invalid={invalid && noPlaces}
                value={leg.place}
                onChange={(e) => patch(i, { place: e.target.value })}
              />

              {/* Unit sits inside the field — one glance, no legend. */}
              <div className="relative">
                <Input
                  type="number"
                  min={1}
                  max={30}
                  inputMode="numeric"
                  aria-label={`Nights in destination ${i + 1}`}
                  value={leg.nights}
                  onChange={(e) =>
                    patch(i, {
                      nights: clamp(parseInt(e.target.value, 10), 1, 30),
                    })
                  }
                  className="tnum pr-[38px]"
                />
                <span className="t-stub pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[9px] tracking-[0.06em]">
                  nts
                </span>
              </div>

              <button
                type="button"
                aria-label={`Remove destination ${i + 1}`}
                disabled={legs.length === 1}
                onClick={() => remove(i)}
                className={cn(
                  "focus-desk flex h-[38px] w-8 cursor-pointer items-center justify-center rounded-sm text-ink-soft transition-colors",
                  "hover:bg-warn/10 hover:text-warn",
                  "disabled:pointer-events-none disabled:opacity-30",
                  "[&_svg]:size-4",
                )}
              >
                <X />
              </button>
            </div>

            <HotelField
              legIndex={i}
              place={leg.place}
              value={leg.hotel ?? ""}
              fromLibrary={leg.hotelFromLibrary}
              seed={hotelSeed}
              onChange={(hotel, fromLibrary) =>
                patch(i, { hotel: hotel || null, hotelFromLibrary: fromLibrary })
              }
            />

            <LegActivities
              place={leg.place}
              selected={mustInclude}
              youngestChildAge={youngestChildAge}
              onToggle={onToggleActivity}
            />
          </div>
        </div>
      ))}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={add}
          className="focus-desk flex cursor-pointer items-center gap-1.5 rounded-sm border border-dashed border-rule-strong px-3 py-[7px] text-[13px] font-medium text-desk transition-colors hover:bg-desk/5 [&_svg]:size-3.5"
        >
          <Plus />
          Add stop
        </button>

        {totalNights > 0 && (
          <p className="t-stub">
            <span className="tnum">{totalNights}</span> nights ·{" "}
            <span className="tnum">{legs.length}</span>{" "}
            {legs.length === 1 ? "stop" : "stops"}
          </p>
        )}
      </div>

      {invalid && noPlaces && (
        <p className="t-stub mt-2 text-warn">
          Add at least one destination
        </p>
      )}
    </div>
  );
}

function clamp(n: number, min: number, max: number) {
  if (Number.isNaN(n)) return min;
  return Math.min(max, Math.max(min, n));
}
