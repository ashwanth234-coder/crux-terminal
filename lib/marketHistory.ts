import type { Candle } from "./candles.ts";
import { geckoGet } from "./geckoAllowance.ts";

/**
 * A market's candles as the chart holds them: one unbroken run, oldest first. `more`: older ones exist, not read yet.
 * `partial`: the history couldn't be read just now, so this may be out of date or missing (asked again in seconds).
 */
export type History = { candles: Candle[]; more: boolean; partial?: boolean; pool?: string | null };

/** What's held, with a fresh newest page: joined where they meet, else the page alone (never a hole). Pure. */
export function withNewestPage(held: History | undefined, page: History): History {
  if (!held?.candles.length) return page;
  if (!page.candles.length) return page.partial ? { ...held, partial: true } : page;
  const start = page.candles[0].time;
  if (held.candles[held.candles.length - 1].time < start) return page;
  const older = held.candles.filter((c) => c.time < start);
  // Nothing older held: the page says whether there's more. Otherwise what's held does.
  return older.length ? { ...page, candles: [...older, ...page.candles], more: held.more } : page;
}

/** What's held, with the page before it. Pure. */
export function withOlderPage(held: History, page: History): History {
  const from = held.candles[0]?.time ?? Infinity;
  const older = page.candles.filter((c) => c.time < from);
  return { ...held, candles: older.length ? [...older, ...held.candles] : held.candles, more: page.more };
}

const FRAMES: [number, "minute" | "hour" | "day", number][] = [
  [86_400, "day", 1],
  [14_400, "hour", 4],
  [3_600, "hour", 1],
  [900, "minute", 15],
  [300, "minute", 5],
  [60, "minute", 1],
];

/** A page from the market data site: rows [time, o, h, l, c, v] in any order, as candles of `interval` seconds. Pure. */
export function pageCandles(rows: readonly number[][], size: number, interval: number): Candle[] {
  const sorted = rows.filter((r) => r.length >= 6 && r[4] > 0).sort((a, b) => a[0] - b[0]);
  const out: Candle[] = [];
  for (const [t, open, high, low, close, volume] of sorted) {
    const time = Math.floor(t / interval) * interval;
    const last = out[out.length - 1];
    if (last && last.time === time) {
      last.high = Math.max(last.high, high);
      last.low = Math.min(last.low, low);
      last.close = close;
      last.volume += volume;
    } else out.push({ time, open, high, low, close, volume, trades: 0 });
  }
  // The oldest period may have begun before a full page did: left out rather than drawn half-counted.
  return size !== interval && sorted.length >= 900 && out.length > 1 && sorted[0][0] !== out[0].time ? out.slice(1) : out;
}

/**
 * One page straight from the market data site (GeckoTerminal), by this visitor's own browser: the stand-in for when it
 * refuses Crux's server, whose few reads a minute every visitor shares (2026-12-28: after two or three coins every
 * chart came up without its history). Refused here too, it throws.
 */
export async function directPage(network: string, pool: string, token: string, interval: number, before?: number): Promise<History> {
  const [size, unit, aggregate] = FRAMES.find(([s]) => interval % s === 0) ?? FRAMES[FRAMES.length - 1];
  const q = new URLSearchParams({ aggregate: String(aggregate), limit: "1000", currency: "usd", token, ...(before !== undefined ? { before_timestamp: String(before) } : {}) });
  const r = await geckoGet(`https://api.geckoterminal.com/api/v2/networks/${network}/pools/${pool}/ohlcv/${unit}?${q}`, "chart");
  if (r.status === 404) return { candles: [], more: false, pool };
  if (before !== undefined && (r.status === 400 || r.status === 401)) return { candles: [], more: false, pool };
  if (!r.ok) throw new Error(`candles ${r.status}`);
  const rows = ((await r.json()) as { data?: { attributes?: { ohlcv_list?: number[][] } } }).data?.attributes?.ohlcv_list ?? [];
  const candles = pageCandles(rows, size, interval).filter((c) => before === undefined || c.time < before);
  return { candles, more: candles.length > 0 && rows.length >= 900, pool };
}
