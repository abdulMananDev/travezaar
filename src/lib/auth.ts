import { redirect } from "next/navigation";

import type { ProfileRow, TenantRow } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

export type Session = { profile: ProfileRow; tenant: TenantRow };

/**
 * Resolves the signed-in agent and their agency. Every tenant-scoped query
 * still goes through RLS — this is for knowing *which* tenant to write, not
 * for authorising reads.
 */
export async function requireSession(): Promise<Session> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("profiles")
    .select("*, tenants(*)")
    .eq("id", user.id)
    .single<ProfileRow & { tenants: TenantRow | null }>();

  if (error || !data?.tenants) {
    // Authenticated but unprovisioned: no profile row, or no agency attached.
    redirect("/login?error=no_tenant");
  }

  const { tenants, ...profile } = data;
  return { profile, tenant: tenants };
}
