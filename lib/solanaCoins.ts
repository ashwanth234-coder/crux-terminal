/**
 * Solana coins for the terminal (plan: docs/one-account-everywhere.md, phase D): search and coin facts from Jupiter's
 * free token API, candles from GeckoTerminal's free API. Read straight from the browser; both allow it.
 */
import { firstMarketAt } from "./coinAge.ts";
import { quietPairs } from "./quietMarket.ts";
import { sideMarketTest } from "./mainMarket.ts";
import { geckoGet } from "./geckoAllowance.ts";
import { RELAY_URL } from "./readCache.ts";
import { bySearchRank, searchWorthy } from "./searchRank.ts";

export type SolanaCoin = {
  mint: string;
  name: string;
  symbol: string;
  icon?: string;
  price?: number;
  change24h?: number;
  mcap?: number;
  liquidity?: number;
  verified: boolean;
  decimals?: number;
};

type JupToken = {
  decimals?: number;
  id: string;
  name?: string;
  symbol?: string;
  icon?: string;
  usdPrice?: number;
  mcap?: number;
  liquidity?: number;
  isVerified?: boolean;
  stats24h?: { priceChange?: number; buyVolume?: number; sellVolume?: number };
  stats1h?: { priceChange?: number; buyVolume?: number; sellVolume?: number };
  tags?: string[];
};

/** Stablecoins and dollar tokens: never worth listing in a trader's coin list. */
export const isStable = (symbol: string) => /usd|^dai$|^eurc?$|^xaut$|^paxg$/i.test(symbol);

/** A trending coin with its last-hour move and trading. */
export type TrendingCoin = SolanaCoin & { change1h?: number; volume1h?: number };

/** Jupiter's tags for tokenized stocks (xStocks and the like): their own Stocks tab. */
const STOCK_TAGS = new Set(["stocks", "xstocks", "equities"]);
/**
 * Not what a trader means by "trending" (founder 2026-12-04: "surely jlp is not trending"): Jupiter's hourly list was
 * mostly stocks, gold, DeFi and liquid-staking tokens (ANT, JLP, NVDAx, GLDx, RAY, sUSD).
 */
const NOT_TRENDING_TAGS = new Set([...STOCK_TAGS, "rwa", "defi", "commodities", "lst"]);
const tagged = (t: JupToken, set: Set<string>) => (t.tags ?? []).some((x) => set.has(x.toLowerCase()));
const volume1h = (t: JupToken) => (t.stats1h?.buyVolume ?? 0) + (t.stats1h?.sellVolume ?? 0);

async function jupList(path: string): Promise<JupToken[]> {
  const r = await fetch(`https://lite-api.jup.ag/tokens/v2/${path}`);
  if (!r.ok) return [];
  const list = (await r.json()) as JupToken[];
  return Array.isArray(list) ? list : [];
}

/**
 * Solana's trending coins of the last hour (Jupiter): coins people trade for the coin (memes and launchpad coins),
 * not stocks, gold, DeFi or staking tokens, not the big coins (Top) or stablecoins, and not thin pools. Most traded first.
 */
export async function trendingSolanaCoins(minLiquidity = 20_000): Promise<TrendingCoin[]> {
  const list = await jupList("toptrending/1h?limit=100");
  return list
    .filter((t) => !tagged(t, NOT_TRENDING_TAGS) && !SOLANA_MAJORS_LISTED.includes(t.id))
    .map((t) => ({ ...toCoin(t), change1h: t.stats1h?.priceChange, volume1h: volume1h(t) }))
    .filter((c) => !isStable(c.symbol) && (c.liquidity ?? 0) >= minLiquidity)
    .sort((a, b) => (b.volume1h ?? 0) - (a.volume1h ?? 0));
}

