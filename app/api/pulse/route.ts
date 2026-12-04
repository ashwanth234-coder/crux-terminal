import { connection } from "next/server";
import { solanaCurveLists, type CurveCoin } from "@/lib/solanaCoins";

/**
 * GET /api/pulse: Solana coins about to graduate from their launchpad's bonding curve, and coins that just graduated
 * (Jupiter's launchpad lists, every Solana launchpad), for the coin list's Bonding and Graduated tabs. Read by this
 * server and CDN-cached for 15 s, so every visitor shares one read; the last good lists stand in when Jupiter refuses.
 */
let last: { bonding: CurveCoin[]; graduated: CurveCoin[] } = { bonding: [], graduated: [] };

export async function GET() {
  await connection();
  const lists = await solanaCurveLists().catch(() => ({ bonding: [], graduated: [] }));
  const fresh = lists.bonding.length + lists.graduated.length > 0;
  if (fresh) last = lists;
  return Response.json(fresh ? lists : last, {
    headers: { "Cache-Control": fresh ? "public, s-maxage=15, stale-while-revalidate=60" : "public, s-maxage=5" },
  });
}
