import assert from "node:assert/strict";
import test from "node:test";
import { isBlocking, UNLOCKED_POOL, UNLOCKED_STOCK_POOL } from "./buySafety.ts";
import { describeStep, parseCommand } from "./commandIntent.ts";

test("the home page's Desk example is read by the real Desk as shown", () => {
  const p = parseCommand("Buy $20 of NVDA, sell when it's up 10%, stop loss 5%");
  assert.ok(p.ok);
  assert.deepEqual(
    p.steps.map((s) => describeStep(s, "NVDA", s.kind === "buy" ? undefined : "buy")),
    ["Buy $20 of NVDA", "Sell all your NVDA when it's up 10% from your buy price", "Sell all your NVDA if it drops 5% from your buy price"],
  );
});

test("an unlocked pool still warns on every coin, and never blames a creator for a stock token", () => {
  assert.match(UNLOCKED_POOL, /creator can pull it out/);
  assert.doesNotMatch(UNLOCKED_STOCK_POOL, /creator|rug/);
  assert.equal(isBlocking(UNLOCKED_POOL), false);
  assert.equal(isBlocking(UNLOCKED_STOCK_POOL), false);
});
