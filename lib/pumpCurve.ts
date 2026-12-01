/**
 * How far along its pump.fun bonding curve a coin is, 0 to 1 (1: it graduates to its PumpSwap pool), from its price and
 * SOL's (founder 2026-12-01: "buy a coin which is about to graduate"). pump.fun's curve is fixed: it starts at 30 SOL
 * against 1,073,000,000 coins (virtual), x * y stays constant, and it graduates when 793,100,000 coins are sold. So
 * the price in SOL tells where it stands: coins left on the curve = sqrt(k / price). Jupiter gives no progress figure.
 * Same as crux-solver scripts/pumpcurve.ts. Pure.
 */
const V_SOL = 30;
const V_TOKENS = 1_073_000_000;
const FOR_SALE = 793_100_000;
const K = V_SOL * V_TOKENS;

export function pumpCurveProgress(usdPrice: number | undefined, solUsd: number | undefined): number | undefined {
  if (!(usdPrice && usdPrice > 0 && solUsd && solUsd > 0)) return undefined;
  const left = Math.sqrt(K / (usdPrice / solUsd));
  return Math.min(1, Math.max(0, (V_TOKENS - left) / FOR_SALE));
}

/** A pump.fun coin still on its curve (not graduated), as Jupiter lists it. Pure. */
export const onPumpCurve = (t: { launchpad?: string; graduatedAt?: string; graduatedPool?: string }) => t.launchpad === "pump.fun" && !t.graduatedAt && !t.graduatedPool;

/** "About to graduate": at least this far along the curve, unless the trader named a figure ("90% bonded"). */
export const NEAR_GRADUATION_PCT = 80;
