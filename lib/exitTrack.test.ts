import { test } from "node:test";
import assert from "node:assert/strict";
import { exitTrack } from "./exitTrack.ts";

test("price between paid and take profit: its share of the way, the stop at the left, the take at the right", () => {
  const t = exitTrack({ entry: 1, price: 1.6, takeProfit: 2, stopLoss: 0.7 })!;
  assert.equal(+t.towardTake.toFixed(2), 0.6);
  assert.equal(t.towardStop, 0);
  assert.equal(t.words, "60% of the way to your take profit");
  assert.equal(+t.entry.toFixed(3), +(0.3 / 1.3).toFixed(3));
  assert.equal(t.take!.big, true);
});

test("below what was paid it counts toward the stop; past an end it pins to it", () => {
  assert.equal(exitTrack({ entry: 1, price: 0.85, takeProfit: 1.3, stopLoss: 0.7 })!.words, "50% of the way to your stop loss");
  const past = exitTrack({ entry: 1, price: 3, takeProfit: 1.3, stopLoss: 0.7 })!;
  assert.equal(past.price, 1);
  assert.equal(past.words, "At your take profit");
  assert.equal(exitTrack({ entry: 1, price: 1.2, takeProfit: 1.3 })!.take!.big, false);
});

test("nothing to draw without an exit, a price or what was paid", () => {
  assert.equal(exitTrack({ entry: 1, price: 1 }), null);
  assert.equal(exitTrack({ price: 1, takeProfit: 2 }), null);
  assert.equal(exitTrack({ entry: 1, price: 1, takeProfit: 0.5, stopLoss: 2 }), null);
});
