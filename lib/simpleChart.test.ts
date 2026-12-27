import assert from "node:assert/strict";
import { test } from "node:test";
import { simpleInterval } from "./simpleChart.ts";

test("each range is drawn with at most 300 points", () => {
  assert.equal(simpleInterval(3_600, null), 60);
  assert.equal(simpleInterval(86_400, null), 300);
  assert.equal(simpleInterval(7 * 86_400, null), 3_600);
  assert.equal(simpleInterval(30 * 86_400, null), 14_400);
  assert.equal(simpleInterval(0, null), 86_400);
});

test("a young coin keeps small candles on every range", () => {
  assert.equal(simpleInterval(0, 3 * 3_600), 60);
  assert.equal(simpleInterval(30 * 86_400, 20 * 3_600), 300);
});
