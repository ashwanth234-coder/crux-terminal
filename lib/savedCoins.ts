import { coinHref } from "./coinHref.ts";

/** Coins a trader saved with the star on a coin's page: the list's Saved tab. Kept in this browser. */
export type SavedCoin = { chain: "solana" | "bsc" | "base" | "robinhood" | "elysium"; address: string; symbol: string; icon?: string };

const CHAINS = new Set(["solana", "bsc", "base", "robinhood", "elysium"]);
/** More than anyone follows, and few enough to price in a handful of reads. */
export const MOST_SAVED = 100;
export const savedKey = (c: Pick<SavedCoin, "chain" | "address">) => `${c.chain}:${c.chain === "solana" ? c.address : c.address.toLowerCase()}`;
export const savedHref = (c: SavedCoin) => coinHref({ chain: c.chain, address: c.address });

/** What storage held, with anything that isn't a saved coin left out. Pure. */
export function parseSaved(raw: string | null): SavedCoin[] {
  try {
    const list = JSON.parse(raw ?? "[]") as unknown;
    if (!Array.isArray(list)) return [];
    return (list as SavedCoin[]).filter((c) => !!c && CHAINS.has(c.chain) && typeof c.address === "string" && /^[0-9a-zA-Z]{32,44}$/.test(c.address) && typeof c.symbol === "string").slice(0, MOST_SAVED);
  } catch {
    return [];
  }
}

/** The list with this coin added (newest first) or taken out. Pure. */
export function toggled(list: readonly SavedCoin[], coin: SavedCoin): SavedCoin[] {
  const k = savedKey(coin);
  return list.some((c) => savedKey(c) === k) ? list.filter((c) => savedKey(c) !== k) : [coin, ...list].slice(0, MOST_SAVED);
}

type Pair = { baseToken: { address: string }; priceChange?: { h1?: number }; marketCap?: number; fdv?: number; liquidity?: { usd?: number }; info?: { imageUrl?: string } };
export type SavedFacts = { mcap?: number; change1h?: number; icon?: string };

/** Each saved coin's market cap and last hour, by its key: one DexScreener read per chain and 30 coins. */
export async function savedFacts(list: readonly SavedCoin[]): Promise<Record<string, SavedFacts>> {
  const out: Record<string, SavedFacts & { liq: number }> = {};
  const reads: Promise<void>[] = [];
  for (const chain of CHAINS as Set<SavedCoin["chain"]>) {
    const mine = list.filter((c) => c.chain === chain);
    for (let i = 0; i < mine.length; i += 30) {
      reads.push(
        fetch(`https://api.dexscreener.com/tokens/v1/${chain}/${mine.slice(i, i + 30).map((c) => c.address).join(",")}`)
          .then((r) => (r.ok ? (r.json() as Promise<Pair[]>) : []))
          .then((pairs) => {
            for (const p of pairs) {
              const k = savedKey({ chain, address: p.baseToken.address });
              const liq = p.liquidity?.usd ?? 0;
              if (out[k] && out[k].liq >= liq) continue;
              out[k] = { mcap: p.marketCap ?? p.fdv, change1h: p.priceChange?.h1, icon: p.info?.imageUrl, liq };
            }
          })
          .catch(() => undefined),
      );
    }
  }
  await Promise.all(reads);
  return out;
}
