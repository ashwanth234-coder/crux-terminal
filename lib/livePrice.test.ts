import assert from "node:assert/strict";
import test from "node:test";
import { livePriceOf } from "./livePrice.ts";

const now = 1_000_000_000;

test("livePriceOf takes the newest trade's price", () => {
  assert.equal(livePriceOf([{ time: now - 2_000, price: 0.00002614 }, { time: now - 60_000, price: 0.00003 }], 0.00003012, now), 0.00002614);
});

test("livePriceOf falls back with no trades, an old trade or a bad price", () => {
  assert.equal(livePriceOf(undefined, 1, now), 1);
  assert.equal(livePriceOf([], 1, now), 1);
  assert.equal(livePriceOf([{ time: now - 16 * 60_000, price: 2 }], 1, now), 1);
  assert.equal(livePriceOf([{ time: now, price: 0 }], 1, now), 1);
  assert.equal(livePriceOf([{ time: now, price: NaN }], undefined, now), undefined);
});
