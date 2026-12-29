import type { Metadata } from "next";
import Link from "next/link";

import { archiveTrip, duplicateTrip, restoreTrip } from "@/app/trips/actions";
import { AppHeader } from "@/components/AppHeader";
import { Input } from "@/components/ui/input";
import { requireSession } from "@/lib/auth";
import type { ItineraryStatus } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { sanitizeFilterValue } from "@/lib/trip-brief/hotel-search";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Trips · Travezaar" };

const LIMIT = 100;
const STATUSES: { value: ItineraryStatus; label: string }[] = [
  { value: "draft", label: "Draft" },
  { value: "published", label: "Published" },
  { value: "archived", label: "Archived" },
];

type TripListRow = {
  id: string;
  title: string;
  status: ItineraryStatus;
  updated_at: string;
  client: string | null;
  nights: string | null;
};

type Props = { searchParams: Promise<{ q?: string | string[]; status?: string | string[] }> };

export default async function TripsPage({ searchParams }: Props) {
  await requireSession();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const status = STATUSES.find((s) => s.value === params.status)?.value;

  const supabase = await createClient();
  let query = supabase
    .from("itineraries")
    .select(
      "id, title, status, updated_at, client:blocks->>client, nights:blocks->>nightsTotal",
    )
    .order("updated_at", { ascending: false })
    .limit(LIMIT);
  query = status ? query.eq("status", status) : query.neq("status", "archived");
  const needle = sanitizeFilterValue(q);
  if (needle) {
    query = query.or(`title.ilike.%${needle}%,blocks->>client.ilike.%${needle}%`);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  // The hand-written DB types can't infer the JSON-path columns.
  const trips = data as unknown as TripListRow[];

  const href = (next?: ItineraryStatus) => {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (next) search.set("status", next);
    return `/trips?${search}`;
  };

  return (
    <div className="mx-auto max-w-[860px] px-[18px] pb-24">
      <AppHeader section="Trips" />
      <main>
        <div className="mb-5 flex items-center justify-between gap-3">
          <h1 className="t-page">Trips</h1>
          <Link
            href="/trips/new"
            className="focus-desk rounded-sm bg-desk px-4 py-2.5 font-display text-[14px] font-semibold text-white transition-colors hover:bg-desk-deep"
          >
            New trip
          </Link>
        </div>

        <form className="mb-3 flex gap-2">
          {status && <input type="hidden" name="status" value={status} />}
          <Input
            type="search"
            name="q"
            defaultValue={q}
            aria-label="Search trips by title or client"
            placeholder="Search by title or client"
          />
          <button type="submit" className="chip focus-desk rounded-sm">
            Search
          </button>
        </form>

        <nav aria-label="Filter by status" className="mb-6 flex flex-wrap gap-[7px]">
          {[{ value: undefined, label: "Active" }, ...STATUSES].map((s) => (
            <Link
              key={s.label}
              href={href(s.value)}
              aria-current={s.value === status ? "page" : undefined}
              className={cn(
                "chip focus-desk",
                s.value === status && "border-desk bg-desk text-white hover:text-white",
              )}
            >
              {s.label}
            </Link>
          ))}
        </nav>

        {trips.length === 0 ? (
          <p className="t-body rounded-sm border border-dashed border-rule-strong px-5 py-9 text-center">
            {q || status
              ? "No trips match. Try another search or status."
              : "No trips yet. Start one with New trip."}
          </p>
        ) : (
          <ul className="space-y-2">
            {trips.map((trip) => (
              <li
                key={trip.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-sm border border-rule bg-card px-4 py-3"
              >
                <div className="min-w-0 flex-1 basis-[240px]">
                  <Link
                    href={`/trips/${trip.id}`}
                    className="t-entry focus-desk break-words hover:underline"
                  >
                    {trip.title}
                  </Link>
                  <p className="t-body text-[13.5px]">
                    {[
                      trip.client,
                      `${trip.nights} nights`,
                      `edited ${formatDate(trip.updated_at)}`,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                </div>
                <span
                  className={cn(
                    "t-stub rounded-full px-2.5 py-1",
                    trip.status === "published" ? "bg-desk text-white" : "bg-manila",
                  )}
                >
                  {trip.status}
                </span>
                <form className="flex gap-1.5">
                  <input type="hidden" name="id" value={trip.id} />
                  <ListButton action={duplicateTrip} name={trip.title}>
                    Duplicate
                  </ListButton>
                  {trip.status === "draft" && (
                    <ListButton action={archiveTrip} name={trip.title}>
                      Archive
                    </ListButton>
                  )}
                  {trip.status === "archived" && (
                    <ListButton action={restoreTrip} name={trip.title}>
                      Restore
                    </ListButton>
                  )}
                </form>
              </li>
            ))}
          </ul>
        )}
        {trips.length === LIMIT && (
          <p className="t-body mt-4">
            Showing the latest {LIMIT}. Search to find older trips.
          </p>
        )}
      </main>
    </div>
  );
}

function ListButton({
  action,
  name,
  children,
}: {
  action: (formData: FormData) => Promise<void>;
  name: string;
  children: string;
}) {
  return (
    <button
      formAction={action}
      aria-label={`${children} ${name}`}
      className="focus-desk cursor-pointer rounded-sm border border-rule px-2.5 py-1.5 text-[13px] text-ink-soft transition-colors hover:border-rule-strong hover:text-ink"
    >
      {children}
    </button>
  );
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}
