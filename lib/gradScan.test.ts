import assert from "node:assert/strict";
import test from "node:test";
import { readMessage, type Reply } from "./commandChat.ts";

const scan = (r: Reply) => {
  assert.equal(r.kind, "scan");
  return (r as Extract<Reply, { kind: "scan" }>).rule;
};

test("about to graduate, no chain named: Solana (pump.fun), with every chain offered without it (never switched quietly)", () => {
  const rule = scan(readMessage("buy a coin which is launched in 15 minutes and about to graduate with 50k volume and sell it with 30% profit, buy $2"));
  assert.deepEqual(rule.chains, ["solana"]);
  assert.equal(rule.nearGradPct, 80);
  const all = scan(readMessage(rule.everyChainWithoutGrad!));
  assert.deepEqual(all.chains, ["solana", "base", "bnb", "robinhood", "elysium"]);
  assert.equal(all.nearGradPct, undefined);
  assert.equal(all.minVolume, 50_000, "every other rule kept");
  assert.equal(all.takeProfit, 1.3);
  assert.equal(all.maxAgeHours, 0.25);
});

test("about to graduate on Base only: said plainly, with both ways forward", () => {
  const r = readMessage("scan base for coins about to graduate 50k vol, buy $5");
  assert.equal(r.kind, "ask");
  const [without, sol] = (r as Extract<Reply, { kind: "ask" }>).options!;
  const a = scan(readMessage(without.command));
  assert.deepEqual(a.chains, ["base"]);
  assert.equal(a.nearGradPct, undefined);
  const b = scan(readMessage(sol.command));
  assert.deepEqual(b.chains, ["solana"]);
  assert.equal(b.nearGradPct, 80);
});

test("just show me keeps 'about to graduate' (it used to be dropped)", () => {
  const rule = scan(readMessage("show me coins about to graduate, just show me"));
  assert.equal(rule.showOnly, true);
  assert.equal(rule.nearGradPct, 80);
  assert.equal(rule.everyChainWithoutGrad, "show me coins, just show me on all chains");
});
