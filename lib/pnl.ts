/** A coin bought through Crux (crux-solver positions.ts): cash in micro-dollars, coins in base units, as strings. */
export type PositionChain = "solana" | "bsc" | "base" | "robinhood" | "elysium";
export type Position = { chain: PositionChain; coin: string; boughtUsd6: string; boughtUnits: string; soldUsd6: string; soldUnits: string; updatedAt: number; openedAt?: number };
/** A trade the server closed (crux-solver positions.ts): everything bought, sold. */
export type ServerClosed = { chain: PositionChain; coin: string; boughtUsd6: string; soldUsd6: string; openedAt?: number; closedAt: number };

/** Average entry: dollars paid per whole coin, or undefined with nothing bought. Pure. */
export function entryPrice(p: Position, decimals: number): number | undefined {
  const units = Number(p.boughtUnits) / 10 ** decimals;
  const usd = Number(p.boughtUsd6) / 1e6;
  return units > 0 && usd > 0 ? usd / units : undefined;
}

/** Profit / loss on what's held now, against the average entry: dollars and percent. Pure. */
export function pnlOf(heldCoins: number, price: number, entry: number): { usd: number; pct: number } {
  return { usd: heldCoins * (price - entry), pct: (price / entry - 1) * 100 };
}

/** "+$0.12 (+14.2%)", "−$0.40 (−8.0%)". */
export function pnlText(p: { usd: number; pct: number }): string {
  const sign = p.usd >= 0 ? "+" : "−";
  const usd = Math.abs(p.usd);
  const dollars = usd >= 100 ? usd.toFixed(0) : usd >= 1 ? usd.toFixed(2) : usd.toFixed(usd >= 0.01 ? 2 : 4);
  return `${sign}$${dollars} (${p.pct >= 0 ? "+" : "−"}${Math.abs(p.pct).toFixed(1)}%)`;
}

/** A coin bought and then fully sold through Crux: what went in, what came back. */
export type ClosedTrade = { chain: PositionChain; coin: string; paidUsd: number; gotUsd: number; pnl: { usd: number; pct: number }; at: number; openedAt?: number };

const closedOf = (chain: PositionChain, coin: string, boughtUsd6: string, soldUsd6: string, at: number, openedAt?: number): ClosedTrade => {
  const paidUsd = Number(boughtUsd6) / 1e6;
  const gotUsd = Number(soldUsd6) / 1e6;
  return { chain, coin, paidUsd, gotUsd, pnl: { usd: gotUsd - paidUsd, pct: paidUsd > 0 ? (gotUsd / paidUsd - 1) * 100 : 0 }, at, ...(openedAt ? { openedAt } : {}) };
};

/**
 * Every closed trade, newest first: the server's closed trades (each round trip, kept) plus any older record still
 * open with at least 99% sold (dust left by rounding doesn't keep a trade open). Founder 2026-11-29: a coin a stop
 * loss sold vanished; 2026-12-01: "show all my closed trades". Pure.
 */
export function closedTrades(list: Position[], closed: ServerClosed[] = []): ClosedTrade[] {
  const lingering = list
    .filter((p) => BigInt(p.boughtUnits) > BigInt(0) && BigInt(p.soldUnits) * BigInt(100) >= BigInt(p.boughtUnits) * BigInt(99))
    .map((p) => closedOf(p.chain, p.coin, p.boughtUsd6, p.soldUsd6, p.updatedAt, p.openedAt));
  return [...closed.map((c) => closedOf(c.chain, c.coin, c.boughtUsd6, c.soldUsd6, c.closedAt, c.openedAt)), ...lingering].sort((a, b) => b.at - a.at);
}

/** Totals over closed trades: how many, won, paid, got back, and the result. Pure. */
export function closedTotals(list: ClosedTrade[]) {
  const paid = list.reduce((s, c) => s + c.paidUsd, 0);
  const got = list.reduce((s, c) => s + c.gotUsd, 0);
  return { count: list.length, won: list.filter((c) => c.pnl.usd > 0).length, paid, got, pnl: { usd: got - paid, pct: paid > 0 ? (got / paid - 1) * 100 : 0 } };
}

/**
 * Today's result (the header's "Today" pill): what the trades closed since local midnight made or lost, together.
 * Losses count exactly like wins, so a red day reads red. Null when nothing closed today. Pure.
 */
export function todayResult(list: ClosedTrade[], now = Date.now()): { usd: number; count: number } | null {
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  const today = list.filter((c) => c.at >= midnight.getTime() && c.at <= now);
  return today.length ? { usd: today.reduce((s, c) => s + c.pnl.usd, 0), count: today.length } : null;
}

export type Timeframe = "24h" | "7d" | "all";
const SPAN: Record<Timeframe, number> = { "24h": 86_400_000, "7d": 7 * 86_400_000, all: Infinity };

/** The portfolio strip: closed trades in a timeframe, their net result, win rate and best trade. Pure. */
export function closedStats(list: ClosedTrade[], tf: Timeframe, now = Date.now()) {
  const trades = list.filter((c) => now - c.at <= SPAN[tf]);
  const totals = closedTotals(trades);
  const best = trades.reduce<ClosedTrade | null>((b, c) => (c.pnl.usd > 0 && (!b || c.pnl.usd > b.pnl.usd) ? c : b), null);
  return { trades, totals, winRate: trades.length ? totals.won / trades.length : null, best };
}
