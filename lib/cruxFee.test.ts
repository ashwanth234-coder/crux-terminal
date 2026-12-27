import assert from "node:assert/strict";
import { test } from "node:test";
import { cruxFeeUsd } from "./cruxFee.ts";

test("the fee is the rate, at least five cents, never above 5%", () => {
  assert.equal(cruxFeeUsd(100, 50), 0.5);
  assert.equal(cruxFeeUsd(100, 15), 0.15);
  assert.equal(cruxFeeUsd(5, 50), 0.05); // 2.5 cents would be under the minimum
  assert.equal(cruxFeeUsd(0.5, 50), 0.025); // five cents would be 10%: capped at 5%
  assert.equal(cruxFeeUsd(0, 50), 0);
});
