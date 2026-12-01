/**
 * Trades with a believable price: one priced over 1,000× or under 1/1,000 of the coin's recent median is dropped (live
 * 2026-12-01: one dust swap on a BNB coin drew a wick to $400 decillion and squashed its chart flat). `recent`: the
 * trades already shown (newest first); with none, the new batch's own median. Pure.
 */
export function saneTrades<T extends { price: number }>(fresh: T[], recent: readonly { price: number }[] = []): T[] {
  const ok = fresh.filter((t) => Number.isFinite(t.price) && t.price > 0);
  const base = (recent.length >= 5 ? recent.slice(0, 50) : ok).map((t) => t.price).filter((p) => Number.isFinite(p) && p > 0).sort((a, b) => a - b);
  if (base.length < 3) return ok;
  const mid = base[Math.floor(base.length / 2)];
  return ok.filter((t) => t.price <= mid * 1_000 && t.price >= mid / 1_000);
}

/**
 * Candles with believable prices: a wick (or open / close) over 1,000× or under 1/1,000 of the candles' median close
 * is pulled in to the candle's own body (live 2026-12-01: a BNB coin's first minute, when its pool opened, carried a
 * high of $350 decillion and squashed the 1-minute chart flat; a refresh only hid it until the history came back). Pure.
 */
export function saneCandles<T extends { open: number; high: number; low: number; close: number }>(candles: T[]): T[] {
  const closes = candles.map((c) => c.close).filter((p) => Number.isFinite(p) && p > 0).sort((a, b) => a - b);
  if (closes.length < 3) return candles;
  const mid = closes[Math.floor(closes.length / 2)];
  const ok = (p: number) => Number.isFinite(p) && p > 0 && p <= mid * 1_000 && p >= mid / 1_000;
  let prev = mid;
  return candles.map((c) => {
    const close = ok(c.close) ? c.close : prev;
    const open = ok(c.open) ? c.open : close;
    prev = close;
    const high = ok(c.high) ? Math.max(c.high, open, close) : Math.max(open, close);
    const low = ok(c.low) ? Math.min(c.low, open, close) : Math.min(open, close);
    return high === c.high && low === c.low && open === c.open && close === c.close ? c : { ...c, open, high, low, close };
  });
}
