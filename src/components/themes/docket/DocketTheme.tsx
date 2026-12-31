/* eslint-disable @next/next/no-img-element -- agency images can sit on any
   host, and this same markup has to print to PDF without the image optimizer. */
import type { CSSProperties } from "react";

import { docBody, docDisplay } from "@/lib/themes/fonts";
import { groupStays, type Stay } from "@/lib/themes/stays";
import {
  readableOn,
  safeAccent,
  safeImageUrl,
  type ItineraryThemeProps,
} from "@/lib/themes/types";

const FALLBACK_ACCENT = "#6b2d4f";

const PRINT_CSS = `
@page { size: A4; margin: 14mm 0; }
@page :first { margin-top: 0; }
@media print { body { background: #fff; } }
`;

/**
 * Docket — the trip as a wallet of tickets, one per stay. The strip under the
 * title is the trip to scale: each stay is as wide as its nights, and tapping
 * one goes there. The agency's accent is only ever a surface, never text, so
 * any brand colour stays readable.
 */
export function DocketTheme({ blocks, branding }: ItineraryThemeProps) {
  const accent = safeAccent(branding.accentColor) ?? FALLBACK_ACCENT;
  const logo = safeImageUrl(branding.logoUrl);
  const stays = groupStays(blocks);
  const facts = [
    `${blocks.nightsTotal} nights, ${blocks.days.length} days`,
    blocks.pax,
    blocks.hotelCategory && `${blocks.hotelCategory} hotels`,
  ].filter(Boolean);

  const style = {
    "--accent-bg": accent,
    "--on-accent": readableOn(accent),
    fontFamily: "var(--font-doc-body), sans-serif",
  } as CSSProperties;

  return (
    <div
      style={style}
      className={`${docDisplay.variable} ${docBody.variable} min-h-screen bg-[#e6ebf0] text-[17px] leading-relaxed text-[#1d2536] [print-color-adjust:exact] print:bg-white`}
    >
      {/* Colour runs to the paper's edge on page one; later pages get air. */}
      <style>{PRINT_CSS}</style>
      <header className="bg-(--accent-bg) text-(--on-accent)">
        <div className="mx-auto max-w-[760px] px-5 pt-6 pb-24 sm:px-8">
          <div className="flex min-h-10 items-center">
            {logo ? (
              <img
                src={logo}
                alt={branding.agencyName}
                className="max-h-12 max-w-[180px] rounded bg-white object-contain p-1.5"
              />
            ) : (
              <p className="font-semibold">{branding.agencyName}</p>
            )}
          </div>

          <h1 className="mt-14 font-(family-name:--font-doc-display) text-[clamp(2.4rem,9vw,4.25rem)] leading-[1.04] font-medium text-balance">
            {blocks.tripTitle}
          </h1>
          <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-1">
            {facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        </div>
      </header>

      <main className="mx-auto -mt-14 max-w-[760px] px-3 pb-14 sm:px-8">
        {stays.length > 1 && <RouteStrip stays={stays} />}

        {stays.map((stay, i) => (
          <StayTicket
            key={i}
            id={stayId(i)}
            stay={stay}
            nightsTotal={blocks.nightsTotal}
          />
        ))}

        {blocks.inclusions.length > 0 && (
          <section className="mt-8 break-inside-avoid px-3 sm:px-8">
            <h2 className="font-(family-name:--font-doc-display) text-[1.75rem] font-medium">
              What&apos;s included
            </h2>
            <ul className="mt-3 grid gap-x-8 gap-y-1.5 sm:grid-cols-2">
              {blocks.inclusions.map((item) => (
                <li key={item} className="flex gap-3">
                  <span
                    aria-hidden
                    className="mt-[0.6em] size-2 shrink-0 rounded-full bg-(--accent-bg)"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      <Contact branding={branding} />
    </div>
  );
}

const stayId = (i: number) => `stay-${i + 1}`;
const nightsLabel = (n: number) => `${n} night${n === 1 ? "" : "s"}`;

function RouteStrip({ stays }: { stays: Stay[] }) {
  return (
    <nav
      aria-label="Trip route"
      className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-white p-1.5 shadow-sm"
    >
      {stays.map((stay, i) => (
        <a
          key={i}
          href={`#${stayId(i)}`}
          style={{ flexGrow: Math.max(stay.nights, 1), flexBasis: 0 }}
          className="min-w-max rounded-lg bg-[#e6ebf0] px-3 py-2 leading-tight outline-offset-2 transition-colors hover:bg-[#d6dee6] focus-visible:outline-2 focus-visible:outline-[#1d2536]"
        >
          <span className="block font-semibold">{stay.place}</span>
          <span className="text-[15px] text-[#4d586b]">
            {nightsLabel(stay.nights)}
          </span>
        </a>
      ))}
    </nav>
  );
}

function StayTicket({
  id,
  stay,
  nightsTotal,
}: {
  id: string;
  stay: Stay;
  nightsTotal: number;
}) {
  return (
    <section
      id={id}
      className="mb-4 scroll-mt-4 overflow-hidden rounded-xl bg-white shadow-sm print:shadow-none"
    >
      <div className="break-inside-avoid break-after-avoid px-5 pt-6 pb-5 sm:px-8 print:pb-0">
        <h2 className="font-(family-name:--font-doc-display) text-[2.1rem] leading-tight font-medium">
          {stay.place}
        </h2>
        <p className="mt-1 text-[#4d586b]">
          {nightsLabel(stay.nights)}
          {stay.hotels.length > 0 && ` at ${stay.hotels.join(", then ")}`}
        </p>
      </div>

      {/* The tear line between a ticket's stub and its body. */}
      <div aria-hidden className="relative h-5 print:hidden">
        <span className="absolute top-0 -left-2.5 size-5 rounded-full bg-[#e6ebf0]" />
        <span className="absolute top-0 -right-2.5 size-5 rounded-full bg-[#e6ebf0]" />
        <span className="absolute inset-x-5 top-1/2 border-t-2 border-dashed border-[#cbd4dd]" />
      </div>

      <ol className="px-5 pb-3 sm:px-8">
        {stay.days.map((day) => (
          <li key={day.dayNumber} className="py-5">
            <h3 className="w-fit break-after-avoid rounded-full bg-(--accent-bg) px-3.5 py-0.5 font-semibold text-(--on-accent)">
              Day {day.dayNumber}
              {day.dayNumber > nightsTotal && ", departure"}
            </h3>

            {day.blocks.length === 0 ? (
              <p className="mt-3 text-[#4d586b]">
                Your travel agent will confirm this day&apos;s plan.
              </p>
            ) : (
              <ul className="mt-4 space-y-6">
                {day.blocks.map((block, i) => (
                  <li key={i} className="break-inside-avoid">
                    <div className="gap-6 sm:grid sm:grid-cols-[96px_1fr]">
                      <p className="text-[#4d586b]">{block.time}</p>
                      <div>
                        <h4 className="text-[1.15rem] leading-snug font-semibold">
                          {block.title}
                        </h4>
                        {block.body && (
                          <p className="mt-1 max-w-[60ch] whitespace-pre-line">
                            {block.body}
                          </p>
                        )}
                        <Photos images={block.images} title={block.title} />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Photos({ images, title }: { images?: string[]; title: string }) {
  const urls = (images ?? []).map(safeImageUrl).filter((u) => u !== null);
  if (urls.length === 0) return null;

  return (
    <div className="mt-3 grid grid-cols-2 gap-1.5 overflow-hidden rounded-lg print:grid-cols-3">
      {urls.map((url, i) => (
        <img
          key={url}
          src={url}
          alt={i === 0 ? title : ""}
          loading="lazy"
          className={
            i === 0 && urls.length !== 2
              ? "col-span-2 aspect-[16/9] w-full object-cover print:col-span-1 print:aspect-[4/3]"
              : "aspect-[4/3] w-full object-cover"
          }
        />
      ))}
    </div>
  );
}

function Contact({ branding }: Pick<ItineraryThemeProps, "branding">) {
  const phone = branding.contactPhone?.trim();
  const email = branding.contactEmail?.trim();
  // WhatsApp needs the country code; without one the link opens a stranger.
  const whatsapp = phone?.startsWith("+") ? phone.replace(/\D/g, "") : null;
  const button =
    "rounded-full px-5 py-2.5 font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-current";

  return (
    <footer className="break-inside-avoid bg-(--accent-bg) text-(--on-accent)">
      <div className="mx-auto max-w-[760px] px-6 py-10 sm:px-16">
        <h2 className="font-(family-name:--font-doc-display) text-[1.75rem] leading-tight font-medium">
          {phone || email ? "Want something changed?" : branding.agencyName}
        </h2>
        {(phone || email) && (
          <>
            <p className="mt-1">Tell {branding.agencyName} what you have in mind.</p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              {whatsapp && (
                <a
                  href={`https://wa.me/${whatsapp}`}
                  className={`${button} bg-white text-[#1d2536]`}
                >
                  WhatsApp
                </a>
              )}
              {phone && (
                <a
                  href={`tel:${phone.replace(/[^\d+]/g, "")}`}
                  className={`${button} border border-current`}
                >
                  {phone}
                </a>
              )}
              {email && (
                <a
                  href={`mailto:${email}`}
                  className={`${button} border border-current break-all`}
                >
                  {email}
                </a>
              )}
            </div>
          </>
        )}
      </div>
    </footer>
  );
}
