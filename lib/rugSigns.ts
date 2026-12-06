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

/** Bump-bot share of the recent trades at or over this (percent), read from at least WASH_MIN_TRADES trades: fake volume. */
export const MAX_WASH_PCT = 75;
export const WASH_MIN_TRADES = 50;

/**
 * The share of `trades`' dollars that is the same wallet buying and selling about the same amount (in one transaction,
 * or within 60 s): bump bots making volume. The site's copy of the server's check (crux-solver washcheck.ts), for BNB
 * Chain, Base and Robinhood Chain coins, where Jupiter's organic volume doesn't reach. Null with no trades. Pure.
 */
export function washShare(trades: readonly CoinTrade[]): { pct: number; trades: number } | null {
  const list = trades.filter((t) => t.trader && Number.isFinite(t.usd) && t.usd >= 0 && t.amount > 0);
  if (!list.length) return null;
  const close = (a: number, b: number) => Math.abs(a - b) <= 0.05 * Math.max(a, b);
  const marked = new Set<number>();
  const mine = new Map<string, number[]>();
  list.forEach((t, i) => {
    const k = t.trader.toLowerCase();
    mine.set(k, [...(mine.get(k) ?? []), i]);
  });
  const pair = (idx: number[], near: (a: number, b: number) => boolean) => {
    for (const a of idx) {
      if (marked.has(a) || list[a].side !== "buy") continue;
      let best: number | null = null;
      for (const b of idx) {
        if (b === a || marked.has(b) || list[b].side !== "sell" || !near(a, b) || !close(list[a].amount, list[b].amount)) continue;
        if (best === null || Math.abs(list[b].time - list[a].time) < Math.abs(list[best].time - list[a].time)) best = b;
      }
      if (best !== null) {
        marked.add(a);
        marked.add(best);
      }
    }
  };
  for (const idx of mine.values()) {
    if (idx.length < 2) continue;
    const byTx = new Map<string, number[]>();
    for (const i of idx) byTx.set(list[i].tx, [...(byTx.get(list[i].tx) ?? []), i]);
    for (const same of byTx.values()) pair(same, () => true);
    pair(
      [...idx].sort((a, b) => list[a].time - list[b].time),
      (a, b) => Math.abs(list[a].time - list[b].time) <= 60_000,
    );
  }
  const total = list.reduce((s, t) => s + t.usd, 0);
  const wash = [...marked].reduce((s, i) => s + list[i].usd, 0);
  return { pct: total > 0 ? (wash / total) * 100 : 0, trades: list.length };
}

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
  /** Bump-bot share of the recent trades (washShare), where organic volume isn't known. */
  wash?: { pct: number; trades: number } | null;
  createdAt?: number;
  graduatedAt?: number;
};

/** The rug signs in plain words, the strongest first; none when nothing points to a set-up. Pure. */
export function rugSigns(f: RugFacts): string[] {
  const out: string[] = [];
  if (f.creatorSold) out.push(f.creatorSold.afterMs <= 86_400_000 ? `The creator sold everything ${spanWords(f.creatorSold.afterMs)} after launch` : "The creator has sold all their coins");
  if (f.organicPct !== undefined && f.organicPct < MIN_ORGANIC_PCT && (f.volume1h ?? 0) >= MIN_VOLUME_FOR_ORGANIC) {
    out.push(`${Math.min(99, Math.floor(100 - f.organicPct))}% of its trading is bots, not real buyers`);
  } else if (f.organicPct === undefined && f.wash && f.wash.trades >= WASH_MIN_TRADES && f.wash.pct >= MAX_WASH_PCT) {
    out.push(`${Math.min(99, Math.floor(f.wash.pct))}% of its recent trading is bots, not real buyers`);
  }
  if (f.createdAt && f.graduatedAt && f.graduatedAt > f.createdAt && f.graduatedAt - f.createdAt < TOO_FAST_MS) {
    out.push(`It graduated ${spanWords(f.graduatedAt - f.createdAt)} after launch: too fast for real buyers`);
  }
  return out;
}
