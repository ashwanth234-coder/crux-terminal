/**
 * This browser's reads of the free market data site (GeckoTerminal): it answers about five a minute per visitor
 * (measured 2026-12-28). Charts come first: any other read (a market's trades while the live feed is down) may only use
 * the first few of a minute and otherwise waits its turn. A refusal reaches a
 * page as a plain network error (it carries no CORS header), so any failure rests the reads for a while.
 */
export function makeAllowance(o: { fetch: typeof fetch; now?: () => number; perMinute?: number; forCharts?: number; sleep?: (ms: number) => Promise<void> }) {
  const now = o.now ?? Date.now;
  const sleep = o.sleep ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
  const most = o.perMinute ?? 5;
  const lists = most - (o.forCharts ?? 3);
  const calls: number[] = [];
  let quietUntil = 0;
  /** How long until a read may go (0: now). */
  const wait = (chart: boolean) => {
    const t = now();
    while (calls.length && t - calls[0] >= 60_000) calls.shift();
    const max = chart ? most : lists;
    return Math.max(0, quietUntil - t, calls.length >= max ? calls[calls.length - max] + 60_000 - t : 0);
  };
  return async (url: string, kind: "chart" | "list" = "list"): Promise<Response> => {
    const patience = kind === "chart" ? 0 : 45_000;
    const from = now();
    for (let w = wait(kind === "chart"); w > 0; w = wait(kind === "chart")) {
      if (now() + w - from > patience) throw new Error("resting");
      await sleep(w);
    }
    calls.push(now());
    try {
      const r = await o.fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8_000) });
      if (r.status === 429) quietUntil = now() + 13_000;
      return r;
    } catch (e) {
      quietUntil = now() + 13_000;
      throw e;
    }
  };
}

export const geckoGet = makeAllowance({ fetch: (u, i) => fetch(u, i) });
