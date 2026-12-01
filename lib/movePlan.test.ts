import assert from "node:assert/strict";
import test from "node:test";
import { movePlan } from "./movePlan.ts";

const d = (n: number) => BigInt(Math.round(n * 1e6));
const wallets = [{ c: "solana", cash: d(0.81) }, { c: "base", cash: d(0.66) }];

test("movePlan: one chain when it can, several when none can alone (live 2026-12-01)", () => {
  assert.deepEqual(movePlan(wallets, d(0.56)), [{ c: "solana", usd6: d(0.56) }], "the founder's $1 BNB buy: $0.56 from Solana");
  assert.deepEqual(movePlan(wallets, d(1.3)), [{ c: "solana", usd6: d(0.81) }, { c: "base", usd6: d(0.59) }], "split, the second carrying its fee");
  assert.deepEqual(movePlan(wallets, d(0.9)), [{ c: "solana", usd6: d(0.81) }, { c: "base", usd6: d(0.5) }], "a small rest still moves the minimum");
  assert.equal(movePlan(wallets, d(1.6)), null, "not enough together");
  assert.equal(movePlan([{ c: "solana", cash: d(0.3) }], d(0.5)), null);
});
