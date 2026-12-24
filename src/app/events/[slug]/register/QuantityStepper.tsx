"use client";

import React, { useId } from "react";
import { Minus, Plus } from "lucide-react";

/**
 * − n + for how many of one item, each button a 44px target. Used by an add-on
 * (RunnerAddOns.tsx) and by a category on a multi-category event
 * (CategoryPicker.tsx), whose row is too tight for the label above.
 */
export default function QuantityStepper({
  name,
  value,
  max,
  limit = max,
  inline = false,
  onChange,
}: {
  name: string;
  value: number;
  max: number;
  /** The rule the label states, when `max` is lower for now (few slots left). */
  limit?: number;
  /** The label beside the buttons rather than above them. */
  inline?: boolean;
  onChange: (next: number) => void;
}) {
  const labelId = useId();
  const step = "w-11 h-11 rounded-control border border-white/15 text-white flex items-center justify-center transition-colors hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed";
  return (
    <div className={inline ? "flex flex-wrap items-center gap-x-3 gap-y-2" : "input-group"}>
      <span className={`${inline ? "" : "block mb-2 "}text-sm text-secondary`} id={labelId}>
        Quantity <span className="text-secondary/70">(up to {limit})</span>
      </span>
      <div role="group" aria-labelledby={labelId} className="flex items-center gap-2">
        <button type="button" className={step} aria-label={`One fewer ${name}`} disabled={value <= 1} onClick={() => onChange(value - 1)}>
          <Minus size={16} aria-hidden="true" />
        </button>
        <span aria-live="polite" className="min-w-8 text-center font-bold text-white tabular-nums">
          {value}
        </span>
        <button type="button" className={step} aria-label={`One more ${name}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
          <Plus size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
