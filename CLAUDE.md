# Travezaar — Project Brief

AI-assisted itinerary creator for travel agents. Agent fills a short brief,
AI drafts a structured itinerary, agent edits, publishes as a live link +
PDF/DOCX export. Multi-tenant SaaS, one tenant per agency.

What to build next, step by step, is in `PLAN.md`. Read it before starting a
feature, and tick items off there.

## Core thesis (don't lose this while building)

The bottleneck isn't the first draft — it's the 3–6 client revision cycles
per trip, each currently 20–40 min of manual re-editing in Canva. Optimize
for **speed of revision**, not just speed of first generation. Every
architecture decision below exists to make "client wants day 4 lighter"
a 10-second operation.

## Non-negotiable architecture decisions

1. **Block renderer, not a canvas.** Itinerary = typed JSON blocks, not a
   free-form document. Themes = React components + design tokens, agent
   never touches layout directly. This is what makes AI regeneration
   possible at all — you cannot regenerate a canvas.
2. **AI drafts, structure constrains, agent approves.** The model never
   writes prose directly into the document. It only ever outputs the
   typed JSON schema below. A separate deterministic renderer turns JSON
   into HTML/PDF/DOCX. Never let AI output skip the schema.
3. **Grounded generation only.** The model may only use hotels/activities
   present in (a) the trip brief, or (b) the agency's own content library.
   It must never invent a hotel name, price, distance claim, or inclusion.
   Missing info → flag with `needsAgentInput: true` + a note in
   `agentNotes`, never a guess.
4. **Live link is the primary artifact. PDF/DOCX are secondary exports.**
   Links let edits propagate instantly and let the agent see engagement
   (which day the client re-read). PDF/DOCX exist because clients expect
   a WhatsApp-forwardable file — one-tap export, not the main product.
   DOCX in particular should probably sit behind a paid tier: once output
   is editable in Word, agents leave the platform's edit loop.
5. **Multi-tenant Postgres + Supabase Auth + RLS** — same shape as Sayline.
   Reuse that schema pattern wholesale rather than reinventing it.
6. **Cost discipline from day one**: cheap model for structured extraction,
   better model for prose/block generation, cache per-destination content
   aggressively. Apply the same token-capping discipline used on Sayline's
   embed widget.

## Data model (carried forward from the prototype — do not redesign)

### TripBrief (agent form output → AI input)

```ts
type TripBrief = {
  client: string | null;
  legs: {
    place: string;
    nights: number;
    hotel: string | null;
    hotelFromLibrary: boolean;
  }[];
  dates: { from: string | null; to: string | null };
  pax: { adults: number; children: number; childAges: number[] };
  tripType: string | null; // from schema-driven chip set, varies per trip type
  hotelCategory: string | null;
  pace: "Relaxed" | "Balanced" | "Packed" | null;
  mustInclude: string[];
  mustAvoid: string | null;
  budgetBand: string | null;
};
```

### AgencyContentLibrary (per-tenant, the actual moat)

```ts
type Hotel = {
  id;
  tenantId;
  name;
  city;
  category;
  description;
  images: string[];
  inclusions: string[];
};
type Activity = {
  id;
  tenantId;
  name;
  city;
  description;
  images: string[];
  minAge?: number;
};
```

Populate via: manual entry, parsing agent's past PDFs on onboarding, or a
shared base library agencies can clone from. Free-text hotel fields in the
form should resolve against this table, not stay as strings.

### ItineraryBlocks (AI output → renderer input — the contract that matters most)

```ts
type ItineraryBlocks = {
  tripTitle: string;
  client: string;
  pax: string;
  nightsTotal: number;
  hotelCategory: string;
  pace: string;
  days: {
    dayNumber: number;
    place: string;
    hotel: string | null;
    needsAgentInput?: boolean;
    blocks: { time: string; title: string; body: string }[];
  }[];
  inclusions: string[];
  agentNotes: string[]; // never shown to client — the guardrail surface
};
```

### AI generation contract (system prompt shape, already validated in this thread)

- Input: TripBrief + relevant slice of AgencyContentLibrary
- Output: ItineraryBlocks JSON only, matching the schema exactly
- Rule: only use hotels/activities present in the input; never invent
- Rule: missing info → `needsAgentInput: true` + note in `agentNotes`,
  never a guess (validated case: missing child ages should have blocked
  confident age-gated activity recommendations — it didn't in the dry run,
  fix this in the real prompt)

## Design tokens (from the validated HTML prototype — reuse in Tailwind config)

