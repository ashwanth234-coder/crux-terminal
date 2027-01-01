"use client";

import { Glyph } from "@/components/ui/Glyph";
import { useSavedCoins } from "@/hooks/useSavedCoins";
import type { SavedCoin } from "@/lib/savedCoins";

/** The star beside a coin's name: keeps it under Saved in the coin list. */
export function SaveCoin({ coin, big = false }: { coin: SavedCoin; big?: boolean }) {
  const saved = useSavedCoins();
  const on = saved.has(coin);
  const label = on ? `Take $${coin.symbol} out of Saved` : `Save $${coin.symbol}`;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={() => saved.toggle(coin)}
      className={`grid shrink-0 place-items-center rounded-full transition-colors ${big ? "h-10 w-10 bg-panel-2" : "h-7 w-7 hover:bg-panel-2"} ${on ? "text-chrome" : "text-dim hover:text-chrome"}`}
    >
      <Glyph name="star" filled={on} className={big ? "h-5 w-5" : "h-4 w-4"} />
    </button>
  );
}
