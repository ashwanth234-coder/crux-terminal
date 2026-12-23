import { createPublicClient, fallback, getAddress, http, isAddress, parseAbi, zeroAddress, type Address } from "viem";
import { base } from "viem/chains";
import { dollarCoins } from "./dollarCoins.ts";
import { BASE_RPCS, NETWORK } from "./network.ts";
import { V4_FACTORY } from "./v4create.ts";
import { PREVIOUS_V4_COINS } from "./v4launch.ts";

/**
 * Whether a Base coin was really launched by Crux, read from Crux's own contracts (founder 2026-12-04: "can we protect
 * the 5afe ending contract?"). Anyone can mine an address ending in 5afe in under a second, so the ending proves
 * nothing; what a copycat can't fake is the record Crux's launch contracts keep:
 * - V4 coins (ETH-paired and dollar coins): each set's locker records the coin's creator, and only that set's factory
 *   can write it (CruxV4Locker.lockBands: OnlyFactory). Zero for any coin the factory didn't launch.
 * - V9 curve launches: the factory's curveOf(coin), zero for any coin it didn't launch.
 * Server side (/api/crux-coin), remembered per coin.
 */

export type CruxOrigin = { crux: true; kind: "eth" | "dollar" | "curve"; creator: Address | null } | { crux: false };

const factoryAbi = parseAbi(["function locker() view returns (address)"]);
const lockerAbi = parseAbi(["function creatorOf(address coin) view returns (address)"]);
const v9Abi = parseAbi(["function curveOf(address token) view returns (address)"]);

const client = createPublicClient({ chain: base, transport: fallback(BASE_RPCS.map((u) => http(u, { timeout: 8_000 }))) });

/**
 * The dollar-coin set's locker (deployed 2026-11-28, Safe-owned): used when the server's /v1/health can't be reached,
 * so a slow server never turns a real dollar coin into a "not from Crux" warning.
 */
const DOLLAR_LOCKER: Address = "0xeFaEcCc69C3EBcAb1Ae458eD1Dd4238632f91b62";

let ethLocker: Promise<Address | null> | null = null;
/** A failed read throws (the route answers 502 and the page shows nothing) rather than reading as "not Crux". */
const lockerOfEthSet = () =>
  (ethLocker ??= client
    .readContract({ address: V4_FACTORY, abi: factoryAbi, functionName: "locker" })
    .then((a) => (a === zeroAddress ? null : getAddress(a)))
    .catch((e: Error) => {
      ethLocker = null;
      throw e;
    }));

/** Crux coins stay Crux coins: remembered for good. A "no" is asked again after 5 minutes. */
const known = new Map<string, { origin: CruxOrigin; at: number }>();
const NO_TTL_MS = 5 * 60_000;

export async function cruxOrigin(token: string): Promise<CruxOrigin> {
  if (!isAddress(token, { strict: false })) return { crux: false };
  const coin = getAddress(token);
  const hit = known.get(coin);
  if (hit && (hit.origin.crux || Date.now() - hit.at < NO_TTL_MS)) return hit.origin;
  // A coin from the sets before 2026-12-23 (Crux's own test coins): its own locker has the creator.
  const prev = PREVIOUS_V4_COINS[coin.toLowerCase()];
  if (prev && !NETWORK.testnet) {
    const creator = await client.readContract({ address: prev.locker, abi: lockerAbi, functionName: "creatorOf", args: [coin] });
    const origin: CruxOrigin = { crux: true, kind: prev.quote === "USDC" ? "dollar" : "eth", creator: getAddress(creator) };
    known.set(coin, { origin, at: Date.now() });
    return origin;
  }

  const [eth, dollar] = await Promise.all([lockerOfEthSet(), dollarCoins().then((d) => d?.locker ?? (NETWORK.testnet ? null : DOLLAR_LOCKER))]);
  const creatorIn = (locker: Address | null) =>
    locker ? client.readContract({ address: locker, abi: lockerAbi, functionName: "creatorOf", args: [coin] }) : Promise.resolve(zeroAddress as Address);
  const factoryV9 = NETWORK.crux.factoryV9;
  const [ethCreator, dollarCreator, curve] = await Promise.all([
    creatorIn(eth),
    creatorIn(dollar),
    factoryV9 ? client.readContract({ address: factoryV9, abi: v9Abi, functionName: "curveOf", args: [coin] }) : Promise.resolve(zeroAddress as Address),
  ]);

  const origin: CruxOrigin =
    ethCreator !== zeroAddress
      ? { crux: true, kind: "eth", creator: getAddress(ethCreator) }
      : dollarCreator !== zeroAddress
        ? { crux: true, kind: "dollar", creator: getAddress(dollarCreator) }
        : curve !== zeroAddress
          ? { crux: true, kind: "curve", creator: null }
          : { crux: false };
  if (known.size > 20_000) known.clear();
  known.set(coin, { origin, at: Date.now() });
  return origin;
}
