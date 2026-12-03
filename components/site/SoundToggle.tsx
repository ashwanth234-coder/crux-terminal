"use client";

import { useSyncExternalStore } from "react";
import { setSoundOn, soundOn, subscribeSound } from "@/lib/sound";

/** The header's sound switch: off by default; on, a buy that fills ticks and a take profit chimes. */
export function SoundToggle({ className = "" }: { className?: string }) {
  const on = useSyncExternalStore(subscribeSound, soundOn, () => false);
  const label = on ? "Sound on: a tick when a buy fills, a chime when a take profit sells. Click to mute." : "Sound off. Click for a tick when a buy fills and a chime when a take profit sells.";
  return (
    <button
      type="button"
      onClick={() => setSoundOn(!on)}
      aria-pressed={on}
      aria-label={label}
      title={label}
      className={`h-9 w-9 place-items-center rounded-[4px] border transition-colors duration-150 ${on ? "border-signal/50 text-signal" : "border-line-2 text-dim hover:text-chrome"} ${className}`}
    >
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2.5 6h2.2L8 3.2v9.6L4.7 10H2.5z" />
        {on ? (
          <>
            <path d="M10.4 5.6a3.2 3.2 0 0 1 0 4.8" />
            <path d="M12.2 3.9a5.6 5.6 0 0 1 0 8.2" />
          </>
        ) : (
          <path d="M10.5 6l3 4M13.5 6l-3 4" />
        )}
      </svg>
    </button>
  );
}
