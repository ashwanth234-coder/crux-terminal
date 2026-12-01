/**
 * A coin's price as of its latest trade on the live feed (hooks/useRemoteChart), so the price, market cap and the
 * Buy/Sell panel's profit move with each trade instead of the market sites' price read every 30 s (founder 2026-12-01:
 * "the profit percentage is not updating fast… i want it live"). A trade older than `maxAgeMs` gives way to the read
 * price. Pure.
 */
export function livePriceOf(trades: readonly { time: number; price: number }[] | undefined, fallback: number | undefined, now: number, maxAgeMs = 15 * 60_000): number | undefined {
  const t = trades?.[0];
  if (!t || !(Number.isFinite(t.price) && t.price > 0) || now - t.time > maxAgeMs) return fallback;
  return t.price;
}
