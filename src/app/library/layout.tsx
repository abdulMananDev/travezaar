import type { Metadata } from "next";

import { LibraryNav } from "@/components/library/LibraryNav";

export const metadata: Metadata = { title: "Content library · Travezaar" };

export default function LibraryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-[860px] px-[18px] pb-24">
      <header className="sticky top-0 z-20 -mx-[18px] mb-[26px] border-b-[3px] border-stamp bg-ink px-[18px] pt-3 pb-2.5 text-paper">
        <div className="flex items-baseline justify-between gap-3">
          <p className="t-docket">
            Traveza<span className="text-stamp">a</span>r · Library
          </p>
          <p className="t-stub text-[9px] text-paper/55">
            What the AI is allowed to use
          </p>
        </div>
        <LibraryNav />
      </header>

      {children}
    </div>
  );
}
