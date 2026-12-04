"use client";

import { useState } from "react";

/** A steady hue from the coin's address (or name): the same coin always gets the same color. */
function hueOf(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h % 360;
}

/**
 * A coin's round picture in lists. Many brand-new coins have no picture anywhere (founder 2026-12-04: "why no image
 * is loaded in the new coins"), and some links break: those get a colored badge with the coin's first letter
 * instead of an empty grey dot.
 */
export function CoinIcon({ src, symbol, seed, className = "h-5 w-5" }: { src?: string; symbol: string; seed: string; className?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (src && broken !== src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- token icons come from any host
      <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(src)} className={`${className} shrink-0 rounded-full bg-line object-cover`} />
    );
  }
  const hue = hueOf(seed.toLowerCase());
  const letter = (symbol.replace(/^\$/, "").match(/[\p{L}\p{N}]/u)?.[0] ?? "?").toUpperCase();
  return (
    <span
      aria-hidden="true"
      className={`${className} flex shrink-0 select-none items-center justify-center rounded-full font-mono text-[10px] font-semibold leading-none`}
      style={{ background: `hsl(${hue} 55% 22%)`, color: `hsl(${hue} 85% 78%)` }}
    >
      {letter}
    </span>
  );
}
