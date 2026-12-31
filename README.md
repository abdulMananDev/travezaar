# Travezaar

AI-assisted itinerary creator for travel agents. See `CLAUDE.md` for the
product brief and the architecture decisions that are not up for re-litigation.

## Setup

```bash
npm install
cp .env.example .env         # fill in Supabase + Gemini keys
npm run dev
```

Apply the schema to a Supabase project:

```bash
for f in supabase/migrations/*.sql; do psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"; done
```

Then create an agency and its first owner account. RLS makes
`profiles.tenant_id` non-self-assignable, so signing up through the app is
not enough on its own — this runs with the service-role key:

```bash
node --env-file=.env scripts/provision-tenant.mjs "Agency Name" you@example.com yourpassword
```

Sign in at `/login`. To regenerate DB types after a schema change:

```bash
npx supabase gen types typescript --linked > src/lib/database.types.ts
```

## Layout

```
src/app/                 Next.js App Router (agent app + /i/<slug> live links)
src/lib/schemas.ts       ItineraryBlocks + content library contracts
src/lib/trip-brief/      TripBrief schema, chip options, templates, hotel search
src/lib/ai/              Gemini draft pipeline + server-side grounding
src/components/trip-brief/  The brief form and its parts
src/components/library/  Hotel + activity manual entry and lists
src/lib/database.types.ts  DB types (regenerate after schema changes)
src/lib/supabase/        browser + server clients and middleware (no admin client)
scripts/                 provision-tenant.mjs (agency + owner bootstrap)
supabase/migrations/     SQL schema, RLS policies, seed themes
```

## Multi-tenancy

Every content row carries `tenant_id`. RLS scopes reads and writes to
`public.current_tenant_id()`, which resolves the caller's tenant from
`profiles`. Anonymous users can't read itineraries or tenants at all: the live
link calls `get_published_itinerary(slug)`, which returns one published trip with
`agentNotes` and other agent-only fields left out.

Provisioning a tenant and its first profile writes to `profiles.tenant_id`,
which is deliberately not self-assignable under RLS, so it has to run outside
RLS — see `scripts/provision-tenant.mjs`.

There is no importable service-role client in `src/`, on purpose: it would be
a standing invitation to bypass RLS from a route rather than fix a policy. Code
that genuinely needs it should build one inside the function that needs it and
export the function. See the note at the top of `src/lib/supabase/server.ts`.

## Generation

`POST /api/generate` takes a TripBrief and returns grounded ItineraryBlocks,
saving the brief and a draft itinerary. Three gates, in order:

1. Gemini structured output constrains the **shape**
2. `itineraryBlocksSchema` (zod) rejects anything still malformed
3. `src/lib/ai/ground.ts` decides what the model was **allowed to say**

Only the third is trusted. It rebuilds the day spine from the brief, drops any
hotel not in the library or the brief, filters inclusions to the brief plus
library hotels, and enforces activity age gates against `min_age` — including
removing an age-gated activity from inclusions even when the client asked for
it by name. Everything it strips becomes an `agentNotes` line.

Each block also carries a `ref` naming the library or brief entry it is about.
Refs that don't resolve, and proper names in the prose that nothing in the input
accounts for (`src/lib/ai/names.ts`), flag the day. The name check is a
capitalisation heuristic: it flags for review and can miss lower-case names.

`POST /api/revise` takes a trip id and an instruction and returns only the days
that should change; nothing is stored until the agent accepts. It uses the same
grounding rules, and also allows what the agent has already checked or names in
the instruction.

Days are one per night plus a departure day. Drafts and revisions are rate limited per agency
through Upstash, which is required in production (see `.env.example`).

Model is `gemini-3.6-flash`, overridable with `GEMINI_MODEL`. Note that
`gemini-2.5-*` is retired for new API keys.

## Deferred

PDF import for onboarding is explicitly out (see CLAUDE.md). The cold-start
answer for now is manual entry plus cloning a past brief as a template. No
file-upload or parsing code exists in this repo, deliberately.

## Status

- [x] 1. Repo scaffold: Next.js + Tailwind v4 + shadcn-ready + Supabase clients
- [x] 2. DB schema: tenants, profiles, hotels, activities, trip_briefs,
      itineraries (+ versions), themes, with RLS
- [x] 3. Trip brief form (schema-driven, one screen, /trips/new)
- [x] 4. Content library: manual entry + list (/library/hotels, /library/activities)
- [x] 5. AI generation endpoint (Gemini, grounded, schema-enforced)
- [x] 6. One theme rendered from ItineraryBlocks (Docket, at /i/<slug>)
- [x] 6a. Trips list, block editor with autosave, preview and publish (/trips)
- [x] 7. PDF export (`GET /trips/<id>/pdf` prints the preview page; see
      `src/lib/pdf.ts`. Mac and Windows need Chrome or Edge installed)
- [x] 8. Revision loop (instruction → suggested days → before/after → accept).
      `itinerary_versions` is still unused: undo covers the last change only
