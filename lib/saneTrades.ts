/**
 * Trades with a believable price: one priced over 1,000× or under 1/1,000 of the coin's recent median is dropped (live
 * 2026-12-01: one dust swap on a BNB coin drew a wick to $400 decillion and squashed its chart flat). `recent`: the
 * trades already shown (newest first); with none, the new batch's own median.
 *
 * A real crash isn't a glitch: when trades keep landing at the new level, they're real (2026-12-07: copycat $LAURA
 * coins whose creators pulled the pool fell 10,000×, and the chart kept them at the old price and dropped every trade
 * after, hiding the rug). `offs` (kept by the caller, per coin) remembers the far-off prices seen: a far-off trade with
 * another within 10× of it in the last two minutes is kept (a dead coin may trade only once or twice after its rug).
 */
export function saneTrades<T extends { price: number; time?: number }>(fresh: T[], recent: readonly { price: number }[] = [], offs?: { price: number; at: number }[]): T[] {
  const ok = fresh.filter((t) => Number.isFinite(t.price) && t.price > 0);
  const base = (recent.length >= 5 ? recent.slice(0, 50) : ok).map((t) => t.price).filter((p) => Number.isFinite(p) && p > 0).sort((a, b) => a - b);
  if (base.length < 3) return ok;
  const mid = base[Math.floor(base.length / 2)];
  const now = Date.now();
  return ok.filter((t) => {
    if (t.price <= mid * 1_000 && t.price >= mid / 1_000) return true;
    if (!offs) return false;
    while (offs.length && (offs.length > 50 || now - offs[0].at > 120_000)) offs.shift();
    const agree = offs.filter((o) => o.price <= t.price * 10 && o.price >= t.price / 10).length;
    offs.push({ price: t.price, at: now });
    return agree >= 1;
  });
}

/**
 * Trades whose price agrees with the coin's own record at that moment (`refs`: its launch trades and the market's
 * minute candles, any order): one priced over `factor`× off the median of the record's prices within two minutes of it
 * is dropped. Without a record near it, a trade is kept. (2026-12-07: $LAURA's chart drew its last two minutes on its
 * curve at $1.1M market cap while every record had it at $35-40K.) Pure.
 */
export function anchoredTrades<T extends { time: number; price: number }>(trades: readonly T[], refs: readonly { time: number; price: number }[], factor = 10, windowMs = 120_000): T[] {
  const r = refs.filter((x) => Number.isFinite(x.price) && x.price > 0).sort((a, b) => a.time - b.time);
  if (r.length === 0) return trades.filter((t) => t.price > 0);
  const firstAtOrAfter = (time: number) => {
    let lo = 0;
    let hi = r.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (r[mid].time < time) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  return trades.filter((t) => {
    if (!(t.price > 0)) return false;
    const near: number[] = [];
    for (let i = firstAtOrAfter(t.time - windowMs); i < r.length && r[i].time <= t.time + windowMs && near.length < 200; i++) near.push(r[i].price);
    if (near.length < 3) return true;
    near.sort((a, b) => a - b);
    const mid = near[near.length >> 1];
    return t.price <= mid * factor && t.price >= mid / factor;
  });
}

/**
 * Candles with believable prices: a wick (or open / close) over 1,000× or under 1/1,000 of the candles' median close
 * is pulled in to the candle's own body (live 2026-12-01: a BNB coin's first minute, when its pool opened, carried a
 * high of $350 decillion and squashed the 1-minute chart flat; a refresh only hid it until the history came back). Pure.
 */
export function saneCandles<T extends { open: number; high: number; low: number; close: number }>(candles: T[]): T[] {
  const closes = candles.map((c) => c.close);
  if (closes.filter((p) => Number.isFinite(p) && p > 0).length < 3) return candles;
  const real = (p: number) => Number.isFinite(p) && p > 0;
  const within = (p: number, ref: number, x: number) => p <= ref * x && p >= ref / x;
  // Judged against the closes around it (ten each side), not the whole chart: a coin that really fell 10,000× (a rug)
  // stays fallen, and the candles after it carry the new level (2026-12-07: a rug was drawn as if nothing happened).
  const localMid = (i: number) => {
    const w = closes.slice(Math.max(0, i - 10), i + 11).filter(real).sort((a, b) => a - b);
    return w[w.length >> 1];
  };
  // A close far off its neighbours is still real when the next candle closes near it (the move held), and the newest
  // candle is drawn as it is (its trades passed saneTrades; a coin dead after its rug may never trade again).
  const closeOk = (i: number) => {
    const p = closes[i];
    if (!real(p)) return false;
    if (within(p, localMid(i), 1_000) || i === closes.length - 1) return true;
    const next = closes[i + 1];
    return real(next) && within(next, p, 10);
  };
  let prev = localMid(0);
  return candles.map((c, i) => {
    const close = closeOk(i) ? c.close : prev;
    // Open and wicks: believable next to the candle's own close (and the close before it).
    const open = real(c.open) && (within(c.open, close, 1_000) || within(c.open, prev, 1_000)) ? c.open : close;
    prev = close;
    const top = Math.max(open, close);
    const bottom = Math.min(open, close);
    const high = real(c.high) && c.high <= top * 1_000 ? Math.max(c.high, top) : top;
    const low = real(c.low) && c.low >= bottom / 1_000 ? Math.min(c.low, bottom) : bottom;
    return high === c.high && low === c.low && open === c.open && close === c.close ? c : { ...c, open, high, low, close };
  });
}
