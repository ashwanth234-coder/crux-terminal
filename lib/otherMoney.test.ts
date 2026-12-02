import { test } from "node:test";
import assert from "node:assert/strict";
import { describeOther, otherMoney } from "./otherMoney.ts";

const P = { sol: 72, eth: 1600, bnb: 560 };

test("SOL, ETH and BNB a login sent show with their dollar value; Crux's own gas and dust don't", () => {
  const list = otherMoney({ sol: BigInt(50_000_000), baseEth: BigInt(2e15), bnb: BigInt(6e14), rhEth: BigInt(5e13) }, P);
  // 0.05 SOL = $3.60; 0.002 ETH - 0.0001 reserve = $3.04; BNB at the gas top-up and RH dust are left out.
  assert.deepEqual(list.map((c) => [c.chain, c.symbol, +c.usd.toFixed(2)]), [
    ["solana", "SOL", 3.6],
    ["base", "ETH", 3.04],
  ]);
  assert.equal(describeOther(list), "0.05 SOL ($3.60) and 0.0019 ETH on Base ($3.04)");
});

test("no price or nothing held: nothing said", () => {
  assert.deepEqual(otherMoney({ sol: BigInt(1e9) }, {}), []);
  assert.deepEqual(otherMoney({ sol: null, baseEth: undefined }, P), []);
  assert.equal(describeOther([]), "");
});
