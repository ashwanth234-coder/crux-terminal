import { createPublicClient, erc20Abi, fallback, http, parseAbiItem, type Address } from "viem";
import { base } from "viem/chains";
import { parseTokenMeta, tokenMetaAbi, type TokenMeta } from "./tokenMeta.ts";
import { BASE_LOGS_RPCS, BASE_RPCS, NETWORK } from "./network.ts";
import { V4_FACTORY } from "./v4create.ts";
import { dollarCoins } from "./dollarCoins.ts";

/**
 * Every Crux V4 coin, ETH-paired and dollar coins, from each set's CruxV4LaunchFactory Launched events on Base mainnet
 * (server side): what the anti-copycat check compares a new launch against, and the newest-launches lists (/api/v4-coins).
 * A V4 coin is never cancelled, so its ticker, artwork and X account stay taken for good. Empty on the test site.
 */
const ETH_FACTORY_BLOCK = BigInt(74133628);
/** The dollar-coin factory's deploy block (its address comes from the server's /v1/health). */
const DOLLAR_FACTORY_BLOCK = BigInt(74134345);
/** The factories before 2026-12-23: their coins' tickers stay taken too. */
const PREVIOUS_FACTORIES: { factory: Address; quote: "ETH" | "USDC"; block: bigint }[] = [
  { factory: "0x8f4b00740343BEc81c57fbE3Ff6E8636574b0219", quote: "ETH", block: BigInt(62157561) },
  { factory: "0x23a62d64Ab9FFF531F0D42f4E91370600cbCB964", quote: "USDC", block: BigInt(63458211) },
];
/** Blocks per log read (public nodes cap a range). */
const CHUNK = BigInt(40_000);
const launched = parseAbiItem(
  "event Launched(address indexed coin, address indexed creator, bytes32 poolId, uint32 window, uint16 toCreatorBps, uint16 toLiquidityBps, uint16 toHoldersBps, uint256 creatorBought, uint256 vested, uint256 vestId)",
);
const logsClient = createPublicClient({ chain: base, transport: fallback(BASE_LOGS_RPCS.map((u) => http(u, { timeout: 10_000 }))) });
const client = createPublicClient({ chain: base, transport: fallback(BASE_RPCS.map((u) => http(u, { timeout: 8_000 }))) });

export type V4Quote = "ETH" | "USDC";
export type V4GuardLaunch = { token: Address; symbol: string; name: string; metadata: TokenMeta; quote: V4Quote; block: bigint };

type Found = { token: Address; quote: V4Quote; block: bigint };
/** One factory's progress: the last block read. */
type SetState = { factory: Address; quote: V4Quote; scanned: bigint };

/** Coins found so far: each call only reads what's new (a coin's ticker and metadata are fixed). */
const known: V4GuardLaunch[] = [];
const sets = new Map<string, SetState>();
/** Coins found whose ticker or metadata couldn't be read yet: read again on the next call. */
let unread: Found[] = [];

let running: Promise<V4GuardLaunch[]> | null = null;

export function readV4Launches(): Promise<V4GuardLaunch[]> {
  if (NETWORK.testnet) return Promise.resolve([]);
  // One read at a time, so two checks at once don't add the same coins twice.
  // A failed read never blocks the check of V8 / V9 launches: it answers with the V4 coins known so far (logged) and
  // reads the rest next time.
  running ??= scan()
    .catch((e: Error) => {
      console.warn(`v4 coins: couldn't read Crux V4 coins (${e.message?.split("\n")[0]}); using the ${known.length} known`);
      return known;
    })
    .finally(() => (running = null));
  return running;
}

/** When each launch block was made (unix seconds): read once per block. */
const blockTimes = new Map<bigint, number>();
export async function launchedAt(block: bigint): Promise<number> {
  const known = blockTimes.get(block);
  if (known !== undefined) return known;
  const t = Number((await client.getBlock({ blockNumber: block })).timestamp);
  blockTimes.set(block, t);
  return t;
}

async function scan(): Promise<V4GuardLaunch[]> {
  if (!sets.has(V4_FACTORY)) sets.set(V4_FACTORY, { factory: V4_FACTORY, quote: "ETH", scanned: ETH_FACTORY_BLOCK - BigInt(1) });
  for (const p of PREVIOUS_FACTORIES) if (!sets.has(p.factory)) sets.set(p.factory, { factory: p.factory, quote: p.quote, scanned: p.block - BigInt(1) });
  const dollar = await dollarCoins();
  if (dollar && !sets.has(dollar.factory)) sets.set(dollar.factory, { factory: dollar.factory, quote: "USDC", scanned: DOLLAR_FACTORY_BLOCK - BigInt(1) });
  const head = await client.getBlockNumber();
  for (const set of sets.values()) {
    let from = set.scanned + BigInt(1);
    while (from <= head) {
      const to = from + CHUNK - BigInt(1) < head ? from + CHUNK - BigInt(1) : head;
      const logs = await logsClient.getLogs({ address: set.factory, event: launched, fromBlock: from, toBlock: to });
      // Each range read is kept (a later range failing doesn't lose it); its coins wait for their ticker and metadata.
      for (const l of logs) if (l.args.coin) unread.push({ token: l.args.coin, quote: set.quote, block: l.blockNumber });
      set.scanned = to;
      from = to + BigInt(1);
    }
  }
  const todo = unread;
  if (todo.length > 0) {
    const meta = await client
      .multicall({
        allowFailure: true,
        contracts: todo.flatMap((t) => [
          { address: t.token, abi: erc20Abi, functionName: "symbol" } as const,
          { address: t.token, abi: tokenMetaAbi, functionName: "metadataURI" } as const,
          { address: t.token, abi: erc20Abi, functionName: "name" } as const,
        ]),
      })
      .catch(() => null);
    const next: Found[] = [];
    todo.forEach((f, i) => {
      const [sym, uri, name] = [meta?.[i * 3], meta?.[i * 3 + 1], meta?.[i * 3 + 2]];
      // A coin whose reads failed is kept aside and read again next time, never remembered with a blank ticker.
      if (sym?.status !== "success" || uri?.status !== "success") return void next.push(f);
      known.push({ ...f, symbol: sym.result as string, name: name?.status === "success" ? (name.result as string) : (sym.result as string), metadata: parseTokenMeta(uri.result as string) });
    });
    unread = next;
  }
  return known;
}
