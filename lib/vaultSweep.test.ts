import { test } from "node:test";
import assert from "node:assert/strict";
import { sweepsToTrading } from "./vaultSweep.ts";

test("vault money becomes trading cash only when the vault pays out to the login's own wallet (founder 2026-12-02)", () => {
  assert.equal(sweepsToTrading("0x6Ac62b6D6988DA0206c409d6b9D74F4f4E3d09A4", "0x6ac62b6d6988da0206c409d6b9d74f4f4e3d09a4"), true);
  assert.equal(sweepsToTrading("0x6Ac62b6D6988DA0206c409d6b9D74F4f4E3d09A4", "0x1111111111111111111111111111111111111111"), false);
  assert.equal(sweepsToTrading(null, "0x6ac6"), false);
  assert.equal(sweepsToTrading("0x6ac6", null), false);
});
