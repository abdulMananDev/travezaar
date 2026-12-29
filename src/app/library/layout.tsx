import type { Metadata } from "next";

import { AppHeader } from "@/components/AppHeader";

export const metadata: Metadata = { title: "Content library · Travezaar" };

export default function LibraryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-[860px] px-[18px] pb-24">
      <AppHeader section="Library" aside="What the AI is allowed to use" />

      {children}
    </div>
  );
}
