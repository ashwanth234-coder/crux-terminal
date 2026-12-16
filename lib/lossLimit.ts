/** The login's daily loss limit (crux-solver positions.ts): new Desk buys stop once today's net loss reaches it. */
export type LossLimits = {
  dailyLossLimitUsd: number;
  lossTodayUsd: number;
  resetsAt: number;
  /** The daily spend limit (every buy, every chain; since 2026-12-16) and what today's buys used. */
  dailySpendLimitUsd?: number;
  spentTodayUsd?: number;
  /** A raise waiting its 24 hours. */
  spendLimitRaise?: { toUsd: number; at: number };
};

/** The range the daily spend limit can be set to (crux-solver positions.ts SPEND_LIMIT_RANGE). */
export const SPEND_LIMIT_RANGE = { min: 25, max: 25_000 } as const;

/** Why a new buy is stopped today (the same words as the server's lossLimitBlock), or null. Pure. */
export function lossLimitBlock(l: LossLimits | undefined): string | null {
  if (!l || l.lossTodayUsd < l.dailyLossLimitUsd) return null;
  return `Daily loss limit reached ($${l.lossTodayUsd.toFixed(2)}/$${l.dailyLossLimitUsd}). It resets at 00:00 UTC, or raise your limit to keep going ("set daily loss limit $${Math.min(990, l.dailyLossLimitUsd * 2)}").`;
}
