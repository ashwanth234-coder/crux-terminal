import { connection } from "next/server";
import { createPublicClient, http } from "viem";
import { BASE_RPC_OVERRIDE } from "@/lib/network";
import { cruxBatchFactoryAbi } from "@/contracts/abis/batchAuction";
import { FACTORY_V3, FACTORY_V4, FACTORY_V5, FACTORY_V6, FACTORY_V7, FACTORY_V8 } from "@/lib/intents";
import { phaseV2, toAuctionV2, type AuctionV2 } from "@/lib/launchV2";
import { FACTORY_V9, V9_ON, factoryV9Abi } from "@/lib/v9";
import { NETWORK } from "@/lib/network";

/** How many of each factory's newest launches to consider. */
const LOOKBACK = 20;
/** Where to send traders when there is no launch to open (or the chain can't be read). */
const FALLBACK = "/launches";

// Same Base Sepolia endpoint as the wagmi config: the override if set, else the chain's public RPC.
const client = createPublicClient({
  chain: NETWORK.chain,
  transport: http(BASE_RPC_OVERRIDE, { timeout: 5_000 }),
});

type Candidate = { version: number; id: number; auction: AuctionV2 };

/**
 * The pro terminal to open, across every factory: the opening taking buys right now (the newest to start), else the
 * most recently graduated token (tradeable). Never a cancelled, closing or scheduled launch: nothing to trade there.
 */
function pickTerminal(candidates: Candidate[], now: number): Candidate | null {
  const phased = candidates.map((c) => ({ ...c, phase: phaseV2(c.auction, now) }));
  const open = phased.filter((c) => c.phase === "open").sort((a, b) => b.auction.startTime - a.auction.startTime)[0];
  if (open) return open;
  return phased.filter((c) => c.phase === "graduated").sort((a, b) => b.auction.settledAt - a.auction.settledAt)[0] ?? null;
}

/** The newest LOOKBACK launches of one factory (none for a factory fresh out of deployment). */
async function launchesOf(version: number, address: `0x${string}`): Promise<Candidate[]> {
  const f = { address, abi: cruxBatchFactoryAbi } as const;
  const count = Number(await client.readContract({ ...f, functionName: "auctionCount" }));
  const ids = Array.from({ length: Math.min(count, LOOKBACK) }, (_, i) => count - 1 - i);
  if (ids.length === 0) return [];
  const results = await client.multicall({ contracts: ids.map((id) => ({ ...f, functionName: "getAuction" as const, args: [BigInt(id)] as const })) });
  return ids.flatMap((id, i) => {
    const r = results[i];
    return r.status === "success" ? [{ version, id, auction: toAuctionV2(r.result) }] : [];
  });
}

/** The newest curve launch's terminal (launches are curve launches now), or null when there's none yet. */
async function latestV9(): Promise<string | null> {
  const count = Number(await client.readContract({ address: FACTORY_V9, abi: factoryV9Abi, functionName: "launchCount" }));
  return count > 0 ? `/launch/v9/${count - 1}` : null;
}

/**
 * With no coin of the trader's own to reopen: a big, always-trading Base coin (Virtuals, VIRTUAL) in the coin
 * terminal, its left rail listing every chain's coins. Not the newest curve launch: that opened an old dead test launch
 * ($BT) on the founder's demo (2026-12-07).
 */
const DEFAULT_COIN = "/base/0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b";

/** The coin the trader last had open (set by the coin terminal), if it's a coin page path. */
function lastCoin(request: Request): string | null {
  const m = /(?:^|;\s*)crux_last_coin=([^;]+)/.exec(request.headers.get("cookie") ?? "");
  if (!m) return null;
  let path: string;
  try {
    path = decodeURIComponent(m[1]);
  } catch {
    return null;
  }
  return /^\/(sol\/[1-9A-HJ-NP-Za-km-z]{32,44}|(bnb|base|rh)\/0x[0-9a-fA-F]{40})$/.test(path) ? path : null;
}

async function latestTerminal(): Promise<string> {
  if (V9_ON) return (await latestV9()) ?? DEFAULT_COIN;
  const factories = ([[8, FACTORY_V8], [7, FACTORY_V7], [6, FACTORY_V6], [5, FACTORY_V5], [4, FACTORY_V4], [3, FACTORY_V3]] as const).filter(
    (c): c is readonly [8 | 7 | 6 | 5 | 4 | 3, `0x${string}`] => c[1] !== null,
  );
  // One factory that can't be read doesn't hide the others' launches.
  const all = (await Promise.all(factories.map(([v, address]) => launchesOf(v, address).catch(() => [] as Candidate[])))).flat();
  const pick = pickTerminal(all, Math.floor(Date.now() / 1000));
  return pick ? `/launch/v${pick.version}/${pick.id}` : FALLBACK;
}

/**
 * /terminal: one click from the nav into a live pro trading view: the coin the trader last had open, else the newest
 * Crux launch (resolved on-chain per request), else SOL. Never a list page.
 */
export async function GET(request: Request) {
  await connection();
  const last = lastCoin(request);
  // Mainnet: the coin last open, else the default coin. Base Sepolia keeps opening its newest test launch.
  let path = last ?? (V9_ON || !NETWORK.testnet ? DEFAULT_COIN : FALLBACK);
  if (!last && NETWORK.testnet) {
    try {
      path = await latestTerminal();
    } catch {
      // Base Sepolia unreachable: open the default coin (or the launch list) instead.
    }
  }
  return new Response(null, {
    status: 307,
    headers: { Location: new URL(path, request.url).toString(), "Cache-Control": "no-store" },
  });
}
