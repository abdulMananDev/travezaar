import * as React from "react"

import { cn } from "@/lib/utils"

// App defaults live here, not at every call site: paper-white field, 38px,
// 15px text, desk-teal focus ring.
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-[38px] w-full min-w-0 rounded-sm border border-input bg-card px-3 py-1 text-[15px] text-ink transition-[color,box-shadow] outline-none",
        "selection:bg-desk selection:text-white placeholder:text-ink-soft/70",
        "focus-visible:border-desk focus-visible:ring-[3px] focus-visible:ring-desk/25",
        "aria-invalid:border-warn aria-invalid:ring-[3px] aria-invalid:ring-warn/20",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        "file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium",
        className
      )}
      {...props}
    />
  )
}

export { Input }
