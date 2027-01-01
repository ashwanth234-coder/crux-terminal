/**
 * BNB Chain coins for the terminal (docs: crux-solver docs/bnb-chain.md): search and coin facts from DexScreener's free
 * API (a coin appears once per pair; its deepest pair stands for it), candles from GeckoTerminal ("bsc").
 */
import { evmAddressKind } from "./addressKind.ts";
import { quietPairs } from "./quietMarket.ts";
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
  baseToken: { address: string; name?: string; symbol?: string };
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
    name: p.baseToken.name ?? "",
    symbol: (p.baseToken.symbol ?? "").replace(/^\$/, ""),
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

/** The coin on each chain that has a market for it, among these pairs. */
function coinsAt(pairs: Pair[], address: string): { chain: DexChain; coin: BnbCoin }[] {
  return (["base", "bsc", "robinhood", "elysium"] as const).flatMap((chain) => {
    const coin = coinsOf(pairs, chain).find((c) => c.address.toLowerCase() === address.toLowerCase());
    return coin ? [{ chain, coin }] : [];
  });
}

/**
 * A pasted 0x address: the coin on each chain that has a market for it. DexScreener first; a coin it has dropped for
 * being quiet is found on GeckoTerminal (lib/quietMarket.ts). Throws when neither could be read.
 */
export async function coinsByAddress(address: string): Promise<{ chain: DexChain; coin: BnbCoin }[]> {
  const r = await fetch(`https://api.dexscreener.com/latest/dex/search?q=${address}`).catch(() => null);
  const listed = r?.ok ? coinsAt(((await r.json()) as { pairs?: Pair[] }).pairs ?? [], address) : [];
  return listed.length ? listed : coinsAt(await quietPairs(address), address);
}

/** One coin's facts by its address on BNB Chain (or `chainId`), or null when no market there has it. */
export async function bnbCoin(address: string, chainId: DexChain = "bsc"): Promise<BnbCoin | null> {
  const found = await coinsByAddress(address).catch(() => []);
  return found.find((c) => c.chain === chainId)?.coin ?? null;
}

export type CoinChain = "bnb" | "base" | "robinhood" | "elysium";
/**
 * The chain a 0x coin is on: where it has a market (`here` first, else Base, BNB Chain, Robinhood Chain, Elysium), else
 * where its contract is (a coin with no market yet). Null when it's on none of them, or the chains couldn't be read.
 */
export async function chainOfCoin(address: string, here?: CoinChain): Promise<CoinChain | null> {
  const at = (await coinsByAddress(address).catch(() => [])).map((c): CoinChain => (c.chain === "bsc" ? "bnb" : c.chain));
  if (at.length) return here && at.includes(here) ? here : at[0];
  const all: CoinChain[] = ["base", "bnb", "robinhood", "elysium"];
  return (await evmAddressKind(address, here ? [here, ...all.filter((c) => c !== here)] : all)).chain ?? null;
}

/** Which chain a pasted 0x address opens on: chainOfCoin, or Base when it's on none (Crux launches open through /token/). */
export const chainOf0x = async (address: string): Promise<CoinChain> => (await chainOfCoin(address)) ?? "base";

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
