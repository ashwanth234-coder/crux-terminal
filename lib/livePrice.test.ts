import assert from "node:assert/strict";
import test from "node:test";
import { checkedPrice, livePriceOf } from "./livePrice.ts";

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

test("a data site's price far off the market's own newest candle gives way to it (live 2027-01-02, $GLOB)", () => {
  assert.equal(checkedPrice(0.00002208, [{ close: 0.00009 }, { close: 0.000000243 }]), 0.000000243);
  assert.equal(checkedPrice(1.2, [{ close: 1 }]), 1.2);
  assert.equal(checkedPrice(1.2, []), 1.2);
  assert.equal(checkedPrice(1.2, undefined), 1.2);
  assert.equal(checkedPrice(1.2, [{ close: NaN }]), 1.2);
  assert.equal(checkedPrice(undefined, [{ close: 2 }]), 2);
});
