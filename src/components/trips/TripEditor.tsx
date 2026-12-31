"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";

import { publishTrip, unpublishTrip } from "@/app/trips/actions";
import { ReviseBar } from "@/components/trips/ReviseBar";
import { useAutosave } from "@/components/trips/useAutosave";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ItineraryStatus } from "@/lib/database.types";
import { applyRevision } from "@/lib/revision";
import type { Block, ItineraryBlocks, ItineraryDay } from "@/lib/schemas";

type Props = {
  trip: {
    id: string;
    blocks: ItineraryBlocks;
    updatedAt: string;
    status: ItineraryStatus;
    slug: string | null;
  };
  hotels: { name: string; city: string }[];
  siteUrl: string;
};

export function TripEditor({ trip, hotels, siteUrl }: Props) {
  const router = useRouter();
  const [blocks, setBlocks] = useState(trip.blocks);
  const [undo, setUndo] = useState<ItineraryBlocks | null>(null);
  const [live, setLive] = useState({ status: trip.status, slug: trip.slug });
  const [busy, setBusy] = useState(false);
  const [inclusionsKey, setInclusionsKey] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [revising, setRevising] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const { dirty, error, flush, version } = useAutosave(
    trip.id,
    blocks,
    trip.updatedAt,
  );

  /** `undoable` for anything that removes or moves work, since saves are automatic. */
  const change = (next: Partial<ItineraryBlocks>, undoable = false) => {
    setUndo(undoable ? blocks : null);
    setBlocks({ ...blocks, ...next });
    setMessage(null);
  };
  const changeDay = (i: number, next: Partial<ItineraryDay>, undoable = false) =>
    change(
      { days: blocks.days.map((d, j) => (j === i ? { ...d, ...next } : d)) },
      undoable,
    );
  /** Swaps two days' plans; place and hotel stay with the date. */
  const swapPlans = (i: number, j: number) => {
    const days = [...blocks.days];
    const plan = ({ blocks: b, needsAgentInput }: ItineraryDay) => ({
      blocks: b,
      needsAgentInput,
    });
    days[i] = { ...days[i], ...plan(blocks.days[j]) };
    days[j] = { ...days[j], ...plan(blocks.days[i]) };
    change({ days }, true);
  };

  const flagged = blocks.days.filter((d) => d.needsAgentInput);
  const published = live.status === "published";

  const setPublished = async (publish: boolean) => {
    setBusy(true);
    setMessage(null);
    try {
      if (!(await flush())) return;
      const result = await (publish ? publishTrip : unpublishTrip)(
        trip.id,
        version.current,
      );
      if (!result.ok) return setMessage(result.error);
      version.current = result.updatedAt;
      setLive({ status: result.status, slug: result.slug });
      setMessage(
        publish
          ? "Published. Send your client the link."
          : "Unpublished. The client's link no longer opens.",
      );
    } catch {
      setMessage("Couldn't reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const downloadPdf = async () => {
    setExporting(true);
    setMessage(null);
    try {
      if (!(await flush())) return;
      const res = await fetch(`/trips/${trip.id}/pdf`);
      if (res.headers.get("content-type") !== "application/pdf") {
        const json: { error?: string } = await res.json().catch(() => ({}));
        return setMessage(json.error ?? "Couldn't make the PDF. Try again.");
      }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `${blocks.tripTitle.replace(/[\\/:*?"<>|]/g, "").trim() || "Itinerary"}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setMessage("Couldn't reach the server. Try again.");
    } finally {
      setExporting(false);
    }
  };

  const link = () => `${siteUrl || window.location.origin}/i/${live.slug}`;
  const copyLink = () =>
    navigator.clipboard.writeText(link()).then(
      () => setMessage("Link copied."),
      () => setMessage(link()), // clipboard blocked: show it to copy by hand
    );

  return (
    <main>
      <div className="mb-6 rounded-sm border border-rule bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="t-body mr-auto" role="status">
            {error ? "Not saved" : dirty ? "Saving…" : "Saved"}
            {published && ", live for your client"}
            {live.status === "archived" && ", archived"}
          </p>
          <Button
            variant="outline"
            onClick={async () => {
              if (await flush()) router.push(`/trips/${trip.id}/preview`);
            }}
          >
            Preview
          </Button>
          <Button
            variant="outline"
            disabled={exporting || flagged.length > 0}
            onClick={downloadPdf}
          >
            {exporting ? "Making PDF…" : "Download PDF"}
          </Button>
          {published ? (
            <>
              <Button variant="outline" disabled={busy} onClick={() => setPublished(false)}>
                Unpublish
              </Button>
              <Button variant="outline" onClick={copyLink}>
                Copy link
              </Button>
              <Button
                onClick={() =>
                  window.open(
                    `https://wa.me/?text=${encodeURIComponent(`${blocks.tripTitle}\n${link()}`)}`,
                    "_blank",
                    "noopener",
                  )
                }
              >
                Send on WhatsApp
              </Button>
            </>
          ) : (
            <Button
              disabled={busy || flagged.length > 0}
              onClick={() => setPublished(true)}
            >
              {busy ? "Publishing…" : "Publish"}
            </Button>
          )}
        </div>
        {flagged.length > 0 && !published && (
          <p className="t-body mt-2">
            To publish or download, check{" "}
            {flagged.map((d, i) => (
              <span key={d.dayNumber}>
                {i > 0 && ", "}
                <a href={`#day-${d.dayNumber}`} className="text-desk underline">
                  day {d.dayNumber}
                </a>
              </span>
            ))}
            .
          </p>
        )}
        {message && (
          <p role="status" className="mt-2 text-[14.5px] break-words">
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-2 text-[14.5px] text-warn">
            {error}{" "}
            <button type="button" onClick={flush} className="cursor-pointer underline">
              Try again
            </button>
          </p>
        )}
      </div>

      <ReviseBar
        tripId={trip.id}
        blocks={blocks}
        published={published}
        flush={flush}
        onActiveChange={(active) => {
          setRevising(active);
          if (active) setUndo(null);
        }}
        onAccept={(revision) => {
          change(applyRevision(blocks, revision), true);
          setInclusionsKey((k) => k + 1);
        }}
      />

      {/* Locked while a suggestion is open, so it always matches what's here. */}
      <fieldset disabled={revising} className={revising ? "opacity-50" : undefined}>
        {blocks.agentNotes.length > 0 && (
          <section className="mb-6 rounded-sm border border-stamp/30 bg-stamp/[0.06] px-4 py-3">
            <h2 className="t-entry">Things to check</h2>
            <p className="t-body text-[13.5px]">Your client never sees these.</p>
            <ul className="mt-2 space-y-1.5">
              {blocks.agentNotes.map((note, i) => (
                <li key={i} className="flex items-start justify-between gap-3 text-[14.5px]">
                  {note}
                  <button
                    type="button"
                    aria-label={`Done: ${note}`}
                    className="focus-desk shrink-0 cursor-pointer text-desk underline"
                    onClick={() =>
                      change(
                        { agentNotes: blocks.agentNotes.filter((_, j) => j !== i) },
                        true,
                      )
                    }
                  >
                    Done
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <label className="t-field mb-[7px]" htmlFor="trip-title">
          Trip title
        </label>
        <Input
          id="trip-title"
          value={blocks.tripTitle}
          aria-invalid={!blocks.tripTitle}
          onChange={(e) => change({ tripTitle: e.target.value })}
          className="mb-6"
        />

        <datalist id="hotels">
          {hotels.map((h) => (
            <option key={`${h.name}-${h.city}`} value={h.name}>
              {h.city}
            </option>
          ))}
        </datalist>

        <ol className="space-y-4">
          {blocks.days.map((day, i) => {
            const departure = day.dayNumber > blocks.nightsTotal;
            const swappable = (j: number) =>
              !departure &&
              blocks.days[j]?.place === day.place &&
              blocks.days[j].dayNumber <= blocks.nightsTotal;
            return (
              <li
                key={day.dayNumber}
                id={`day-${day.dayNumber}`}
                className="scroll-mt-28 rounded-sm border border-rule bg-card p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="t-entry mr-auto text-[18px]">
                    Day {day.dayNumber}, {departure ? "departure" : day.place}
                  </h2>
                  {swappable(i - 1) && (
                    <Button variant="outline" size="sm" onClick={() => swapPlans(i, i - 1)}>
                      Swap with day {day.dayNumber - 1}
                    </Button>
                  )}
                  {swappable(i + 1) && (
                    <Button variant="outline" size="sm" onClick={() => swapPlans(i, i + 1)}>
                      Swap with day {day.dayNumber + 1}
                    </Button>
                  )}
                </div>

                {day.needsAgentInput && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sm bg-stamp/10 px-3 py-2 text-[14.5px]">
                    This day needs your check before it goes to a client.
                    <Button
                      size="sm"
                      onClick={() => changeDay(i, { needsAgentInput: undefined })}
                    >
                      Mark day {day.dayNumber} as checked
                    </Button>
                  </div>
                )}

                {!departure && (
                  <label className="mt-3 block">
                    <span className="t-body">Hotel</span>
                    <Input
                      list="hotels"
                      value={day.hotel ?? ""}
                      placeholder="Pick from your library or type a name"
                      onChange={(e) => changeDay(i, { hotel: e.target.value || null })}
                    />
                  </label>
                )}

                <ul className="mt-4 space-y-3">
                  {day.blocks.map((block, b) => (
                    <BlockFields
                      key={b}
                      block={block}
                      label={`day ${day.dayNumber}, item ${b + 1}`}
                      onChange={(next, undoable) =>
                        changeDay(
                          i,
                          {
                            blocks: day.blocks.map((x, j) =>
                              j === b ? { ...x, ...next } : x,
                            ),
                          },
                          undoable,
                        )
                      }
                      onRemove={() =>
                        changeDay(i, { blocks: day.blocks.filter((_, j) => j !== b) }, true)
                      }
                      onMove={(to) => {
                        const next = [...day.blocks];
                        [next[b], next[b + to]] = [next[b + to], next[b]];
                        changeDay(i, { blocks: next }, true);
                      }}
                      isFirst={b === 0}
                      isLast={b === day.blocks.length - 1}
                    />
                  ))}
                </ul>

                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() =>
                    changeDay(i, {
                      blocks: [...day.blocks, { time: "", title: "New item", body: "" }],
                    })
                  }
                >
                  Add item to day {day.dayNumber}
                </Button>
              </li>
            );
          })}
        </ol>

        <label className="t-field mt-6 mb-[7px]" htmlFor="inclusions">
          Inclusions, one per line
        </label>
        <Textarea
          id="inclusions"
          // Uncontrolled: trimming blank lines while typing would eat the Enter key.
          // The key remounts it when an AI change or an undo replaces the list.
          key={inclusionsKey}
          defaultValue={blocks.inclusions.join("\n")}
          onChange={(e) =>
            change({
              inclusions: [
                ...new Set(e.target.value.split("\n").map((s) => s.trim()).filter(Boolean)),
              ],
            })
          }
        />

      </fieldset>

      {undo && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-4 z-30 mx-auto flex w-fit items-center gap-4 rounded-sm bg-ink px-4 py-2.5 text-[14.5px] text-paper shadow-lg"
        >
          Changed.
          <button
            type="button"
            className="cursor-pointer font-semibold underline"
            onClick={() => {
              setBlocks(undo);
              setUndo(null);
              setInclusionsKey((k) => k + 1);
            }}
          >
            Undo
          </button>
        </div>
      )}
    </main>
  );
}

function BlockFields({
  block,
  label,
  onChange,
  onRemove,
  onMove,
  isFirst,
  isLast,
}: {
  block: Block;
  label: string;
  onChange: (next: Partial<Block>, undoable?: boolean) => void;
  onRemove: () => void;
  onMove: (to: 1 | -1) => void;
  isFirst: boolean;
  isLast: boolean;
}) {
  const photos = block.images?.length ?? 0;
  return (
    <li className="rounded-sm border border-rule bg-paper p-3">
      <div className="grid gap-2 sm:grid-cols-[120px_1fr_auto]">
        <Input
          aria-label={`Time, ${label}`}
          placeholder="Morning"
          value={block.time}
          onChange={(e) => onChange({ time: e.target.value })}
        />
        <Input
          aria-label={`Title, ${label}`}
          aria-invalid={!block.title}
          value={block.title}
          onChange={(e) => onChange({ title: e.target.value })}
        />
        <div className="flex gap-1">
          <Button
            variant="outline"
            size="icon"
            disabled={isFirst}
            aria-label={`Move up, ${label}`}
            onClick={() => onMove(-1)}
          >
            <ArrowUp />
          </Button>
          <Button
            variant="outline"
            size="icon"
            disabled={isLast}
            aria-label={`Move down, ${label}`}
            onClick={() => onMove(1)}
          >
            <ArrowDown />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label={`Remove, ${label}`}
            onClick={onRemove}
          >
            <Trash2 />
          </Button>
        </div>
      </div>
      <Textarea
        aria-label={`Details, ${label}`}
        placeholder="Details"
        value={block.body}
        onChange={(e) => onChange({ body: e.target.value })}
        className="mt-2 min-h-16"
      />
      {photos > 0 && (
        <p className="t-body mt-1.5 text-[13.5px]">
          {photos} photo{photos === 1 ? "" : "s"} from your library.{" "}
          <button
            type="button"
            className="cursor-pointer text-desk underline"
            onClick={() => onChange({ images: undefined }, true)}
          >
            Remove photos
          </button>
        </p>
      )}
    </li>
  );
}
