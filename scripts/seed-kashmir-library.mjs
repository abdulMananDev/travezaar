/**
 * Seeds a starter activity library for Srinagar and Pahalgam so the renderer
 * has something real to ground against.
 *
 *   node --env-file=.env scripts/seed-kashmir-library.mjs [--tenant <slug>]
 *
 * IMPORTANT: descriptions here become the AI's ground truth — generation quotes
 * from them and is forbidden from adding anything else. They are deliberately
 * written without durations, distances or prices, because those vary by
 * operator and season and a wrong one would be repeated verbatim into a client
 * itinerary. The minimum ages are conservative placeholders; confirm each one
 * against your actual operator before sending anything to a client.
 *
 * Safe to re-run: existing (tenant, name, city) rows are skipped.
 */
import { createClient } from "@supabase/supabase-js";

const ACTIVITIES = [
  // --- Srinagar -----------------------------------------------------------
  {
    name: "Shikara ride on Dal Lake",
    city: "Srinagar",
    description:
      "Traditional wooden boat ride across Dal Lake, past the floating gardens and houseboat rows. Calm water, suitable for all ages.",
    min_age: null,
  },
  {
    name: "Mughal Gardens — Nishat and Shalimar",
    city: "Srinagar",
    description:
      "Terraced Mughal-era gardens on the eastern shore of Dal Lake, laid out around water channels and chinar trees. Mostly level walking with some steps between terraces.",
    min_age: null,
  },
  {
    name: "Old City heritage walk",
    city: "Srinagar",
    description:
      "Walking route through the old quarter taking in Jamia Masjid, the timber-and-brick lanes around Zaina Kadal, and the copperware and papier-mache workshops.",
    min_age: null,
  },
  {
    name: "Floating vegetable market",
    city: "Srinagar",
    description:
      "Pre-dawn market held on the water at Dal Lake, where growers trade produce boat to boat. Requires a very early start.",
    min_age: null,
  },
  {
    name: "Pari Mahal",
    city: "Srinagar",
    description:
      "Terraced pavilion above Chashme Shahi with a wide view over Dal Lake and the city. Reached by road, then a short climb between terraces.",
    min_age: null,
  },
  {
    name: "Shankaracharya Temple",
    city: "Srinagar",
    description:
      "Hilltop temple above the city, reached by a long flight of stone steps from the car park. Not suitable for guests with limited mobility.",
    min_age: null,
  },

  // --- Pahalgam -----------------------------------------------------------
  {
    name: "Betaab Valley",
    city: "Pahalgam",
    description:
      "Meadow valley enclosed by pine slopes with the Lidder running through it. Level paths and open lawns; popular with families.",
    min_age: null,
  },
  {
    name: "Aru Valley",
    city: "Pahalgam",
    description:
      "Alpine meadow village upstream of Pahalgam, used as the starting point for local walks and pony routes.",
    min_age: null,
  },
  {
    name: "Chandanwari",
    city: "Pahalgam",
    description:
      "Point where the Lidder valley narrows below the snow line, reached by road from Pahalgam. Snow patches remain into early summer.",
    min_age: null,
  },
  {
    name: "Baisaran meadow pony ride",
    city: "Pahalgam",
    description:
      "Pine-ringed meadow above the town, reached on horseback along a forest track. Guided ponies; a handler walks with each animal.",
    min_age: 6,
  },
  {
    name: "Lidder River rafting",
    city: "Pahalgam",
    description:
      "Guided raft run on the Lidder with helmets and life jackets provided by the operator. Cold water year-round.",
    min_age: 12,
  },
  {
    name: "Kolahoi Glacier trek",
    city: "Pahalgam",
    description:
      "Multi-stage guided trek from Aru towards the Kolahoi glacier, at altitude and over rough ground. For fit, experienced walkers only.",
    min_age: 14,
  },
];

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing Supabase env. Did you pass --env-file=.env?");
  process.exit(1);
}

const admin = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const slugArg = process.argv.indexOf("--tenant");
const wantedSlug = slugArg > -1 ? process.argv[slugArg + 1] : null;

const { data: tenants, error: tenantError } = await admin
  .from("tenants")
  .select("id, name, slug")
  .order("created_at");

if (tenantError) {
  console.error("Couldn't read tenants:", tenantError.message);
  process.exit(1);
}

const tenant = wantedSlug
  ? tenants.find((t) => t.slug === wantedSlug)
  : tenants[0];

if (!tenant) {
  console.error(
    wantedSlug
      ? `No tenant with slug "${wantedSlug}".`
      : "No tenants exist. Run scripts/provision-tenant.mjs first.",
  );
  process.exit(1);
}

console.log(`Seeding activities into "${tenant.name}" (${tenant.slug})\n`);

const { data: existing } = await admin
  .from("activities")
  .select("name, city")
  .eq("tenant_id", tenant.id);

const seen = new Set(
  (existing ?? []).map((a) => `${a.name.toLowerCase()}|${a.city.toLowerCase()}`),
);

const rows = ACTIVITIES.filter(
  (a) => !seen.has(`${a.name.toLowerCase()}|${a.city.toLowerCase()}`),
).map((a) => ({ ...a, tenant_id: tenant.id, images: [] }));

const skipped = ACTIVITIES.length - rows.length;

if (rows.length === 0) {
  console.log(`Nothing to add — all ${ACTIVITIES.length} already present.`);
  process.exit(0);
}

const { error } = await admin.from("activities").insert(rows);
if (error) {
  console.error("Insert failed:", error.message);
  process.exit(1);
}

for (const r of rows) {
  console.log(
    `  + ${r.city.padEnd(10)} ${r.name}${r.min_age != null ? `  (${r.min_age}+)` : ""}`,
  );
}
console.log(
  `\nAdded ${rows.length}${skipped ? `, skipped ${skipped} already present` : ""}.`,
);
console.log(
  "Review the descriptions and minimum ages at /library/activities — they are\nwhat generation quotes from, and the ages are placeholders.",
);
