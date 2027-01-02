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

/**
 * The price the market data sites give, unless the market's own newest candle is over 3× away from it: then the
 * candle's, which is made of real trades (live 2027-01-02, $GLOB: it had crashed to $243 and the page still said $22.1K).
 */
export function checkedPrice(read: number | undefined, candles: readonly { close: number }[] | undefined): number | undefined {
  const close = candles?.[candles.length - 1]?.close;
  if (!close || !(Number.isFinite(close) && close > 0)) return read;
  return read && read <= close * 3 && read >= close / 3 ? read : close;
}
