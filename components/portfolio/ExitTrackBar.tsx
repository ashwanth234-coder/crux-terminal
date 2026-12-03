"use client";

import type { CoinOrderView } from "@/hooks/useCoinOrders";
import { exitTrack } from "@/lib/exitTrack";

/** A coin's live exits from the login's orders: its take profit, and its stop (a trailing stop counts at its current level). */
export function exitsOf(orders: CoinOrderView[] | undefined, chain: string, coin: string): { takeProfit?: number; stopLoss?: number } {
  const same = (o: CoinOrderView) => o.chain === chain && (chain === "solana" ? o.coin === coin : o.coin.toLowerCase() === coin.toLowerCase());
  const live = (orders ?? []).filter((o) => same(o) && (o.status === "open" || o.status === "waiting"));
  const tps = live.filter((o) => o.kind === "takeProfit" && o.trigger).map((o) => o.trigger!);
  const stops = live
    .map((o) => (o.kind === "stopLoss" ? o.trigger : o.kind === "trailing" && o.peak && o.trailPct ? o.peak * (1 - o.trailPct / 100) : undefined))
    .filter((x): x is number => x !== undefined && x > 0);
  // The nearest of each: the one that fires first.
  return { ...(tps.length ? { takeProfit: Math.min(...tps) } : {}), ...(stops.length ? { stopLoss: Math.max(...stops) } : {}) };
}

/**
 * The slim live bar: stop (red) on the left, what you paid (a white tick), take profit (green, gold for a +50% aim) on
 * the right, and a glowing dot for the price. The filled part runs from what you paid to the price, so a climb toward
 * the take profit fills green and a slide toward the stop fills red: the risk is always on screen.
 */
export function ExitTrackBar({ entry, price, takeProfit, stopLoss, className = "" }: { entry?: number; price?: number; takeProfit?: number; stopLoss?: number; className?: string }) {
  const t = exitTrack({ entry, price, takeProfit, stopLoss });
  if (!t) return null;
  const up = t.price >= t.entry;
  const from = Math.min(t.entry, t.price) * 100;
  const width = Math.abs(t.price - t.entry) * 100;
  const takeTone = t.take?.big ? "text-gold" : "text-up";
  return (
    <div className={className}>
    <div className="flex items-center gap-2">
      <span className={`w-9 shrink-0 text-right font-mono text-[10px] ${t.stop ? "text-down" : "text-dim"}`}>{t.stop ? "Stop" : ""}</span>
      <div className="relative h-1.5 flex-1 rounded-full bg-line" role="img" aria-label={t.words}>
        {t.stop && <span className="absolute inset-y-0 left-0 w-1 rounded-l-full bg-down/70" />}
        {t.take && <span className={`absolute inset-y-0 right-0 w-1 rounded-r-full ${t.take.big ? "bg-gold/80" : "bg-up/70"}`} />}
        <span
          className={`absolute inset-y-0 rounded-full transition-[left,width] duration-300 ease-out ${up ? (t.take?.big && t.towardTake > 0.5 ? "bg-gold/70" : "bg-up/60") : "bg-down/60"}`}
          style={{ left: `${from}%`, width: `${width}%` }}
        />
        <span className="absolute -top-1 h-3.5 w-px bg-chrome/70" style={{ left: `${t.entry * 100}%` }} title="What you paid" />
        <span
          className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-void transition-[left] duration-300 ease-out ${up ? "bg-up shadow-[0_0_8px_var(--up)]" : "bg-down shadow-[0_0_8px_var(--down)]"}`}
          style={{ left: `${t.price * 100}%` }}
        />
      </div>
      <span className={`w-9 shrink-0 font-mono text-[10px] ${t.take ? takeTone : "text-dim"}`}>{t.take ? "Take" : ""}</span>
    </div>
    <p className={`mt-1 px-11 text-[11px] ${t.towardTake >= 0.8 ? takeTone : t.towardStop >= 0.6 ? "text-down" : "text-muted"}`}>{t.words}</p>
    </div>
  );
}
