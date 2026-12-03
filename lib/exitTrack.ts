/**
 * The take-profit / stop-loss track on an open coin: where the price sits between the stop (left, red), what the user
 * paid (the middle mark) and the take profit (right, green; gold when it aims at +50% or more). Pure: the component
 * only draws it. Needs at least one exit; null when there's nothing honest to draw.
 */
export type ExitTrack = {
  /** 0..1 along the bar. */
  price: number;
  entry: number;
  stop?: { at: number; price: number };
  take?: { at: number; price: number; big: boolean };
  /** How far the price has gone toward the take profit (0..1), or toward the stop when below what was paid. */
  towardTake: number;
  towardStop: number;
  /** "62% of the way to your take profit" / "18% of the way to your stop loss". */
  words: string;
};

const clamp = (x: number) => Math.min(1, Math.max(0, x));

export function exitTrack(o: { entry?: number; price?: number; takeProfit?: number; stopLoss?: number }): ExitTrack | null {
  const { entry, price } = o;
  if (!entry || !price || !(entry > 0) || !(price > 0)) return null;
  const take = o.takeProfit && o.takeProfit > entry ? o.takeProfit : undefined;
  const stop = o.stopLoss && o.stopLoss < entry ? o.stopLoss : undefined;
  if (take === undefined && stop === undefined) return null;
  // Both ends: the exits. A missing one: what was paid and where the price is decide that side.
  const lo = stop ?? Math.min(entry, price) * 0.9;
  const hi = take ?? Math.max(entry, price) * 1.1;
  const at = (x: number) => clamp((x - lo) / (hi - lo));
  const towardTake = take !== undefined && price > entry ? clamp((price - entry) / (take - entry)) : 0;
  const towardStop = stop !== undefined && price < entry ? clamp((entry - price) / (entry - stop)) : 0;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const words =
    towardTake > 0
      ? towardTake >= 1
        ? "At your take profit"
        : `${pct(towardTake)} of the way to your take profit`
      : towardStop > 0
        ? towardStop >= 1
          ? "At your stop loss"
          : `${pct(towardStop)} of the way to your stop loss`
        : "At what you paid";
  return {
    price: at(price),
    entry: at(entry),
    ...(stop !== undefined ? { stop: { at: 0, price: stop } } : {}),
    ...(take !== undefined ? { take: { at: 1, price: take, big: take >= entry * 1.5 } } : {}),
    towardTake,
    towardStop,
    words,
  };
}
