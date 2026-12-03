/**
 * Which coins a name search lists, and in what order (the top search box and the Desk).
 *
 * A name matches the real coin and a pile of copycats with the same name. Listing only coins with $50K+ in their pool
 * hid real ones: "jellykit" found nothing, though the real Jellykit had $40K in its pool and $7.7M traded that day
 * (2026-12-03). A coin is listed when it's verified, has a deep pool, or has a real pool AND real trading; the most
 * traded comes first, so the real coin sits above its copies.
 */
export type SearchFacts = { liquidity?: number; volume24h?: number; verified?: boolean };

/** A deep pool on its own. */
export const DEEP_POOL_USD = 50_000;
/** A real pool, when the coin is also really trading. */
export const REAL_POOL_USD = 10_000;
/** Real trading in the last day. */
export const REAL_VOLUME_USD = 50_000;
/** A smaller pool still counts when the coin is trading hard (a $PQC with an $8K pool by Jupiter's count traded $1.4M). */
export const HOT_POOL_USD = 5_000;
export const HOT_VOLUME_USD = 250_000;

export function searchWorthy(c: SearchFacts): boolean {
  const liq = c.liquidity ?? 0;
  const vol = c.volume24h ?? 0;
  return c.verified === true || liq >= DEEP_POOL_USD || (liq >= REAL_POOL_USD && vol >= REAL_VOLUME_USD) || (liq >= HOT_POOL_USD && vol >= HOT_VOLUME_USD);
}

/** Verified first, then the most traded today, then the deepest pool. */
export function bySearchRank(a: SearchFacts, b: SearchFacts): number {
  return Number(b.verified === true) - Number(a.verified === true) || (b.volume24h ?? 0) - (a.volume24h ?? 0) || (b.liquidity ?? 0) - (a.liquidity ?? 0);
}
