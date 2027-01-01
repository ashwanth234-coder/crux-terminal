import type { DexPair } from "./solanaCoins.ts";

/**
 * Markets DexScreener has dropped: it stops listing a coin once its pools go quiet, while GeckoTerminal keeps the pool
 * and its whole chart. Live 2027-01-01: VERSO on Elysium (no trades that day) was unknown to DexScreener, so Crux took
 * its address for a Base coin and opened an empty terminal. Asked only when DexScreener has no market for an address.
 */
export type QuietPair = Omit<DexPair, "info"> & { chainId: string };

const CHAINS = new Set(["solana", "base", "bsc", "robinhood", "elysium"]);
export const isCoinAddress = (a: string) => /^0x[0-9a-fA-F]{40}$/.test(a) || /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);

type Ref = { data?: { id?: string } };
type Pool = {
  attributes: {
    address: string;
    base_token_price_usd?: string | null;
    fdv_usd?: string | null;
    market_cap_usd?: string | null;
    reserve_in_usd?: string | null;
    pool_created_at?: string | null;
    price_change_percentage?: Record<string, string | null>;
    volume_usd?: Record<string, string | null>;
    transactions?: Record<string, { buys?: number; sells?: number }>;
  };
  relationships?: { base_token?: Ref; quote_token?: Ref; dex?: Ref };
};
export type PoolSearch = { data?: Pool[]; included?: { id: string; attributes: { address: string; name?: string; symbol?: string } }[] };

const num = (s?: string | null) => (s === null || s === undefined || s === "" ? undefined : Number(s));

/** GeckoTerminal's pool search as pairs of this exact coin on the chains Crux trades, busiest then deepest first. */
export function quietPairsOf(j: PoolSearch, address: string): QuietPair[] {
  const tokens = new Map((j.included ?? []).map((t) => [t.id, t.attributes]));
  const t = address.toLowerCase();
  const out = (j.data ?? []).flatMap((p): QuietPair[] => {
    // An id is "<chain>_<address>".
    const token = (ref?: Ref) => {
      const id = ref?.data?.id ?? "";
      const cut = id.indexOf("_");
      return { chain: id.slice(0, cut), address: tokens.get(id)?.address ?? id.slice(cut + 1), name: tokens.get(id)?.name, symbol: tokens.get(id)?.symbol };
    };
    const { chain, ...baseToken } = token(p.relationships?.base_token);
    const { address: quote, symbol } = token(p.relationships?.quote_token);
    if (!CHAINS.has(chain) || (baseToken.address.toLowerCase() !== t && quote.toLowerCase() !== t)) return [];
    const a = p.attributes;
    const per = (r?: Record<string, string | null>) => ({ m5: num(r?.m5), h1: num(r?.h1), h6: num(r?.h6), h24: num(r?.h24) });
    return [
      {
        chainId: chain,
        dexId: p.relationships?.dex?.data?.id,
        pairAddress: a.address,
        baseToken,
        quoteToken: { address: quote, symbol },
        priceUsd: a.base_token_price_usd ?? undefined,
        priceChange: per(a.price_change_percentage),
        volume: per(a.volume_usd),
        txns: { m5: a.transactions?.m5, h1: a.transactions?.h1, h6: a.transactions?.h6, h24: a.transactions?.h24 },
        liquidity: { usd: num(a.reserve_in_usd) },
        marketCap: num(a.market_cap_usd),
        fdv: num(a.fdv_usd),
        pairCreatedAt: a.pool_created_at ? Date.parse(a.pool_created_at) : undefined,
      },
    ];
  });
  return out.sort((x, y) => (y.volume?.h24 ?? 0) - (x.volume?.h24 ?? 0) || (y.liquidity?.usd ?? 0) - (x.liquidity?.usd ?? 0));
}

const asked = new Map<string, { at: number; pairs: Promise<QuietPair[]> }>();
/**
 * The coin's quiet markets, asked once a minute per coin. In a browser through this site's /api/coin-lookup (one read
 * shared by every visitor; their own few GeckoTerminal reads a minute stay for the chart). Throws when it can't be read.
 */
export function quietPairs(address: string): Promise<QuietPair[]> {
  const key = address;
  const had = asked.get(key);
  if (had && Date.now() - had.at < 60_000) return had.pairs;
  const pairs = (async () => {
    const browser = typeof window !== "undefined";
    const r = await fetch(
      browser ? `/api/coin-lookup?address=${address}` : `https://api.geckoterminal.com/api/v2/search/pools?query=${address}&include=base_token,quote_token`,
      { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8_000) },
    );
    if (!r.ok) throw new Error(`quiet markets ${r.status}`);
    const j = (await r.json()) as unknown;
    return browser ? ((j as { pairs?: QuietPair[] }).pairs ?? []) : quietPairsOf(j as PoolSearch, address);
  })();
  asked.set(key, { at: Date.now(), pairs });
  pairs.catch(() => asked.delete(key));
  return pairs;
}
