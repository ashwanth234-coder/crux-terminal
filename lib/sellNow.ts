import { cruxFeeUsd } from "./cruxFee.ts";

/** What selling the whole bag pays right now, in dollars, after Crux's fee and the price the sale itself moves. */
export type SellNow = { usd: number; /** The market can take back only part of the bag (a launch curve). */ partial: boolean };

/** A Solana coin's gross swap output (micro-dollars) to what reaches the trader, by the fee rule the trade uses. Pure. */
export function solanaSellUsd(outUsd6: number, feeBps: number): number {
  const gross = outUsd6 / 1e6;
  return gross - cruxFeeUsd(gross, feeBps);
}

/**
 * A selling price carried to the coin's price now: moved by as much as the coin has since it was quoted (`at`), so the
 * number follows every trade between two quotes (founder 2027-01-02, $Greg: the chart had dropped and "If you sold right
 * now" still said $0.93). Over 3x either way isn't carried: the next quote, seconds later, says what that was. Pure.
 */
export function carriedSell(quote: SellNow & { at?: number }, price: number | undefined): SellNow {
  const { at, usd, partial } = quote;
  const moved = at && at > 0 && price && price > 0 ? price / at : 1;
  return { usd: moved > 3 || moved < 1 / 3 ? usd : usd * moved, partial };
}

export type PositionFacts = {
  /** Profit or loss if sold now (or, before a quote, at the chart's price); null with no record of the buy. */
  pnl: { usd: number; pct: number } | null;
  /** What selling costs against the chart's price: fees and the price the sale moves. Null until quoted. */
  cost: { usd: number; pct: number } | null;
  /** Selling it all would give up a large part of what the chart says: a thin market. */
  thin: boolean;
};

/** A thin market: selling everything gives up at least this share of the chart's value… */
const THIN_PCT = 15;
/** …and at least this many dollars (the $0.05 least fee alone is a big share of a tiny bag). */
const THIN_USD = 0.5;

/** The numbers on a coin's position card. `worth`: the bag at the chart's price; `paid`: what it cost. Pure. */
export function positionFacts(worth: number | undefined, paid: number | undefined, sell: SellNow | null): PositionFacts {
  const real = sell && !sell.partial ? sell.usd : undefined;
  const now = real ?? worth;
  const pnl = now !== undefined && paid !== undefined && paid > 0 ? { usd: now - paid, pct: (now / paid - 1) * 100 } : null;
  // The chart ticks between quotes, so the two can cross by a hair: never a negative cost.
  const gap = real !== undefined && worth !== undefined && worth > 0 ? Math.max(0, worth - real) : null;
  const cost = gap === null || !worth ? null : { usd: gap, pct: (gap / worth) * 100 };
  return { pnl, cost, thin: cost !== null && cost.pct >= THIN_PCT && cost.usd >= THIN_USD };
}
