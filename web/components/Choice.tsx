"use client";

import { useApp } from "@/lib/app-context";
import type { Option } from "@/lib/types";

/** Single-choice question. After grading, shows which option was right. */
export function Choice({ name, options, value, onChange, correct, disabled, legend }: {
  name: string; options: Option[]; value: string | null; onChange: (v: string) => void;
  correct?: string | null; disabled?: boolean; legend: string;
}) {
  const { pick } = useApp();
  return (
    <fieldset>
      <legend className="sr-only">{legend}</legend>
      <div className="space-y-2">
        {options.map((o) => {
          const graded = correct != null;
          const isRight = graded && o.id === correct;
          const isWrongPick = graded && o.id === value && o.id !== correct;
          return (
            <label key={o.id}
              className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-[var(--radius-field)] border-[1.5px] px-4 py-3 ${
                isRight ? "border-clear bg-clear-soft" : isWrongPick ? "border-danger bg-danger-soft"
                : value === o.id ? "border-brand bg-accent-soft ring-1 ring-brand" : "border-line-strong/40 bg-felt hover:border-brand-2"} ${disabled ? "cursor-default" : ""}`}>
              <input type="radio" name={name} value={o.id} checked={value === o.id} disabled={disabled}
                onChange={() => onChange(o.id)} className="mt-1 h-4 w-4 accent-[var(--color-ink)]" />
              <span className="flex-1">{pick(o.text)}</span>
              {isRight && <span className="text-sm font-semibold text-clear">✓</span>}
              {isWrongPick && <span className="text-sm font-semibold text-danger">✗</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
