"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const TABS = [
  { href: "/trips", label: "Trips" },
  { href: "/library/hotels", label: "Hotels" },
  { href: "/library/activities", label: "Activities" },
] as const;

export function AppNav() {
  const pathname = usePathname();

  return (
    <nav className="mt-2.5 flex gap-1.5">
      {TABS.map((tab) => {
        const active = pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "t-stub rounded-t-sm border-b-2 px-3 py-1.5 text-[11px] transition-colors",
              active
                ? "border-stamp text-paper"
                : "border-transparent text-paper/55 hover:text-paper/85",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
