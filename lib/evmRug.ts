import { relay } from "@/hooks/useSolanaTrading";
import { poolTrades } from "@/lib/coinMarket";
import { creatorSoldOut, washShare, type RugFacts } from "@/lib/rugSigns";
import type { LaunchHistory } from "@/lib/launchHistory";
import type { DexPair } from "@/lib/solanaCoins";

type EvmNet = "bsc" | "base" | "robinhood" | "elysium";

/** A launchpad's curve (four.meme, flap.sh), not a pool: a coin moves off it when it graduates. */
const isCurve = (p: Pick<DexPair, "dexId">) => p.dexId === "fourmeme" || p.dexId === "flapsh" || p.dexId === "pumpfun";

/**
 * The rug facts for a BNB Chain, Base or Robinhood Chain coin (lib/rugSigns), read from the browser:
 *   - when it launched on its curve and when its first real pool opened (DexScreener), for "graduated too fast";
 *   - its busiest pool's last 300 trades (GeckoTerminal), for bump-bot volume;
 *   - its creator (Crux's /v1/creator) and, on BNB Chain, its launch trades (Crux's /v1/launch-history), for "the
 *     creator sold out".
 * Each part is left out when it can't be read: never a guess.
 */
export async function evmRugFacts(network: EvmNet, coin: string): Promise<RugFacts> {
  const [pairs, creator, launch] = await Promise.all([
    fetch(`https://api.dexscreener.com/token-pairs/v1/${network}/${coin}`)
      .then((r) => (r.ok ? (r.json() as Promise<DexPair[]>) : []))
      .catch(() => [] as DexPair[]),
    relay<{ creator: string | null }>("/v1/creator", { chain: network === "bsc" ? "bnb" : network, address: coin })
      .then((c) => c.creator)
      .catch(() => null),
    network === "bsc" ? relay<LaunchHistory>("/v1/launch-history", { chain: "bsc", coin }).catch(() => null) : Promise.resolve(null),
  ]);
  const curve = pairs.filter(isCurve).sort((a, b) => (a.pairCreatedAt ?? Infinity) - (b.pairCreatedAt ?? Infinity))[0];
  const pools = pairs.filter((p) => !isCurve(p) && (p.liquidity?.usd ?? 0) > 0 && /^0x[0-9a-fA-F]{40}$/.test(p.pairAddress));
  const firstPool = [...pools].sort((a, b) => (a.pairCreatedAt ?? Infinity) - (b.pairCreatedAt ?? Infinity))[0];
  const busiest = [...pools].sort((a, b) => (b.volume?.h1 ?? 0) - (a.volume?.h1 ?? 0) || (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))[0];
  const recent = busiest ? await poolTrades(network, busiest.pairAddress, coin).catch(() => []) : [];
  const launchTrades = launch && !launch.loading && !launch.none ? launch.trades : [];
  // The creator sold out: only from trades that reach back to launch (its launch curve's); else it can't tell.
  const sold = launchTrades.length ? creatorSoldOut([...launchTrades, ...recent], creator) : null;
  // Graduated too fast: timed from the launch trades (first trade to graduation). DexScreener's dates for a curve and
  // its new pool came out equal (live 2026-12-06), so they're only used when there's no launch record.
  const first = launchTrades.reduce((m, t) => Math.min(m, t.time), Infinity);
  const timing =
    // (A launch record cut short, its oldest trades left out, would make it look faster than it was: not timed.)
    launch?.complete && launch.graduatedAt && Number.isFinite(first) && !(launch as { truncated?: boolean }).truncated
      ? { createdAt: first, graduatedAt: launch.graduatedAt * 1000 }
      : !launchTrades.length && curve?.pairCreatedAt && firstPool?.pairCreatedAt
        ? { createdAt: curve.pairCreatedAt, graduatedAt: firstPool.pairCreatedAt }
        : {};
  return { creatorSold: sold, wash: washShare(recent), ...timing };
}
