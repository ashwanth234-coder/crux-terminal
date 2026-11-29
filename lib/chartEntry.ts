import { useSyncExternalStore } from "react";

/**
 * Your average entry on another chain's coin, for its chart's "Avg entry" line. The coin's ticket knows it (the coin's
 * decimals come from its chain's holdings) and puts it here while you hold the coin; the chart reads it. Crux launches
 * work theirs out from the token's transfers instead (ProChart `mine`).
 */
const entries = new Map<string, number>();
const listeners = new Set<() => void>();
const keyOf = (chain: string, coin: string) => `${chain}:${chain === "solana" ? coin : coin.toLowerCase()}`;

/** Sets (a price in dollars per whole coin) or clears (null) the entry the chart draws. */
export function setChartEntry(chain: string, coin: string, entry: number | null): void {
  const k = keyOf(chain, coin);
  if (entry === null || !(entry > 0) || !Number.isFinite(entry)) {
    if (!entries.delete(k)) return;
  } else {
    if (entries.get(k) === entry) return;
    entries.set(k, entry);
  }
  for (const l of listeners) l();
}

export function chartEntryOf(chain: string | null | undefined, coin: string | null | undefined): number | null {
  return chain && coin ? (entries.get(keyOf(chain, coin)) ?? null) : null;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useChartEntry(chain: string | null | undefined, coin: string | null | undefined): number | null {
  return useSyncExternalStore(
    subscribe,
    () => chartEntryOf(chain, coin),
    () => null,
  );
}
