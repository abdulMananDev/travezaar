"use client";

import type { BriefTemplate } from "@/lib/trip-brief/types";
import { cn } from "@/lib/utils";

type Props = {
  templates: BriefTemplate[];
  activeId: string | null;
  onPick: (template: BriefTemplate) => void;
};

/** Past briefs as coupon stubs — most recent first. */
export function TemplateStrip({ templates, activeId, onPick }: Props) {
  return (
    <section className="mb-7">
      <p className="t-stub mb-2">Start from a past trip</p>

      {templates.length === 0 ? (
        <p className="t-body">
          No past trips yet — your first brief becomes a template here.
        </p>
      ) : (
        <div className="-mx-[18px] flex gap-2 overflow-x-auto px-[18px] pb-1">
          {templates.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={activeId === t.id}
              onClick={() => onPick(t)}
              className={cn(
                "focus-desk shrink-0 cursor-pointer rounded-sm border bg-card px-3 py-2 text-left transition-colors",
                activeId === t.id
                  ? "border-desk bg-desk/[0.05]"
                  : "border-rule hover:border-rule-strong",
              )}
            >
              <b className="t-entry block text-[13.5px]">{t.label}</b>
              <small className="t-stub block text-[9.5px] tracking-[0.08em]">
                {t.meta || "no shape recorded"}
              </small>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