```
--ink:   #12242E   body text / headings
--desk:  #0E5C55   primary action, deep teal ("desk" = travel-desk feel)
--stamp: #D4761F   accent / eyebrow labels ("stamp" = visa/passport motif)
--paper: #F7F5EF   background
--card:  #FFFFFF
--rule:  #DCD7C9   hairlines
Fonts: Archivo (display/headings), IBM Plex Sans (body), IBM Plex Mono (labels/data)
```

Explicitly avoid the generic-AI-design defaults (cream+terracotta #D97757,
near-black+neon, broadsheet-hairlines) — see frontend-design skill notes.
The theme should feel like a travel-desk docket, not a SaaS dashboard.
This palette is a starting point for the _agent-facing app_; the 3
_client-facing itinerary themes_ need their own design pass — do not reuse
this palette for those without deliberately deciding to.

## Stack

- Next.js (App Router) + TypeScript + Tailwind + shadcn/ui
- Supabase (Postgres + Auth + RLS), Upstash Redis for rate limiting
- Playwright or Paged.js for HTML→PDF; `docx` (npm) for DOCX export
  (see /mnt/skills/public/docx/SKILL.md gotchas — page size, table widths,
  never use `\n`, PageBreak inside Paragraph, etc.)
- Images: agency-uploaded only for MVP. No scraped/Google images — real
  legal liability. Unsplash/Pexels API only as a fallback, not primary.

## MVP scope

**In:**

- Trip brief form (schema-driven, per trip-type variants, ~10 fields, <90s)
- Template start (clone a past trip's brief, prefilled)
- Hotel/activity autocomplete against agency library, with "add new" path
- AI generation → ItineraryBlocks JSON (grounded, schema-enforced)
- Block editor: reorder/edit days and blocks, no free canvas
- Natural-language revision ("make day 4 lighter") → diff → re-render
- 3 polished themes, agency logo/colors
- Publish: live link + PDF export + WhatsApp share card
- Agency content library CRUD (hotels, activities, images)

**Out (v1):**

- Costing/quotation engine
- Supplier/GDS integration
- CRM, payments, vouchers
- Client mobile app
- DOCX export (add later, paid tier)
- Corporate/MICE-specific form schema (start with Family/Honeymoon/Group)

## What's already been validated (don't re-litigate without new evidence)

- Trip brief form, single screen, ~10 fields, template-prefillable —
  completed in 47s in the dry run, under the 90s target.
- Two-stage generation (brief → AI blocks → deterministic render) works
  end-to-end; produced a clean DOCX from a real brief with zero invented
  facts, all hotels/inclusions traced to input.
- Gap: template prefill silently skipped the child-age stepper, so a
  Family brief reached generation with `children: 2, childAges: []`.
  Fix in the real form: age inputs should be required once children > 0,
  even when populated via template.

## First things to build, in order

1. Repo scaffold: Next.js + Tailwind + shadcn/ui + Supabase client
2. DB schema: tenants, users (RLS), hotels, activities, trip_briefs,
   itineraries (stores ItineraryBlocks JSON), themes
3. Trip brief form (port the validated HTML prototype's schema and UX
   into React — schema-driven rendering, not hardcoded fields)
4. Content library CRUD (agent adds hotels/activities before anything
   AI-related works — the library has to exist first)
5. AI generation endpoint: brief + library slice → ItineraryBlocks JSON,
   with the grounding + needsAgentInput rules enforced server-side, not
   just prompted for
6. One theme, rendered from ItineraryBlocks to HTML (live link) — get this
   working before PDF/DOCX
7. PDF export (Playwright print-to-PDF from the same themed HTML)
8. Revision loop: natural-language edit → diff against ItineraryBlocks →
   re-render

## Deferred (not MVP — revisit only with evidence)

- PDF import for onboarding: no longer deferred. The product owner chose to
  build it; see step 4 of `PLAN.md`. The original concerns still apply (layout
  variance, duplicate names, the need for a review screen), so it starts with a
  trial on real files and goes ahead only if extraction is accurate enough.

## Branding & images (tenant-level, set at onboarding)

tenants table gains: logo_url, accent_color, agency_name,
contact_email, contact_phone. Every client-facing theme (HTML + PDF)
reads these for header/footer/watermark. This is separate from theme
selection — branding is tenant identity, theme is layout structure.

ItineraryBlocks.days[].blocks[] gains an optional `images: string[]`
field. Default resolution: if a block references a library hotel/
activity, inherit its images unless overridden. Agents can also attach
ad-hoc images per block via a lightweight upload (Supabase Storage,
tenant-scoped bucket) for content with no library entry — not every
photo needs a hotel/activity behind it.

Reuse the "agency-uploaded only, no scraped images" rule from the
original brainstorm for both cases — legal liability, not a nice-to-have.
