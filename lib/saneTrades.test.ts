import assert from "node:assert/strict";
import test from "node:test";
import { saneCandles, saneTrades } from "./saneTrades.ts";

test("saneTrades drops a dust trade priced wildly off the coin's recent trades (live 2026-12-01)", () => {
  const recent = [0.000128, 0.000127, 0.000129, 0.000126, 0.000128, 0.00013].map((price) => ({ price }));
  const fresh = [{ price: 0.000131 }, { price: 4e26 }, { price: 0 }, { price: 1e-12 }, { price: 0.00009 }];
  assert.deepEqual(saneTrades(fresh, recent), [{ price: 0.000131 }, { price: 0.00009 }]);
  assert.deepEqual(saneTrades([{ price: 1 }, { price: 1.1 }, { price: 0.9 }, { price: 5000 }]), [{ price: 1 }, { price: 1.1 }, { price: 0.9 }], "no history: the batch's own median");
  assert.deepEqual(saneTrades([{ price: 2 }, { price: 50 }]), [{ price: 2 }, { price: 50 }], "too few to judge: kept");
});

test("saneCandles pulls a pool-opening wick back to the candle's body (live 2026-12-01)", () => {
  const c = (open: number, high: number, low: number, close: number) => ({ open, high, low, close });
  const out = saneCandles([c(1e-4, 3.5e30, 9e-5, 1.1e-4), c(1.1e-4, 1.3e-4, 1e-4, 1.2e-4), c(1.2e-4, 1.25e-4, 1.15e-4, 1.2e-4), c(1.2e-4, 1.5e-4, 1e-20, 1.4e-4)]);
  assert.deepEqual(out[0], c(1e-4, 1.1e-4, 9e-5, 1.1e-4), "the wick is cut to the body");
  assert.equal(out[1].high, 1.3e-4, "normal candles untouched");
  assert.equal(out[3].low, 1.2e-4, "a silly low too");
});
