import assert from "node:assert/strict";
import test from "node:test";
import { readMessage } from "./commandChat.ts";
import { goesToAi } from "./askAi.ts";
import { lossLimitBlock } from "./lossLimit.ts";

test("daily loss limit: set in many wordings, read without the AI", () => {
  for (const [said, usd] of [
    ["set daily loss limit $50", 50],
    ["set my daily loss limit to 100", 100],
    ["daily loss limit 50$", 50],
    ["loss limit $75", 75],
    ["max daily loss 200", 200],
    ["max loss per day $40", 40],
    ["stop me if i lose $40 today", 40],
    ["stop trading after i lose 60", 60],
    ["set loss cap to fifty", 50],
    ["daily loss limit 1k", 1_000],
  ] as const)
    assert.deepEqual(readMessage(said), { kind: "lossLimit", usd }, said);
});

test("daily loss limit: shown for 'my limits' and 'risk settings'", () => {
  for (const said of ["my limits", "risk settings", "what's my loss limit", "show my limits", "daily loss limit", "my risk limits", "how much have i lost today"]) assert.deepEqual(readMessage(said), { kind: "lossLimit" }, said);
});

test("a stop loss or a trade is never read as the loss limit", () => {
  assert.notEqual(readMessage("stop loss 50% on bonk").kind, "lossLimit");
  assert.notEqual(readMessage("buy $50 of bonk, max loss 20%").kind, "lossLimit");
  assert.notEqual(readMessage("sell all my coins").kind, "lossLimit");
});

test("mid AI chat, a loss-limit command still runs at once", () => {
  assert.equal(goesToAi({ kind: "lossLimit", usd: 50 }, true, false, "set daily loss limit $50"), false);
});

test("the page says the same words as the server once the limit is reached", () => {
  assert.equal(lossLimitBlock({ dailyLossLimitUsd: 50, lossTodayUsd: 49.99, resetsAt: 0 }), null);
  assert.equal(lossLimitBlock(undefined), null);
  assert.equal(
    lossLimitBlock({ dailyLossLimitUsd: 50, lossTodayUsd: 54, resetsAt: 0 }),
    'Daily loss limit reached ($54.00/$50). It resets at 00:00 UTC, or raise your limit to keep going ("set daily loss limit $100").',
  );
});

test("Desk reads the daily spend limit phrasings, never with a trade", async () => {
  const { readLossLimit } = await import("./commandChat.ts");
  assert.deepEqual(readLossLimit("set daily spend limit $2000"), { kind: "lossLimit", spendUsd: 2000 });
  assert.deepEqual(readLossLimit("max spend 500 a day"), { kind: "lossLimit", spendUsd: 500 });
  assert.deepEqual(readLossLimit("spending limit 1k"), { kind: "lossLimit", spendUsd: 1000 });
  assert.deepEqual(readLossLimit("what's my spend limit"), { kind: "lossLimit" });
  assert.deepEqual(readLossLimit("set daily loss limit $50"), { kind: "lossLimit", usd: 50 });
  assert.equal(readLossLimit("buy $20 of bonk spend limit 100"), null);
});
