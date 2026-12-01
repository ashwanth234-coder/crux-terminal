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
