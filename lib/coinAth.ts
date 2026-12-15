/**
 * A coin's all-time high in dollars (founder 2026-12-01: "buy it when it dips 40% from its ATH"): the highest 1-minute
 * close on its two busiest GeckoTerminal markets (a pump.fun coin's curve and its pool after it graduates), up to the
 * last 1,000 minutes. Closes, not wicks: one tiny trade at a silly price isn't a high anyone could sell at. The same
 * read as the server's dip scans (crux-solver scanrules.ts coinAth). Null when it can't be read.
 */
const GT_NET = { solana: "solana", base: "base", bnb: "bsc", robinhood: "robinhood", elysium: "elysium" } as const;

export async function coinAth(chain: keyof typeof GT_NET, address: string, f: typeof fetch = fetch): Promise<number | null> {
  const base = `https://api.geckoterminal.com/api/v2/networks/${GT_NET[chain]}`;
  const get = async <T>(url: string): Promise<T | null> => {
    const r = await f(url, { headers: { accept: "application/json" } }).catch(() => null);
    return r && r.ok ? ((await r.json()) as T) : null;
  };
  const pools = (await get<{ data?: { attributes?: { address?: string } }[] }>(`${base}/tokens/${address}/pools?page=1`))?.data ?? [];
  let high: number | null = null;
  for (const p of pools.slice(0, 2)) {
    const pool = p.attributes?.address;
    if (!pool) continue;
    const j = await get<{ data?: { attributes?: { ohlcv_list?: number[][] } } }>(`${base}/pools/${pool}/ohlcv/minute?aggregate=1&limit=1000&currency=usd&token=${address}`);
    for (const row of j?.data?.attributes?.ohlcv_list ?? []) {
      const close = Number(row[4]);
      if (Number.isFinite(close) && close > 0 && (high === null || close > high)) high = close;
    }
  }
  return high;
}
