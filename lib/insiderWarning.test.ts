import { test } from "node:test";
import assert from "node:assert/strict";
import { insiderWarning } from "./safetyStrip.ts";

test("no warning when early buyers hold little or nothing is known", () => {
  assert.equal(insiderWarning({}), null);
  assert.equal(insiderWarning({ snipers: { wallets: 0, pct: 0 } }), null);
  assert.equal(insiderWarning({ snipers: { wallets: 6, pct: 12 } }), null);
  assert.equal(insiderWarning({ bundle: { wallets: 0, pct: 0 } }), null);
});

test("early buyers holding a quarter or more are called out", () => {
  const w = insiderWarning({ snipers: { wallets: 32, pct: 41.6 } });
  assert.ok(w);
  assert.equal(w.danger, false);
  assert.match(w.text, /32 wallets bought in the first 15 seconds and still hold 42% of the coin/);
});

test("a Pons-style grab (86%) is shown as danger", () => {
  const w = insiderWarning({ snipers: { wallets: 32, pct: 86 } });
  assert.equal(w?.danger, true);
});

test("one wallet reads naturally", () => {
  assert.match(insiderWarning({ snipers: { wallets: 1, pct: 30 } })!.text, /^1 wallet bought .* still holds 30%/);
});

test("falls back to wallets holding the same amount", () => {
  const w = insiderWarning({ snipers: { wallets: 3, pct: 5 }, bundle: { wallets: 12, pct: 55 } });
  assert.equal(w?.danger, true);
  assert.match(w!.text, /12 wallets holding almost the same amount own 55%/);
});
