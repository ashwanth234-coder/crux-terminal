import { connection } from "next/server";
import { RELAY_URL } from "@/lib/readCache";
import { launchedAt, readV4Launches } from "@/lib/v4Launches";

/**
 * GET /api/v4-coins?limit=6: the newest Crux V4 coins on Base (ETH-paired and dollar coins), newest first. Market cap
 * and launch time come from Crux's own indexer (every trade since launch, via the server's /v1/crux-coins); liquidity
 * and 24 h change from DexScreener; GeckoTerminal prices a quiet pool when both miss it. CDN-cached 20 s.
 */
export type V4CoinRow = {
  token: string;
  symbol: string;
  name: string;
  image: string | null;
  quote: "ETH" | "USDC";
  /** Seconds since launch (its launch block's time). */
  ageSec: number | null;
  mcap: number | null;
  liquidity: number | null;
  change24h: number | null;
};

type IndexerCoin = { token: string; launchedAt: number | null; mcapUsd: number | null };
type Pair = { baseToken: { address: string }; marketCap?: number; fdv?: number; liquidity?: { usd?: number }; priceChange?: { h24?: number } };

export async function GET(request: Request) {
  await connection();
  const limit = Math.max(1, Math.min(50, Number(new URL(request.url).searchParams.get("limit")) || 6));
  try {
    const all = await readV4Launches();
    const newest = [...all].sort((a, b) => (b.block > a.block ? 1 : b.block < a.block ? -1 : 0)).slice(0, limit);
    const now = Math.floor(Date.now() / 1000);
    // Crux's own record first: a slow or stopped indexer just leaves the market data sites to answer.
    const own = new Map<string, IndexerCoin>();
    if (newest.length > 0) {
      const got = await fetch(`${RELAY_URL}/v1/crux-coins`, { signal: AbortSignal.timeout(2_500) })
        .then((r) => (r.ok ? (r.json() as Promise<{ coins?: IndexerCoin[] }>) : { coins: [] }))
        .catch(() => ({ coins: [] as IndexerCoin[] }));
      for (const c of got.coins ?? []) own.set(c.token.toLowerCase(), c);
    }
    const times = await Promise.all(newest.map((c) => own.get(c.token.toLowerCase())?.launchedAt ?? launchedAt(c.block).catch(() => null)));
    const pairs: Pair[] =
      newest.length === 0
        ? []
        : await fetch(`https://api.dexscreener.com/tokens/v1/base/${newest.map((c) => c.token).join(",")}`, { signal: AbortSignal.timeout(6_000) })
            .then((r) => (r.ok ? (r.json() as Promise<Pair[]>) : []))
            .catch(() => []);
    // DexScreener drops quiet pools; GeckoTerminal still prices them (its value only).
    const missing = newest.filter((c) => !pairs.some((p) => p.baseToken.address.toLowerCase() === c.token.toLowerCase()) && own.get(c.token.toLowerCase())?.mcapUsd == null);
    const gecko = new Map<string, { fdv: number | null }>();
    if (missing.length > 0) {
      type GeckoToken = { attributes: { address: string; fdv_usd?: string | null; market_cap_usd?: string | null } };
      const got = await fetch(`https://api.geckoterminal.com/api/v2/networks/base/tokens/multi/${missing.map((c) => c.token).join(",")}`, { signal: AbortSignal.timeout(6_000) })
        .then((r) => (r.ok ? (r.json() as Promise<{ data?: GeckoToken[] }>) : { data: [] }))
        .catch(() => ({ data: [] as GeckoToken[] }));
      const num = (v: string | null | undefined) => (v != null && Number.isFinite(Number(v)) ? Number(v) : null);
      for (const t of got.data ?? []) gecko.set(t.attributes.address.toLowerCase(), { fdv: num(t.attributes.market_cap_usd) ?? num(t.attributes.fdv_usd) });
    }
    const coins: V4CoinRow[] = newest.map((c, i) => {
      const best = pairs.filter((p) => p.baseToken.address.toLowerCase() === c.token.toLowerCase()).sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))[0];
      return {
        token: c.token,
        symbol: c.symbol,
        name: c.name,
        image: c.metadata.image,
        quote: c.quote,
        ageSec: times[i] === null ? null : Math.max(0, now - times[i]!),
        mcap: own.get(c.token.toLowerCase())?.mcapUsd ?? best?.marketCap ?? best?.fdv ?? gecko.get(c.token.toLowerCase())?.fdv ?? null,
        // GeckoTerminal counts only the ETH side of a one-sided launch pool (a few dollars), so its depth isn't shown.
        liquidity: best?.liquidity?.usd ?? null,
        change24h: best?.priceChange?.h24 ?? null,
      };
    });
    return Response.json({ coins }, { headers: { "Cache-Control": "public, s-maxage=20, stale-while-revalidate=60", "Access-Control-Allow-Origin": "*" } });
  } catch {
    return Response.json({ coins: [], error: "Couldn't read Base right now." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
