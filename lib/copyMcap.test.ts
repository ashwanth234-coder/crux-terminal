import assert from "node:assert/strict";
import test from "node:test";
import { describeCopy, readMcap, readMessage, type CopyRule } from "./commandChat.ts";

const W = "9z332Pxs4xaz7CdE4sYPEHu9a9qrxcUTkbvMXVo1q1Q8";

test("copy: the founder's wording keeps the market cap limit (live 2026-12-04, it was dropped)", () => {
  const r = readMessage(`buy when ${W} buys when the mc is under 20k and sell with 40% profit, buy $2`);
  assert.equal(r.kind, "copy");
  const rule = (r as { rule: CopyRule }).rule;
  assert.equal(rule.maxMcap, 20_000);
  assert.equal(rule.usd, 2);
  assert.equal(rule.takeProfit, 1.4);
  const words = describeCopy(rule, true).join(" ");
  assert.match(words, /market cap under \$20k/);
  assert.doesNotMatch(words, /whichever comes first/);
});

test("copy: market cap limits in many wordings; one named but unread is said", () => {
  const cap = (s: string) => {
    const r = readMessage(`copy ${W} ${s}, buy $5`);
    return r.kind === "copy" ? [r.rule.minMcap, r.rule.maxMcap] : r.kind;
  };
  assert.deepEqual(cap("under 20k mc"), [undefined, 20_000]);
  assert.deepEqual(cap("only coins below $50k market cap"), [undefined, 50_000]);
  assert.deepEqual(cap("if market cap is below 30k"), [undefined, 30_000]);
  assert.deepEqual(cap("when mcap < 15k"), [undefined, 15_000]);
  assert.deepEqual(cap("mc over 1m"), [1_000_000, undefined]);
  assert.deepEqual(cap("between 10k and 50k mc"), [10_000, 50_000]);
  assert.deepEqual(cap("when the mc is between 10k and 40k"), [10_000, 40_000]);
  assert.deepEqual(cap("low caps only"), [undefined, 100_000]);
  assert.deepEqual(cap(""), [undefined, undefined]);
  assert.equal(cap("when the mc is around 20k"), "error");
});

test("readMcap: scans keep reading the number-first order", () => {
  assert.deepEqual(readMcap("solana coins under 100k mcap").maxMcap, 100_000);
  assert.deepEqual(readMcap("market cap above 2.5m").minMcap, 2_500_000);
  assert.equal(readMcap("buy $5 of new coins").unread, false);
});

test("copy: relaxed checks when said; strict otherwise", () => {
  const r = readMessage(`copy ${W} under 20k mc, relaxed checks, buy $2`);
  assert.equal(r.kind === "copy" && r.rule.relaxed, true);
  const d = readMessage(`degen copy ${W}, buy $2`);
  assert.equal(d.kind === "copy" && d.rule.relaxed, true);
  const s = readMessage(`copy ${W}, buy $2`);
  assert.equal(s.kind === "copy" && s.rule.relaxed, undefined);
});
