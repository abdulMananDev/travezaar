"use client";

import { cn } from "@/lib/utils";

type Props = {
  label: string;
  htmlFor: string;
  hint?: string;
  optional?: boolean;
  error?: string;
  children: React.ReactNode;
  className?: string;
};

export function LibraryField({
  label,
  htmlFor,
  hint,
  optional,
  error,
  children,
  className,
}: Props) {
  return (
    <div className={cn("mb-[18px]", className)}>
      <label
        htmlFor={htmlFor}
        className="t-field mb-[7px]"
      >
        {label}
        {optional && (
          <span className="font-sans text-[13px] font-normal text-ink-soft">
            {" "}
            — optional
          </span>
        )}
      </label>
      {hint && <p className="t-body mt-[-3px] mb-2 text-[13px]">{hint}</p>}
      {children}
      {error && (
        <p className="t-stub mt-1.5 text-warn">{error}</p>
      )}
    </div>
  );
}
