"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";

import { DeleteEntryButton } from "@/components/library/DeleteEntryButton";
import { LibraryField } from "@/components/library/LibraryField";
import { TagInput } from "@/components/library/TagInput";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createHotel, deleteHotel } from "@/app/library/actions";
import { idleFormState } from "@/lib/library/schema";
import { cn } from "@/lib/utils";

export type HotelEntry = {
  id: string;
  name: string;
  city: string;
  category: string | null;
  description: string | null;
  inclusions: string[];
};

export function HotelLibrary({ hotels }: { hotels: HotelEntry[] }) {
  const [state, formAction, pending] = useActionState(
    createHotel,
    idleFormState,
  );
  const [filter, setFilter] = useState("");
  const [formKey, setFormKey] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);

  // Clearing on success keeps the form ready for the next one — manual entry
  // happens in runs, not one at a time.
  useEffect(() => {
    if (state.status === "success") {
      formRef.current?.reset();
      setFormKey((k) => k + 1);
    }
  }, [state]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return hotels;
    return hotels.filter(
      (h) =>
        h.city.toLowerCase().includes(q) || h.name.toLowerCase().includes(q),
    );
  }, [hotels, filter]);

  const cities = useMemo(
    () => [...new Set(hotels.map((h) => h.city))].sort().slice(0, 12),
    [hotels],
  );

  return (
    <div>
      <h1 className="t-page mb-1">Hotels</h1>
      <p className="t-body mb-7 max-w-[54ch]">
        The properties generation is allowed to describe. Anything not in here
        comes back flagged for your review instead.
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
              label="Hotel name"
              htmlFor="hotel-name"
              error={state.fieldErrors.name}
            >
              <Input
                id="hotel-name"
                name="name"
                required
                maxLength={160}
                placeholder="Vivanta Dal View"
                aria-invalid={Boolean(state.fieldErrors.name)}
              />
            </LibraryField>

            <LibraryField
              label="City"
              htmlFor="hotel-city"
              hint="Write it how you'd write it on a brief — this is what a stop matches against."
              error={state.fieldErrors.city}
            >
              <Input
                id="hotel-city"
                name="city"
                required
                maxLength={120}
                placeholder="Srinagar"
                aria-invalid={Boolean(state.fieldErrors.city)}
              />
            </LibraryField>
          </div>

          <LibraryField
            label="Category"
            htmlFor="hotel-category"
            optional
            error={state.fieldErrors.category}
          >
            <Input
              id="hotel-category"
              name="category"
              maxLength={80}
              placeholder="5★ · lake view · agency rate"
            />
          </LibraryField>

          <LibraryField
            label="Description"
            htmlFor="hotel-description"
            optional
            hint="Generation quotes from this. Anything you wouldn't send a client, leave out."
            error={state.fieldErrors.description}
          >
            <Textarea
              id="hotel-description"
              name="description"
              maxLength={2000}
              placeholder="Lake-facing rooms above Dal, 20 minutes from the airport."
            />
          </LibraryField>

          <TagInput
            key={formKey}
            name="inclusions"
            label="Inclusions"
            hint="Enter or comma to add. These carry into the itinerary's inclusions list."
            placeholder="Daily breakfast"
          />

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={pending}
              className="focus-desk flex cursor-pointer items-center gap-1.5 rounded-sm bg-desk px-4 py-2.5 font-display text-[14px] font-semibold text-white transition-colors hover:bg-desk-deep disabled:pointer-events-none disabled:opacity-60 [&_svg]:size-3.5"
            >
              <Plus />
              {pending ? "Saving…" : "Add hotel"}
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
            {hotels.length} propert{hotels.length === 1 ? "y" : "ies"}
          </h2>
          <Input
            type="search"
            value={filter}
            aria-label="Filter hotels by city or name"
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

      {hotels.length === 0 ? (
        <EmptyState />
      ) : filtered.length === 0 ? (
        <p className="rounded-sm border border-dashed border-rule-strong px-4 py-6 text-center text-[13.5px] text-ink-soft">
          Nothing matches “{filter}”.
        </p>
      ) : (
        <ul className="space-y-2">
          {filtered.map((hotel) => (
            <li key={hotel.id} className="coupon">
              {/* The rail carries the city because city is the key a
                  destination leg actually matches against. */}
              <div className="coupon-rail">
                <span
                  className="t-stub coupon-rail-vert text-[9px]"
                  title={hotel.city}
                >
                  {hotel.city}
                </span>
              </div>

              <div className="coupon-body">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="t-entry">{hotel.name}</h3>
                    {hotel.category && (
                      <p className="t-stub mt-0.5">{hotel.category}</p>
                    )}
                  </div>
                  <DeleteEntryButton
                    id={hotel.id}
                    name={hotel.name}
                    action={deleteHotel}
                  />
                </div>

                {hotel.description && (
                  <p className="t-body mt-2">{hotel.description}</p>
                )}

                {hotel.inclusions.length > 0 && (
                  <ul className="mt-2.5 flex flex-wrap gap-1.5">
                    {hotel.inclusions.map((inc) => (
                      <li
                        key={inc}
                        className="t-stub rounded-full bg-manila px-2.5 py-1 text-[9.5px]"
                      >
                        {inc}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="rounded-sm border border-dashed border-rule-strong bg-card/60 px-5 py-9 text-center">
      <p className="t-entry text-[17px]">No hotels yet — add your first one</p>
      <p className="t-body mx-auto mt-1.5 max-w-[46ch]">
        Until there&apos;s something here, every hotel on a brief comes back
        flagged for review instead of described. Start with the three or four
        properties you sell most.
      </p>
    </div>
  );
}
