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

test("anchoredTrades drops live trades far off the coin's own record at that moment ($LAURA 2026-12-07)", async () => {
  const { anchoredTrades } = await import("./saneTrades.ts");
  const refs = [0, 20, 40, 60, 80].map((s) => ({ time: s * 1000, price: 3.6e-5 }));
  const live = [
    { time: 30_000, price: 3.8e-5 },
    { time: 50_000, price: 1.1e-3 },
    { time: 70_000, price: 0 },
    // Nothing in the record near it: kept.
    { time: 900_000, price: 1.1e-3 },
  ];
  assert.deepEqual(anchoredTrades(live, refs).map((t) => t.time), [30_000, 900_000]);
});

test("a real crash (a rug) stays on the chart; a one-off spike is still cut (2026-12-07)", () => {
  const c = (close: number, low = close) => ({ open: close, high: close, low, close });
  const before = Array.from({ length: 12 }, () => c(4e-5));
  const rug = [{ open: 4.3e-5, high: 4.35e-5, low: 8.2e-10, close: 3.4e-9 }, c(3e-9), c(3e-9)];
  const out = saneCandles([...before, ...rug]);
  assert.equal(out[12].close, 3.4e-9, "the rug candle closes where it really did");
  assert.equal(out[12].low, 8.2e-10);
  assert.equal(out[14].close, 3e-9, "and the chart stays down after");
  const spike = saneCandles([...before, c(1e-12), ...before]);
  assert.equal(spike[12].close, 4e-5, "a single bad candle between normal ones is still pulled in");
  assert.equal(saneCandles([...before, c(3e-9)])[12].close, 3e-9, "a rug's one last candle (the coin never traded again) is shown");

  // Trades: after a rug, trades keep landing far below; from the third one on they're believed.
  const recent = Array.from({ length: 10 }, () => ({ price: 4e-5 }));
  const offs: { price: number; at: number }[] = [];
  const seen = [3e-9, 3.1e-9, 2.9e-9, 3e-9].map((price) => saneTrades([{ price }], recent, offs).length);
  assert.deepEqual(seen, [0, 1, 1, 1]);
  assert.deepEqual(saneTrades([{ price: 4e26 }], recent, []), [], "one silly print is still dropped");
});
