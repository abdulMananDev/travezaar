import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/lib/database.types";

/*
  There is deliberately no service-role client in src/.

  A standing, importable admin client is a shortcut: the next route that hits
  an awkward RLS case reaches for it instead of fixing the policy, and tenant
  isolation quietly stops being enforced by the database. Every route in this
  app uses the session-scoped client below, and RLS is what makes that safe.

  One case genuinely needs to bypass RLS: tenant provisioning
  (profiles.tenant_id is not self-assignable). Published itineraries do not —
  /i/<slug> calls get_published_itinerary(), which returns one trip by slug with
  the agent-only fields already removed.

  If another case appears, instantiate the service-role client *inside* the
  function that needs it and export the function, never the client. Do not restore lib/supabase/admin.ts.
  Provisioning currently lives in scripts/provision-tenant.mjs, which builds
  its own client inline for exactly this reason.
*/

/** Request-scoped client. Runs as the signed-in user, so RLS applies. */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component; the middleware refreshes sessions.
          }
        },
      },
    },
  );
}
