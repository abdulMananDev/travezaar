"use client";

import { useState } from "react";
import { X } from "lucide-react";

import { Input } from "@/components/ui/input";

type Props = {
  /** Form field name; each tag is submitted as its own entry. */
  name: string;
  label: string;
  placeholder?: string;
  hint?: string;
};

/**
 * Tags are posted as repeated hidden inputs so the server action reads them
 * with formData.getAll(name) — no JSON blob to parse, and the form still works
 * as a plain form.
 */
export function TagInput({ name, label, placeholder, hint }: Props) {
  const [tags, setTags] = useState<string[]>([]);
  const [draft, setDraft] = useState("");

  const add = () => {
    const value = draft.trim();
    if (!value) return;
    if (tags.some((t) => t.toLowerCase() === value.toLowerCase())) {
      setDraft("");
      return;
    }
    setTags([...tags, value]);
    setDraft("");
  };

  return (
    <div>
      <label
        htmlFor={`${name}-input`}
        className="t-field mb-[7px]"
      >
        {label}
      </label>
      {hint && <p className="t-body mt-[-3px] mb-2 text-[13px]">{hint}</p>}

      {tags.map((tag) => (
        <input key={tag} type="hidden" name={name} value={tag} />
      ))}

      {tags.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-[7px]">
          {tags.map((tag) => (
            <li key={tag}>
              <button
                type="button"
                onClick={() => setTags(tags.filter((t) => t !== tag))}
                aria-label={`Remove ${tag}`}
                className="focus-desk flex cursor-pointer items-center gap-1.5 rounded-full border border-desk bg-desk px-3 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-desk-deep [&_svg]:size-3"
              >
                {tag}
                <X />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-[7px]">
        <Input
          id={`${name}-input`}
          type="text"
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Enter adds a tag; it must not submit the form mid-list.
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            }
          }}
          className="flex-1"
        />
        <button
          type="button"
          onClick={add}
          className="focus-desk cursor-pointer rounded-sm border border-dashed border-rule-strong px-3.5 text-[13px] font-medium text-desk transition-colors hover:bg-desk/5"
        >
          Add
        </button>
      </div>
    </div>
  );
}
