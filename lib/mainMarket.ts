/**
 * Which of a coin's markets are side markets: far smaller than its main one, both in money and in today's trading.
 * They never lead the chart, however busy their last five minutes were (live 2026-12-28: CASHCAT, six months old with
 * $850k in its main pool, was charted from a five-day-old pool holding $12k, so its chart started five days ago).
 * A market whose money isn't known is never called a side market, nor one with real trading (a coin that just moved).
 * The server's live feed uses the same rule (crux-solver scripts/mainmarket.ts): keep the two the same.
 */
type Market = { volume?: { h24?: number } | null; liquidity?: { usd?: number } | null };

export function sideMarketTest<T extends Market>(markets: T[], isCurve: (m: T) => boolean): (m: T) => boolean {
  const day = (m: T) => m.volume?.h24 ?? 0;
  const pools = markets.filter((m) => !isCurve(m));
  const busiest = Math.max(0, ...pools.map(day));
  // The deepest pool that also trades: a dead pool's leftover money says nothing.
  const deepest = Math.max(0, ...pools.filter((m) => day(m) >= busiest * 0.1).map((m) => m.liquidity?.usd ?? 0));
  return (m) => {
    const usd = m.liquidity?.usd;
    return !isCurve(m) && usd !== undefined && usd < deepest * 0.2 && day(m) < busiest * 0.5;
  };
}
