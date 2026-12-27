import assert from "node:assert/strict";
import test from "node:test";
import { pageCandles, withNewestPage, withOlderPage, type History } from "./marketHistory.ts";

const c = (time: number, close = 1) => ({ time, open: close, high: close, low: close, close, volume: 1, trades: 0 });
const h = (times: number[], more = false): History => ({ candles: times.map((t) => c(t)), more });

test("a fresh page joins what the chart holds, keeping the older candles scrolled back to", () => {
  const held = h([0, 60, 120, 180]);
  const next = withNewestPage(held, { ...h([120, 180, 240], true), candles: [c(120), c(180, 2), c(240)] });
  assert.deepEqual(next.candles.map((x) => [x.time, x.close]), [[0, 1], [60, 1], [120, 1], [180, 2], [240, 1]]);
  assert.equal(next.more, false, "the start was already reached");
});

test("a page that doesn't reach what's held replaces it: never a hole in the middle", () => {
  assert.deepEqual(withNewestPage(h([0, 60]), h([600, 660], true)), h([600, 660], true));
});

test("a refused read keeps the history on the chart", () => {
  const next = withNewestPage(h([0, 60]), { candles: [], more: false, partial: true });
  assert.equal(next.candles.length, 2);
  assert.equal(next.partial, true);
});

test("older pages go in front, each candle once, and say when the start is reached", () => {
  const a = withOlderPage(h([120, 180], true), h([0, 60, 120], false));
  assert.deepEqual(a.candles.map((x) => x.time), [0, 60, 120, 180]);
  assert.equal(a.more, false);
});

test("the site's rows as candles, merged up when it lacks the size", () => {
  const rows = [[900, 2, 3, 1, 2.5, 10], [0, 1, 2, 0.5, 2, 5], [1_800, 2.5, 4, 2, 3, 1]];
  assert.deepEqual(pageCandles(rows, 900, 1_800), [
    { time: 0, open: 1, high: 3, low: 0.5, close: 2.5, volume: 15, trades: 0 },
    { time: 1_800, open: 2.5, high: 4, low: 2, close: 3, volume: 1, trades: 0 },
  ]);
});
