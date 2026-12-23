import { test } from "node:test";
import assert from "node:assert/strict";
import { isHolidaySeason } from "./holiday.ts";

test("holiday season: 20 Dec to 2 Jan, local time, every year", () => {
  assert.equal(isHolidaySeason(new Date(2026, 11, 19, 23, 59)), false);
  assert.equal(isHolidaySeason(new Date(2026, 11, 20, 0, 0)), true);
  assert.equal(isHolidaySeason(new Date(2026, 11, 25)), true);
  assert.equal(isHolidaySeason(new Date(2026, 11, 31, 23, 59)), true);
  assert.equal(isHolidaySeason(new Date(2027, 0, 1)), true);
  assert.equal(isHolidaySeason(new Date(2027, 0, 2, 23, 59)), true);
  assert.equal(isHolidaySeason(new Date(2027, 0, 3, 0, 0)), false);
  assert.equal(isHolidaySeason(new Date(2027, 6, 1)), false);
});
