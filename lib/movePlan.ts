/** The smallest cash move between chains (Relay's fee on it stays a few cents). */
export const MIN_MOVE = BigInt(500_000);
/** Each extra move costs about this much more in Relay fees, so a split move carries it. */
const PER_EXTRA_MOVE = BigInt(100_000);

/**
 * Where a buy's missing cash comes from (6 decimals): the one chain that holds it all, the richest first; else several,
 * richest first, each at least MIN_MOVE. Null when the chains together can't cover it. Pure.
 */
export function movePlan<C extends string>(others: { c: C; cash: bigint }[], amount: bigint): { c: C; usd6: bigint }[] | null {
  const sorted = [...others].sort((a, b) => (a.cash > b.cash ? -1 : a.cash < b.cash ? 1 : 0));
  const whole = sorted.find((o) => o.cash >= amount);
  if (whole) return [{ c: whole.c, usd6: amount }];
  const plan: { c: C; usd6: bigint }[] = [];
  let left = amount;
  for (const o of sorted) {
    if (left <= BigInt(0)) break;
    const want = plan.length ? left + PER_EXTRA_MOVE : left;
    // A small rest still moves at least MIN_MOVE (the extra stays as cash there).
    let take = want < MIN_MOVE ? MIN_MOVE : want;
    if (o.cash < take) take = o.cash;
    if (take < MIN_MOVE) continue;
    plan.push({ c: o.c, usd6: take });
    left = want - take;
  }
  return left <= BigInt(0) && plan.length ? plan : null;
}
