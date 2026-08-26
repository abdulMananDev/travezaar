"use client";

import { useState } from "react";

import { Input } from "@/components/ui/input";
import type { UnmappedNote } from "@/lib/trip-brief/schema";

type Props = {
  notes: UnmappedNote[];
  /** Seconds since first interaction, for stamping where the gap was felt. */
  elapsed: number;
  onAdd: (note: UnmappedNote) => void;
};

/**
 * Product-research instrumentation, deliberately shipped in the real form:
 * every "it depends" the agent has to swallow is a field the schema is
 * missing. These notes ride along in _meta.unmappedNotes and are never sent
 * to the model or shown to the client.
 */
export function GapLog({ notes, elapsed, onAdd }: Props) {
  const [draft, setDraft] = useState("");

  const submit = () => {
    const note = draft.trim();
    if (!note) return;
    onAdd({ at: elapsed, note, loggedAt: new Date().toISOString() });
    setDraft("");
  };

  return (
    <section className="mt-[34px] rounded-sm border border-stamp/30 border-l-[3px] border-l-stamp bg-stamp/[0.06] px-[15px] py-3.5">
      <h3 className="t-entry text-[15px]">
        Couldn&apos;t say it in a field?
      </h3>
      <p className="t-body mt-1 mb-2.5 text-[13px]">
        Every time you thought “it depends” or wanted to add a caveat, log it
        here. This is the most useful thing you can give us.
      </p>

      <div className="flex gap-[7px]">
        <Input
          type="text"
          value={draft}
          aria-label="Log something the form couldn't capture"
          placeholder="e.g. flight already booked by client"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
          className="flex-1"
        />
        <button
          type="button"
          onClick={submit}
          className="focus-desk cursor-pointer rounded-sm bg-stamp px-4 text-[13px] font-medium text-white transition-colors hover:brightness-95"
        >
          Log
        </button>
      </div>

      {notes.length > 0 && (
        <ul className="mt-3 font-mono text-[11.5px]">
          {notes.map((n, i) => (
            <li
              key={i}
              className="border-t border-dotted border-stamp/40 py-1 text-ink-soft"
            >
              <span className="tnum text-stamp">
                {String(n.at).padStart(3, "0")}s
              </span>{" "}
              — {n.note}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
