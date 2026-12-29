"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MAX_INSTRUCTION, type Revision } from "@/lib/revision";
import type { Block, ItineraryBlocks, ItineraryDay } from "@/lib/schemas";

type Props = {
  tripId: string;
  blocks: ItineraryBlocks;
  published: boolean;
  /** Saves pending edits, so the AI revises what the agent sees. */
  flush: () => Promise<boolean>;
  /** Locks the editor while a suggestion is being made or reviewed. */
  onActiveChange: (active: boolean) => void;
  onAccept: (revision: Revision) => void;
};

export function ReviseBar({
  tripId,
  blocks,
  published,
  flush,
  onActiveChange,
  onAccept,
}: Props) {
  const [instruction, setInstruction] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState<Revision | null>(null);

  const ask = async () => {
    if (!instruction.trim() || busy) return;
    setBusy(true);
    setError(null);
    setRevision(null);
    onActiveChange(true);
    let suggested: Revision | null = null;
    try {
      if (await flush()) {
        const res = await fetch("/api/revise", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: tripId, instruction }),
        });
        const json: { revision?: Revision; error?: string } = await res
          .json()
          .catch(() => ({}));
        if (res.ok && json.revision) suggested = json.revision;
        else setError(json.error ?? "Couldn't suggest a change. Try again.");
      } else {
        setError("Your last edit isn't saved yet. Fix that first, then try again.");
      }
    } catch {
      setError("Couldn't reach the server. Try again.");
    }
    setBusy(false);
    setRevision(suggested);
    if (!suggested) onActiveChange(false);
  };

  const close = () => {
    setRevision(null);
    onActiveChange(false);
  };

  const changes = revision
    ? revision.days.length + (revision.inclusions ? 1 : 0)
    : 0;
  // Accepting on a published trip is instantly public, so unverified names stop here.
  const unsafe = published && revision?.days.some((d) => d.needsAgentInput);

  return (
    <section className="mb-6 rounded-sm border border-rule bg-card p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask();
        }}
      >
        <label htmlFor="revise" className="t-field mb-[7px]">
          What should change?
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <Textarea
            id="revise"
            value={instruction}
            maxLength={MAX_INSTRUCTION}
            disabled={busy || revision !== null}
            placeholder="Make day 4 lighter"
            onChange={(e) => setInstruction(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void ask();
              }
            }}
            className="min-h-[38px] flex-1 basis-[240px]"
          />
          <Button type="submit" disabled={busy || revision !== null || !instruction.trim()}>
            {busy ? "Working…" : "Suggest change"}
          </Button>
        </div>
      </form>

      {error && (
        <p role="alert" className="mt-2 text-[14.5px] text-warn">
          {error}
        </p>
      )}

      {revision && (
        <div className="mt-4 border-t border-rule pt-4" aria-live="polite">
          <h2 className="t-entry">
            {changes === 0 ? "No changes suggested" : "Suggested change"}
          </h2>

          {revision.notes.length > 0 && (
            <ul className="mt-2 space-y-1 rounded-sm bg-stamp/10 px-3 py-2 text-[14.5px]">
              {revision.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}

          {revision.days.map((day) => (
            <DayDiff
              key={day.dayNumber}
              before={blocks.days.find((d) => d.dayNumber === day.dayNumber)!}
              after={day}
            />
          ))}
          {revision.inclusions && (
            <ListDiff
              title="Inclusions"
              before={blocks.inclusions}
              after={revision.inclusions}
            />
          )}

          {unsafe && (
            <p className="mt-3 text-[14.5px] text-warn">
              This trip is live and the change needs checking. Unpublish the trip
              first, or discard this and ask again.
            </p>
          )}
          <div className="mt-4 flex gap-2">
            {changes > 0 && (
              <Button
                disabled={unsafe}
                onClick={() => {
                  onAccept(revision);
                  setInstruction("");
                  close();
                }}
              >
                Accept change
              </Button>
            )}
            <Button variant="outline" onClick={close}>
              {changes > 0 ? "Discard" : "Close"}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function DayDiff({ before, after }: { before: ItineraryDay; after: ItineraryDay }) {
  const lines = (d: ItineraryDay) => [
    ...(d.hotel ? [`Hotel: ${d.hotel}`] : []),
    ...d.blocks.map(blockLine),
  ];
  return (
    <ListDiff
      title={`Day ${after.dayNumber}, ${after.place}`}
      before={lines(before)}
      after={lines(after)}
    />
  );
}

const blockLine = ({ time, title, body }: Block) =>
  [[time, title].filter(Boolean).join(": "), body].filter(Boolean).join("\n");

/** Two columns; lines missing from the other side are marked. */
function ListDiff({
  title,
  before,
  after,
}: {
  title: string;
  before: string[];
  after: string[];
}) {
  const column = "min-w-0 space-y-1.5 text-[14.5px]";
  const line = "block rounded-sm px-2.5 py-1.5 break-words whitespace-pre-line no-underline";
  return (
    <div className="mt-4">
      <h3 className="t-entry">{title}</h3>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <div className={column}>
          <p className="t-body">Before</p>
          {before.map((text, i) =>
            after.includes(text) ? (
              <p key={i} className={line}>{text}</p>
            ) : (
              <del key={i} className={`${line} bg-warn/10`}>{text}</del>
            ),
          )}
        </div>
        <div className={column}>
          <p className="t-body">After</p>
          {after.length === 0 && <p className={line}>Nothing planned</p>}
          {after.map((text, i) =>
            before.includes(text) ? (
              <p key={i} className={line}>{text}</p>
            ) : (
              <ins key={i} className={`${line} bg-desk/10`}>{text}</ins>
            ),
          )}
        </div>
      </div>
    </div>
  );
}
