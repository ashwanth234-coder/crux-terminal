import type { CoinTrade } from "./coinMarket.ts";

/**
 * Rug signs: the three patterns behind a set-up coin (live 2026-12-06, $CALIMERO: the creator bought 29% at launch and
 * sold it all within 20 seconds, it graduated 108 seconds after launch, and 99.9% of its $320k of trading was bots,
 * which paid its creator 76 SOL in fees). Each is a plain sentence, shown in red: on the coin page, and before a buy.
 *   - The creator sold out: bought, then sold (nearly) all of it. "Creator holds 0%" looks safe; this is why it's 0.
 *   - Fake volume: almost none of the last hour's trading was real people (Jupiter's organic volume).
 *   - Too fast: graduated minutes after launch, faster than real buyers come.
 */

/** Graduating faster than this after launch: bought up by bots. */
export const TOO_FAST_MS = 5 * 60_000;
/** Real people's share of the last hour's trading under this (percent): fake volume. */
export const MIN_ORGANIC_PCT = 10;
/** Fake volume is only judged with at least this much traded in the hour (dollars). */
export const MIN_VOLUME_FOR_ORGANIC = 1_000;

/** "20 seconds", "4 minutes", "3 hours". Pure. */
export function spanWords(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000));
  if (s < 120) return `${s} second${s === 1 ? "" : "s"}`;
  const m = Math.round(s / 60);
  if (m < 90) return `${m} minute${m === 1 ? "" : "s"}`;
  const h = Math.round(m / 60);
  return `${h} hour${h === 1 ? "" : "s"}`;
}

/**
 * The creator sold out: across `trades` (which must reach back to launch), the creator bought and then sold at least
 * 90% of what it bought. `afterMs`: from the coin's first trade to the creator's last sell. Null when it didn't, or
 * when the trades can't tell. Pure.
 */
export function creatorSoldOut(trades: readonly CoinTrade[], creator: string | null | undefined): { afterMs: number } | null {
  if (!creator || !trades.length) return null;
  const dev = creator.toLowerCase();
  let first = Infinity;
  let bought = 0;
  let sold = 0;
  let lastSell = 0;
  for (const t of trades) {
    if (t.time < first) first = t.time;
    if (t.trader?.toLowerCase() !== dev) continue;
    if (t.side === "buy") bought += t.amount;
    else {
      sold += t.amount;
      if (t.time > lastSell) lastSell = t.time;
    }
  }
  if (!(bought > 0) || sold < bought * 0.9) return null;
  return { afterMs: lastSell - first };
}

/** The facts the signs are read from; each left out when not known. */
export type RugFacts = {
  creatorSold?: { afterMs: number } | null;
  /** Real people's share of the last hour's trading, in percent. */
  organicPct?: number;
  volume1h?: number;
  createdAt?: number;
  graduatedAt?: number;
};

/** The rug signs in plain words, the strongest first; none when nothing points to a set-up. Pure. */
export function rugSigns(f: RugFacts): string[] {
  const out: string[] = [];
  if (f.creatorSold) out.push(f.creatorSold.afterMs <= 86_400_000 ? `The creator sold everything ${spanWords(f.creatorSold.afterMs)} after launch` : "The creator has sold all their coins");
  if (f.organicPct !== undefined && f.organicPct < MIN_ORGANIC_PCT && (f.volume1h ?? 0) >= MIN_VOLUME_FOR_ORGANIC) {
    out.push(`${Math.min(99, Math.floor(100 - f.organicPct))}% of its trading is bots, not real buyers`);
  }
  if (f.createdAt && f.graduatedAt && f.graduatedAt > f.createdAt && f.graduatedAt - f.createdAt < TOO_FAST_MS) {
    out.push(`It graduated ${spanWords(f.graduatedAt - f.createdAt)} after launch: too fast for real buyers`);
  }
  return out;
}
