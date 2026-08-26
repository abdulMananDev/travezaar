"use client";

import { useEffect, useId, useRef, useState } from "react";

import { Input } from "@/components/ui/input";
import {
  isLibraryHotel,
  rankSuggestions,
} from "@/lib/trip-brief/hotel-search";
import type { HotelSuggestion } from "@/lib/trip-brief/types";
import { cn } from "@/lib/utils";

type Props = {
  legIndex: number;
  place: string;
  value: string;
  fromLibrary: boolean;
  /** Server-rendered slice of the tenant's library — first keystrokes are instant. */
  seed: HotelSuggestion[];
  onChange: (hotel: string, fromLibrary: boolean) => void;
};

export function HotelField({
  legIndex,
  place,
  value,
  fromLibrary,
  seed,
  onChange,
}: Props) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [remote, setRemote] = useState<HotelSuggestion[] | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  // Remote lookup against this tenant's hotels table (RLS-scoped server-side).
  // Falls back to the seed while in flight so the list is never empty-then-full.
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ city: place, q: value });
        const res = await fetch(`/api/hotels/search?${params}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const json: { hotels: HotelSuggestion[] } = await res.json();
        setRemote(json.hotels);
      } catch {
        // Aborted or offline — the seed still backs the dropdown.
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, place, value]);

  // Close on click outside; blur alone fires before a suggestion's click lands.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  // Remote results arrive pre-ranked; the seed is ranked here so the list
  // behaves identically before the first fetch lands.
  const matches = remote ?? rankSuggestions(seed, place, value);
  const typed = value.trim();
  // Checked against the seed too: an exactly-typed property may rank below the
  // six rows on show, and it is still a library hotel.
  const exactMatch =
    isLibraryHotel(typed, matches) || isLibraryHotel(typed, seed);
  const showFreeTextOption = typed.length > 0 && !exactMatch;
  const rows = matches.slice(0, 6);

  const pick = (hotel: HotelSuggestion) => {
    onChange(hotel.name, true);
    setOpen(false);
    setActive(-1);
  };

  const keepAsTyped = () => {
    onChange(typed, false);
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
      const total = rows.length + (showFreeTextOption ? 1 : 0);
      if (total === 0) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + total) % total);
      return;
    }
    if (e.key === "Enter" && open && active >= 0) {
      e.preventDefault();
      if (active < rows.length) pick(rows[active]!);
      else keepAsTyped();
    }
  };

  return (
    <div ref={boxRef} className="relative mt-2">
      <div className="t-stub mb-[5px] flex items-center gap-1.5 text-[9px]">
        <span
          className={cn(
            "size-[5px] rounded-full",
            fromLibrary ? "bg-desk" : "bg-rule-strong",
          )}
        />
        Hotel — from your library
      </div>

      <Input
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        aria-label={`Hotel for destination ${legIndex + 1}`}
        placeholder="Search or type a new property"
        value={value}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        onChange={(e) => {
          const next = e.target.value;
          onChange(
            next,
            isLibraryHotel(next, matches) || isLibraryHotel(next, seed),
          );
          setOpen(true);
          setActive(-1);
        }}
        className={cn(fromLibrary && "border-desk bg-desk/[0.04]")}
      />

      {/* Free text is allowed — the agent knows properties the library doesn't
          yet. It just has to be visible, because hotelFromLibrary: false is
          what tells generation this name is ungrounded. */}
      {typed.length > 0 && !fromLibrary && (
        <p className="t-stub mt-[5px] text-[9px] text-stamp">
          Not in your library yet — kept as typed
        </p>
      )}

      {open && (
        <div
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-10 mt-[3px] max-h-[190px] overflow-y-auto rounded-sm border border-rule-strong bg-card shadow-[0_4px_14px_rgba(18,36,46,0.12)]"
        >
          {rows.length === 0 && !showFreeTextOption && (
            <p className="px-[11px] py-2 text-[13px] text-ink-soft italic">
              {place.trim()
                ? `Nothing in your library for ${place.trim()} yet.`
                : "Type a destination above to narrow your library."}
            </p>
          )}

          {rows.map((hotel, i) => (
            <button
              key={hotel.id}
              type="button"
              role="option"
              aria-selected={i === active}
              onClick={() => pick(hotel)}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "block w-full cursor-pointer border-b border-rule px-[11px] py-2 text-left text-[13.5px] last:border-b-0",
                i === active && "bg-paper",
              )}
            >
              {hotel.name}
              {hotel.meta && (
                <small className="t-stub mt-px block text-[9.5px] tracking-[0.06em] normal-case">
                  {hotel.meta}
                </small>
              )}
            </button>
          ))}

          {showFreeTextOption && (
            <button
              type="button"
              role="option"
              aria-selected={active === rows.length}
              onClick={keepAsTyped}
              onMouseEnter={() => setActive(rows.length)}
              className={cn(
                "block w-full cursor-pointer border-t border-rule px-[11px] py-2 text-left text-[13.5px] font-medium text-desk",
                active === rows.length && "bg-paper",
              )}
            >
              Use “{typed}” — add to library later
            </button>
          )}
        </div>
      )}
    </div>
  );
}
