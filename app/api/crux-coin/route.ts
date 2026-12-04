import { connection } from "next/server";
import { isAddress } from "viem";
import { cruxOrigin } from "@/lib/cruxOrigin";

/**
 * GET /api/crux-coin?token=0x…: whether Crux's launch contracts really created this Base coin (lib/cruxOrigin.ts), for
 * the coin page's "Launched on Crux ✓" mark and its warning on 5afe look-alikes. A Crux coin is cached for a day; a
 * "no" for a minute; a failed read isn't cached at all (502).
 */
export async function GET(request: Request) {
  await connection();
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (!isAddress(token, { strict: false })) return Response.json({ error: "token must be an address" }, { status: 400 });
  try {
    const origin = await cruxOrigin(token);
    return Response.json(origin, {
      headers: { "Cache-Control": origin.crux ? "public, s-maxage=86400, stale-while-revalidate=604800" : "public, s-maxage=60" },
    });
  } catch {
    return Response.json({ error: "Couldn't read Crux's launch contracts. Try again." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
