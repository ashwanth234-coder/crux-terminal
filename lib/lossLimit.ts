/** The login's daily loss limit (crux-solver positions.ts): new Desk buys stop once today's net loss reaches it. */
export type LossLimits = { dailyLossLimitUsd: number; lossTodayUsd: number; resetsAt: number };

/** Why a new buy is stopped today (the same words as the server's lossLimitBlock), or null. Pure. */
export function lossLimitBlock(l: LossLimits | undefined): string | null {
  if (!l || l.lossTodayUsd < l.dailyLossLimitUsd) return null;
  return `Daily loss limit reached ($${l.lossTodayUsd.toFixed(2)}/$${l.dailyLossLimitUsd}). It resets at 00:00 UTC, or raise your limit to keep going ("set daily loss limit $${Math.min(990, l.dailyLossLimitUsd * 2)}").`;
}
