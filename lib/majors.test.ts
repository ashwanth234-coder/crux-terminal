import assert from "node:assert/strict";
import test from "node:test";
import { BASE_MAJORS, BNB_MAJORS } from "./coinMarket.ts";
import { byRank, isRepeatMajor, isWrappedMajor } from "./majors.ts";
import { SOLANA_MAJORS_LISTED } from "./solanaCoins.ts";

test("one ETH and one Bitcoin across every chain, whatever the address's case", () => {
  const kept = [...BASE_MAJORS.map((m) => ({ s: m.symbol, k: `base:${m.address}` })), ...BNB_MAJORS.map((m) => ({ s: m.symbol, k: `bnb:${m.address}` }))].filter((m) => !isRepeatMajor(m.k)).map((m) => m.s);
  assert.equal(kept.filter((s) => s === "ETH").length, 1);
  assert.equal(new Set(kept).size, kept.length);
  assert.ok(!kept.includes("BTCB") && !kept.includes("cbBTC"));
  const sol = SOLANA_MAJORS_LISTED.filter((m) => !isRepeatMajor(`sol:${m}`));
  assert.equal(sol.length, SOLANA_MAJORS_LISTED.length - 1);
  assert.ok(sol.includes("cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij"));
  assert.ok(isRepeatMajor("base:0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf"));
});

test("every BNB Chain major has a logo", () => assert.ok(BNB_MAJORS.every((m) => m.logo.startsWith("https://"))));

test("Bitcoin, ETH, BNB and SOL lead, then market cap; only wrapped ones hide it", () => {
  const rows = [{ key: "sol:x", mcap: 9e12 }, { key: "sol:So11111111111111111111111111111111111111112", mcap: 1 }, { key: "bnb:0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c" }, { key: "sol:y", mcap: 5 }, { key: "base:0x4200000000000000000000000000000000000006" }, { key: "sol:cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij" }];
  assert.deepEqual(rows.sort(byRank).map((r) => r.key.slice(0, 7)), ["sol:cbb", "base:0x", "bnb:0xb", "sol:So1", "sol:x", "sol:y"]);
  assert.deepEqual(rows.map((r) => isWrappedMajor(r.key)), [true, true, true, false, false, false]);
});
