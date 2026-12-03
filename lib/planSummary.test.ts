import { test } from "node:test";
import assert from "node:assert/strict";
import { planSummary } from "./planSummary.ts";

test("one coin: buy, take profit and stop in plain words", () => {
  const s = planSummary([
    { kind: "buy", coin: "BONK", usd: 5 },
    { kind: "takeProfit", coin: "BONK", multiple: 2, pct: 100 },
    { kind: "stopLoss", coin: "bonk", dropPct: 30, pct: 100 },
  ])!;
  assert.deepEqual([s.size, s.take, s.stop, s.stopSet, s.bigTake], ["$5", "+100%", "−30%", true, true]);
});

test("a dip buy, a partial take profit, no stop", () => {
  const s = planSummary([
    { kind: "dip", coin: "WIF", usd: 10, dropPct: 20 },
    { kind: "takeProfit", coin: "WIF", multiple: 1.3, pct: 50 },
  ])!;
  assert.deepEqual([s.size, s.take, s.stop, s.stopSet, s.bigTake], ["$10 after a 20% dip", "+30% (sells 50%)", "Not set", false, false]);
  assert.equal(planSummary([{ kind: "dip", coin: "X", usd: 5, dropPct: 0, atMcap: 30_000 }])!.size, "$5 at $30K market cap");
});

test("no grid for sells only, two coins, or a wait", () => {
  assert.equal(planSummary([{ kind: "sell", coin: "BONK", pct: 100 }]), null);
  assert.equal(planSummary([{ kind: "buy", coin: "BONK", usd: 5 }, { kind: "buy", coin: "WIF", usd: 5 }]), null);
  assert.equal(planSummary([{ kind: "buy", coin: "BONK", usd: 5 }, { kind: "wait", seconds: 60 }, { kind: "sell", coin: "BONK", pct: 100 }]), null);
});
