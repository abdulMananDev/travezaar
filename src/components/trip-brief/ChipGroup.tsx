"use client";

type SingleProps = {
  mode: "single";
  options: readonly string[];
  value: string | null;
  onChange: (value: string | null) => void;
};

type MultiProps = {
  mode: "multi";
  options: readonly string[];
  value: string[];
  onChange: (value: string[]) => void;
};

/**
 * Single-select chips toggle off when re-pressed, so an optional field can be
 * un-answered without spending a slot on a "none" chip.
 */
export function ChipGroup(props: SingleProps | MultiProps) {
  const isPressed = (option: string) =>
    props.mode === "single"
      ? props.value === option
      : props.value.includes(option);

  const toggle = (option: string) => {
    if (props.mode === "single") {
      props.onChange(props.value === option ? null : option);
      return;
    }
    props.onChange(
      props.value.includes(option)
        ? props.value.filter((v) => v !== option)
        : [...props.value, option],
    );
  };

  return (
    <div className="flex flex-wrap gap-[7px]">
      {props.options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={isPressed(option)}
          onClick={() => toggle(option)}
          className="chip focus-desk"
        >
          {option}
        </button>
      ))}
    </div>
  );
}
