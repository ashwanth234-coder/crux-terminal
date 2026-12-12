import { test } from "node:test";
import assert from "node:assert/strict";
import { describeCopy, readMessage, type CopyRule, type Reply } from "./commandChat.ts";

// The founder's own message, 2026-12-12, and the ways traders put it: copy only a wallet's first buy of each coin.
const WALLET = "9z332Pxs4xaz7CdE4sYPEHu9a9qrxcUTkbvMXVo1q1Q8";
const rule = (r: Reply): CopyRule => {
  assert.equal(r.kind, "copy", JSON.stringify(r));
  return (r as { rule: CopyRule }).rule;
};

test("first buys: the founder's message asks how much, then copies first buys with a 40% take profit", () => {
  const r = readMessage(`buy when ${WALLET} buys for the first time a new coin and sell it with 40% profit`);
  assert.equal(r.kind, "ask", JSON.stringify(r));
  const picked = rule(readMessage((r as { options: { command: string }[] }).options[0].command));
  assert.deepEqual([picked.wallet, picked.firstBuys, picked.usd, picked.takeProfit, picked.followSells], [WALLET, true, 5, 1.4, false]);
  const words = describeCopy(picked, true).join(" ");
  assert.match(words, /buys a coin for the first time/);
  assert.match(words, /First buys only/);
  assert.match(words, /sell it all when it's up 40%/);
});

test("first buys: other wordings", () => {
  for (const text of [
    `copy ${WALLET} first buys only, $5, tp 2x`,
    `when ${WALLET} buys a coin for the first time buy $10`,
    `copy ${WALLET} only new coins, buy $5, sl 20%`,
    `copy ${WALLET} first-time buys, $5 each`,
    `copy ${WALLET}'s first entries $5`,
  ]) {
    assert.equal(rule(readMessage(text)).firstBuys, true, text);
  }
});

test("first buys: a plain copy copies every buy", () => {
  for (const text of [`copy ${WALLET} $5 tp 2x`, `when ${WALLET} buys a coin buy $5, sell at 40% profit`, `copy ${WALLET} for 2 hours $5, sell first at 2x`]) {
    assert.equal(rule(readMessage(text)).firstBuys, undefined, text);
  }
});

test("copy checks: 'degen' / 'early buys' pick Degen, 'relaxed' / 'risky' pick Relaxed, nothing picks Strict", () => {
  for (const text of [`copy ${WALLET} $5 degen`, `copy ${WALLET} early buys $5 tp 40%`, `copy ${WALLET} $5 yolo`, `copy ${WALLET} $5 no checks`]) {
    const r = rule(readMessage(text));
    assert.deepEqual([r.degen, r.relaxed], [true, undefined], text);
  }
  for (const text of [`copy ${WALLET} $5 relaxed`, `copy ${WALLET} $5 risky`]) {
    const r = rule(readMessage(text));
    assert.deepEqual([r.degen, r.relaxed], [undefined, true], text);
  }
  const r = rule(readMessage(`copy ${WALLET} $5`));
  assert.deepEqual([r.degen, r.relaxed], [undefined, undefined]);
});