/** Tokenized stocks on Solana (Jupiter's most traded of the day, tagged as stocks), most traded this hour first. */
export async function solanaStocks(): Promise<TrendingCoin[]> {
  const lists = await Promise.all(["toptraded/24h?limit=100", "toptrending/1h?limit=100"].map(jupList));
  const seen = new Set<string>();
  return lists
    .flat()
    .filter((t) => tagged(t, STOCK_TAGS) && !seen.has(t.id) && seen.add(t.id))
    .map((t) => ({ ...toCoin(t), change1h: t.stats1h?.priceChange, volume1h: volume1h(t) }))
    .sort((a, b) => (b.volume1h ?? 0) - (a.volume1h ?? 0));
}

/** A Solana coin on (or just off) a launchpad's bonding curve, from Jupiter's launchpad lists (every Solana launchpad). */
export type CurveCoin = TrendingCoin & { launchpad?: string; progress?: number; graduatedAt?: number; createdAt?: number };

/**
 * Coins about to graduate from their bonding curve (closest first) and coins that just did (newest first). Read by
 * the site's server (/api/pulse, cached), not the browser.
 */
export async function solanaCurveLists(): Promise<{ bonding: CurveCoin[]; graduated: CurveCoin[] }> {
  type Pool = { bondingCurve?: number; createdAt?: string; baseAsset?: JupToken & { launchpad?: string; graduatedAt?: string; createdAt?: string } };
  const r = await fetch("https://datapi.jup.ag/v1/pools/gems", {
    method: "POST",
    headers: { "content-type": "application/json" },
    // Below these a coin is dust: no picture, no trading, a list of zeros.
    body: JSON.stringify({ aboutToGraduate: { timeframe: "1h", minMcap: 8_000, minVolume24h: 3_000 }, graduated: { timeframe: "1h", minMcap: 15_000, minVolume24h: 5_000 } }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!r.ok) return { bonding: [], graduated: [] };
  const j = (await r.json()) as { aboutToGraduate?: { pools?: Pool[] }; graduated?: { pools?: Pool[] } };
  const coin = (p: Pool): CurveCoin | null => {
    const t = p.baseAsset;
    if (!t?.id || isStable(t.symbol ?? "")) return null;
    return {
      ...toCoin(t),
      change1h: t.stats1h?.priceChange,
      volume1h: volume1h(t),
      launchpad: t.launchpad,
      progress: p.bondingCurve,
      graduatedAt: t.graduatedAt ? Date.parse(t.graduatedAt) : undefined,
      createdAt: Date.parse(t.createdAt ?? p.createdAt ?? "") || undefined,
    };
  };
  const once = (l: (CurveCoin | null)[]) => {
    const seen = new Set<string>();
    return l.filter((c): c is CurveCoin => c !== null && !seen.has(c.mint) && !!seen.add(c.mint));
  };
  return {
    bonding: once((j.aboutToGraduate?.pools ?? []).map(coin)).sort((a, b) => (b.progress ?? 0) - (a.progress ?? 0)),
    graduated: once((j.graduated?.pools ?? []).map(coin)).sort((a, b) => (b.graduatedAt ?? 0) - (a.graduatedAt ?? 0)),
  };
}

const toCoin = (t: JupToken): SolanaCoin => ({
  mint: t.id,
  // SOL trades as its wrapped form; traders know it as Solana.
  name: t.id === "So11111111111111111111111111111111111111112" ? "Solana" : (t.name ?? ""),
  // Some coins put the $ in their own symbol ("$WIF"); the UI adds one.
  symbol: (t.symbol ?? "").replace(/^\$/, ""),
  icon: t.icon,
  price: t.usdPrice,
  change24h: t.stats24h?.priceChange,
  mcap: t.mcap,
  liquidity: t.liquidity,
  verified: t.isVerified === true,
  decimals: t.decimals,
});

/**
 * Solana majors (verified on Jupiter, deep liquidity, 2026-11-17): the right side of the "barbell", for size traders.
 * They pay the lower fee; crux-solver soltraderelay.ts SOLANA_MAJOR_MINTS holds the same list (keep them in step).
 */
export const SOLANA_MAJORS = [
  "So11111111111111111111111111111111111111112", // SOL
  "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij", // cbBTC
  "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", // JUP
  "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", // BONK
  "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", // WIF
  "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", // RAY
];

/**
 * Every Solana major the site lists (Majors tab, terminal rail): the low-fee list above plus more big coins, verified on
 * Jupiter 2026-11-19. The extra ones pay the normal fee until crux-solver's list includes them.
 */
export const SOLANA_MAJORS_LISTED = [
  ...SOLANA_MAJORS,
  "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs", // ETH
  "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", // JitoSOL
  "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN", // TRUMP
  "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump", // Fartcoin
  "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr", // POPCAT
  "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof", // RENDER
  "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3", // PYTH
  "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL", // JTO
];
/** A freshly launched Solana coin, with the facts that tell a rug from a runner (the Trenches tab). */
export type FreshCoin = SolanaCoin & {
  createdAt: number;
  holders?: number;
  launchpad?: string;
  /** Nobody can mint more of it / freeze holders' coins. */
  mintOff?: boolean;
  freezeOff?: boolean;
  /** How much of the supply the creator holds, in percent, and how many coins they've launched before. */
  creatorPct?: number;
  creatorLaunches?: number;
  organic?: string;
  buys5m?: number;
  sells5m?: number;
};

type JupRecent = JupToken & {
  createdAt?: string;
  firstPool?: { createdAt?: string };
  holderCount?: number;
  launchpad?: string;
  organicScoreLabel?: string;
  audit?: { mintAuthorityDisabled?: boolean; freezeAuthorityDisabled?: boolean; devBalancePercentage?: number; devMints?: number };
  stats5m?: { numBuys?: number; numSells?: number };
};

/** The newest Solana coins (Jupiter's recent list), newest first, leaving out ones with almost no money in their pool. */
export async function freshSolanaCoins(minLiquidity = 1_000): Promise<FreshCoin[]> {
  const r = await fetch("https://lite-api.jup.ag/tokens/v2/recent");
  if (!r.ok) return [];
  const list = (await r.json()) as JupRecent[];
  if (!Array.isArray(list)) return [];
  return list
    .map((t) => ({
      ...toCoin(t),
      createdAt: Date.parse(t.firstPool?.createdAt ?? t.createdAt ?? "") || Date.now(),
      holders: t.holderCount,
      launchpad: t.launchpad,
      mintOff: t.audit?.mintAuthorityDisabled,
      freezeOff: t.audit?.freezeAuthorityDisabled,
      creatorPct: t.audit?.devBalancePercentage,
      creatorLaunches: t.audit?.devMints,
      organic: t.organicScoreLabel,
      buys5m: t.stats5m?.numBuys,
      sells5m: t.stats5m?.numSells,
    }))
    .filter((c) => (c.liquidity ?? 0) >= minLiquidity && !isStable(c.symbol))
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** Crux's fee on a Solana coin, as the trade panel states it. */
export const solanaFeeText = (mint: string) => (SOLANA_MAJORS.includes(mint) ? "Fee 0.15%, at least $0.05." : "Fee 0.5%, at least $0.05.");

/** Several coins' facts at once (Jupiter's search takes a comma-separated list of mints). */
export async function solanaCoins(mints: string[]): Promise<SolanaCoin[]> {
  const r = await fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${mints.join(",")}`);
  if (!r.ok) return [];
  const list = ((await r.json()) as JupToken[]).map(toCoin);
  return mints.map((m) => list.find((c) => c.mint === m)).filter((c): c is SolanaCoin => c !== undefined);
}

/** A Solana address (base58, 32-44 characters, no 0/O/I/l). */
export const isSolanaAddress = (s: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s.trim());

/**
 * Solana coins matching a ticker, name or address: verified ones, or ones with real liquidity, best first. A thin
 * unverified copy of a famous ticker is left out, so a search for "BONK" doesn't put a fake first.
 */
export async function searchSolanaCoins(q: string, limit = 5): Promise<SolanaCoin[]> {
  const s = q.trim().replace(/^\$/, "");
  if (s.length < 2) return [];
  const r = await fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(s)}`);
  if (!r.ok) return [];
  // With the day's trading (lib/searchRank): a real coin with a modest pool is listed, above its dust-pool copies.
  const list = ((await r.json()) as JupToken[]).map((t) => ({ ...toCoin(t), volume24h: (t.stats24h?.buyVolume ?? 0) + (t.stats24h?.sellVolume ?? 0) }));
  const exact = isSolanaAddress(s);
  return list
    .filter((c) => exact || searchWorthy(c))
    .sort(bySearchRank)
    .slice(0, limit);
}

/** One coin's facts by its mint, or null when Jupiter doesn't know it. */
export async function solanaCoin(mint: string): Promise<SolanaCoin | null> {
  const r = await fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(mint)}`);
  // A busy or failed read is retried, never taken as "not listed" (a fresh pump coin showed that, 2026-11-18).
  if (!r.ok) throw new Error(`coin lookup ${r.status}`);
  const hit = ((await r.json()) as JupToken[]).find((t) => t.id === mint);
  if (hit) return toCoin(hit);
  // Not in Jupiter's list yet (minutes-old coins): its market on DexScreener still names it.
  const pair = await deepestPair("solana", mint);
  if (!pair || pair.baseToken.address !== mint) return null;
  return {
    mint,
    name: pair.baseToken.name ?? "",
    symbol: (pair.baseToken.symbol ?? "").replace(/^\$/, ""),
    price: pair.priceUsd ? Number(pair.priceUsd) : undefined,
    change24h: pair.priceChange?.h24,
    mcap: pair.marketCap ?? pair.fdv,
    liquidity: pair.liquidity?.usd,
    verified: false,
  };
}

export type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };
export type Timeframe = "1m" | "5m" | "15m" | "1h" | "4h" | "1d";
const FRAMES: Record<Timeframe, { unit: "minute" | "hour" | "day"; aggregate: number }> = {
  "1m": { unit: "minute", aggregate: 1 },
  "5m": { unit: "minute", aggregate: 5 },
  "15m": { unit: "minute", aggregate: 15 },
  "1h": { unit: "hour", aggregate: 1 },
  "4h": { unit: "hour", aggregate: 4 },
  "1d": { unit: "day", aggregate: 1 },
};

/** GeckoTerminal's name for each chain the terminal charts. */
/** "base" is Base MAINNET (the mirror showcase); the rest of the app reads Base Sepolia through its own config. */
export type ChartNetwork = "solana" | "bsc" | "base" | "robinhood" | "elysium";
/** A coin's market as DexScreener lists it (its free API allows ~300 reads a minute, so it carries the live stats). */
export type DexPair = {
  dexId?: string;
  /** DexScreener's tags for the pool, e.g. ["v4"] for a Uniswap V4 pool. */
  labels?: string[];
  pairAddress: string;
  baseToken: { address: string; name?: string; symbol?: string };
  quoteToken: { address: string; symbol?: string };
  priceUsd?: string;
  priceChange?: { m5?: number; h1?: number; h6?: number; h24?: number };
  txns?: Record<"m5" | "h1" | "h6" | "h24", { buys?: number; sells?: number } | undefined>;
  volume?: { m5?: number; h1?: number; h6?: number; h24?: number };
  liquidity?: { usd?: number };
  marketCap?: number;
  fdv?: number;
  pairCreatedAt?: number;
  /** When the coin's first market opened (ms), which can be long before this one (lib/coinAge.ts). */
  firstMarketAt?: number;
  /** The team's links, when they gave DexScreener any. */
  info?: { websites?: { label?: string; url?: string }[]; socials?: { type?: string; url?: string }[] };
};

const DEX_CHAIN: Record<ChartNetwork, string> = { solana: "solana", bsc: "bsc", base: "base", robinhood: "robinhood", elysium: "elysium" };
/** A pool id the chart can follow on this network: any Solana id; a 20-byte address on EVM; a 32-byte V4 pool id on Base, Robinhood Chain and Elysium. */
export function poolIdOk(network: ChartNetwork, id: string): boolean {
  if (network === "solana") return true;
  if (/^0x[0-9a-fA-F]{40}$/.test(id)) return true;
  return (network === "base" || network === "robinhood" || network === "elysium") && /^0x[0-9a-fA-F]{64}$/.test(id);
}
const pairCache = new Map<string, { at: number; pair: Promise<DexPair | null>; none?: boolean }>();
/**
 * The coin's deepest market (most money in it), with its live numbers: one read per coin every 15 s, shared by
 * everything on the page asking at once. Its address is the pool the chart and trades follow.
 */
export function deepestPair(network: ChartNetwork, token: string): Promise<DexPair | null> {
  const key = `${network}:${token.toLowerCase()}`;
  const hit = pairCache.get(key);
  // A coin with no market found is asked about again after 3 s: a launch opened seconds ago is found as soon as Crux's
  // indexer has it (founder 2026-12-07: $QB's chart stayed empty for about a minute after launch).
  if (hit && Date.now() - hit.at < (hit.none ? 3_000 : 15_000)) return hit.pair;
  const pair = (async () => {
    const r = await fetch(`https://api.dexscreener.com/token-pairs/v1/${DEX_CHAIN[network]}/${token}`).catch(() => null);
    // A Crux coin DexScreener doesn't list (a quiet or minutes-old pool): its own pool from Crux's indexer.
    if (!r?.ok) {
      const own = network === "base" ? await cruxPair(token) : null;
      if (own) return own;
      throw new Error(`markets ${r?.status ?? "unreachable"}`);
    }
    const t = token.toLowerCase();
    // A four.meme launch curve ("<coin>:4meme") is followed as the coin's own address, as the market data sites name it.
    const pairs = ((await r.json()) as DexPair[]).map((p) => (/^0x[0-9a-fA-F]{40}:4meme$/.test(p.pairAddress) ? { ...p, pairAddress: p.pairAddress.slice(0, 42) } : p)).filter(
      // Pools with a 0x… address (a 32-byte Uniswap V4 pool id only on Base, where Crux's V4 coins live), or any Solana
      // one: the chart's source reads those.
      (p) => (p.baseToken.address.toLowerCase() === t || p.quoteToken.address.toLowerCase() === t) && poolIdOk(network, p.pairAddress),
    );
    // The market trading right now (last 5 minutes, then the hour, then today; the server's live feed picks the same):
    // a coin that just moved from its pump.fun curve to PumpSwap still shows the curve as today's busiest.
    const v = (p: DexPair) => [p.volume?.m5 ?? 0, p.volume?.h1 ?? 0, p.volume?.h24 ?? 0, p.liquidity?.usd ?? 0];
    // A launch curve (pump.fun, four.meme, flap.sh) goes last once the coin has a real pool with money in it: it
    // graduated, though the curve's last minutes still rank first (live 2026-12-06: a flap.sh coin's chart froze).
    const curve = (p: DexPair) => p.dexId === "pumpfun" || p.dexId === "fourmeme" || p.dexId === "flapsh";
    const graduated = pairs.some((p) => !curve(p) && (p.liquidity?.usd ?? 0) > 0);
    // Nor does a side market far smaller than the main one (lib/mainMarket.ts).
    const side = sideMarketTest(pairs, curve);
    const last = (p: DexPair) => (graduated && curve(p) ? 2 : side(p) ? 1 : 0);
    const best = pairs.sort((x, y) => {
      const a = v(x);
      const b = v(y);
      return last(x) - last(y) || b[0] - a[0] || b[1] - a[1] || b[2] - a[2] || b[3] - a[3];
    })[0];
    if (best) return { ...best, firstMarketAt: firstMarketAt(pairs, best.pairAddress) };
    return (network === "base" ? await cruxPair(token) : null) ?? (await quietPairs(token)).find((p) => p.chainId === DEX_CHAIN[network] && poolIdOk(network, p.pairAddress)) ?? null;
  })();
  const entry: { at: number; pair: Promise<DexPair | null>; none?: boolean } = { at: Date.now(), pair };
  pairCache.set(key, entry);
  pair.then((p) => void (entry.none = p === null), () => pairCache.delete(key));
  return pair;
}

