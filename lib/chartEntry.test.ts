import { test } from "node:test";
import assert from "node:assert/strict";
import { chartEntryOf, setChartEntry } from "./chartEntry.ts";

test("chart entry: set while held, cleared when not; EVM addresses in any letter case, Solana mints exact", () => {
  setChartEntry("base", "0xAbC0000000000000000000000000000000000001", 0.002);
  assert.equal(chartEntryOf("base", "0xabc0000000000000000000000000000000000001"), 0.002);
  setChartEntry("base", "0xabc0000000000000000000000000000000000001", null);
  assert.equal(chartEntryOf("base", "0xAbC0000000000000000000000000000000000001"), null);
  setChartEntry("solana", "MintAbc", 1.5);
  assert.equal(chartEntryOf("solana", "MintAbc"), 1.5);
  assert.equal(chartEntryOf("solana", "mintabc"), null);
  setChartEntry("solana", "MintAbc", Number.NaN);
  assert.equal(chartEntryOf("solana", "MintAbc"), null, "no real price: no line");
  assert.equal(chartEntryOf(null, "MintAbc"), null);
});
