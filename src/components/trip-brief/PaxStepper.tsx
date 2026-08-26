"use client";

import { Minus, Plus } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Props = {
  adults: number;
  childCount: number;
  /** null = "there is a child here whose age nobody has entered yet". */
  childAges: (number | null)[];
  onAdultsChange: (n: number) => void;
  onChildCountChange: (n: number) => void;
  onChildAgeChange: (index: number, age: number | null) => void;
  /** True once a submit has been attempted with a missing age. */
  invalid: boolean;
};

export function PaxStepper({
  adults,
  childCount,
  childAges,
  onAdultsChange,
  onChildCountChange,
  onChildAgeChange,
  invalid,
}: Props) {
  const missing = childAges.filter((a) => a == null).length;

  return (
    <div>
      <div className="flex flex-wrap gap-x-[22px] gap-y-3">
        <Stepper
          label="Adults"
          value={adults}
          min={1}
          onChange={onAdultsChange}
        />
        <Stepper
          label="Children"
          value={childCount}
          min={0}
          onChange={onChildCountChange}
        />
      </div>

      {childCount > 0 && (
        <div id="child-ages" className="mt-[10px]">
          <div className="flex flex-wrap gap-[7px]">
            {childAges.map((age, i) => (
              <Input
                key={i}
                type="number"
                min={0}
                max={17}
                inputMode="numeric"
                required
                placeholder="age"
                aria-label={`Child ${i + 1} age`}
                aria-invalid={invalid && age == null}
                value={age ?? ""}
                onChange={(e) =>
                  onChildAgeChange(
                    i,
                    e.target.value === ""
                      ? null
                      : clamp(parseInt(e.target.value, 10), 0, 17),
                  )
                }
                className={cn(
                  "tnum w-[62px] text-center",
                  age != null && "border-desk bg-desk/[0.04]",
                )}
              />
            ))}
          </div>

          {/*
            Age-gated activities are recommended off these numbers. A brief
            that reaches generation with children but no ages is the exact
            failure the dry run surfaced, so this blocks submit rather than
            warning.
          */}
          <p
            className={cn("t-stub mt-2", invalid && missing > 0 && "text-warn")}
          >
            {missing > 0
              ? `${missing} age${missing > 1 ? "s" : ""} still needed — activity age limits depend on this`
              : "Ages captured"}
          </p>
        </div>
      )}
    </div>
  );
}

function Stepper({
  label,
  value,
  min,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex items-center gap-[9px]">
      <span className="t-stub min-w-[54px]">{label}</span>
      <StepButton
        label={`Remove one ${label.toLowerCase().replace(/s$/, "")}`}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
      >
        <Minus />
      </StepButton>
      <output className="t-figure min-w-5 text-center">{value}</output>
      <StepButton
        label={`Add one ${label.toLowerCase().replace(/s$/, "")}`}
        onClick={() => onChange(value + 1)}
      >
        <Plus />
      </StepButton>
    </div>
  );
}

function StepButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "focus-desk flex size-8 cursor-pointer items-center justify-center rounded-sm border border-rule bg-card text-ink transition-colors",
        "hover:border-desk hover:text-desk",
        "disabled:pointer-events-none disabled:opacity-35",
        "[&_svg]:size-[15px]",
      )}
    >
      {children}
    </button>
  );
}

function clamp(n: number, min: number, max: number) {
  if (Number.isNaN(n)) return min;
  return Math.min(max, Math.max(min, n));
}
