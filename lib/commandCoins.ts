import { isAddress } from "viem";
import type { CommandChain } from "@/lib/commandIntent";
import { bnbCoin, chainOf0x, searchBaseCoins, searchBnbCoins, searchElysiumCoins, searchRobinhoodCoins } from "@/lib/bnbCoins";
import { isSolanaAddress, searchSolanaCoins, solanaCoin } from "@/lib/solanaCoins";
import { evmAddressKind, solanaAddressKind } from "@/lib/addressKind";
import { isFakeStock, samePriceAsStock, STOCK_MIN_LIQUIDITY, stockForWord } from "@/lib/coinbaseStocks";

/** A coin a command names, found on one chain. `crux`: a Crux launch (it trades through Crux's own router on Base). */
export type FoundCoin = { chain: CommandChain; address: string; symbol: string; name: string; price?: number; liquidity?: number; crux?: boolean; verified?: boolean };

/** What the command bar needs from the launch feed (the header search's list). */
export type LaunchLite = { token: string; symbol: string; name: string };

const same = (a: string, b: string) => a.trim().replace(/^\$/, "").toLowerCase() === b.trim().replace(/^\$/, "").toLowerCase();

/**
 * The coins a command's word could mean, best first: an address is looked up where it lives; a ticker is matched
 * exactly (never "starts with", so "BONK" can't land on "BONKFAKE") across Crux's launches, Solana (Jupiter, verified
 * or liquid only), Base and BNB Chain (DexScreener, $50k+ liquidity only). Crux launches first, then the deepest.
 * `chain` keeps only that chain's coins. Empty: nothing safe matched.
 */
export async function findCoins(query: string, chain: CommandChain | undefined, launches: LaunchLite[]): Promise<FoundCoin[]> {
  const q = query.trim();
  const keep = (c: FoundCoin) => !chain || c.chain === chain;

  if (isAddress(q, { strict: false })) {
    const launch = launches.find((l) => l.token.toLowerCase() === q.toLowerCase());
    if (launch) return ([{ chain: "base", address: launch.token, symbol: launch.symbol, name: launch.name, crux: true }] as FoundCoin[]).filter(keep);
    let where: "base" | "bnb" | "robinhood" | "elysium" = chain === "base" || chain === "bnb" || chain === "robinhood" || chain === "elysium" ? chain : await chainOf0x(q);
    const c = await bnbCoin(q, where === "bnb" ? "bsc" : where);
    if (!c) {
      // No market for it: a coin only if a token is really there (a new coin's contract), never a wallet (live
      // 2026-12-02: the trader's own wallet became "Buy $2 of COIN"). Unknown (a chain unread) is refused too.
      const k = await evmAddressKind(q, chain === "base" || chain === "bnb" || chain === "robinhood" || chain === "elysium" ? [chain] : undefined);
      if (k.kind !== "coin") return [];
      where = k.chain ?? where;
    }
    return [{ chain: where, address: q, symbol: c?.symbol ?? "COIN", name: c?.name ?? "", price: c?.price, liquidity: c?.liquidity }].filter(keep);
  }
  if (isSolanaAddress(q)) {
    const c = await solanaCoin(q).catch(() => null);
    // Not a coin Jupiter knows: a mint (a brand-new coin) or nothing; a wallet is never bought.
    if (!c && (await solanaAddressKind(q)) !== "coin") return [];
    return [{ chain: "solana" as const, address: q, symbol: c?.symbol ?? "COIN", name: c?.name ?? "", price: c?.price, liquidity: c?.liquidity }].filter(keep);
  }

  // A Coinbase stock by its ticker ("NVDA", "NVDAc", "IVV"): the real token on Base, when its market is deep enough.
  // Read even when another chain is asked for: its price tells that chain's real NVDA from junk wearing the ticker.
  const stock = stockForWord(q);
  const [sol, base, bnb, rh, ely, stockMarket] = await Promise.all([
    !chain || chain === "solana" ? searchSolanaCoins(q, 8).catch(() => []) : [],
    !chain || chain === "base" ? searchBaseCoins(q, 6).catch(() => []) : [],
    !chain || chain === "bnb" ? searchBnbCoins(q, 6).catch(() => []) : [],
    !chain || chain === "robinhood" ? searchRobinhoodCoins(q, 6).catch(() => []) : [],
    !chain || chain === "elysium" ? searchElysiumCoins(q, 6).catch(() => []) : [],
    stock ? bnbCoin(stock.address, "base").catch(() => null) : null,
  ]);
  const cruxSet = new Set(launches.map((l) => l.token.toLowerCase()));
  const found: FoundCoin[] = [
    ...launches.filter((l) => same(l.symbol, q)).map((l) => ({ chain: "base" as const, address: l.token, symbol: l.symbol, name: l.name, crux: true })),
    ...sol.filter((c) => same(c.symbol, q)).map((c) => ({ chain: "solana" as const, address: c.mint, symbol: c.symbol, name: c.name, price: c.price, liquidity: c.liquidity })),
    ...(stock && stockMarket && (stockMarket.liquidity ?? 0) >= STOCK_MIN_LIQUIDITY
      ? [{ chain: "base" as const, address: stock.address, symbol: stock.symbol, name: stock.name, price: stockMarket.price, liquidity: stockMarket.liquidity, verified: true }]
      : []),
    // Copies of a Coinbase stock ("NVDAC" at another address) never match; the real one is added above.
    ...base.filter((c) => same(c.symbol, q) && !cruxSet.has(c.address.toLowerCase()) && !isFakeStock(c.symbol, c.address) && c.address.toLowerCase() !== stock?.address.toLowerCase()).map((c) => ({ chain: "base" as const, address: c.address, symbol: c.symbol, name: c.name, price: c.price, liquidity: c.liquidity })),
    ...bnb.filter((c) => same(c.symbol, q)).map((c) => ({ chain: "bnb" as const, address: c.address, symbol: c.symbol, name: c.name, price: c.price, liquidity: c.liquidity })),
    ...rh.filter((c) => same(c.symbol, q)).map((c) => ({ chain: "robinhood" as const, address: c.address, symbol: c.symbol, name: c.name, price: c.price, liquidity: c.liquidity })),
    ...ely.filter((c) => same(c.symbol, q)).map((c) => ({ chain: "elysium" as const, address: c.address, symbol: c.symbol, name: c.name, price: c.price, liquidity: c.liquidity })),
  ];
  return rankCoins(samePriceAsStock(found).filter(keep));
}

/** Crux launches first, then a verified stock token, then the deepest market. Pure, for tests. */
export function rankCoins(list: FoundCoin[]): FoundCoin[] {
  return [...list].sort((a, b) => Number(!!b.crux) - Number(!!a.crux) || Number(!!b.verified) - Number(!!a.verified) || (b.liquidity ?? 0) - (a.liquidity ?? 0));
}

export const CHAIN_NAME: Record<CommandChain, string> = { base: "Base", solana: "Solana", bnb: "BNB Chain", robinhood: "Robinhood Chain", elysium: "Elysium" };
