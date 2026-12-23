import { findBundle, type MapHolder } from "./holderMap.ts";
import type { CoinTrade } from "./coinMarket.ts";

/**
 * The coin page's safety strip: who holds the coin and whether its pool money can be pulled, in five numbers a trader
 * checks before buying. Each is left unknown ("—") rather than guessed when its source can't say.
 *   - Top 10: the share the 10 biggest ordinary wallets hold (pools and locked contracts left out).
 *   - Dev: the creator's share (its holder row, else the market site's own figure).
 *   - Snipers: wallets (not the creator) that bought in the first seconds of trading, and how much of the supply they
 *     STILL HOLD (their rows in the holder list, else what they bought less what they sold). Only when the trades Crux
 *     has reach back to the start. (It used to add up everything they bought: bots buying, selling and buying again in
 *     those seconds came to more than the whole supply, and a busy pump.fun launch read "100%", 2026-12-03.)
 *   - Bundled: many wallets holding nearly the same amount (lib/holderMap findBundle).
 *   - Liquidity: whether the pool's money is locked.
 */
export type SafetyStrip = {
  top10?: number;
  dev?: number;
  /** `among`: how many of the biggest holders `pct` was read from (the rest of the snipers' coins aren't counted); none: from trades. */
  snipers?: { wallets: number; pct: number; among?: number };
  bundle?: { wallets: number; pct: number };
  liquidity?: Liquidity;
};

/** `locked`: can't be pulled (Crux's own launches, pump.fun's curve and its graduated pools); `pct`: share of pool shares locked. */
export type Liquidity = { kind: "locked"; why: string } | { kind: "pct"; pct: number };

/** Bought within this long of the first trade: a sniper. */
export const SNIPE_WINDOW_MS = 15_000;
/** The trades must start within this long of trading's start to say anything about snipers. */
const REACH_MS = 60_000;

export const top10Of = (holders: MapHolder[]) => holders.filter((h) => h.kind !== "pool").slice(0, 10).reduce((s, h) => s + h.pct, 0);

/**
 * Pure. The wallets that bought in the first seconds and the share of the supply they still hold: from `holders` when
 * known, else their buys less their sells across `trades`. Null when the trades don't reach back to the start, or
 * there's no supply to measure against.
 */
export function snipersOf(
  trades: readonly CoinTrade[],
  startedAt: number | undefined,
  supply: number,
  creator?: string | null,
  holders?: readonly MapHolder[] | null,
): SafetyStrip["snipers"] | null {
  if (!trades.length || !(supply > 0)) return null;
  let first = Infinity;
  for (const t of trades) if (t.time < first) first = t.time;
  if (startedAt !== undefined && first > startedAt + REACH_MS) return null;
  const dev = creator?.toLowerCase();
  const wallets = new Set(trades.filter((t) => t.side === "buy" && t.time <= first + SNIPE_WINDOW_MS && t.trader && t.trader.toLowerCase() !== dev).map((t) => t.trader.toLowerCase()));
  if (wallets.size === 0) return { wallets: 0, pct: 0 };
  if (holders?.length) {
    const held = holders.filter((h) => h.kind !== "pool" && wallets.has(h.owner.toLowerCase())).reduce((s, h) => s + h.pct, 0);
    return { wallets: wallets.size, pct: Math.min(100, held), among: holders.length };
  }
  const net = new Map<string, number>();
  for (const t of trades) {
    const w = t.trader?.toLowerCase();
    if (!w || !wallets.has(w)) continue;
    net.set(w, (net.get(w) ?? 0) + (t.side === "buy" ? t.amount : -t.amount));
  }
  let held = 0;
  for (const v of net.values()) if (v > 0) held += v;
  return { wallets: wallets.size, pct: Math.min(100, (held / supply) * 100) };
}

export function stripOf(o: {
  holders: MapHolder[] | null | undefined;
  devPct?: number;
  trades: readonly CoinTrade[];
  startedAt?: number;
  supply: number;
  creator?: string | null;
  liquidity?: Liquidity;
}): SafetyStrip {
  const h = o.holders?.length ? o.holders : null;
  const devRow = h?.find((x) => x.kind === "creator" || (!!o.creator && x.owner.toLowerCase() === o.creator.toLowerCase()));
  const b = h ? findBundle(h) : null;
  return {
    top10: h ? top10Of(h) : undefined,
    dev: devRow?.pct ?? o.devPct,
    snipers: snipersOf(o.trades, o.startedAt, o.supply, o.creator, h) ?? undefined,
    bundle: h ? (b ? { wallets: b.wallets.length, pct: b.pct } : { wallets: 0, pct: 0 }) : undefined,
    liquidity: o.liquidity,
  };
}

/** Levels a trader should look twice at (the scan's own limits where it has one). */
export const RISKY = { top10: 40, dev: 10, snipers: 10, liquidityPct: 90 };

/** Early or split-up wallets holding at least this share of the coin: called out as insider buying. */
export const INSIDER_PCT = 25;
/** ...and at least this much: shown in red. */
export const INSIDER_DANGER_PCT = 50;

/**
 * Pure. The insider-buying warning above the strip (2026-12-23, after Robinhood Chain's Pons rug ring: wallets let off
 * the early-buy tax took up to 86% of a coin within seconds). Says who and how much, from the early buyers' share they
 * still hold, else wallets holding near-identical amounts. Null below INSIDER_PCT or when neither is known.
 */
export function insiderWarning(s: Pick<SafetyStrip, "snipers" | "bundle">): { text: string; danger: boolean } | null {
  const fmt = (v: number) => `${Math.round(v)}%`;
  const sn = s.snipers;
  if (sn && sn.wallets > 0 && sn.pct >= INSIDER_PCT) {
    const who = sn.wallets === 1 ? "1 wallet" : `${sn.wallets} wallets`;
    return { text: `${who} bought in the first 15 seconds and still ${sn.wallets === 1 ? "holds" : "hold"} ${fmt(sn.pct)} of the coin`, danger: sn.pct >= INSIDER_DANGER_PCT };
  }
  const b = s.bundle;
  if (b && b.wallets > 0 && b.pct >= INSIDER_PCT) {
    return { text: `${b.wallets} wallets holding almost the same amount own ${fmt(b.pct)} of the coin, likely one buyer`, danger: b.pct >= INSIDER_DANGER_PCT };
  }
  return null;
}
