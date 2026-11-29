import { connection } from "next/server";
import { createPublicClient, fallback, http, getAddress, isAddress, type Address } from "viem";
import { base } from "viem/chains";
import { BASE_RPCS, NETWORK } from "@/lib/network";
import { rateLimiter, noReceiptPossible } from "@/lib/receiptGuard";
import { RELAY_URL } from "@/lib/readCache";
import { ttlCache } from "@/lib/ttlCache";
import { readV4Launches } from "@/lib/v4Launches";
import { contractsOf, readCreator, readV4Launch, type V4Launch } from "@/lib/v4launch";
import { buildReceipt, fetchRewards, readEarlyFees, readEthUsd, readWalletPaid, type Receipt, type RewardsResult } from "@/lib/v4receipt";

/**
 * GET /api/rewards?wallet=0x…: every Crux coin that paid (or owes) this wallet something: creator payouts from the
 * coins it launched and holder payouts from the coins it held through day one, newest coin first. Every number is read
 * from the posted lists and the chain (lib/v4receipt), the same as the shareable receipt (/api/receipt).
 */
/** `launchedOnly`: a coin this wallet launched that hasn't paid it anything yet (its rules and early fees still show). */
export type RewardRow = Receipt & { token: string; symbol: string; quote: "ETH" | "USDC"; launchedOnly?: boolean };

const client = createPublicClient({ chain: base, transport: fallback(BASE_RPCS.map((u) => http(u, { timeout: 8_000 }))) });
const answers = ttlCache<RewardRow[]>(1_000, 60_000);
const launches = ttlCache<V4Launch | null>(500, 60_000);
const files = ttlCache<RewardsResult>(500, 60_000);
const creators = ttlCache<Address>(500, 600_000);
/** 10 lookups a minute per client address. */
const allow = rateLimiter(10, 60_000);

const json = (body: unknown, status = 200, maxAge = 30) =>
  Response.json(body, { status, headers: { "Cache-Control": status === 200 ? `public, max-age=${maxAge}, s-maxage=${maxAge}` : "no-store" } });

export async function GET(request: Request) {
  await connection();
  const w = new URL(request.url).searchParams.get("wallet") ?? "";
  if (!isAddress(w, { strict: false })) return json({ error: "wallet must be an address" }, 400);
  if (NETWORK.testnet) return json({ rows: [] });
  const wallet = getAddress(w);
  const done = answers.get(wallet);
  if (done) return json({ rows: done });
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  if (!allow(ip)) return json({ error: "Too many requests. Wait a minute." }, 429);
  try {
    const coins = [...(await readV4Launches())].sort((a, b) => (b.block > a.block ? 1 : -1));
    const ethUsd = await readEthUsd(client).catch(() => null);
    const rows: RewardRow[] = [];
    for (const c of coins) {
      const r = await rowFor(c.token, c.symbol, c.quote, wallet, ethUsd).catch(() => null);
      if (r) rows.push(r);
    }
    answers.set(wallet, rows);
    return json({ rows });
  } catch {
    return json({ error: "Couldn't read Base right now. Try again in a moment." }, 503);
  }
}

async function rowFor(token: Address, symbol: string, quote: "ETH" | "USDC", wallet: Address, ethUsd: number | null): Promise<RewardRow | null> {
  let launch = launches.get(token);
  if (launch === undefined) {
    launch = await readV4Launch(client, token);
    launches.set(token, launch);
  }
  if (!launch) return null;
  let list = files.get(token);
  if (!list) {
    list = await fetchRewards(RELAY_URL, token);
    if (list.status !== "error") files.set(token, list);
  }
  if (list.status === "error") return null;
  const file = list.status === "ok" ? list.file : null;
  let creator = creators.get(token) ?? null;
  if (!creator) {
    creator = await readCreator(client, token, contractsOf(launch).locker);
    if (creator) creators.set(token, creator);
  }
  // Not the creator and no line in the posted list: nothing for this wallet, and no log is read.
  if (noReceiptPossible(file, wallet, creator)) return null;
  const { hook, rewards } = contractsOf(launch);
  const [earlyFees, paid] = await Promise.all([
    readEarlyFees(client, hook, token, launch),
    readWalletPaid(client, hook, rewards, token, wallet, launch, file?.snapshotAt ?? launch.launchedAt + 86_400),
  ]);
  const r = buildReceipt({ symbol, launch, file, wallet, logs: { earlyFees, ...paid }, ethUsd });
  if (r) return { ...r, token, symbol, quote };
  if (!creator || creator.toLowerCase() !== wallet.toLowerCase()) return null;
  // The creator, with nothing paid out yet: the coin's facts, read the same way, and no amount.
  const facts = buildReceipt({ symbol, launch, file, wallet, logs: { earlyFees, holderPaid: null, creatorPaid: { amount: BigInt(0), tx: "0x" } }, ethUsd });
  return facts ? { ...facts, shareEth: "Nothing yet", shareUsd: null, paid: false, tx: null, token, symbol, quote, launchedOnly: true } : null;
}
