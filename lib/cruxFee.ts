/**
 * Crux's fee in dollars on a trade worth `usd`, by the server's own rule (crux-solver feeBpsFor): the coin's rate, at
 * least $0.05, never more than 5% of the trade.
 */
export function cruxFeeUsd(usd: number, rateBps: number): number {
  if (!(usd > 0)) return 0;
  return Math.min(Math.max((usd * rateBps) / 10_000, 0.05), usd * 0.05);
}
