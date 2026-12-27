"use client";

import { useRef, useState } from "react";
import type { TradeSide } from "@/components/coin/tradeSheet";

const KNOB = 56;

/**
 * Phones: slide to place the trade, so a stray tap never spends money. Enter or Space on the knob, and a screen
 * reader's activate, place it too. `onReady` runs as the finger lands: the trade is prepared while it slides.
 */
export function SlideToTrade({ side, label, disabled, busy, onReady, onDone }: { side: TradeSide; label: string; disabled: boolean; busy: boolean; onReady: () => void; onDone: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const from = useRef<number | null>(null);
  const [x, setX] = useState(0);
  const [held, setHeld] = useState(false);
  const room = () => Math.max(1, (track.current?.clientWidth ?? 0) - KNOB - 8);
  const off = disabled || busy;
  const end = (fire: boolean) => {
    if (from.current === null) return;
    from.current = null;
    setHeld(false);
    setX(0);
    if (fire) onDone();
  };
  return (
    <div ref={track} className={`relative h-16 select-none overflow-hidden rounded-full ${off ? "bg-panel-2" : side === "buy" ? "bg-up/15" : "bg-down/15"}`}>
      <span className={`pointer-events-none absolute inset-0 grid place-items-center pl-10 text-[17px] font-medium ${off ? "text-dim" : side === "buy" ? "text-up" : "text-down"}`}>{label}</span>
      <button
        type="button"
        disabled={off}
        aria-label={`${label}. Slide, or press Enter.`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          from.current = e.clientX;
          setHeld(true);
          onReady();
        }}
        onPointerMove={(e) => {
          if (from.current !== null) setX(Math.min(room(), Math.max(0, e.clientX - from.current)));
        }}
        onPointerUp={(e) => end(from.current !== null && e.clientX - from.current >= room() * 0.9)}
        onPointerCancel={() => end(false)}
        // Keyboards and screen readers "click" with no pointer (detail 0); a finger's own tap does nothing.
        onClick={(e) => e.detail === 0 && onDone()}
        style={{ transform: `translateX(${x}px)` }}
        className={`absolute left-1 top-1 grid h-14 w-14 touch-none place-items-center rounded-full text-void ${held ? "" : "transition-transform duration-200"} ${off ? "bg-raise text-dim" : side === "buy" ? "bg-up" : "bg-down"}`}
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </button>
    </div>
  );
}
