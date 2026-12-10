import { test } from "node:test";
import assert from "node:assert/strict";
import { readMessage, type CopyRule, type Reply } from "./commandChat.ts";

// The founder's own message, 2026-12-10, and the ways traders put it.
const COIN = "EqFSGHMqYmgzMzNMJbWsjH3qzXMW2KzhT4HuviAZpump";
const WALLET = "6DQAGJT7VZPVBsuG4kn3AvpyHCEi7B2RFFvMZdbqQqqP";
const rule = (r: Reply): CopyRule => {
  assert.equal(r.kind, "copy", JSON.stringify(r));
  return (r as { rule: CopyRule }).rule;
};

test("sell watch: the founder's message asks how much, then plans a buy of the coin when the wallet sells", () => {
  const r = readMessage(`buy ${COIN} when ${WALLET} sells`);
  assert.equal(r.kind, "ask", JSON.stringify(r));
  const opts = (r as { options: { command: string }[] }).options;
  const picked = rule(readMessage(opts[0].command));
  assert.deepEqual([picked.wallet, picked.onSell?.coin, picked.usd, picked.maxCopies, picked.followSells, picked.chains], [WALLET, COIN, 5, 1, false, ["solana"]]);
  // Typing the amount answers the question too.
  const typed = rule(readMessage("$10", (r as { template: string }).template));
  assert.equal(typed.usd, 10);
  assert.equal(typed.onSell?.coin, COIN);
});

test("sell watch: many wordings read the same way", () => {
  const said = [
    `buy $5 of ${COIN} when ${WALLET} sells`,
    `buy 5 usd of ${COIN} if ${WALLET} sells`,
    `buy $5 ${COIN} once ${WALLET} dumps`,
    `ape $5 into ${COIN} after ${WALLET} sold`,
    `when ${WALLET} sells ${COIN}, buy $5`,
    `when ${WALLET} dumps ${COIN} buy $5 of it`,
    `if ${WALLET} starts selling ${COIN} buy $5`,
    `buy $5 of ${COIN} as soon as ${WALLET} exits`,
    `grab $5 of ${COIN} when wallet ${WALLET} jeets`,
    `buy $5 of ${COIN} when ${WALLET} takes profit`,
    `buy $5 of ${COIN} when ${WALLET} has sold`,
  ];
  for (const s of said) {
    const r = rule(readMessage(s));
    assert.equal(r.wallet, WALLET, s);
    assert.equal(r.onSell?.coin, COIN, s);
    assert.equal(r.usd, 5, s);
    assert.equal(r.takeProfit, undefined, s);
  }
});

test("sell watch: exits and how long are read, never dropped", () => {
  const r = rule(readMessage(`buy $10 of ${COIN} when ${WALLET} sells, tp 2x, sl 30%, for 6 hours`));
  assert.deepEqual([r.usd, r.takeProfit, r.stopLossPct, r.minutes], [10, 2, 30, 360]);
  const steps = rule(readMessage(`buy $10 of ${COIN} when ${WALLET} dumps and sell half at 2x and the rest at 3x`));
  assert.equal(steps.takeProfitSteps?.length, 2);
  assert.equal(rule(readMessage(`buy $10 of ${COIN} when ${WALLET} sells`)).minutes, 24 * 60);
  const bad = readMessage(`buy $10 of ${COIN} when ${WALLET} sells, stop loss soon`);
  assert.equal(bad.kind, "error");
});

test("sell watch: the coin the chat is on, when the message names only the wallet", () => {
  const r = rule(readMessage(`buy $5 of it when ${WALLET} sells`, undefined, COIN));
  assert.equal(r.onSell?.coin, COIN);
  const none = readMessage(`buy $5 when ${WALLET} sells`);
  assert.equal(none.kind, "ask");
  assert.match((none as { text: string }).text, /coin's address/);
});

test("sell watch: not a copy of its buys, and copying still works", () => {
  const copy = rule(readMessage(`when ${WALLET} buys a coin, buy $5`));
  assert.equal(copy.onSell, undefined);
  const follow = rule(readMessage(`copy ${WALLET}, buy $5, sell when he sells`));
  assert.equal(follow.onSell, undefined);
  assert.equal(follow.followSells, true);
});

test("sell watch: a 0x wallet with a Solana coin is refused plainly", () => {
  const r = readMessage(`buy $5 of ${COIN} when 0xf3b989f47cdabba569d5ffb0d7d8aa7363c52c7b sells`);
  assert.equal(r.kind, "error");
  assert.match((r as { text: string }).text, /same chain/);
  const evm = rule(readMessage(`buy $5 of 0x1111111111111111111111111111111111111111 when 0xf3b989f47cdabba569d5ffb0d7d8aa7363c52c7b sells`));
  assert.deepEqual(evm.chains, ["base", "bnb", "robinhood"]);
});
