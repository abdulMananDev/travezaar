import Link from "next/link";

import { AppNav } from "@/components/AppNav";

/** Sits inside a page column with 18px side padding. */
export function AppHeader({ section, aside }: { section: string; aside?: string }) {
  return (
    <header className="sticky top-0 z-20 -mx-[18px] mb-[26px] border-b-[3px] border-stamp bg-ink px-[18px] pt-3 pb-2.5 text-paper">
      <div className="flex items-baseline justify-between gap-3">
        <p className="t-docket">
          <Link href="/">
            Traveza<span className="text-stamp">a</span>r
          </Link>{" "}
          · {section}
        </p>
        {aside && <p className="t-stub text-[9px] text-paper/55">{aside}</p>}
      </div>
      <AppNav />
    </header>
  );
}
