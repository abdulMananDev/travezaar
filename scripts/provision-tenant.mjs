/**
 * Creates an agency (tenant) and its first owner account.
 *
 * RLS deliberately makes profiles.tenant_id non-self-assignable, so signing up
 * through the app leaves a user with no agency attached. Provisioning has to
 * happen with the service-role key, which is exactly what this script is for.
 *
 * Usage:
 *   node --env-file=.env scripts/provision-tenant.mjs "Agency Name" email@example.com password
 *
 * Safe to re-run: an existing auth user is reused, and an existing profile is
 * left alone rather than repointed at a new tenant.
 *
 * The service-role client is built inline here on purpose. There is no shared
 * admin client in src/ — see the note at the top of src/lib/supabase/server.ts
 * before adding one.
 */
import { createClient } from "@supabase/supabase-js";

const [, , agencyName, email, password] = process.argv;

if (!agencyName || !email || !password) {
  console.error(
    'Usage: node --env-file=.env scripts/provision-tenant.mjs "Agency Name" email password',
  );
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Did you pass --env-file=.env?",
  );
  process.exit(1);
}

if (password.length < 8) {
  console.error("Password must be at least 8 characters.");
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const slug = agencyName
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "")
  .slice(0, 40);

// --- 1. auth user -----------------------------------------------------------
let userId;

const created = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true, // no inbox round-trip for the first account
});

if (created.error) {
  // Already registered — find them instead of failing the whole run.
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 200 });
  if (error) exit("Couldn't list users", error);

  const existing = data.users.find(
    (u) => u.email?.toLowerCase() === email.toLowerCase(),
  );
  if (!existing) exit("Couldn't create or find the user", created.error);

  userId = existing.id;
  console.log(`· auth user already existed, reusing ${email}`);
} else {
  userId = created.data.user.id;
  console.log(`· created auth user ${email}`);
}

// --- 2. profile guard -------------------------------------------------------
const { data: existingProfile } = await admin
  .from("profiles")
  .select("tenant_id, tenants(name)")
  .eq("id", userId)
  .maybeSingle();

if (existingProfile) {
  console.log(
    `\n${email} is already attached to "${existingProfile.tenants?.name ?? existingProfile.tenant_id}".`,
  );
  console.log("Nothing to do — sign in at /login.");
  process.exit(0);
}

// --- 3. tenant --------------------------------------------------------------
const { data: tenant, error: tenantError } = await admin
  .from("tenants")
  .insert({ name: agencyName, slug })
  .select("id, name, slug")
  .single();

if (tenantError) exit("Couldn't create the tenant", tenantError);
console.log(`· created tenant "${tenant.name}" (${tenant.slug})`);

// --- 4. profile -------------------------------------------------------------
const { error: profileError } = await admin.from("profiles").insert({
  id: userId,
  tenant_id: tenant.id,
  email,
  role: "owner",
});

if (profileError) {
  // Don't leave an orphan agency behind if this half fails.
  await admin.from("tenants").delete().eq("id", tenant.id);
  exit("Couldn't create the profile (tenant rolled back)", profileError);
}

console.log(`· created owner profile for ${email}`);
console.log(`\nDone. Sign in at http://localhost:3000/login`);

function exit(message, error) {
  console.error(`\n${message}: ${error.message ?? error}`);
  process.exit(1);
}
