/** An older market with less money in it than this doesn't date a coin: an empty pool can be opened long before anyone trades. */
const MIN_LIQUIDITY_USD = 1_000;

/**
 * When a coin's first market opened (ms), among all its markets: the one the chart follows is only today's busiest
 * ($PONS, 2027-01-01: 71 days by that market, trading for 172). Its launch curve always counts. Pure.
 */
export function firstMarketAt(pairs: readonly { pairAddress: string; pairCreatedAt?: number; dexId?: string; liquidity?: { usd?: number } }[], main: string): number | undefined {
  const times = pairs
    .filter((p) => p.pairAddress === main || ["pumpfun", "fourmeme", "flapsh"].includes(p.dexId ?? "") || (p.liquidity?.usd ?? 0) >= MIN_LIQUIDITY_USD)
    .flatMap((p) => (p.pairCreatedAt ? [p.pairCreatedAt] : []));
  return times.length ? Math.min(...times) : undefined;
}

/**
 * When a coin really started trading (ms), for its "Age" and "Trading since": the market sites' own date is when its
 * market was created, which can be hours off either way.
 *   - A pump.fun coin traded on its curve before its market existed: its first curve trade (launch history) is earlier.
 *   - A market can be created empty and trade hours later ($POLO, 2026-11-27: created 06:27, first trade 10:42): when the
 *     first candle is more than an hour after its creation, that candle is the start. Only once the history has been
 *     read back to it (`firstAt` is undefined until then): a cut one said $486 began a month late (2026-12-28).
 *   - It can have traded on another market before this one (`earlierAt`, from firstMarketAt): that is the start.
 */
export function tradingSince(o: { marketCreatedAt?: number; firstAt?: number; launchFirst?: number; earlierAt?: number }): number | undefined {
  const opened = o.earlierAt !== undefined && (o.marketCreatedAt === undefined || o.earlierAt < o.marketCreatedAt) ? o.earlierAt : undefined;
  const market = opened ?? o.marketCreatedAt;
  if (o.launchFirst !== undefined && (market === undefined || o.launchFirst < market)) return o.launchFirst;
  if (opened !== undefined) return opened;
  const first = o.firstAt !== undefined ? o.firstAt * 1000 : undefined;
  if (first !== undefined && (o.marketCreatedAt === undefined || first > o.marketCreatedAt + 3_600_000)) return first;
  return o.marketCreatedAt;
}
