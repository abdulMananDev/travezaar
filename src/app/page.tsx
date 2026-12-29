import Link from "next/link";

import { signOut } from "@/app/login/actions";
import { createClient } from "@/lib/supabase/server";

const LINKS = [
  {
    href: "/trips",
    title: "Trips",
    body: "Every draft and published itinerary. Edit, publish and send them from here.",
  },
  {
    href: "/trips/new",
    title: "New trip brief",
    body: "Ten fields, one screen, under 90 seconds. Clone a past trip to go faster.",
  },
  {
    href: "/library/hotels",
    title: "Hotels",
    body: "The properties generation is allowed to use. Nothing outside this list gets described.",
  },
  {
    href: "/library/activities",
    title: "Activities",
    body: "What you actually sell, with the age limits that gate them.",
  },
] as const;

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main className="mx-auto max-w-[680px] px-[18px] py-14">
      <p className="t-docket">
        Traveza<span className="text-stamp">a</span>r
      </p>
      <h1 className="t-page mt-3 text-[38px]">Travel desk</h1>
      <p className="t-body mt-2 max-w-prose">
        Brief in, itinerary out, revisions in seconds.
      </p>

      <div className="mt-9 space-y-2">
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="focus-desk block rounded-sm border border-rule border-l-[3px] border-l-desk bg-card p-4 transition-colors hover:border-rule-strong hover:border-l-desk"
          >
            <h2 className="t-entry">{link.title}</h2>
            <p className="t-body mt-1">{link.body}</p>
          </Link>
        ))}
      </div>

      <div className="mt-8 flex items-center gap-3 border-t border-rule pt-4">
        {user ? (
          <>
            <p className="t-stub flex-1">Signed in as {user.email}</p>
            <form action={signOut}>
              <button
                type="submit"
                className="focus-desk t-stub cursor-pointer rounded-sm border border-rule bg-card px-3 py-1.5 transition-colors hover:border-warn hover:text-warn"
              >
                Sign out
              </button>
            </form>
          </>
        ) : (
          <Link
            href="/login"
            className="t-stub text-desk hover:underline"
          >
            Sign in →
          </Link>
        )}
      </div>
    </main>
  );
}
