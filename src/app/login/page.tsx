import type { Metadata } from "next";

import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = { title: "Sign in · Travezaar" };

const NOTICES: Record<string, string> = {
  no_tenant:
    "That account isn't attached to an agency yet. Run scripts/provision-tenant.mjs to create one.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const next =
    params.next?.startsWith("/") && !params.next.startsWith("//")
      ? params.next
      : "/trips/new";

  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col justify-center px-[18px] py-12">
      <p className="t-docket">
        Traveza<span className="text-stamp">a</span>r
      </p>
      <p className="t-stub mt-1 mb-6">Travel desk · agent sign-in</p>

      <LoginForm
        next={next}
        notice={params.error ? (NOTICES[params.error] ?? null) : null}
      />
    </main>
  );
}
