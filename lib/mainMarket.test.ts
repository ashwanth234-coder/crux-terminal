import { test } from "node:test";
import assert from "node:assert/strict";
import { sideMarketTest } from "./mainMarket.ts";

const m = (usd: number | undefined, h24: number, curve = false) => ({ volume: { h24 }, liquidity: usd === undefined ? undefined : { usd }, curve });
const side = (list: ReturnType<typeof m>[]) => list.map(sideMarketTest(list, (x) => x.curve));

test("CASHCAT: the small new pools are side markets, the two big old ones aren't", () => {
  assert.deepEqual(side([m(840_472, 1_260_212), m(858_724, 141_135), m(62_354, 446_240), m(11_881, 171_226)]), [false, false, true, true]);
});
test("a coin that just moved: the new, smaller pool with today's trading leads", () => {
  assert.deepEqual(side([m(500_000, 10_000), m(40_000, 900_000)]), [false, false]);
});
test("a dead pool's leftover money doesn't make the live one a side market", () => {
  assert.deepEqual(side([m(5_000_000, 3), m(60_000, 80_000), m(50_000, 30_000)]), [false, false, false]);
});
test("unknown money, a curve, a lone market: never a side market", () => {
  assert.deepEqual(side([m(undefined, 10), m(900_000, 500_000), m(10, 5, true)]), [false, false, false]);
  assert.deepEqual(side([m(5, 1)]), [false]);
});
