"use client";

import { useState } from "react";

/** A live price: only the digits that changed roll, up in green or down in red. Still with "reduce motion". */
export function RollingPrice({ value, format }: { value?: number; format: (v: number) => string }) {
  const [last, setLast] = useState(value);
  const [dir, setDir] = useState<"up" | "down" | null>(null);
  if (value !== last) {
    setLast(value);
    setDir(value !== undefined && last !== undefined ? (value > last ? "up" : "down") : null);
  }
  if (value === undefined) return <>—</>;
  const text = format(value);
  return (
    <span className="tabular-nums">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {[...text].map((ch, i) => (
          // Keyed from the right by what it shows: an unchanged digit stays, a changed one is new and plays its roll.
          <span key={`${text.length - i}${ch}`} className={dir ? `roll-digit roll-${dir}` : "roll-digit"}>
            {ch}
          </span>
        ))}
      </span>
    </span>
  );
}
