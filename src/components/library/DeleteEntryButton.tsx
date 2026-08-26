"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";

import { cn } from "@/lib/utils";

type Props = {
  id: string;
  name: string;
  action: (formData: FormData) => Promise<void>;
};

/** Two-press delete — no dialog, but not a single stray tap either. */
export function DeleteEntryButton({ id, name, action }: Props) {
  const [armed, setArmed] = useState(false);

  return (
    <form action={action} onSubmit={() => setArmed(false)}>
      <input type="hidden" name="id" value={id} />
      <button
        type={armed ? "submit" : "button"}
        onClick={(e) => {
          if (!armed) {
            e.preventDefault();
            setArmed(true);
          }
        }}
        onBlur={() => setArmed(false)}
        aria-label={armed ? `Confirm removing ${name}` : `Remove ${name}`}
        className={cn(
          "focus-desk t-stub cursor-pointer rounded-sm border px-2.5 py-1.5 text-[9.5px] transition-colors",
          armed
            ? "border-warn bg-warn text-white"
            : "border-rule bg-card text-ink-soft hover:border-warn hover:text-warn",
          "[&_svg]:size-3",
        )}
      >
        {armed ? "Confirm" : <Trash2 />}
      </button>
    </form>
  );
}
