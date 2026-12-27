"use client";

import { useQuery } from "@tanstack/react-query";
import { classify, NO_HOLDERS, UNLOCKED_POOL, UNLOCKED_STOCK_POOL, type BuyCheck } from "@/lib/buySafety";
import { coinbaseStock } from "@/lib/coinbaseStocks";
import { bundleWarning, findBundle, type MapHolder } from "@/lib/holderMap";
import { relay } from "@/hooks/useSolanaTrading";
import { solanaFacts, solanaWarnings } from "@/lib/coinScan";
import { creatorSoldOut, rugSigns } from "@/lib/rugSigns";
import type { LaunchHistory } from "@/lib/launchHistory";
import { evmRugFacts } from "@/lib/evmRug";
import { evmSafety } from "@/lib/tokenSafety";
import { erc20Abi, isAddress, type Address } from "viem";
import { baseReads as baseClient } from "@/lib/baseReads";
import { PREVIOUS_V4_COINS, V4_HOOK, hookAbi } from "@/lib/v4launch";
import { dollarCoins, maybeDollarCoin } from "@/lib/dollarCoins";

/**
 * "Is it a Crux launch", remembered: a yes for good (a coin never stops being one), a no for a minute, so the coin
 * page's card, its safety strip and the Desk ask the chain once between them (each read it on its own, 2026-12-03).
 * A read that failed isn't remembered.
 */
const cruxSeen = new Map<string, { at: number; yes: Promise<boolean> }>();

/**
 * Whether a Base coin is a Crux V4 launch (Crux's hook knows its launch time). Those are Crux's own contracts: fixed
 * supply, no tax, no owner, liquidity locked forever, so the outside scanners' check (which takes minutes to cover a
 * new coin) isn't needed. A read that fails counts as "not known to be Crux's": the ordinary check runs.
 */
export function isCruxV4Coin(coin: string): Promise<boolean> {
  if (!isAddress(coin, { strict: false })) return Promise.resolve(false);
  const key = coin.toLowerCase();
  const hit = cruxSeen.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit.yes;
  const yes = readCruxV4(coin).then((v) => {
    if (v === null) cruxSeen.delete(key);
    else if (v) cruxSeen.set(key, { at: Infinity, yes: Promise.resolve(true) });
    return v ?? false;
  });
  cruxSeen.set(key, { at: Date.now(), yes });
  if (cruxSeen.size > 2_000) cruxSeen.clear();
  return yes;
}

/** True or false as the chain says; null when it couldn't be read. */
async function readCruxV4(coin: string): Promise<boolean | null> {
  try {
    if (PREVIOUS_V4_COINS[coin.toLowerCase()]) return true; // a coin from the sets before 2026-12-23
    const cfg = await baseClient.readContract({ address: V4_HOOK, abi: hookAbi, functionName: "configOf", args: [coin as Address] });
    if (Number(cfg.launchedAt) > 0) return true;
    // A dollar coin (USDC-paired): its own hook, once dollar coins are on.
    const d = maybeDollarCoin(coin) ? await dollarCoins() : null;
    if (!d) return false;
    const dc = await baseClient.readContract({ address: d.hook, abi: hookAbi, functionName: "configOf", args: [coin as Address] });
    return Number(dc.launchedAt) > 0;
  } catch {
    return null;
  }
}

/**
 * A Crux V4 coin's name and ticker, read from the coin itself: for its first minutes, before the market sites list it
 * (it can already be traded on Crux, straight in its own pool). Null for any other coin.
 */
export async function cruxV4Facts(coin: string): Promise<{ address: string; name: string; symbol: string } | null> {
  if (!(await isCruxV4Coin(coin))) return null;
  try {
    const [name, symbol] = await Promise.all([
      baseClient.readContract({ address: coin as Address, abi: erc20Abi, functionName: "name" }),
      baseClient.readContract({ address: coin as Address, abi: erc20Abi, functionName: "symbol" }),
    ]);
    return { address: coin, name, symbol };
  } catch {
    return null;
  }
}

export type CheckChain = "solana" | "base" | "bnb" | "robinhood" | "elysium";

/**
 * A coin's biggest holders (lib/holderMap): Solana from Crux's server, BNB Chain and Base from GoPlus. Null when they
 * couldn't be read.
 */
export async function holdersOf(chain: CheckChain, coin: string): Promise<MapHolder[] | null> {
  try {
    if (chain === "solana") return (await relay<{ holders: MapHolder[] }>("/v1/solana/holders", { mint: coin })).holders;
    // No holder scanner covers Elysium yet (GoPlus doesn't, 2026-12-15).
    if (chain === "elysium") return null;
    const s = (await evmSafety(chain === "bnb" ? "bsc" : chain, [coin]))[coin.toLowerCase()];
    return s?.top ?? null;
  } catch {
    return null;
  }
}

