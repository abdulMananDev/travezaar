# Travezaar — build plan

What to build next, in order. `CLAUDE.md` holds the product rules and always
wins; this file holds the work.

**How to use it:** ask Claude to "build step 2 of PLAN.md". One step per pull
request. Tick the boxes and note any decision that changed as part of that work.

## Goal

An agency with a folder of old itineraries sends its first good trip the day it
joins, without typing its library in by hand.

## Rules for every step

- AI suggests, the agent approves. Nothing from AI is saved or sent unreviewed.
- Anything the AI states must be traceable to its input, and checked in code
  (`src/lib/ai/ground.ts`), not only asked for in a prompt.
- Every AI endpoint has its own limit in `src/lib/rate-limit.ts`.
- Every new table has `tenant_id` and RLS. Clients never read tables directly;
  they go through a function such as `get_published_itinerary`.
- Never commit a real client's itinerary, message or contact details.

---

## Step 0 — Settle the base

- [ ] Merge PR #1 and deploy it; export one PDF from the deployed site
- [ ] Try 10–15 real drafts and revisions; write down what the AI gets wrong
- [ ] Add a test runner with tests for grounding, unknown names and rate limits
- [ ] Run typecheck, lint, tests and build on every pull request

**Done when** a broken grounding rule fails a check before it can be merged.

## Step 1 — Fixes that affect every trip

- [ ] **Library lookup drops entries.** `src/lib/ai/library.ts` takes the first
      14 hotels and 30 activities *by name across all cities*. In a bigger
      library, later names never reach the AI, and an activity the client asked
      for can miss its age check. Always include what the brief names, then fill
      the remaining places evenly per stop.
- [ ] **Dates on each day.** The form asks for dates but the client page and PDF
      never show them. Add an optional `startDate` to `ItineraryBlocks`, editable
      in the editor, and add it to `get_published_itinerary` (new migration).
- [ ] **Return date worked out from the nights**, so the two can't disagree.
- [ ] **"Couldn't say it in a field?" becomes "Special notes"** and is sent to
      the AI. Today those notes are stored and ignored.
- [ ] **Hide the timer.** Keep measuring `secondsToComplete`; agents don't need
      to watch it.

**Done when** an age-restricted activity is caught in a library of 200, and a
trip starting 3 May shows "3 May" on day 1 in the link and the PDF.

## Step 2 — Library ready for volume

- [ ] Edit hotels and activities (today they can only be added or deleted)
- [ ] List first, with the add form behind a button
- [ ] Mark activities whose minimum age nobody has confirmed. A blank age
      currently means "no limit", which is unsafe for imported entries

**Done when** an agent can correct any entry without deleting it.

## Step 3 — Trip templates

"Start from a past trip" copies only the form answers. A template keeps the
day-by-day plan too.

- [ ] New `trip_templates` table: label, trip type, and blocks without client,
      travellers, dates or agent notes. Separate from `itineraries`, so a
      template can never be published by mistake
- [ ] "Save as template" on any trip; rename and delete
- [ ] Choose a template when starting a trip, then enter client, travellers,
      dates and nights
- [ ] **Same route and nights:** copy the plan with no AI call, so it is instant
      and predictable. **Different:** AI adapts it, with the template as allowed
      source material
- [ ] Both paths run the full checks. Child ages are always asked again, and
      "must avoid" is shown as something to check when the plan was copied

**Done when** a 5-night family template becomes a 7-night trip for a new client,
with no trace of the old client and age limits rechecked.

## Step 4 — Import past itineraries

### Try it first

- [ ] Collect 5–10 real itineraries from different agencies, with client names,
      phone numbers and prices removed. Keep them out of the repo
- [ ] Measure how many hotels, activities and days come out right

**Go ahead if** about 8 in 10 items need no correction. Otherwise stop and
rethink: correcting bad imports is slower than typing.

### Flow

1. Agent picks PDFs (up to 10) or pastes text.
2. The browser extracts the text and removes emails, phone numbers and prices.
   The agent sees what will be sent and can remove names.
3. AI turns each file into hotels, activities and one trip template.
4. Agent reviews on one screen: accept, edit or skip each item.
5. Accepted items are saved together; everything else is discarded.

### Build

- [ ] PDF text and pasted text. Canva exports to PDF; Word users save as PDF.
      Add Word files only if agents ask
- [ ] `POST /api/import`, one file per call, with its own rate limit
- [ ] Code checks: every hotel, activity and place name must appear in the source
      text, and so must every number in a description. Failures are marked
- [ ] Minimum ages are never guessed; they arrive unconfirmed (step 2)
- [ ] Likely duplicates ("Vivanta Dal View" / "Hotel Vivanta, Dal View") are
      shown side by side; the default keeps the existing entry
- [ ] City spelling matched to cities already in the library
- [ ] A file with no readable text says so, and offers pasting instead

**Not included:** scans and photos, pictures taken from old files (the agency may
not own them), copying the old design, storing the original file.

**Done when** a new agency imports 5 files and starts a trip from one of them in
under 15 minutes.

## Step 5 — Photos and branding

- [ ] Upload photos to hotels, activities and single itinerary items
- [ ] Supabase Storage: agents write only to their own agency's folder; files are
      readable by link, because clients need to see them
- [ ] Resize in the browser before upload, which also removes location data
- [ ] "Add photos from library" in the editor: photos are copied when a trip is
      drafted, so older trips don't pick up new ones
- [ ] Settings page for owners: agency name, logo, colour, phone, email

**Done when** an owner can brand a trip and add photos without touching the
database.

## Step 6 — Paste a message to fill in the brief

- [ ] Paste a client's WhatsApp message or email; AI fills in the form
- [ ] Filled fields are marked, missing ones stay empty, and nothing is
      generated until the agent submits
- [ ] Child ages are filled only if the message states them

**Done when** a typical message fills at least 6 of the 10 fields correctly.

## Step 7 — Client replies and history

- [ ] **Version history** using the unused `itinerary_versions` table: save on
      publish and before each accepted AI change; view and restore
- [ ] **Client feedback:** approve, or request a change to a day, from the live
      link. Requests appear in the editor, ready to send to quick revisions
- [ ] **Link views:** first opened, last opened and which days. Ignore agents and
      WhatsApp's link preview, which opens every link that is sent

**Done when** a client's request becomes an accepted revision without retyping.

## Step 8 — Open sign-up

- [ ] Sign-up, password reset and team invites
- [ ] First-time set-up: branding, then import, then first trip
- [ ] Public landing page with a sample itinerary
- [ ] Privacy notice saying what is sent to the AI provider

**Done when** someone outside the team goes from sign-up to a sent trip unaided.

---

## Later, only if agencies ask

Word import, scanned files, the Atlas and Postcard themes, more languages, Word
export on a paid plan.

## Not planned

Pricing engine, supplier booking, payments, CRM, client mobile app. See "Out
(v1)" in `CLAUDE.md`.

## Open questions

1. What do agencies' old itineraries look like: PDF, Word, Canva or WhatsApp?
   The plan assumes PDF and text cover most of them.
2. Can Gemini be used with client data under the account's current terms? Check
   before step 4.
3. Who are the 3–5 pilot agencies? Steps 4 to 7 should follow what they do.