/** The coin's deepest pool (its candles, stats and trades follow that pool). */
export const topPool = async (network: ChartNetwork, token: string) => (await deepestPair(network, token))?.pairAddress ?? null;

type CruxCoinRow = { token: string; symbol: string | null; name: string | null; pool: string | null; quoteToken: string | null; source: string | null; launchedAt: number | null; lastPrice: number | null; mcapUsd: number | null; vol24h?: { usd: number; trades: number } };
let cruxCoins: { at: number; rows: Promise<CruxCoinRow[]> } | null = null;
/**
 * A Crux coin's own market as a pair, from Crux's indexer (the server's /v1/crux-coins, every trade since launch), or
 * null for any other coin. The market data sites drop quiet pools and list new ones minutes late.
 */
async function cruxPair(token: string): Promise<DexPair | null> {
  const load = () => {
    const rows = fetch(`${RELAY_URL}/v1/crux-coins`, { signal: AbortSignal.timeout(4_000) })
      .then((r) => (r.ok ? (r.json() as Promise<{ coins?: CruxCoinRow[] }>) : { coins: [] }))
      .then((j) => j.coins ?? [])
      .catch(() => [] as CruxCoinRow[]);
    cruxCoins = { at: Date.now(), rows };
  };
  if (!cruxCoins || Date.now() - cruxCoins.at > 30_000) load();
  let c = (await cruxCoins!.rows).find((x) => x.token === token.toLowerCase());
  // Not in a list read before it launched: read the list again (at most every 3 s) rather than wait out the 30 s.
  if (!c && Date.now() - cruxCoins!.at > 3_000) {
    load();
    c = (await cruxCoins!.rows).find((x) => x.token === token.toLowerCase());
  }
  if (!c?.pool || !c.quoteToken) return null;
  return {
    dexId: "uniswap",
    labels: c.pool.length === 66 ? ["v4"] : ["v3"],
    pairAddress: c.pool,
    baseToken: { address: c.token, name: c.name ?? undefined, symbol: c.symbol ?? undefined },
    quoteToken: { address: c.quoteToken, symbol: c.source === "v4-usdc" ? "USDC" : "ETH" },
    priceUsd: c.lastPrice !== null ? String(c.lastPrice) : undefined,
    marketCap: c.mcapUsd ?? undefined,
    volume: c.vol24h ? { h24: c.vol24h.usd } : undefined,
    pairCreatedAt: c.launchedAt ? c.launchedAt * 1000 : undefined,
  };
}

