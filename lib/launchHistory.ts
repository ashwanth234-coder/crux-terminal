import { toCandles, type Candle, type Fill } from "./candles.ts";
import type { CoinTrade } from "./coinMarket.ts";

/**
 * A coin's launch phase from Crux's server (crux-solver launchhistory.ts): a Solana coin's pump.fun curve trades,
 * which the market data sites never recorded. `loading` while a first read runs; `none` for a coin with no such phase.
 */
export type LaunchHistory = {
  loading?: boolean;
  none?: boolean;
  source?: string;
  complete?: boolean;
  graduatedAt?: number;
  trades: CoinTrade[];
  /**
   * The curve phase as one-minute candles ([unix s, open, high, low, close, volume in $]), when the server couldn't
   * read its trades (Helius's allowance spent): the chart still starts at launch (founder 2026-12-10).
   */
  candles?: [number, number, number, number, number, number][];
};

/** The market's trades and the launch phase's, newest first, each trade once (by transaction, else id). */
export function joinLaunch(market: readonly CoinTrade[], launch: readonly CoinTrade[] | null): CoinTrade[] {
  if (!launch?.length) return [...market];
  // The live feed reads a curve's trades from its balances, with no transaction to match them by; the launch record
  // has each of them with its transaction and trader. Up to the record's newest trade (and 2 s after, the feed timing
  // a trade when it hears of it) only the record's copy is kept: else each curve trade was counted twice (2026-12-07).
  const newest = launch.reduce((m, t) => Math.max(m, t.time), -Infinity) + 2_000;
  const live = market.filter((t) => t.tx || t.time > newest);
  const seen = new Set(live.map((t) => t.tx || t.id));
  const older = launch.filter((t) => !seen.has(t.tx || t.id) && !seen.has(t.id));
  return [...live, ...older].sort((a, b) => b.time - a.time || (b.seq ?? 0) - (a.seq ?? 0));
}

/**
 * The live feed's trades with the market's earlier ones behind them, newest first. The feed starts when someone opens
 * the coin: what traded between its graduation and then comes from the market data site's list (founder 2027-01-01,
 * $ASI: the chart jumped over those minutes). The feed also replays what it heard when someone had the coin open before,
 * so it can have holes anywhere (live 2027-01-01, $TURTLE: 17 minutes drawn as one red candle). Its copies carry no
 * transaction to match by: a listed trade is kept where the feed has nothing within 5 s of it.
 */
export function withEarlierTrades(feed: readonly CoinTrade[], listed: readonly CoinTrade[] | undefined): CoinTrade[] {
  if (!listed?.length) return [...feed];
  const near = nearestTo(feed.map((t) => t.time));
  const earlier = listed.filter((t) => t.price > 0 && near(t.time) > 5_000);
  return earlier.length ? [...feed, ...earlier].sort((a, b) => b.time - a.time || (b.seq ?? 0) - (a.seq ?? 0)) : [...feed];
}

/** How far a moment is from the nearest of `times` (any order, same unit); Infinity with none. */
function nearestTo(times: readonly number[]): (t: number) => number {
  const s = [...times].sort((a, b) => a - b);
  return (t) => {
    let lo = 0;
    let hi = s.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (s[mid] < t) lo = mid + 1;
      else hi = mid;
    }
    return Math.min(lo < s.length ? s[lo] - t : Infinity, lo > 0 ? t - s[lo - 1] : Infinity);
  };
}

/**
 * The market's traded minutes that none of the chart's trades (`times`, unix s) fall in, after `after`: drawn as
 * one-minute candles, so a chart made of trades never skips time the coin traded through. With no trades at all, every
 * minute is (live 2027-01-02, $GLOB: nobody had traded since its crash, so its chart was blank). A trade up to 5 s
 * outside a minute counts as its own (the feed times a trade when it hears of it).
 */
export function missingMinutes(minutes: readonly Candle[], times: readonly number[], after: number): Candle[] {
  const near = nearestTo(times);
  return minutes.filter((c) => c.volume > 0 && c.time > after && near(c.time + 30) > 35).map((c) => ({ ...c }));
}

/**
 * Candles from trades (oldest first) with `gap`'s minutes between them. Each run of trades starts afresh after a gap:
 * opened at the last trade before it, its first candle had a wick back to that price (live 2027-01-01, $TURTLE: a
 * spike to $20K half an hour after it had fallen to $5K).
 */
export function candlesAround(fills: readonly Fill[], gap: readonly Candle[], interval: number): Candle[] {
  const out: Candle[] = [];
  let g = 0;
  let from = 0;
  for (let i = 1; i <= fills.length; i++) {
    while (g < gap.length && gap[g].time + 30 < fills[i - 1].time) g++;
    if (i < fills.length && !(g < gap.length && gap[g].time + 30 < fills[i].time)) continue;
    out.push(...toCandles(fills.slice(from, i), interval));
    from = i;
  }
  return [...out, ...gap].sort((a, b) => a.time - b.time);
}

/**
 * The trades that may move a market's newest candle: once the coin has left its launch curve, never the launch's own
 * (live 2027-01-02, $GLOB: its 4h candle closed at $246, and its launch trades, in the same four hours, set it back to $6K).
 */
export function afterLaunch<T extends { time: number }>(trades: readonly T[], launch: LaunchHistory | null | undefined): T[] {
  if (!launch?.complete || !launch.trades?.length) return [...trades];
  const end = launch.trades.reduce((m, t) => Math.max(m, Math.floor(t.time / 1000)), -Infinity);
  return trades.filter((t) => t.time > end);
}

/** Candles from different sources (launch trades, one-minute candles, live trades) joined up: each opens where the one before it closed. */
export function joinedUp(candles: readonly Candle[]): Candle[] {
  return candles.map((c, i) => {
    const open = i === 0 ? c.open : candles[i - 1].close;
    return open === c.open ? c : { ...c, open, high: Math.max(c.high, open), low: Math.min(c.low, open) };
  });
}

/**
 * Candles for the launch phase, at `interval` seconds, only before `before` (the first candle the market data has):
 * the chart puts them in front, so it starts at the coin's first trade. Trades without a dollar price are left out.
 */
/**
 * The launch phase's one-minute candles at the chart's timeframe, before `before` (unix s). Under a minute they're
 * drawn as one-minute candles (the trades behind them weren't read).
 */
export function curveCandles(list: LaunchHistory["candles"] | null | undefined, before: number, interval: number): Candle[] {
  if (!list?.length) return [];
  const out: Candle[] = [];
  for (const [t, open, high, low, close, volume] of [...list].sort((a, b) => a[0] - b[0])) {
    if (t >= before || !(open > 0 && high > 0 && low > 0 && close > 0)) continue;
    const time = interval > 60 ? Math.floor(t / interval) * interval : t;
    const last = out[out.length - 1];
    if (last && last.time === time) {
      last.high = Math.max(last.high, high);
      last.low = Math.min(last.low, low);
      last.close = close;
      last.volume += volume;
      last.trades += 1;
    } else out.push({ time, open, high, low, close, volume, trades: 1 });
  }
  return out.filter((c) => c.time < before);
}

export function launchCandles(launch: readonly CoinTrade[] | null, before: number, interval: number): Candle[] {
  if (!launch?.length) return [];
  const fills = launch
    .filter((t) => t.price > 0 && Math.floor(t.time / 1000) < before)
    .map((t) => ({ time: Math.floor(t.time / 1000), price: t.price, usdc: BigInt(Math.round(t.usd * 1e6)) }))
    .sort((a, b) => a.time - b.time);
  return toCandles(fills, interval).filter((c) => c.time < before);
}
