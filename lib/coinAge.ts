/**
 * When a coin really started trading (ms), for its "Age" and "Trading since": the market sites' own date is when its
 * market was created, which can be hours off either way.
 *   - A pump.fun coin traded on its curve before its market existed: its first curve trade (launch history) is earlier.
 *   - A market can be created empty and trade hours later ($POLO, 2026-11-27: created 06:27, first trade 10:42): when the
 *     first candle is more than an hour after its creation, that candle is the start. Only once the history has been
 *     read back to it (`firstAt` is undefined until then): a cut one said $486 began a month late (2026-12-28).
 */
export function tradingSince(o: { marketCreatedAt?: number; firstAt?: number; launchFirst?: number }): number | undefined {
  if (o.launchFirst !== undefined && (o.marketCreatedAt === undefined || o.launchFirst < o.marketCreatedAt)) return o.launchFirst;
  const first = o.firstAt !== undefined ? o.firstAt * 1000 : undefined;
  if (first !== undefined && (o.marketCreatedAt === undefined || first > o.marketCreatedAt + 3_600_000)) return first;
  return o.marketCreatedAt;
}