/** USD candles for a coin, oldest first, from its deepest pool. Empty when there's no pool or the API is busy. */
export async function coinCandles(network: ChartNetwork, token: string, tf: Timeframe): Promise<Candle[]> {
  const pool = await topPool(network, token);
  if (!pool) return [];
  const f = FRAMES[tf];
  const q = new URLSearchParams({ aggregate: String(f.aggregate), limit: "300", currency: "usd", token });
  const r = await geckoGet(`https://api.geckoterminal.com/api/v2/networks/${network}/pools/${pool}/ohlcv/${f.unit}?${q}`, "chart");
  if (!r.ok) return [];
  const rows = ((await r.json()) as { data?: { attributes?: { ohlcv_list?: number[][] } } }).data?.attributes?.ohlcv_list ?? [];
  return rows
    .map(([time, open, high, low, close, volume]) => ({ time, open, high, low, close, volume }))
    .sort((a, b) => a.time - b.time);
}

/** A price for display: enough significant digits for a $0.00001 coin, two decimals for a $50 one. */
export const fmtPrice = (p: number) => (p >= 1 ? `$${p.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : `$${p.toPrecision(4)}`);
/** $1.2M, $34K. */
export const fmtCompact = (n: number) => `$${Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n)}`;

/** USD candles for a Solana coin. */
export const solanaCandles = (mint: string, tf: Timeframe) => coinCandles("solana", mint, tf);