export function useHolders(chain: CheckChain, coin: string | null) {
  return useQuery({ queryKey: ["holders", chain, coin], enabled: !!coin, staleTime: 60_000, queryFn: () => holdersOf(chain, coin!) });
}

/** One buyer split across many wallets, as a warning sign (or none); null when the holders couldn't be read. */
async function bundleSign(chain: CheckChain, coin: string): Promise<string[] | null> {
  const h = await holdersOf(chain, coin);
  if (!h) return null;
  const b = findBundle(h);
  return b ? [bundleWarning(b)] : [];
}

/** Whether a Solana coin's creator sold out (lib/rugSigns), from its launch trades; null when that can't be told yet. */
async function creatorSoldOf(coin: string) {
  try {
    const [c, l] = await Promise.all([
      relay<{ creator: string | null }>("/v1/creator", { chain: "solana", address: coin }),
      relay<LaunchHistory>("/v1/launch-history", { chain: "solana", coin }),
    ]);
    return l.loading || l.none ? null : creatorSoldOut(l.trades, c.creator);
  } catch {
    return null;
  }
}

/**
 * A coin's buy check (lib/buySafety), read as soon as its page opens so it's ready by the click; kept 5 minutes.
 * `null` while it's still being read.
 */
export async function buyCheckOf(chain: CheckChain, coin: string): Promise<BuyCheck> {
  if (chain === "solana") {
    const [f, bundle, sold] = await Promise.all([solanaFacts(coin), bundleSign(chain, coin), creatorSoldOf(coin)]);
    if (!f) return classify(null);
    const rug = rugSigns({ creatorSold: sold, organicPct: f.organicPct, volume1h: f.volume1h, createdAt: f.createdAt, graduatedAt: f.graduatedAt });
    // The bots sign says it more plainly than the general one.
    const rest = solanaWarnings(f).filter((w) => !(w === "Its trading looks like bots" && rug.some((r) => r.includes("bots"))));
    return { ...classify([...rug, ...rest, ...(bundle ?? [])], f.liquidity), rug, ...(bundle ? {} : { missed: NO_HOLDERS }) };
  }
  // Crux's own V4 coins: nothing for an outside scanner to find (and it may not have looked yet: the first minutes).
  if (chain === "base" && (await isCruxV4Coin(coin))) return { blocks: [], warnings: [], checked: true };
  // Elysium: no code scanner covers it yet (GoPlus doesn't, 2026-12-15). Its rug signs from its trades still count;
  // the rest is said plainly as "couldn't check", for the buyer to accept or not.
  if (chain === "elysium") {
    const facts = await evmRugFacts("elysium", coin).catch(() => null);
    const signs = facts ? rugSigns(facts) : [];
    const none = classify(null);
    return { ...none, warnings: [...signs, ...none.warnings], ...(signs.length ? { rug: signs } : {}) };
  }
  const net = chain === "bnb" ? "bsc" : chain;
  const [all, facts] = await Promise.all([evmSafety(net, [coin]).catch(() => ({}) as Record<string, null>), evmRugFacts(net, coin).catch(() => null)]);
  const s = all[coin.toLowerCase()];
  const b = s?.top ? findBundle(s.top) : null;
  // Rug signs (lib/rugSigns): the creator sold out, bump-bot volume, graduated too fast. Shown first, in red.
  const signs = facts ? rugSigns(facts) : [];
  // The rug signs a code scan can't see (live 2026-11-29: BEA, rugged 36 s after it was bought): pool money the creator
  // can pull, and a coin too new for its holders and pool lock to be read.
  const rug = s
    ? [
        ...(s.lpLockedPct !== undefined && s.lpLockedPct < 50 ? [chain === "base" && coinbaseStock(coin) ? UNLOCKED_STOCK_POOL : UNLOCKED_POOL] : []),
        ...(s.holders === undefined || s.lpLockedPct === undefined ? ["Too new to check fully: its holders and whether its pool money is locked can't be read yet"] : []),
      ]
    : [];
  const checked = classify(s ? [...signs, ...s.warnings, ...rug, ...(b ? [bundleWarning(b)] : [])] : null);
  return signs.length ? { ...checked, warnings: checked.checked ? checked.warnings : [...signs, ...checked.warnings], rug: signs } : checked;
}

export function useBuyCheck(chain: CheckChain, coin: string | null): BuyCheck | null {
  const q = useQuery({
    queryKey: ["buy-check", chain, coin],
    enabled: !!coin,
    staleTime: 5 * 60_000,
    // A source that was busy: ask again by itself instead of keeping "couldn't check" for 5 minutes (no scanner covers Elysium).
    refetchInterval: (q) => (chain !== "elysium" && q.state.data && (!q.state.data.checked || q.state.data.missed) ? 15_000 : false),
    queryFn: () => buyCheckOf(chain, coin!),
  });
  return q.data ?? null;
}
