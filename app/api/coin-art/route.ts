import { connection } from "next/server";
import { isAddress } from "viem";
import { fillCoinArt, type ArtNetwork } from "@/lib/coinArt";

/**
 * GET /api/coin-art?network=bsc|base|robinhood|elysium&token=0x…: the picture a coin stores in itself, for a coin page
 * whose market data has none (founder 2026-12-17: Elysium coins showed blank circles; GeckoTerminal has no picture for
 * them). A found picture is cached for a day, "none" for 10 minutes.
 */
const NETWORKS = new Set<ArtNetwork>(["bsc", "base", "robinhood", "elysium"]);

export async function GET(request: Request) {
  await connection();
  const q = new URL(request.url).searchParams;
  const network = q.get("network") as ArtNetwork;
  const token = q.get("token") ?? "";
  if (!NETWORKS.has(network) || !isAddress(token, { strict: false })) {
    return Response.json({ error: "network must be bsc, base, robinhood or elysium, token an address" }, { status: 400 });
  }
  const one: { address: string; icon?: string } = { address: token };
  const [coin] = await fillCoinArt(network, [one], 5_000).catch(() => [one]);
  const icon = coin?.icon ?? null;
  return Response.json(
    { icon },
    { headers: { "Cache-Control": icon ? "public, s-maxage=86400, stale-while-revalidate=604800" : "public, s-maxage=600" } },
  );
}
