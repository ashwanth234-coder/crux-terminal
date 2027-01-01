import { connection } from "next/server";
import { isCoinAddress, quietPairs } from "@/lib/quietMarket";

/**
 * GET /api/coin-lookup?address=…: the markets of a coin DexScreener no longer lists (lib/quietMarket.ts), CDN-cached so
 * every visitor shares one read. A failed read is a 502, never "no market".
 */
export async function GET(request: Request) {
  await connection();
  const address = new URL(request.url).searchParams.get("address") ?? "";
  if (!isCoinAddress(address)) return Response.json({ error: "address must be a coin address" }, { status: 400 });
  try {
    const pairs = await quietPairs(address);
    return Response.json({ pairs }, { headers: { "Cache-Control": pairs.length ? "public, s-maxage=60, stale-while-revalidate=300" : "public, s-maxage=30" } });
  } catch {
    return Response.json({ error: "busy" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
