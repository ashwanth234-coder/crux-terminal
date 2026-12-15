/**
 * BNB Chain coins for the terminal (docs: crux-solver docs/bnb-chain.md): search and coin facts from DexScreener's free
 * API (a coin appears once per pair; its deepest pair stands for it), candles from GeckoTerminal ("bsc").
 */
import { bySearchRank, searchWorthy } from "./searchRank.ts";

export type BnbCoin = {
  address: string;
  name: string;
  symbol: string;
  icon?: string;
  price?: number;
  change24h?: number;
  mcap?: number;
  liquidity?: number;
  /** Traded in the last day (USD), for ranking a name search. */
  volume24h?: number;
};

type Pair = {
  chainId: string;
  baseToken: { address: string; name: string; symbol: string };
  priceUsd?: string;
  liquidity?: { usd?: number };
  marketCap?: number;
  fdv?: number;
  priceChange?: { h24?: number };
  volume?: { h24?: number };
  info?: { imageUrl?: string };
};

/** DexScreener's name for an EVM chain the terminal trades on. */
type DexChain = "bsc" | "base" | "robinhood" | "elysium";
/** The deepest pair of each coin on one chain (DexScreener's "bsc", "base" or "robinhood"), as a coin. */
function coinsOf(pairs: Pair[], chainId: DexChain = "bsc"): BnbCoin[] {
  const best = new Map<string, Pair>();
  for (const p of pairs) {
    if (p.chainId !== chainId) continue;
    const k = p.baseToken.address.toLowerCase();
    const have = best.get(k);
    if (!have || (p.liquidity?.usd ?? 0) > (have.liquidity?.usd ?? 0)) best.set(k, p);
  }
  return [...best.values()].map((p) => ({
    address: p.baseToken.address,
    name: p.baseToken.name,
    symbol: p.baseToken.symbol.replace(/^\$/, ""),
    icon: p.info?.imageUrl,
    price: p.priceUsd ? Number(p.priceUsd) : undefined,
    change24h: p.priceChange?.h24,
    mcap: p.marketCap ?? p.fdv,
    liquidity: p.liquidity?.usd,
    volume24h: p.volume?.h24,
  }));
}

/** BNB Chain coins matching a ticker, name or address: a deep pool, or a real pool and real trading; the most traded first (lib/searchRank). */
export async function searchBnbCoins(q: string, limit = 4, chainId: DexChain = "bsc"): Promise<BnbCoin[]> {
  const s = q.trim().replace(/^\$/, "");
  if (s.length < 2) return [];
  const r = await fetch(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(s)}`);
  if (!r.ok) return [];
  const pairs = ((await r.json()) as { pairs?: Pair[] }).pairs ?? [];
  return coinsOf(pairs, chainId)
    .filter(searchWorthy)
    .sort(bySearchRank)
    .slice(0, limit);
}

/** A pasted 0x address: the coin on each chain that has a market for it (one DexScreener read; Base, BNB Chain, Robinhood Chain). */
export async function coinsByAddress(address: string): Promise<{ chain: DexChain; coin: BnbCoin }[]> {
  const r = await fetch(`https://api.dexscreener.com/latest/dex/search?q=${address}`);
  if (!r.ok) throw new Error(`coin lookup ${r.status}`);
  const pairs = ((await r.json()) as { pairs?: Pair[] }).pairs ?? [];
  const out: { chain: DexChain; coin: BnbCoin }[] = [];
  for (const chain of ["base", "bsc", "robinhood", "elysium"] as const) {
    const hit = coinsOf(pairs, chain).find((c) => c.address.toLowerCase() === address.toLowerCase());
    if (hit) out.push({ chain, coin: hit });
  }
  return out;
}

/** One coin's facts by its address on BNB Chain, or null when no BNB Chain market has it. */
export async function bnbCoin(address: string, chainId: DexChain = "bsc"): Promise<BnbCoin | null> {
  const r = await fetch(`https://api.dexscreener.com/latest/dex/search?q=${address}`);
  if (!r.ok) return null;
  const hit = coinsOf(((await r.json()) as { pairs?: Pair[] }).pairs ?? [], chainId).find((c) => c.address.toLowerCase() === address.toLowerCase());
  return hit ?? null;
}

/**
 * Which chain a pasted 0x address trades on: "bnb" when DexScreener has it on BNB Chain and not on Base,
 * "robinhood" when only Robinhood Chain has it, "elysium" when only Elysium does, else "base" (Crux launches and Base coins open on /token/, as before).
 */
export async function chainOf0x(address: string): Promise<"bnb" | "base" | "robinhood" | "elysium"> {
  try {
    const r = await fetch(`https://api.dexscreener.com/latest/dex/search?q=${address}`);
    const pairs = (((await r.json()) as { pairs?: Pair[] }).pairs ?? []).filter((p) => p.baseToken.address.toLowerCase() === address.toLowerCase());
    if (pairs.some((p) => p.chainId === "base")) return "base";
    if (pairs.some((p) => p.chainId === "bsc")) return "bnb";
    if (pairs.some((p) => p.chainId === "robinhood")) return "robinhood";
    return pairs.some((p) => p.chainId === "elysium") ? "elysium" : "base";
  } catch {
    return "base";
  }
}

/** Crux's fee on a BNB Chain coin, as the trade panel states it (majors aren't set up on BNB Chain yet). */
export const bnbFeeText = "Fee 0.5%, at least $0.05.";

/** Base coins matching a ticker, name or address, with real liquidity, deepest first (DexScreener). */
export const searchBaseCoins = (q: string, limit = 4) => searchBnbCoins(q, limit, "base");
/** One coin's facts by its address on Base, or null when no Base market has it. */
export const baseCoin = (address: string) => bnbCoin(address, "base");

/** Robinhood Chain coins matching a ticker, name or address, with real liquidity, deepest first (DexScreener). */
export const searchRobinhoodCoins = (q: string, limit = 4) => searchBnbCoins(q, limit, "robinhood");
/** One coin's facts by its address on Robinhood Chain, or null when no Robinhood Chain market has it. */
export const robinhoodCoin = (address: string) => bnbCoin(address, "robinhood");

/** Elysium coins (Kinetiq's Hyperliquid chain) matching a ticker, name or address, with real liquidity (DexScreener). */
export const searchElysiumCoins = (q: string, limit = 4) => searchBnbCoins(q, limit, "elysium");
/** One coin's facts by its address on Elysium, or null when no Elysium market has it. */
export const elysiumCoin = (address: string) => bnbCoin(address, "elysium");
