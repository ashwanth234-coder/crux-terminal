import type { CommandStep } from "./commandIntent.ts";

/**
 * The Desk confirm card's summary grid for a one-coin buy plan: the buy's size, its take profit and its stop, in plain
 * words. Null for anything else (sells only, several coins, waits): the step list says those. Pure.
 */
export type PlanSummary = { coin: string; size: string; take: string; stop: string; stopSet: boolean; bigTake: boolean };

const pct = (x: number) => `${+x.toFixed(1)}%`;

export function planSummary(steps: CommandStep[]): PlanSummary | null {
  const trades = steps.filter((s) => s.kind !== "wait");
  if (trades.length === 0 || steps.length !== trades.length) return null;
  const coin = trades[0].coin.toLowerCase();
  if (trades.some((s) => s.coin.toLowerCase() !== coin)) return null;
  const buys = trades.filter((s) => s.kind === "buy" || s.kind === "dip");
  if (buys.length !== 1) return null;
  const b = buys[0];
  const size =
    b.kind === "buy"
      ? `$${b.usd}`
      : b.atMcap
        ? `$${b.usd} at ${b.atMcap >= 1e6 ? `$${+(b.atMcap / 1e6).toFixed(2)}M` : `$${+(b.atMcap / 1e3).toFixed(1)}K`} market cap`
        : `$${b.usd} after a ${pct(b.dropPct)} dip${b.fromHigh ? " from its high" : ""}`;
  const tps = trades.filter((s) => s.kind === "takeProfit");
  const stops = trades.filter((s) => s.kind === "stopLoss" || s.kind === "trailing");
  const part = (p: number) => (p >= 100 ? "" : ` (sells ${p}%)`);
  const take = tps.length ? tps.map((t) => `+${pct((t.multiple - 1) * 100)}${part(t.pct)}`).join(", ") : "Not set";
  const stop = stops.length
    ? stops.map((s) => (s.kind === "stopLoss" ? `−${pct(s.dropPct)}${part(s.pct)}` : `${pct(s.trailPct)} under its high${part(s.pct)}`)).join(", ")
    : "Not set";
  return { coin: b.coin, size, take, stop, stopSet: stops.length > 0, bigTake: tps.some((t) => t.multiple >= 1.5) };
}
