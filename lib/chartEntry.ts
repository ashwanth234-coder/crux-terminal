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

/**
 * The order being set up in a coin's ticket (buy the dip, take profit, stop loss), drawn on its chart where it would
 * trade as the slider moves (founder 2026-12-01: "the corresponding mark should be shown in chart"). Cleared when the
 * form closes. Prices in dollars per whole coin.
 */
export type DraftLine = { price: number; kind: "dip" | "takeProfit" | "stopLoss" };
const drafts = new Map<string, DraftLine[]>();
const NO_DRAFTS: DraftLine[] = [];

export function setChartDrafts(chain: string, coin: string, lines: DraftLine[] | null): void {
  const k = keyOf(chain, coin);
  const clean = (lines ?? []).filter((l) => l.price > 0 && Number.isFinite(l.price));
  const was = drafts.get(k);
  if (clean.length === 0) {
    if (!drafts.delete(k)) return;
  } else {
    if (was && was.length === clean.length && was.every((l, i) => l.price === clean[i].price && l.kind === clean[i].kind)) return;
    drafts.set(k, clean);
  }
  for (const l of listeners) l();
}

export function useChartDrafts(chain: string | null | undefined, coin: string | null | undefined): DraftLine[] {
  return useSyncExternalStore(
    subscribe,
    () => (chain && coin ? (drafts.get(keyOf(chain, coin)) ?? NO_DRAFTS) : NO_DRAFTS),
    () => NO_DRAFTS,
  );
}
