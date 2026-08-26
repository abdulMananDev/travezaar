import * as React from "react"

import { cn } from "@/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "field-sizing-content min-h-20 w-full rounded-sm border border-input bg-card px-3 py-2 text-[15px] text-ink transition-[color,box-shadow] outline-none",
        "placeholder:text-ink-soft/70",
        "focus-visible:border-desk focus-visible:ring-[3px] focus-visible:ring-desk/25",
        "aria-invalid:border-warn aria-invalid:ring-[3px] aria-invalid:ring-warn/20",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
