"use client";

import { TARGET_SECONDS } from "@/lib/trip-brief/schema";
import { cn } from "@/lib/utils";

type Props = {
  seconds: number;
  running: boolean;
};

/**
 * The clock isn't decoration. Sub-90s completion is the claim this form has to
 * keep making, so the agent watches the budget burn and we get the number back
 * in _meta.
 */
export function DocketHeader({ seconds, running }: Props) {
  const over = seconds > TARGET_SECONDS;
  const pct = Math.min(100, (seconds / TARGET_SECONDS) * 100);

  return (
    <header className="sticky top-0 z-20 -mx-[18px] mb-6 border-b-[3px] border-stamp bg-ink px-[18px] pt-3 pb-2.5 text-paper">
      <div className="flex items-baseline justify-between gap-3">
        <p className="t-docket">
          Traveza<span className="text-stamp">a</span>r · Trip brief
        </p>
        <p
          role="timer"
          aria-label="Time spent on this brief"
          className={cn("t-figure text-[15px]", over && "text-[#F0A58A]")}
        >
          {formatClock(seconds)}
        </p>
      </div>

      <div className="mt-2.5 h-[3px] overflow-hidden rounded-sm bg-paper/15">
        <i
          className={cn(
            "block h-full transition-[width] duration-1000 ease-linear",
            over ? "bg-[#C4553C]" : "bg-stamp",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>

      <p className="t-stub mt-2 text-[9px] text-paper/55">
        {running
          ? over
            ? "Over target — worth logging why below"
            : "Recording · target 90s"
          : "Timer starts on first entry · target 90s"}
      </p>
    </header>
  );
}

function formatClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
